-- Paid add-on services a customer can ask the platform to arrange: a domain name or a business mailbox.
--
-- Nothing is arranged before it is paid. The flow follows the same manual-transfer pattern as plan orders
-- (subscription_orders) and app add-ons (app_addons):
--
--   awaiting_payment --(customer uploads the transfer receipt)--> receipt_sent
--   receipt_sent     --(staff confirm the money arrived)-------> in_progress --(staff finish)--> done
--   receipt_sent     --(staff: receipt unclear)----------------> awaiting_payment (with a note)
--   awaiting_payment / receipt_sent --(customer cancels)-------> cancelled
--   awaiting_payment / receipt_sent / in_progress --(staff)----> rejected
--
-- The customer pays exactly the price stored on the request. The price is copied from platform_settings
-- (public.price_domain / public.price_email) by a trigger when the request is created and can not be sent or changed
-- from the client. There is no UPDATE policy: every change after creation goes through the security-definer
-- functions below, and a CHECK keeps in_progress / done impossible without a recorded payment.
-- The receipt image is uploaded to the existing private bucket payment-receipts (folder = the customer's uid).

create table if not exists public.service_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('domain', 'email')),
  website_id uuid references public.websites(id) on delete set null,
  wanted text not null check (char_length(wanted) between 3 and 120),   -- the domain (shop.ly) or the mailbox (info@shop.ly)
  notes text check (notes is null or char_length(notes) <= 500),
  price numeric(10, 2) not null default 0,                               -- filled by the trigger below, never by the client
  currency text not null default 'LYD',
  status text not null default 'awaiting_payment'
    check (status in ('awaiting_payment', 'receipt_sent', 'in_progress', 'done', 'rejected', 'cancelled')),
  receipt_path text,
  receipt_at timestamptz,
  pay_ref text,
  paid_at timestamptz,
  confirmed_by uuid references auth.users(id) on delete set null,
  admin_note text check (admin_note is null or char_length(admin_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_requests_paid_first check (status not in ('in_progress', 'done') or paid_at is not null)
);
create index if not exists service_requests_user_idx on public.service_requests (user_id, created_at desc);
create index if not exists service_requests_status_idx on public.service_requests (status, created_at desc);

alter table public.service_requests enable row level security;
do $$ begin
  create policy sr_sel on public.service_requests for select to authenticated
    using (user_id = (select auth.uid()) or public.is_admin());
exception when duplicate_object then null; end $$;
do $$ begin
  create policy sr_ins on public.service_requests for insert to authenticated
    with check (user_id = (select auth.uid()) and status = 'awaiting_payment');
exception when duplicate_object then null; end $$;
-- deliberately no UPDATE / DELETE policy: see service_request_receipt / _cancel / _review

create or replace function public.service_request_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare p numeric;
begin
  new.user_id := auth.uid();
  new.status := 'awaiting_payment';
  new.receipt_path := null; new.receipt_at := null; new.pay_ref := null;
  new.paid_at := null; new.confirmed_by := null; new.admin_note := null;
  select nullif(value, '')::numeric into p from public.platform_settings where key = 'public.price_' || new.kind;
  if p is null or p <= 0 then p := case new.kind when 'domain' then 40 else 10 end; end if;
  new.price := p;
  if new.website_id is not null and not exists (select 1 from public.websites w where w.id = new.website_id and w.owner_id = new.user_id) then
    new.website_id := null;
  end if;
  if (select count(*) from public.service_requests r where r.user_id = new.user_id and r.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'rate_limited';
  end if;
  return new;
end $$;
create or replace trigger service_request_ins before insert on public.service_requests
  for each row execute function public.service_request_before_insert();

create or replace function public.service_request_touch() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
create or replace trigger service_request_upd before update on public.service_requests
  for each row execute function public.service_request_touch();

-- the customer attaches the transfer receipt (the file is already in payment-receipts/<uid>/...)
create or replace function public.service_request_receipt(p_id uuid, p_path text, p_ref text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r public.service_requests%rowtype; nm text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not public.sec_rate_hit('srr:' || uid::text, 3600, 15) then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  if p_path is null or length(p_path) > 200 or p_path !~ ('^' || uid::text || '/[A-Za-z0-9._-]+$') then
    return jsonb_build_object('ok', false, 'error', 'bad_path');
  end if;
  select * into r from public.service_requests
    where id = p_id and user_id = uid and status in ('awaiting_payment', 'receipt_sent') for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  update public.service_requests
    set receipt_path = p_path, receipt_at = now(), status = 'receipt_sent', admin_note = null,
        pay_ref = nullif(left(trim(coalesce(p_ref, '')), 120), '')
    where id = r.id;
  select full_name into nm from public.profiles where id = uid;
  insert into public.notifications (user_id, type, title, body)
    select id, 'service_receipt_new', 'service_receipt_new', coalesce(nm, '') || ' · ' || r.wanted || ' · ' || r.price
    from public.profiles where role in ('super_admin', 'admin') and status = 'active';
  insert into public.audit_logs (actor_id, action, entity, meta)
    values (uid, 'service.receipt', 'service_requests', jsonb_build_object('request', r.id, 'price', r.price));
  return jsonb_build_object('ok', true);
end $$;

-- the customer withdraws a request that is not paid yet
create or replace function public.service_request_cancel(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r public.service_requests%rowtype;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select * into r from public.service_requests
    where id = p_id and user_id = uid and status in ('awaiting_payment', 'receipt_sent') for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  update public.service_requests set status = 'cancelled' where id = r.id;
  insert into public.audit_logs (actor_id, action, entity, meta)
    values (uid, 'service.cancel', 'service_requests', jsonb_build_object('request', r.id));
  return jsonb_build_object('ok', true);
end $$;

-- staff: confirm | bad_receipt | done | reject | note
create or replace function public.service_request_review(p_id uuid, p_action text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r public.service_requests%rowtype; n text := nullif(left(trim(coalesce(p_note, '')), 500), '');
begin
  if uid is null or not public.is_admin() then raise exception 'forbidden'; end if;
  select * into r from public.service_requests where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;

  if p_action = 'confirm' then
    if r.status <> 'receipt_sent' or r.receipt_path is null then return jsonb_build_object('ok', false, 'error', 'no_receipt'); end if;
    update public.service_requests set status = 'in_progress', paid_at = now(), confirmed_by = uid, admin_note = n where id = r.id;
    insert into public.notifications (user_id, type, title, body) values (r.user_id, 'service_paid', 'service_paid', r.wanted);
  elsif p_action = 'bad_receipt' then
    if r.status <> 'receipt_sent' then return jsonb_build_object('ok', false, 'error', 'bad_state'); end if;
    update public.service_requests set status = 'awaiting_payment', receipt_path = null, receipt_at = null, admin_note = n where id = r.id;
    insert into public.notifications (user_id, type, title, body) values (r.user_id, 'service_receipt_bad', 'service_receipt_bad', r.wanted);
  elsif p_action = 'done' then
    if r.status <> 'in_progress' then return jsonb_build_object('ok', false, 'error', 'bad_state'); end if;
    update public.service_requests set status = 'done', admin_note = coalesce(n, r.admin_note) where id = r.id;
    insert into public.notifications (user_id, type, title, body) values (r.user_id, 'service_done', 'service_done', r.wanted);
  elsif p_action = 'reject' then
    if r.status not in ('awaiting_payment', 'receipt_sent', 'in_progress') then return jsonb_build_object('ok', false, 'error', 'bad_state'); end if;
    update public.service_requests set status = 'rejected', admin_note = n where id = r.id;
    insert into public.notifications (user_id, type, title, body) values (r.user_id, 'service_rejected', 'service_rejected', r.wanted);
  elsif p_action = 'note' then
    update public.service_requests set admin_note = n where id = r.id;
  else
    return jsonb_build_object('ok', false, 'error', 'bad_action');
  end if;

  insert into public.audit_logs (actor_id, action, entity, meta)
    values (uid, 'service.' || p_action, 'service_requests', jsonb_build_object('request', r.id, 'user', r.user_id, 'price', r.price));
  return jsonb_build_object('ok', true);
end $$;

-- the BEFORE INSERT trigger function is never called directly: close it (the table's trigger does not need EXECUTE to fire)
revoke all on function public.service_request_before_insert() from public, anon, authenticated;
revoke all on function public.service_request_receipt(uuid, text, text) from public, anon;
revoke all on function public.service_request_cancel(uuid) from public, anon;
revoke all on function public.service_request_review(uuid, text, text) from public, anon;
grant execute on function public.service_request_receipt(uuid, text, text) to authenticated;
grant execute on function public.service_request_cancel(uuid) to authenticated;
grant execute on function public.service_request_review(uuid, text, text) to authenticated;

insert into public.platform_settings (key, value) values
  ('public.price_domain', '40'),
  ('public.price_email', '10'),
  ('public.svc_khatm', 'soon')
on conflict (key) do nothing;
