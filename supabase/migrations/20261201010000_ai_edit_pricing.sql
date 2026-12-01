-- Phase A: an AI edit is a PROPOSAL with a price computed by the server from what actually changed.
-- The customer previews it, accepts (or cancels); paid edits wait for an approved payment; then it is applied.
-- Additive only: existing rows keep their values (kind defaults to 'manual'), nothing is dropped or reset.

-- 1) modification_requests: proposal, scope, breakdown, who decides
alter table public.modification_requests
  add column if not exists kind text not null default 'manual',
  add column if not exists proposal jsonb,
  add column if not exists scope jsonb,
  add column if not exists price_breakdown jsonb,
  add column if not exists needs_admin boolean not null default false,
  add column if not exists ai_model text,
  add column if not exists applied_version integer,
  add column if not exists decided_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();
do $$ begin
  alter table public.modification_requests add constraint modification_requests_kind_check check (kind in ('manual','ai'));
exception when duplicate_object then null; end $$;
-- status: a superset of the old list
alter table public.modification_requests drop constraint if exists modification_requests_status_check;
alter table public.modification_requests add constraint modification_requests_status_check
  check (status in ('submitted','analyzing','quoted','approved','rejected','in_progress','done','proposed','paid','cancelled'));
create index if not exists modreq_site_kind_idx on public.modification_requests(website_id, kind, created_at desc);

-- customers may still file a manual request, but never forge an AI proposal or a price
drop policy if exists mr_ins on public.modification_requests;
create policy mr_ins on public.modification_requests for insert to authenticated with check (
  user_id = (select auth.uid()) and public.owns_website(website_id) and status = 'submitted' and final_price is null
  and kind = 'manual' and proposal is null and scope is null and price_breakdown is null and needs_admin = false
  and estimated_price is null and ai_model is null and applied_version is null);

-- pricing fields (old and new) can only be changed by staff or the server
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
    then
      raise exception 'not allowed to change pricing fields';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- 2) unit prices per kind of change, set by the Super Admin only (history kept)
create table if not exists public.edit_price_rules (
  kind text primary key check (kind in ('text','contact','design','css','redesign','item_add','item_change','item_remove','banner','section')),
  unit numeric(10,2) not null check (unit >= 0 and unit <= 100000),
  cap integer check (cap is null or (cap >= 0 and cap <= 1000)),
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.edit_price_rules enable row level security;
do $$ begin
  create policy epr_sel on public.edit_price_rules for select to authenticated using (true);
exception when duplicate_object then null; end $$;
create table if not exists public.edit_price_history (
  id bigint generated always as identity primary key,
  kind text not null, unit numeric(10,2) not null, cap integer,
  changed_by uuid, changed_at timestamptz not null default now()
);
alter table public.edit_price_history enable row level security;
do $$ begin
  create policy eph_sel on public.edit_price_history for select to authenticated using (public.is_super());
exception when duplicate_object then null; end $$;
-- same defaults as editprice.ts DEFAULT_RULES (placeholders: the Super Admin sets the real prices)
insert into public.edit_price_rules(kind, unit, cap) values
  ('text',10,5),('contact',5,4),('design',30,1),('css',20,1),('redesign',80,1),
  ('item_add',5,20),('item_change',3,20),('item_remove',2,20),('banner',15,6),('section',25,4)
on conflict (kind) do nothing;
insert into public.platform_settings(key, value) values ('edit.min_lyd','10'),('edit.auto_max_lyd','100'),('edit.require_payment','true')
on conflict (key) do nothing;

create or replace function public.admin_set_edit_price(p_kind text, p_unit numeric, p_cap integer default null) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_super() then raise exception 'forbidden'; end if;
  if p_unit is null or p_unit < 0 or p_unit > 100000 or (p_cap is not null and (p_cap < 0 or p_cap > 1000)) then raise exception 'bad_value'; end if;
  update public.edit_price_rules set unit = p_unit, cap = p_cap, updated_by = auth.uid(), updated_at = now() where kind = p_kind;
  if not found then raise exception 'unknown_kind'; end if;
  insert into public.edit_price_history(kind, unit, cap, changed_by) values (p_kind, p_unit, p_cap, auth.uid());
  insert into public.audit_logs(actor_id, action, entity, meta) values (auth.uid(), 'edit_price.set', 'edit_price_rules', jsonb_build_object('kind', p_kind, 'unit', p_unit, 'cap', p_cap));
end $$;
revoke all on function public.admin_set_edit_price(text, numeric, integer) from public, anon;
grant execute on function public.admin_set_edit_price(text, numeric, integer) to authenticated;

-- 3) payments for an edit are linked to it and never count toward the site's own project payment
alter table public.site_payments add column if not exists modification_id uuid references public.modification_requests(id) on delete restrict;
create index if not exists site_payments_mod_idx on public.site_payments(modification_id) where modification_id is not null;

