-- Subscriptions you can sell: durations + prices per plan, promo codes (free months / percent / fixed amount), orders paid by hand and confirmed by an admin.
-- Builds on the existing plans / subscriptions / invoices tables: enforce_site_limit, the AI request limit and the per-project AI budget already read
-- "active subscription with ends_at in the future", so a granted subscription takes effect everywhere with no other change.

create table if not exists public.plan_terms (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans(id) on delete cascade,
  months int not null check (months between 1 and 60),
  price numeric(12,2) not null check (price >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (plan_id, months)
);

create table if not exists public.promo_codes (
  code text primary key check (code ~ '^[A-Z0-9_-]{3,32}$'),
  kind text not null check (kind in ('free_months','percent','amount')),
  value numeric(12,2) not null check (value > 0),
  plan_id uuid references public.plans(id) on delete cascade,
  max_uses int check (max_uses is null or max_uses > 0),
  uses int not null default 0 check (uses >= 0),
  expires_at timestamptz,
  active boolean not null default true,
  note text check (note is null or length(note) <= 200),
  created_by uuid,
  created_at timestamptz not null default now(),
  check (kind <> 'free_months' or (plan_id is not null and value = trunc(value) and value <= 24)),
  check (kind <> 'percent' or value <= 100)
);

create table if not exists public.promo_redemptions (
  id bigint generated always as identity primary key,
  code text not null references public.promo_codes(code),
  user_id uuid not null references public.profiles(id) on delete cascade,
  order_id uuid,
  created_at timestamptz not null default now(),
  unique (code, user_id)
);

create table if not exists public.subscription_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id uuid not null references public.plans(id),
  months int not null check (months between 1 and 60),
  list_price numeric(12,2) not null,
  discount numeric(12,2) not null default 0,
  total numeric(12,2) not null check (total >= 0),
  code text references public.promo_codes(code),
  status text not null default 'pending' check (status in ('pending','paid','cancelled')),
  invoice_id uuid references public.invoices(id) on delete set null,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  confirmed_by uuid,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create unique index if not exists subscription_orders_one_pending on public.subscription_orders(user_id) where status = 'pending';
create index if not exists subscription_orders_user_idx on public.subscription_orders(user_id);
create index if not exists subscription_orders_plan_idx on public.subscription_orders(plan_id);
create index if not exists promo_codes_plan_idx on public.promo_codes(plan_id);
create index if not exists promo_redemptions_user_idx on public.promo_redemptions(user_id);

alter table public.plan_terms enable row level security;
alter table public.promo_codes enable row level security;
alter table public.promo_redemptions enable row level security;
alter table public.subscription_orders enable row level security;
do $$ begin
  create policy pt_sel_anon on public.plan_terms for select to anon using (active);   -- anon cannot run is_super(), keep it out of its policy
  create policy pt_sel on public.plan_terms for select to authenticated using (active or public.is_super());
  create policy pt_all on public.plan_terms for all to authenticated using (public.is_super()) with check (public.is_super());
  create policy pc_all on public.promo_codes for all to authenticated using (public.is_super()) with check (public.is_super());   -- customers never list codes
  create policy pr_sel2 on public.promo_redemptions for select to authenticated using (user_id = (select auth.uid()) or public.is_super());
  create policy so_sel on public.subscription_orders for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
exception when duplicate_object then null; end $$;
revoke all on public.promo_codes, public.promo_redemptions, public.subscription_orders from anon;
revoke insert, update, delete, truncate on public.promo_redemptions, public.subscription_orders from authenticated;
revoke truncate on public.plan_terms, public.promo_codes from authenticated, anon;
revoke insert, update, delete, truncate on public.plan_terms from anon;
grant select on public.plan_terms to anon;   -- the pricing page shows durations to visitors, like plans

-- 1 month at today's price for every paid plan, so selling works out of the box; the owner adds other durations
insert into public.plan_terms (plan_id, months, price) select id, 1, price from public.plans where price > 0 on conflict do nothing;

-- ---------- internals (not callable by API roles) ----------
create or replace function public._promo_check(p_code text, p_plan uuid, p_uid uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare c public.promo_codes%rowtype;
begin
  select * into c from public.promo_codes where code = upper(trim(coalesce(p_code, ''))) and active for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'code_invalid'); end if;
  if c.expires_at is not null and c.expires_at <= now() then return jsonb_build_object('ok', false, 'error', 'code_expired'); end if;
  if c.max_uses is not null and c.uses >= c.max_uses then return jsonb_build_object('ok', false, 'error', 'code_exhausted'); end if;
  if c.plan_id is not null and p_plan is not null and c.plan_id <> p_plan then return jsonb_build_object('ok', false, 'error', 'code_wrong_plan'); end if;
  if exists (select 1 from public.promo_redemptions r where r.code = c.code and r.user_id = p_uid) then return jsonb_build_object('ok', false, 'error', 'code_used'); end if;
  return jsonb_build_object('ok', true, 'code', c.code, 'kind', c.kind, 'value', c.value, 'plan_id', c.plan_id);
end $$;

-- adds months to the user's active subscription on that plan, or opens a new one
create or replace function public._sub_grant(p_uid uuid, p_plan uuid, p_months int) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare s public.subscriptions%rowtype; sid uuid;
begin
  select * into s from public.subscriptions where user_id = p_uid and plan_id = p_plan and status = 'active' and (ends_at is null or ends_at > now()) order by ends_at desc nulls first limit 1;
  if found then
    if s.ends_at is not null then update public.subscriptions set ends_at = s.ends_at + (interval '1 month' * p_months) where id = s.id; end if;
    return s.id;
  end if;
  insert into public.subscriptions (user_id, plan_id, status, started_at, ends_at) values (p_uid, p_plan, 'active', now(), now() + (interval '1 month' * p_months)) returning id into sid;
  return sid;
end $$;

create or replace function public._sub_notify(p_uid uuid, p_type text, p_body text) returns void
language sql security definer set search_path to 'public' as $$
  insert into public.notifications (user_id, type, title, body) values (p_uid, p_type, p_type, p_body);
$$;
revoke all on function public._promo_check(text, uuid, uuid), public._sub_grant(uuid, uuid, int), public._sub_notify(uuid, text, text) from public, anon, authenticated;

-- ---------- customer API ----------
-- price preview. Errors are RETURNED (not raised) so the attempt counter below survives and code guessing is throttled.
create or replace function public.sub_quote(p_plan uuid, p_months int, p_code text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); t public.plan_terms%rowtype; chk jsonb; lst numeric; disc numeric := 0;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select pt.* into t from public.plan_terms pt join public.plans p on p.id = pt.plan_id where pt.plan_id = p_plan and pt.months = p_months and pt.active and p.active;
  if not found then return jsonb_build_object('ok', false, 'error', 'bad_term'); end if;
  lst := t.price;
  if coalesce(trim(p_code), '') <> '' then
    if not public.sec_rate_hit('promo:' || uid::text, 600, 20) then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
    chk := public._promo_check(p_code, p_plan, uid);
    if not (chk->>'ok')::boolean then return chk; end if;
    if chk->>'kind' = 'free_months' then return jsonb_build_object('ok', true, 'kind', 'free_months', 'months', (chk->>'value')::numeric::int, 'plan_id', chk->>'plan_id', 'code', chk->>'code'); end if;
    disc := case when chk->>'kind' = 'percent' then round(lst * (chk->>'value')::numeric / 100, 2) else least((chk->>'value')::numeric, lst) end;
  end if;
  return jsonb_build_object('ok', true, 'kind', case when disc > 0 then chk->>'kind' else null end, 'list', lst, 'discount', disc, 'total', lst - disc, 'code', chk->>'code');
end $$;

create or replace function public.sub_redeem(p_code text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); chk jsonb; sid uuid; ends timestamptz; pl uuid; mo int;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not public.sec_rate_hit('promo:' || uid::text, 600, 20) then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  chk := public._promo_check(p_code, null, uid);
  if not (chk->>'ok')::boolean then return chk; end if;
  if chk->>'kind' <> 'free_months' then return jsonb_build_object('ok', false, 'error', 'code_use_checkout'); end if;
  pl := (chk->>'plan_id')::uuid; mo := (chk->>'value')::numeric::int;
  if not exists (select 1 from public.plans where id = pl and active) then return jsonb_build_object('ok', false, 'error', 'code_invalid'); end if;
  sid := public._sub_grant(uid, pl, mo);
  insert into public.promo_redemptions (code, user_id) values (chk->>'code', uid);
  update public.promo_codes set uses = uses + 1 where code = chk->>'code';
  select ends_at into ends from public.subscriptions where id = sid;
  insert into public.audit_logs (actor_id, action, entity, meta) values (uid, 'sub.redeem', 'subscriptions', jsonb_build_object('code', chk->>'code', 'plan', pl, 'months', mo));
  return jsonb_build_object('ok', true, 'plan_id', pl, 'months', mo, 'ends_at', ends);
end $$;

create or replace function public.sub_checkout(p_plan uuid, p_months int, p_code text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); q jsonb; old public.subscription_orders%rowtype; oid uuid := gen_random_uuid(); inv uuid; sid uuid;
        tot numeric; pcode text; nm text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not public.sec_rate_hit('checkout:' || uid::text, 600, 10) then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  -- a new order replaces the customer's older pending one (and gives its code back); same code → release first so it can be reused
  select * into old from public.subscription_orders where user_id = uid and status = 'pending' for update;
  if found and old.code is not null and old.code = upper(trim(coalesce(p_code, ''))) then perform public._sub_cancel(old.id, uid); old := null; end if;
  q := public.sub_quote(p_plan, p_months, p_code);
  if not (q->>'ok')::boolean then return q; end if;
  if q->>'kind' = 'free_months' then return jsonb_build_object('ok', false, 'error', 'code_use_redeem'); end if;
  select * into old from public.subscription_orders where user_id = uid and status = 'pending';
  if found then perform public._sub_cancel(old.id, uid); end if;
  tot := (q->>'total')::numeric; pcode := q->>'code';
  if tot > 0 then insert into public.invoices (user_id, amount, status) values (uid, tot, 'pending') returning id into inv; end if;
  insert into public.subscription_orders (id, user_id, plan_id, months, list_price, discount, total, code, invoice_id)
    values (oid, uid, p_plan, p_months, (q->>'list')::numeric, (q->>'discount')::numeric, tot, pcode, inv);
  if pcode is not null then
    insert into public.promo_redemptions (code, user_id, order_id) values (pcode, uid, oid);
    update public.promo_codes set uses = uses + 1 where promo_codes.code = pcode;
  end if;
  if tot = 0 then
    sid := public._sub_grant(uid, p_plan, p_months);
    update public.subscription_orders set status = 'paid', paid_at = now(), subscription_id = sid where id = oid;
    insert into public.audit_logs (actor_id, action, entity, meta) values (uid, 'sub.free_order', 'subscription_orders', jsonb_build_object('order', oid, 'code', pcode));
    return jsonb_build_object('ok', true, 'order_id', oid, 'total', 0, 'status', 'paid');
  end if;
  select full_name into nm from public.profiles where id = uid;
  insert into public.notifications (user_id, type, title, body) select id, 'sub_order_new', 'sub_order_new', coalesce(nm, '') || ' · ' || tot from public.profiles where role in ('super_admin','admin') and status = 'active';
  return jsonb_build_object('ok', true, 'order_id', oid, 'total', tot, 'status', 'pending');
end $$;

create or replace function public._sub_cancel(p_order uuid, p_actor uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare o public.subscription_orders%rowtype;
begin
  select * into o from public.subscription_orders where id = p_order and status = 'pending' for update;
  if not found then return; end if;
  update public.subscription_orders set status = 'cancelled' where id = o.id;
  if o.invoice_id is not null then update public.invoices set status = 'failed' where id = o.invoice_id and status = 'pending'; end if;
  if o.code is not null then
    delete from public.promo_redemptions where order_id = o.id;
    update public.promo_codes set uses = greatest(0, uses - 1) where code = o.code;
  end if;
  insert into public.audit_logs (actor_id, action, entity, meta) values (p_actor, 'sub.order_cancel', 'subscription_orders', jsonb_build_object('order', o.id));
end $$;
revoke all on function public._sub_cancel(uuid, uuid) from public, anon, authenticated;

create or replace function public.sub_order_cancel(p_order uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); o public.subscription_orders%rowtype;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into o from public.subscription_orders where id = p_order;
  if not found or (o.user_id <> uid and not public.is_admin()) then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if o.status <> 'pending' then return jsonb_build_object('ok', false, 'error', 'not_pending'); end if;
  perform public._sub_cancel(p_order, uid);
  return jsonb_build_object('ok', true);
end $$;

-- ---------- admin API ----------
create or replace function public.sub_order_confirm(p_order uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); o public.subscription_orders%rowtype; sid uuid; ends timestamptz;
begin
  if uid is null or not public.is_admin() then raise exception 'forbidden'; end if;
  select * into o from public.subscription_orders where id = p_order for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if o.status <> 'pending' then return jsonb_build_object('ok', false, 'error', 'not_pending'); end if;
  sid := public._sub_grant(o.user_id, o.plan_id, o.months);
  update public.subscription_orders set status = 'paid', paid_at = now(), confirmed_by = uid, subscription_id = sid where id = o.id;
  if o.invoice_id is not null then update public.invoices set status = 'paid', subscription_id = sid where id = o.invoice_id; end if;
  select ends_at into ends from public.subscriptions where id = sid;
  perform public._sub_notify(o.user_id, 'sub_activated', coalesce(to_char(ends, 'YYYY-MM-DD'), ''));
  insert into public.audit_logs (actor_id, action, entity, meta) values (uid, 'sub.order_confirm', 'subscription_orders', jsonb_build_object('order', o.id, 'user', o.user_id, 'total', o.total));
  return jsonb_build_object('ok', true, 'ends_at', ends);
end $$;

-- the owner gives a customer a subscription directly (free months, compensation, partner…)
create or replace function public.sub_admin_grant(p_user uuid, p_plan uuid, p_months int) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); sid uuid; ends timestamptz;
begin
  if uid is null or not public.is_super() then raise exception 'forbidden'; end if;
  if p_months is null or p_months < 1 or p_months > 60 then return jsonb_build_object('ok', false, 'error', 'bad_term'); end if;
  if not exists (select 1 from public.profiles where id = p_user) or not exists (select 1 from public.plans where id = p_plan) then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  sid := public._sub_grant(p_user, p_plan, p_months);
  select ends_at into ends from public.subscriptions where id = sid;
  perform public._sub_notify(p_user, 'sub_activated', coalesce(to_char(ends, 'YYYY-MM-DD'), ''));
  insert into public.audit_logs (actor_id, action, entity, meta) values (uid, 'sub.admin_grant', 'subscriptions', jsonb_build_object('user', p_user, 'plan', p_plan, 'months', p_months));
  return jsonb_build_object('ok', true, 'ends_at', ends);
end $$;

-- daily: close subscriptions that ended, warn 7 days before (once)
create or replace function public.sub_expire() returns void
language plpgsql security definer set search_path to 'public' as $$
declare r record;
begin
  for r in select id, user_id from public.subscriptions where status = 'active' and ends_at is not null and ends_at <= now() loop
    update public.subscriptions set status = 'expired' where id = r.id;
    perform public._sub_notify(r.user_id, 'sub_expired', '');
  end loop;
  for r in select s.id, s.user_id, s.ends_at from public.subscriptions s where s.status = 'active' and s.ends_at > now() and s.ends_at <= now() + interval '7 days'
           and not exists (select 1 from public.notifications n where n.user_id = s.user_id and n.type = 'sub_expiring' and n.body = s.id::text) loop
    perform public._sub_notify(r.user_id, 'sub_expiring', r.id::text);
  end loop;
end $$;
revoke all on function public.sub_expire() from public, anon, authenticated;

revoke all on function public.sub_quote(uuid, int, text), public.sub_redeem(text), public.sub_checkout(uuid, int, text), public.sub_order_cancel(uuid),
  public.sub_order_confirm(uuid), public.sub_admin_grant(uuid, uuid, int) from public, anon;
grant execute on function public.sub_quote(uuid, int, text), public.sub_redeem(text), public.sub_checkout(uuid, int, text), public.sub_order_cancel(uuid),
  public.sub_order_confirm(uuid), public.sub_admin_grant(uuid, uuid, int) to authenticated;

do $$ begin perform cron.unschedule('ibtikar-sub-expire'); exception when others then null; end $$;
select cron.schedule('ibtikar-sub-expire', '25 2 * * *', 'select public.sub_expire()');
