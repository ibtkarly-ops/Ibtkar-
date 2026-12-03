-- Plans v2: Free (templates only, no AI at all), Pro, Max and a build-your-own Custom plan.
--   * every limit is read from ONE place: _plan_limits(user) (sites, storage, monthly AI edits, AI on/off, AI requests)
--   * storage is per account (all of the owner's sites together), not 20 MB per site
--   * AI edits: the plan includes N per month; after that each edit costs the per-edit price (custom plan unit_edit)
--   * switching plans charges only the difference for the months left and ALWAYS waits for an admin
--   * publishing is covered by the plan (a site within the plan's site count); the old per-project payment gate is retired
-- Prices are Libyan dinars (LYD).

-- ---------- columns ----------
alter table public.plans
  add column if not exists ai_enabled boolean not null default true,
  add column if not exists edits_per_month int not null default 0 check (edits_per_month between 0 and 1000),
  add column if not exists is_custom boolean not null default false,
  add column if not exists unit_site numeric(12,2) check (unit_site is null or unit_site >= 0),
  add column if not exists unit_gb numeric(12,2) check (unit_gb is null or unit_gb >= 0),
  add column if not exists unit_edit numeric(12,2) check (unit_edit is null or unit_edit >= 0);
create unique index if not exists plans_one_custom on public.plans(is_custom) where is_custom;

alter table public.subscriptions
  add column if not exists sites int check (sites is null or sites between 1 and 100),
  add column if not exists storage_gb int check (storage_gb is null or storage_gb between 1 and 2000),
  add column if not exists edits int check (edits is null or edits between 0 and 500),
  add column if not exists monthly_price numeric(12,2) check (monthly_price is null or monthly_price >= 0);

alter table public.subscription_orders
  add column if not exists kind text not null default 'new' check (kind in ('new','switch')),
  add column if not exists from_plan uuid references public.plans(id) on delete set null,
  add column if not exists target_subscription uuid references public.subscriptions(id) on delete set null,
  add column if not exists sites int check (sites is null or sites between 1 and 100),
  add column if not exists storage_gb int check (storage_gb is null or storage_gb between 1 and 2000),
  add column if not exists edits int check (edits is null or edits between 0 and 500),
  add column if not exists monthly_price numeric(12,2);
create index if not exists subscription_orders_target_idx on public.subscription_orders(target_subscription);
create index if not exists subscription_orders_from_idx on public.subscription_orders(from_plan);

alter table public.modification_requests add column if not exists included boolean not null default false;
create index if not exists modreq_included_idx on public.modification_requests(website_id, created_at) where included;
alter table public.invoices alter column currency set default 'LYD';

-- customers may only file manual requests; "included" is decided by the server
drop policy if exists mr_ins on public.modification_requests;
create policy mr_ins on public.modification_requests for insert to authenticated with check (
  user_id = (select auth.uid()) and public.owns_website(website_id) and status = 'submitted' and final_price is null and kind = 'manual'
  and proposal is null and scope is null and price_breakdown is null and needs_admin = false and estimated_price is null and ai_model is null
  and applied_version is null and included = false);

create or replace function public.guard_modreq_update() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if not public.is_admin() and coalesce(auth.role(), '') <> 'service_role' then
    if new.final_price is distinct from old.final_price
       or new.estimated_price is distinct from old.estimated_price
       or new.ai_reason is distinct from old.ai_reason
       or new.level is distinct from old.level
       or new.user_id is distinct from old.user_id
       or new.website_id is distinct from old.website_id
       or new.kind is distinct from old.kind
       or new.proposal is distinct from old.proposal
       or new.scope is distinct from old.scope
       or new.price_breakdown is distinct from old.price_breakdown
       or new.needs_admin is distinct from old.needs_admin
       or new.ai_model is distinct from old.ai_model
       or new.included is distinct from old.included
    then
      raise exception 'not allowed to change pricing fields';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- ---------- the plan lineup ----------
update public.plans set name_ar = 'المجانية', name_en = 'Free', price = 0, websites_limit = 1, storage_mb = 1024, ai_requests_limit = 0,
  ai_enabled = false, edits_per_month = 0, is_custom = false, sort = 1, active = true, popular = false,
  description_ar = 'ابدأ مجاناً بقالب جاهز وعدّل محتواه بنفسك', description_en = 'Start free with a ready template and edit it yourself',
  features_ar = array['قوالب جاهزة احترافية', 'تعديل النصوص والصور بنفسك'], features_en = array['Professional ready templates', 'Edit your text and images yourself']
 where code = 'free';
insert into public.plans (code, name_ar, name_en, price, websites_limit, storage_mb, ai_requests_limit, ai_enabled, edits_per_month, is_custom, sort, active, popular,
                          description_ar, description_en, features_ar, features_en)
values ('free', 'المجانية', 'Free', 0, 1, 1024, 0, false, 0, false, 1, true, false,
        'ابدأ مجاناً بقالب جاهز وعدّل محتواه بنفسك', 'Start free with a ready template and edit it yourself',
        array['قوالب جاهزة احترافية', 'تعديل النصوص والصور بنفسك'], array['Professional ready templates', 'Edit your text and images yourself'])
on conflict (code) do nothing;
insert into public.plans (code, name_ar, name_en, price, websites_limit, storage_mb, ai_requests_limit, ai_enabled, edits_per_month, is_custom, sort, active, popular,
                          description_ar, description_en, features_ar, features_en)
values ('pro', 'برو', 'Pro', 150, 2, 10240, 300, true, 3, false, 2, true, true,
        'لمشروعك الذي يريد قوة الذكاء الاصطناعي', 'For projects that want the power of AI',
        array['بناء الموقع وكتابة نصوصه بالذكاء الاصطناعي', 'مساعد دعم ذكي'], array['AI builds your site and writes its copy', 'Smart support assistant']),
       ('max', 'ماكس', 'Max', 500, 5, 51200, 1500, true, 20, false, 3, true, false,
        'لأصحاب أكثر من مشروع', 'For owners of several businesses',
        array['كل مزايا برو', 'أفضل قيمة لعدة مواقع'], array['Everything in Pro', 'Best value for several sites'])
on conflict (code) do update set name_ar = excluded.name_ar, name_en = excluded.name_en, price = excluded.price, websites_limit = excluded.websites_limit,
  storage_mb = excluded.storage_mb, ai_requests_limit = excluded.ai_requests_limit, ai_enabled = true, edits_per_month = excluded.edits_per_month,
  is_custom = false, sort = excluded.sort, active = true;
insert into public.plans (code, name_ar, name_en, price, websites_limit, storage_mb, ai_requests_limit, ai_enabled, edits_per_month, is_custom, unit_site, unit_gb, unit_edit,
                          sort, active, popular, description_ar, description_en, features_ar, features_en)
values ('custom', 'المخصصة', 'Custom', 0, 1, 1024, 200, true, 0, true, 100, 50, 30, 4, true, false,
        'صمّم باقتك: ادفع لكل موقع ولكل جيجا ولكل تعديل', 'Build your own plan: pay per site, per GB and per edit',
        array['ادفع فقط مقابل ما تحتاجه', 'الذكاء الاصطناعي مشمول'], array['Pay only for what you need', 'AI included'])
on conflict (code) do update set is_custom = true, ai_enabled = true, unit_site = coalesce(public.plans.unit_site, excluded.unit_site),
  unit_gb = coalesce(public.plans.unit_gb, excluded.unit_gb), unit_edit = coalesce(public.plans.unit_edit, excluded.unit_edit), active = true;
update public.plans set popular = (code = 'pro') where code in ('free','pro','max','custom');

-- the old lineup had no subscriber, order or code: remove it; anything still referenced is only hidden
delete from public.plans p where p.code in ('social','hosting','web','business','all_in_one','enterprise')
  and not exists (select 1 from public.subscriptions s where s.plan_id = p.id)
  and not exists (select 1 from public.subscription_orders o where o.plan_id = p.id or o.from_plan = p.id);
update public.plans set active = false, popular = false where code in ('social','hosting','web','business','all_in_one','enterprise');

-- 1 month at the plan price for the paid fixed plans (the owner adds 3/6/12 months with a discount)
insert into public.plan_terms (plan_id, months, price) select id, 1, price from public.plans where code in ('pro','max')
on conflict (plan_id, months) do update set price = excluded.price;
delete from public.plan_terms t using public.plans p where p.id = t.plan_id and (p.is_custom or p.price = 0);

-- the 1-month duration follows the plan price, so the price on the pricing page and at checkout never disagree
create or replace function public._plan_price_sync() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.is_custom or new.price <= 0 then return new; end if;
  if tg_op = 'INSERT' or new.price is distinct from old.price then
    insert into public.plan_terms (plan_id, months, price) values (new.id, 1, new.price)
    on conflict (plan_id, months) do update set price = excluded.price;
  end if;
  return new;
end $$;
drop trigger if exists trg_plan_price_sync on public.plans;
create trigger trg_plan_price_sync after insert or update of price on public.plans for each row execute function public._plan_price_sync();
revoke all on function public._plan_price_sync() from public, anon, authenticated;

-- settings: the retired publish-payment switch and scope-pricing knobs go; contracts become a switch (on = as before)
delete from public.platform_settings where key in ('publish.require_payment', 'edit.min_lyd', 'edit.auto_max_lyd');
insert into public.platform_settings (key, value) values ('publish.require_contract', 'true'), ('ai.lyd_per_usd', '6') on conflict (key) do nothing;

-- ---------- limits ----------
create or replace function public._custom_ok(p_sites int, p_gb int, p_edits int) returns boolean
language sql immutable set search_path to 'public' as $$
  select coalesce(p_sites between 1 and 100 and p_gb between 1 and 2000 and p_edits between 0 and 500, false);
$$;

create or replace function public._sub_monthly(p_plan uuid, p_sites int, p_gb int, p_edits int) returns numeric
language sql stable security definer set search_path to 'public' as $$
  select case when p.is_custom then round(coalesce(p_sites, 1) * coalesce(p.unit_site, 0) + coalesce(p_gb, 1) * coalesce(p.unit_gb, 0) + coalesce(p_edits, 0) * coalesce(p.unit_edit, 0), 2)
              else p.price end
    from public.plans p where p.id = p_plan;
$$;

-- what a user's account may do right now: their active subscription, else the free plan
create or replace function public._plan_limits(p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare r record; f public.plans%rowtype;
begin
  select s.id as sub_id, s.ends_at, s.started_at, s.sites as q_sites, s.storage_gb as q_gb, s.edits as q_edits, p.id as plan_id, p.code, p.name_ar, p.name_en, p.is_custom,
         case when p.is_custom then coalesce(s.sites, 1) else p.websites_limit end as sites,
         case when p.is_custom then coalesce(s.storage_gb, 1) * 1024 else p.storage_mb end as storage_mb,
         case when p.is_custom then coalesce(s.edits, 0) else p.edits_per_month end as edits,
         p.ai_enabled as ai,
         case when p.is_custom then p.ai_requests_limit * coalesce(s.sites, 1) else p.ai_requests_limit end as ai_requests,
         coalesce(s.monthly_price, public._sub_monthly(p.id, s.sites, s.storage_gb, s.edits)) as monthly
    into r
    from public.subscriptions s join public.plans p on p.id = s.plan_id
   where s.user_id = p_uid and s.status = 'active' and (s.ends_at is null or s.ends_at > now())
   order by coalesce(s.monthly_price, public._sub_monthly(p.id, s.sites, s.storage_gb, s.edits)) desc, s.ends_at desc nulls first
   limit 1;
  if found then
    return jsonb_build_object('sub_id', r.sub_id, 'plan_id', r.plan_id, 'code', r.code, 'name_ar', r.name_ar, 'name_en', r.name_en, 'is_custom', r.is_custom,
      'sites', r.sites, 'storage_mb', r.storage_mb, 'edits', r.edits, 'ai', r.ai, 'ai_requests', r.ai_requests, 'monthly', r.monthly,
      'ends_at', r.ends_at, 'started_at', r.started_at, 'q_sites', r.q_sites, 'q_gb', r.q_gb, 'q_edits', r.q_edits);
  end if;
  select * into f from public.plans where code = 'free';
  return jsonb_build_object('sub_id', null, 'plan_id', f.id, 'code', 'free', 'name_ar', coalesce(f.name_ar, 'المجانية'), 'name_en', coalesce(f.name_en, 'Free'), 'is_custom', false,
    'sites', coalesce(f.websites_limit, 1), 'storage_mb', coalesce(f.storage_mb, 1024), 'edits', coalesce(f.edits_per_month, 0), 'ai', coalesce(f.ai_enabled, false),
    'ai_requests', coalesce(f.ai_requests_limit, 0), 'monthly', 0, 'ends_at', null, 'started_at', null, 'q_sites', null, 'q_gb', null, 'q_edits', null);
end $$;

-- included AI edits used this calendar month on all of the owner's sites (an open proposal holds its slot for its 7 days)
create or replace function public._edits_used(p_uid uuid) returns int
language sql stable security definer set search_path to 'public' as $$
  select count(*)::int from public.modification_requests m join public.websites w on w.id = m.website_id
   where w.owner_id = p_uid and m.kind = 'ai' and m.included and m.created_at >= date_trunc('month', now())
     and (m.status in ('approved', 'paid', 'done') or (m.status = 'proposed' and m.created_at >= now() - interval '7 days'));
$$;

-- one price per extra edit, the same number as the custom plan's "per edit" price
create or replace function public._edit_unit_price() returns numeric
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select unit_edit from public.plans where is_custom limit 1), 30);
$$;

create or replace function public._account_bytes(p_uid uuid) returns bigint
language sql stable security definer set search_path to 'public' as $$
  select coalesce(sum((o.metadata->>'size')::bigint), 0)::bigint from storage.objects o
   where o.bucket_id = 'site-assets' and split_part(o.name, '/', 1) in (select w.id::text from public.websites w where w.owner_id = p_uid);
$$;

-- a site is covered by the plan when it is among the owner's first N sites (N = the plan's site count)
create or replace function public.site_in_plan(p_site uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select x.rk <= (public._plan_limits(x.owner_id)->>'sites')::int
     from (select w.id, w.owner_id, row_number() over (order by w.created_at, w.id) as rk from public.websites w
            where w.owner_id = (select owner_id from public.websites where id = p_site)) x
    where x.id = p_site), false);