create or replace function public.sp_guard() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if tg_op = 'DELETE' then raise exception 'payments_are_permanent'; end if;
  if old.status <> 'pending' then raise exception 'payment_already_reviewed'; end if;
  if new.status = 'approved' and (new.approved_amount is null or new.approved_amount > new.amount_received) then raise exception 'approved_exceeds_received'; end if;
  if new.amount_received is distinct from old.amount_received or new.website_id is distinct from old.website_id
     or new.customer_id is distinct from old.customer_id or new.modification_id is distinct from old.modification_id then raise exception 'payment_fields_locked'; end if;
  return new;
end $$;

create or replace function public.site_payment_cleared(p_site uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select case when coalesce((select value from public.platform_settings where key = 'publish.require_payment'), 'false') <> 'true' then true
    else coalesce((select sum(approved_amount) from public.site_payments where website_id = p_site and status = 'approved' and modification_id is null), 0)
         >= greatest(coalesce((select ibtkar_fee + ai_fee from public.project_quotes where website_id = p_site and status = 'approved' order by approved_at desc nulls last limit 1), 0), 0.01)
  end;
$$;

create or replace function public.admin_record_edit_payment(p_mod uuid, p_received numeric, p_method text default null, p_ref text default null, p_note text default null) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare m public.modification_requests; v uuid;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_received is null or p_received < 0 or p_received > 10000000 then raise exception 'bad_amount'; end if;
  select * into m from public.modification_requests where id = p_mod;
  if not found or m.kind <> 'ai' then raise exception 'not_found'; end if;
  if m.status <> 'approved' or coalesce(m.final_price, 0) <= 0 then raise exception 'not_awaiting_payment'; end if;
  insert into public.site_payments(website_id, customer_id, amount_received, method, reference, note, created_by, modification_id)
  values (m.website_id, m.user_id, p_received, left(p_method, 60), left(p_ref, 120), left(p_note, 500), auth.uid(), m.id) returning id into v;
  insert into public.audit_logs(actor_id, action, entity, meta) values (auth.uid(), 'payment.recorded', 'site_payments', jsonb_build_object('id', v, 'modification', m.id, 'received', p_received));
  return v;
end $$;
revoke all on function public.admin_record_edit_payment(uuid, numeric, text, text, text) from public, anon;
grant execute on function public.admin_record_edit_payment(uuid, numeric, text, text, text) to authenticated;

-- an approved payment that covers the edit's price moves it to "paid" (then the customer can apply it)
create or replace function public.sp_edit_paid() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare m public.modification_requests; v_paid numeric;
begin
  if new.modification_id is null or new.status <> 'approved' or old.status = 'approved' then return new; end if;
  select * into m from public.modification_requests where id = new.modification_id for update;
  if not found or m.status <> 'approved' then return new; end if;
  select coalesce(sum(approved_amount), 0) into v_paid from public.site_payments where modification_id = m.id and status = 'approved';
  if v_paid >= coalesce(m.final_price, 0) then
    update public.modification_requests set status = 'paid' where id = m.id;
    insert into public.notifications(user_id, type, title, body) values (m.user_id, 'edit_paid', 'edit_paid', m.website_id::text);
  end if;
  return new;
end $$;
drop trigger if exists trg_sp_edit_paid on public.site_payments;
create trigger trg_sp_edit_paid after update of status on public.site_payments for each row execute function public.sp_edit_paid();
revoke all on function public.sp_edit_paid() from public, anon, authenticated;

-- 4) the customer's decisions (only the person who asked may accept: staff never consent on the customer's behalf)
create or replace function public.edit_applicable(p_id uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select m.kind = 'ai' and (m.status = 'paid' or (m.status = 'approved' and (coalesce(m.final_price, 0) = 0
           or coalesce((select value from public.platform_settings where key = 'edit.require_payment'), 'true') <> 'true')))
         from public.modification_requests m where m.id = p_id), false);
$$;
revoke all on function public.edit_applicable(uuid) from public, anon;
grant execute on function public.edit_applicable(uuid) to authenticated, service_role;

create or replace function public.edit_accept(p_id uuid) returns text
language plpgsql security definer set search_path to 'public' as $$
declare m public.modification_requests;
begin
  select * into m from public.modification_requests where id = p_id for update;
  if not found or m.kind <> 'ai' then raise exception 'not_found'; end if;
  if m.user_id is distinct from auth.uid() then raise exception 'forbidden'; end if;
  if m.status not in ('proposed','quoted') then raise exception 'not_open'; end if;
  if m.final_price is null then raise exception 'price_pending'; end if;
  if m.status = 'proposed' and m.created_at < now() - interval '7 days' then raise exception 'proposal_expired'; end if;
  update public.modification_requests set status = 'approved', decided_at = now() where id = p_id;
  insert into public.audit_logs(actor_id, action, entity, meta) values (auth.uid(), 'edit.accept', 'modification_requests', jsonb_build_object('id', p_id, 'price', m.final_price));
  if public.edit_applicable(p_id) then return 'ready'; end if;
  insert into public.notifications(user_id, type, title, body)
  select id, 'edit_awaiting_payment', 'edit_awaiting_payment', m.website_id::text from public.profiles where role in ('super_admin','admin') and status = 'active';
  return 'awaiting_payment';
end $$;
revoke all on function public.edit_accept(uuid) from public, anon;
grant execute on function public.edit_accept(uuid) to authenticated;

create or replace function public.edit_cancel(p_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare m public.modification_requests;
begin
  select * into m from public.modification_requests where id = p_id for update;
  if not found or m.kind <> 'ai' then raise exception 'not_found'; end if;
  if m.user_id is distinct from auth.uid() then raise exception 'forbidden'; end if;
  if m.status not in ('proposed','analyzing','quoted','approved') then raise exception 'not_open'; end if;
  if exists (select 1 from public.site_payments where modification_id = p_id and status in ('pending','approved')) then raise exception 'payment_in_progress'; end if;
  update public.modification_requests set status = 'cancelled', decided_at = now() where id = p_id;
  insert into public.audit_logs(actor_id, action, entity, meta) values (auth.uid(), 'edit.cancel', 'modification_requests', jsonb_build_object('id', p_id));
end $$;
revoke all on function public.edit_cancel(uuid) from public, anon;
grant execute on function public.edit_cancel(uuid) to authenticated;

-- 5) the Super Admin confirms (or changes) the price of a large edit, or rejects it
create or replace function public.edit_admin_price(p_id uuid, p_price numeric, p_note text default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare m public.modification_requests;
begin
  if not public.is_super() then raise exception 'forbidden'; end if;
  if p_price is null or p_price < 0 or p_price > 1000000 then raise exception 'bad_value'; end if;
  select * into m from public.modification_requests where id = p_id for update;
  if not found or m.kind <> 'ai' then raise exception 'not_found'; end if;
  if m.status not in ('analyzing','proposed','quoted') then raise exception 'not_open'; end if;
  update public.modification_requests set final_price = p_price, status = 'quoted', ai_reason = coalesce(nullif(left(p_note, 300), ''), ai_reason) where id = p_id;
  insert into public.notifications(user_id, type, title, body) values (m.user_id, 'edit_quoted', 'edit_quoted', m.website_id::text);
  insert into public.audit_logs(actor_id, action, entity, meta) values (auth.uid(), 'edit.price', 'modification_requests', jsonb_build_object('id', p_id, 'price', p_price, 'server_price', m.estimated_price));
end $$;
revoke all on function public.edit_admin_price(uuid, numeric, text) from public, anon;
grant execute on function public.edit_admin_price(uuid, numeric, text) to authenticated;

create or replace function public.edit_admin_reject(p_id uuid, p_note text default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare m public.modification_requests;
begin
  if not public.is_super() then raise exception 'forbidden'; end if;
  select * into m from public.modification_requests where id = p_id for update;
  if not found or m.kind <> 'ai' then raise exception 'not_found'; end if;
  if m.status not in ('analyzing','proposed','quoted','approved') then raise exception 'not_open'; end if;
  if exists (select 1 from public.site_payments where modification_id = p_id and status = 'approved') then raise exception 'already_paid'; end if;
  update public.modification_requests set status = 'rejected', decided_at = now(), ai_reason = coalesce(nullif(left(p_note, 300), ''), ai_reason) where id = p_id;
  insert into public.notifications(user_id, type, title, body) values (m.user_id, 'edit_rejected', 'edit_rejected', m.website_id::text);
  insert into public.audit_logs(actor_id, action, entity, meta) values (auth.uid(), 'edit.reject', 'modification_requests', jsonb_build_object('id', p_id));
end $$;
revoke all on function public.edit_admin_reject(uuid, text) from public, anon;
grant execute on function public.edit_admin_reject(uuid, text) to authenticated;

-- 6) after the browser re-rendered and saved the new version: mark the edit applied (requester or staff)
create or replace function public.edit_mark_applied(p_id uuid, p_version integer) returns void
language plpgsql security definer set search_path to 'public' as $$
declare m public.modification_requests;
begin
  select * into m from public.modification_requests where id = p_id for update;
  if not found or m.kind <> 'ai' then raise exception 'not_found'; end if;
  if m.user_id is distinct from auth.uid() and not public.is_admin() then raise exception 'forbidden'; end if;
  if not public.edit_applicable(p_id) then raise exception 'not_applicable'; end if;
  if not exists (select 1 from public.website_versions where website_id = m.website_id and version = p_version) then raise exception 'bad_version'; end if;
  update public.modification_requests set status = 'done', applied_version = p_version where id = p_id;
  insert into public.audit_logs(actor_id, action, entity, meta) values (auth.uid(), 'edit.applied', 'modification_requests', jsonb_build_object('id', p_id, 'version', p_version, 'price', m.final_price));
end $$;
revoke all on function public.edit_mark_applied(uuid, integer) from public, anon;
grant execute on function public.edit_mark_applied(uuid, integer) to authenticated;