$$;

revoke all on function public._custom_ok(int, int, int), public._sub_monthly(uuid, int, int, int), public._plan_limits(uuid), public._edits_used(uuid),
  public._edit_unit_price(), public._account_bytes(uuid), public.site_in_plan(uuid) from public, anon, authenticated;

-- the customer's own plan, limits and usage (billing page, dashboard meters, new-site and edit screens)
create or replace function public.my_plan() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  return public._plan_limits(uid) || jsonb_build_object(
    'used_sites', (select count(*) from public.websites where owner_id = uid),
    'used_bytes', public._account_bytes(uid),
    'used_edits', public._edits_used(uid),
    'edit_price', public._edit_unit_price());
end $$;

-- the same for the AI gateway (service role)
create or replace function public.plan_limits_for(p_uid uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select public._plan_limits(p_uid) || jsonb_build_object('used_edits', public._edits_used(p_uid), 'edit_price', public._edit_unit_price());
$$;
revoke all on function public.my_plan(), public.plan_limits_for(uuid) from public, anon, authenticated;
grant execute on function public.my_plan() to authenticated;
grant execute on function public.plan_limits_for(uuid) to service_role;

-- AI edit proposal priced by the plan, atomically per account: an included edit (0) while the month's edits last, then the per-edit price
create or replace function public.edit_proposal_create(p_site uuid, p_user uuid, p_description text, p_ai_model text, p_ai_reason text, p_scope jsonb, p_proposal jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_owner uuid; lim jsonb; used int; cap int; inc boolean; price numeric; rid uuid;
begin
  select owner_id into v_owner from public.websites where id = p_site;
  if v_owner is null then raise exception 'website_not_found'; end if;
  perform pg_advisory_xact_lock(hashtextextended('edits:' || v_owner::text, 0));
  lim := public._plan_limits(v_owner);
  cap := coalesce((lim->>'edits')::int, 0);
  used := public._edits_used(v_owner);
  inc := used < cap;
  price := case when inc then 0 else public._edit_unit_price() end;
  insert into public.modification_requests (website_id, user_id, description, kind, ai_model, ai_reason, scope, status, level, estimated_price, final_price,
                                            needs_admin, price_breakdown, proposal, included)
  values (p_site, p_user, left(coalesce(p_description, ''), 1500), 'ai', p_ai_model, left(p_ai_reason, 300), p_scope, 'proposed', 'simple', price, price, false,
          jsonb_build_array(jsonb_build_object('kind', case when inc then 'included' else 'extra' end, 'units', 1, 'unit', price, 'amount', price)), p_proposal, inc)
  returning id into rid;
  return jsonb_build_object('id', rid, 'included', inc, 'price', price, 'limit', cap, 'left', greatest(0, cap - used - case when inc then 1 else 0 end));
end $$;
revoke all on function public.edit_proposal_create(uuid, uuid, text, text, text, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.edit_proposal_create(uuid, uuid, text, text, text, jsonb, jsonb) to service_role;

-- ---------- enforcement ----------
create or replace function public.enforce_site_limit() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_lim int; v_cnt int;
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('sites:' || new.owner_id::text, 0));
  v_lim := (public._plan_limits(new.owner_id)->>'sites')::int;
  select count(*) into v_cnt from public.websites where owner_id = new.owner_id;
  if v_cnt >= coalesce(v_lim, 1) then raise exception 'site_limit_reached'; end if;
  return new;
end $$;

-- storage: all of the owner's sites together against the plan (free 1 GB, Pro 10 GB, Max 50 GB, custom = chosen GB)
create or replace function public.enforce_site_asset_quota() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_site text := split_part(new.name, '/', 1); v_owner uuid; v_used bigint; v_new bigint := coalesce((new.metadata->>'size')::bigint, 0); v_lim bigint;
begin
  if v_site ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    select owner_id into v_owner from public.websites where id = v_site::uuid;
  end if;
  if v_owner is null then   -- not a site folder: the old 20 MB per folder
    select coalesce(sum((metadata->>'size')::bigint), 0) into v_used from storage.objects where bucket_id = 'site-assets' and split_part(name, '/', 1) = v_site;
    if v_used + v_new > 20 * 1024 * 1024 then raise exception 'site_storage_quota_exceeded'; end if;
    return new;
  end if;
  v_lim := (public._plan_limits(v_owner)->>'storage_mb')::bigint * 1048576;
  v_used := public._account_bytes(v_owner);
  if v_used + v_new > v_lim then raise exception 'site_storage_quota_exceeded'; end if;
  return new;
end $$;
revoke all on function public.enforce_site_limit(), public.enforce_site_asset_quota() from public, anon, authenticated;

-- publishing: the plan pays for the site (replaces the per-project payment); the contract stays, behind a switch the owner controls
create or replace function public.site_payment_cleared(p_site uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select (auth.uid() is null or public.owns_website(p_site) or public.is_admin()) and public.site_in_plan(p_site);
$$;
create or replace function public.site_is_contract_cleared(p_site uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select (auth.uid() is null or public.owns_website(p_site) or public.is_admin())
     and (coalesce((select value from public.platform_settings where key = 'publish.require_contract'), 'true') <> 'true'
          or exists (select 1 from public.contracts where website_id = p_site and status in ('received_signed','approved'))
          or exists (select 1 from public.project_contracts c join public.contract_signatures s on s.contract_id = c.id
                     where c.website_id = p_site and c.status = 'approved' and c.final_pdf_path is not null and c.final_sha256 is not null));
$$;
create or replace function public.site_publish_block(p_site uuid) returns text
language sql stable security definer set search_path to 'public' as $$
  select case when not public.site_payment_cleared(p_site) then 'plan_limit'      -- owner/admin only (as before), then the plan
              when not public.site_is_contract_cleared(p_site) then 'contract_pending' end;
$$;

-- ---------- subscriptions: custom quantities, one plan at a time, switching ----------
drop function if exists public._sub_grant(uuid, uuid, int);
create or replace function public._sub_grant(p_uid uuid, p_plan uuid, p_months int, p_sites int default null, p_gb int default null, p_edits int default null, p_monthly numeric default null)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare s public.subscriptions%rowtype; sid uuid; cu boolean; mon numeric;
begin
  select is_custom into cu from public.plans where id = p_plan;
  cu := coalesce(cu, false);
  mon := coalesce(p_monthly, public._sub_monthly(p_plan, p_sites, p_gb, p_edits));
  select * into s from public.subscriptions where user_id = p_uid and plan_id = p_plan and status = 'active' and (ends_at is null or ends_at > now())
     and (not cu or (sites is not distinct from p_sites and storage_gb is not distinct from p_gb and edits is not distinct from p_edits))
   order by ends_at desc nulls first limit 1 for update;
  if found then
    if s.ends_at is not null then update public.subscriptions set ends_at = s.ends_at + (interval '1 month' * p_months), monthly_price = coalesce(monthly_price, mon) where id = s.id; end if;
    return s.id;
  end if;
  insert into public.subscriptions (user_id, plan_id, status, started_at, ends_at, sites, storage_gb, edits, monthly_price)
  values (p_uid, p_plan, 'active', now(), now() + (interval '1 month' * p_months), case when cu then p_sites end, case when cu then p_gb end, case when cu then p_edits end, mon)
  returning id into sid;
  return sid;
end $$;
revoke all on function public._sub_grant(uuid, uuid, int, int, int, int, numeric) from public, anon, authenticated;

-- a cancelled order tells the customer when an admin refused it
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
  if p_actor is distinct from o.user_id then perform public._sub_notify(o.user_id, 'sub_order_rejected', ''); end if;
  insert into public.audit_logs (actor_id, action, entity, meta) values (p_actor, 'sub.order_cancel', 'subscription_orders', jsonb_build_object('order', o.id, 'kind', o.kind));
end $$;
revoke all on function public._sub_cancel(uuid, uuid) from public, anon, authenticated;

drop function if exists public.sub_quote(uuid, int, text);
create or replace function public.sub_quote(p_plan uuid, p_months int, p_code text default null, p_sites int default null, p_gb int default null, p_edits int default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); p public.plans%rowtype; t public.plan_terms%rowtype; chk jsonb; lst numeric; mon numeric; disc numeric := 0;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into p from public.plans where id = p_plan and active;
  if not found then return jsonb_build_object('ok', false, 'error', 'bad_term'); end if;
  if p.is_custom then
    if not public._custom_ok(p_sites, p_gb, p_edits) then return jsonb_build_object('ok', false, 'error', 'bad_custom'); end if;
    if p_months is null or p_months < 1 or p_months > 12 then return jsonb_build_object('ok', false, 'error', 'bad_term'); end if;
    mon := public._sub_monthly(p.id, p_sites, p_gb, p_edits);
    lst := round(mon * p_months, 2);
  else
    select * into t from public.plan_terms where plan_id = p_plan and months = p_months and active;
    if not found then return jsonb_build_object('ok', false, 'error', 'bad_term'); end if;
    lst := t.price; mon := p.price;
  end if;
  if coalesce(trim(p_code), '') <> '' then
    if not public.sec_rate_hit('promo:' || uid::text, 600, 20) then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
    chk := public._promo_check(p_code, p_plan, uid);
    if not (chk->>'ok')::boolean then return chk; end if;
    if chk->>'kind' = 'free_months' then return jsonb_build_object('ok', true, 'kind', 'free_months', 'months', (chk->>'value')::numeric::int, 'plan_id', chk->>'plan_id', 'code', chk->>'code'); end if;
    disc := case when chk->>'kind' = 'percent' then round(lst * (chk->>'value')::numeric / 100, 2) else least((chk->>'value')::numeric, lst) end;
  end if;
  return jsonb_build_object('ok', true, 'kind', case when disc > 0 then chk->>'kind' else null end, 'list', lst, 'discount', disc, 'total', lst - disc,
                            'code', chk->>'code', 'monthly', mon, 'months', p_months);
end $$;

drop function if exists public.sub_checkout(uuid, int, text);
create or replace function public.sub_checkout(p_plan uuid, p_months int, p_code text default null, p_sites int default null, p_gb int default null, p_edits int default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); q jsonb; lim jsonb; old public.subscription_orders%rowtype; oid uuid := gen_random_uuid(); inv uuid; sid uuid;
        tot numeric; pcode text; nm text; cu boolean;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not public.sec_rate_hit('checkout:' || uid::text, 600, 10) then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  select is_custom into cu from public.plans where id = p_plan;
  cu := coalesce(cu, false);
  -- one plan at a time: renewing the same plan is a checkout, anything else is a switch (difference only, admin approval)
  lim := public._plan_limits(uid);
  if lim->>'sub_id' is not null and ((lim->>'plan_id')::uuid <> p_plan
     or (cu and ((lim->>'q_sites')::int is distinct from p_sites or (lim->>'q_gb')::int is distinct from p_gb or (lim->>'q_edits')::int is distinct from p_edits))) then
    return jsonb_build_object('ok', false, 'error', 'use_switch');
  end if;
  select * into old from public.subscription_orders where user_id = uid and status = 'pending' for update;
  if found and old.code is not null and old.code = upper(trim(coalesce(p_code, ''))) then perform public._sub_cancel(old.id, uid); end if;
  q := public.sub_quote(p_plan, p_months, p_code, p_sites, p_gb, p_edits);
  if not (q->>'ok')::boolean then return q; end if;
  if q->>'kind' = 'free_months' then return jsonb_build_object('ok', false, 'error', 'code_use_redeem'); end if;
  select * into old from public.subscription_orders where user_id = uid and status = 'pending';
  if found then perform public._sub_cancel(old.id, uid); end if;
  tot := (q->>'total')::numeric; pcode := q->>'code';
  if tot > 0 then insert into public.invoices (user_id, amount, status, currency) values (uid, tot, 'pending', 'LYD') returning id into inv; end if;
  insert into public.subscription_orders (id, user_id, plan_id, months, list_price, discount, total, code, invoice_id, kind, sites, storage_gb, edits, monthly_price)
  values (oid, uid, p_plan, p_months, (q->>'list')::numeric, (q->>'discount')::numeric, tot, pcode, inv, 'new',
          case when cu then p_sites end, case when cu then p_gb end, case when cu then p_edits end, (q->>'monthly')::numeric);
  if pcode is not null then
    insert into public.promo_redemptions (code, user_id, order_id) values (pcode, uid, oid);
    update public.promo_codes set uses = uses + 1 where promo_codes.code = pcode;
  end if;
  if tot = 0 then
    sid := public._sub_grant(uid, p_plan, p_months, case when cu then p_sites end, case when cu then p_gb end, case when cu then p_edits end, (q->>'monthly')::numeric);
    update public.subscription_orders set status = 'paid', paid_at = now(), subscription_id = sid where id = oid;
    insert into public.audit_logs (actor_id, action, entity, meta) values (uid, 'sub.free_order', 'subscription_orders', jsonb_build_object('order', oid, 'code', pcode));
    return jsonb_build_object('ok', true, 'order_id', oid, 'total', 0, 'status', 'paid');
  end if;
  select full_name into nm from public.profiles where id = uid;
  insert into public.notifications (user_id, type, title, body) select id, 'sub_order_new', 'sub_order_new', coalesce(nm, '') || ' · ' || tot from public.profiles where role in ('super_admin','admin') and status = 'active';
  return jsonb_build_object('ok', true, 'order_id', oid, 'total', tot, 'status', 'pending');
end $$;

create or replace function public.sub_redeem(p_code text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); chk jsonb; sid uuid; ends timestamptz; pl uuid; mo int; lim jsonb;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not public.sec_rate_hit('promo:' || uid::text, 600, 20) then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  chk := public._promo_check(p_code, null, uid);
  if not (chk->>'ok')::boolean then return chk; end if;
  if chk->>'kind' <> 'free_months' then return jsonb_build_object('ok', false, 'error', 'code_use_checkout'); end if;
  pl := (chk->>'plan_id')::uuid; mo := (chk->>'value')::numeric::int;
  if not exists (select 1 from public.plans where id = pl and active and not is_custom) then return jsonb_build_object('ok', false, 'error', 'code_invalid'); end if;
  lim := public._plan_limits(uid);
  if lim->>'sub_id' is not null and (lim->>'plan_id')::uuid <> pl then return jsonb_build_object('ok', false, 'error', 'code_other_plan'); end if;
  sid := public._sub_grant(uid, pl, mo);
  insert into public.promo_redemptions (code, user_id) values (chk->>'code', uid);
  update public.promo_codes set uses = uses + 1 where code = chk->>'code';
  select ends_at into ends from public.subscriptions where id = sid;
  insert into public.audit_logs (actor_id, action, entity, meta) values (uid, 'sub.redeem', 'subscriptions', jsonb_build_object('code', chk->>'code', 'plan', pl, 'months', mo));
  return jsonb_build_object('ok', true, 'plan_id', pl, 'months', mo, 'ends_at', ends);
end $$;

-- the price of moving the active subscription to another plan: (new monthly - current monthly) x months left, never below 0
create or replace function public._switch_calc(p_uid uuid, p_plan uuid, p_sites int, p_gb int, p_edits int) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare lim jsonb; p public.plans%rowtype; s public.subscriptions%rowtype; cur numeric; nw numeric; ml int; a interval;
begin
  lim := public._plan_limits(p_uid);
  if lim->>'sub_id' is null then return jsonb_build_object('ok', false, 'error', 'no_subscription'); end if;
  select * into s from public.subscriptions where id = (lim->>'sub_id')::uuid;
  if s.ends_at is null then return jsonb_build_object('ok', false, 'error', 'no_subscription'); end if;
  select * into p from public.plans where id = p_plan and active;
  if not found or (not p.is_custom and p.price <= 0) then return jsonb_build_object('ok', false, 'error', 'bad_plan'); end if;
  if p.is_custom and not public._custom_ok(p_sites, p_gb, p_edits) then return jsonb_build_object('ok', false, 'error', 'bad_custom'); end if;
  if p.id = s.plan_id and (not p.is_custom or (s.sites is not distinct from p_sites and s.storage_gb is not distinct from p_gb and s.edits is not distinct from p_edits)) then
    return jsonb_build_object('ok', false, 'error', 'same_plan');
  end if;
  cur := coalesce(s.monthly_price, (lim->>'monthly')::numeric, 0);
  nw := public._sub_monthly(p.id, p_sites, p_gb, p_edits);
  -- months left by the calendar: a month bought today counts as 1 (not 31/30 = 2); a part month of a day or more counts as one
  a := age(s.ends_at, now());
  ml := greatest(1, (extract(year from a) * 12 + extract(month from a))::int + case when extract(day from a) >= 1 then 1 else 0 end);
  return jsonb_build_object('ok', true, 'sub_id', s.id, 'from_plan', s.plan_id, 'to_plan', p.id, 'current_monthly', cur, 'new_monthly', nw,
                            'months_left', ml, 'total', greatest(0, round((nw - cur) * ml, 2)), 'ends_at', s.ends_at, 'custom', p.is_custom);
end $$;
revoke all on function public._switch_calc(uuid, uuid, int, int, int) from public, anon, authenticated;

create or replace function public.sub_switch_quote(p_plan uuid, p_sites int default null, p_gb int default null, p_edits int default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  return public._switch_calc(auth.uid(), p_plan, p_sites, p_gb, p_edits);
end $$;

-- always a pending order (even when the difference is 0): nothing changes until an admin confirms it
create or replace function public.sub_switch(p_plan uuid, p_sites int default null, p_gb int default null, p_edits int default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); q jsonb; old public.subscription_orders%rowtype; oid uuid := gen_random_uuid(); inv uuid; tot numeric; nm text; cu boolean;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not public.sec_rate_hit('checkout:' || uid::text, 600, 10) then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  q := public._switch_calc(uid, p_plan, p_sites, p_gb, p_edits);
  if not (q->>'ok')::boolean then return q; end if;
  cu := (q->>'custom')::boolean;
  select * into old from public.subscription_orders where user_id = uid and status = 'pending' for update;
  if found then perform public._sub_cancel(old.id, uid); end if;
  tot := (q->>'total')::numeric;
  if tot > 0 then insert into public.invoices (user_id, amount, status, currency) values (uid, tot, 'pending', 'LYD') returning id into inv; end if;
  insert into public.subscription_orders (id, user_id, plan_id, months, list_price, discount, total, invoice_id, kind, from_plan, target_subscription,
                                          sites, storage_gb, edits, monthly_price)
  values (oid, uid, p_plan, least(60, (q->>'months_left')::int), tot, 0, tot, inv, 'switch', (q->>'from_plan')::uuid, (q->>'sub_id')::uuid,
          case when cu then p_sites end, case when cu then p_gb end, case when cu then p_edits end, (q->>'new_monthly')::numeric);
  select full_name into nm from public.profiles where id = uid;
  insert into public.notifications (user_id, type, title, body) select id, 'sub_switch_new', 'sub_switch_new', coalesce(nm, '') || ' · ' || tot from public.profiles where role in ('super_admin','admin') and status = 'active';
  insert into public.audit_logs (actor_id, action, entity, meta) values (uid, 'sub.switch_request', 'subscription_orders', jsonb_build_object('order', oid, 'to', p_plan, 'total', tot));
  return jsonb_build_object('ok', true, 'order_id', oid, 'total', tot, 'status', 'pending');
end $$;

create or replace function public.sub_order_confirm(p_order uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); o public.subscription_orders%rowtype; s public.subscriptions%rowtype; sid uuid; ends timestamptz;
begin
  if uid is null or not public.is_admin() then raise exception 'forbidden'; end if;
  select * into o from public.subscription_orders where id = p_order for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if o.status <> 'pending' then return jsonb_build_object('ok', false, 'error', 'not_pending'); end if;
  if o.kind = 'switch' then
    select * into s from public.subscriptions where id = o.target_subscription and status = 'active' and (ends_at is null or ends_at > now()) for update;
    if not found then return jsonb_build_object('ok', false, 'error', 'subscription_gone'); end if;
    update public.subscriptions set plan_id = o.plan_id, sites = o.sites, storage_gb = o.storage_gb, edits = o.edits, monthly_price = o.monthly_price where id = s.id;
    update public.subscription_orders set status = 'paid', paid_at = now(), confirmed_by = uid, subscription_id = s.id where id = o.id;
    if o.invoice_id is not null then update public.invoices set status = 'paid', subscription_id = s.id where id = o.invoice_id; end if;
    perform public._sub_notify(o.user_id, 'sub_switched', coalesce(to_char(s.ends_at, 'YYYY-MM-DD'), ''));
    insert into public.audit_logs (actor_id, action, entity, meta) values (uid, 'sub.switch_confirm', 'subscription_orders', jsonb_build_object('order', o.id, 'user', o.user_id, 'from', o.from_plan, 'to', o.plan_id, 'total', o.total));
    return jsonb_build_object('ok', true, 'ends_at', s.ends_at, 'kind', 'switch');
  end if;
  sid := public._sub_grant(o.user_id, o.plan_id, o.months, o.sites, o.storage_gb, o.edits, o.monthly_price);
  update public.subscription_orders set status = 'paid', paid_at = now(), confirmed_by = uid, subscription_id = sid where id = o.id;
  if o.invoice_id is not null then update public.invoices set status = 'paid', subscription_id = sid where id = o.invoice_id; end if;
  select ends_at into ends from public.subscriptions where id = sid;
  perform public._sub_notify(o.user_id, 'sub_activated', coalesce(to_char(ends, 'YYYY-MM-DD'), ''));
  insert into public.audit_logs (actor_id, action, entity, meta) values (uid, 'sub.order_confirm', 'subscription_orders', jsonb_build_object('order', o.id, 'user', o.user_id, 'total', o.total));
  return jsonb_build_object('ok', true, 'ends_at', ends, 'kind', 'new');
end $$;

drop function if exists public.sub_admin_grant(uuid, uuid, int);
create or replace function public.sub_admin_grant(p_user uuid, p_plan uuid, p_months int, p_sites int default null, p_gb int default null, p_edits int default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); sid uuid; ends timestamptz; cu boolean;
begin
  if uid is null or not public.is_super() then raise exception 'forbidden'; end if;
  if p_months is null or p_months < 1 or p_months > 60 then return jsonb_build_object('ok', false, 'error', 'bad_term'); end if;
  select is_custom into cu from public.plans where id = p_plan;
  if not exists (select 1 from public.profiles where id = p_user) or cu is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if cu and not public._custom_ok(p_sites, p_gb, p_edits) then return jsonb_build_object('ok', false, 'error', 'bad_custom'); end if;
  sid := public._sub_grant(p_user, p_plan, p_months, case when cu then p_sites end, case when cu then p_gb end, case when cu then p_edits end);
  select ends_at into ends from public.subscriptions where id = sid;
  perform public._sub_notify(p_user, 'sub_activated', coalesce(to_char(ends, 'YYYY-MM-DD'), ''));
  insert into public.audit_logs (actor_id, action, entity, meta) values (uid, 'sub.admin_grant', 'subscriptions', jsonb_build_object('user', p_user, 'plan', p_plan, 'months', p_months, 'sites', p_sites, 'gb', p_gb, 'edits', p_edits));
  return jsonb_build_object('ok', true, 'ends_at', ends);
end $$;

revoke all on function public.sub_quote(uuid, int, text, int, int, int), public.sub_checkout(uuid, int, text, int, int, int), public.sub_redeem(text),
  public.sub_switch_quote(uuid, int, int, int), public.sub_switch(uuid, int, int, int), public.sub_order_confirm(uuid),
  public.sub_admin_grant(uuid, uuid, int, int, int, int) from public, anon;
grant execute on function public.sub_quote(uuid, int, text, int, int, int), public.sub_checkout(uuid, int, text, int, int, int), public.sub_redeem(text),
  public.sub_switch_quote(uuid, int, int, int), public.sub_switch(uuid, int, int, int), public.sub_order_confirm(uuid),
  public.sub_admin_grant(uuid, uuid, int, int, int, int) to authenticated;
