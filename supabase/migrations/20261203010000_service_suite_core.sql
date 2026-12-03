-- ============================================================================
-- Service-site suite (part 1: tables, guards, storage).
-- Makes the items STATUS.md listed as "not supported" real: per-site customer accounts, quote attachments, staff and
-- table resources with their own capacity, coupons, invoices with a payment ledger, quote -> order, restaurant table
-- reservations. Everything is additive; existing tables only gain nullable columns.
--
-- Access rules (same pattern as bookings/orders):
--   * visitors never touch these tables - the public "bookings"/"orders" edge functions call the service-only functions of
--     part 2 after validating against the PUBLISHED page;
--   * the site owner can READ their own rows (RLS: owns_website) and manage the things that are theirs to configure
--     (resources, coupons) - money records (invoices, payments) and customer accounts are written only by checked functions;
--   * password hashes and session tokens are never readable by any client role.
-- ============================================================================

-- 0) helper --------------------------------------------------------------------------------------------------------------
create or replace function public.phone_key(p text) returns text language sql immutable set search_path = '' as $$
  select right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 8)
$$;
revoke all on function public.phone_key(text) from public, anon, authenticated;
grant execute on function public.phone_key(text) to service_role;

-- 1) per-site switches and payment instructions ------------------------------------------------------------------------------
create table if not exists public.site_features (
  website_id uuid primary key references public.websites(id) on delete cascade,
  accounts boolean not null default false,
  quote_files boolean not null default false,
  pay_link text check (pay_link is null or (pay_link ~ '^https://[^[:space:]<>"'']+$' and length(pay_link) between 12 and 308)),
  pay_note text check (pay_note is null or length(pay_note) <= 500),
  tax_pct numeric(5,2) not null default 0 check (tax_pct between 0 and 100),
  inv_prefix text not null default 'INV' check (inv_prefix ~ '^[A-Z0-9]{1,6}$'),
  updated_at timestamptz not null default now()
);
alter table public.site_features enable row level security;
revoke all on table public.site_features from anon, authenticated;
grant select on table public.site_features to authenticated;
do $$ begin
  create policy sf_sel on public.site_features for select to authenticated using (public.owns_website(website_id));
exception when duplicate_object then null; end $$;

-- 2) customer accounts of ONE site (phone + password, bcrypt) ------------------------------------------------------------------
create table if not exists public.site_customers (
  id uuid primary key default gen_random_uuid(),
  website_id uuid not null references public.websites(id) on delete cascade,
  name text not null check (length(name) between 2 and 80),
  phone text not null check (length(phone) between 5 and 30),
  phone_key text not null check (length(phone_key) between 6 and 8),
  pw_hash text not null,
  failed integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  last_login timestamptz,
  unique (website_id, phone_key)
);
create table if not exists public.site_customer_sessions (
  token_hash text primary key,
  customer_id uuid not null references public.site_customers(id) on delete cascade,
  website_id uuid not null references public.websites(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists site_customer_sessions_cust_idx on public.site_customer_sessions(customer_id);
create index if not exists site_customer_sessions_exp_idx on public.site_customer_sessions(expires_at);
alter table public.site_customers enable row level security;
alter table public.site_customer_sessions enable row level security;
revoke all on table public.site_customers from anon, authenticated;
revoke all on table public.site_customer_sessions from anon, authenticated;
-- the owner sees who registered, never the hash / lock counters
grant select (id, website_id, name, phone, created_at, last_login) on table public.site_customers to authenticated;
do $$ begin
  create policy scu_sel on public.site_customers for select to authenticated using (public.owns_website(website_id));
exception when duplicate_object then null; end $$;

-- 3) resources: staff members and restaurant tables, each with its own capacity ----------------------------------------------
create table if not exists public.site_resources (
  id uuid primary key default gen_random_uuid(),
  website_id uuid not null references public.websites(id) on delete cascade,
  kind text not null check (kind in ('staff', 'table')),
  name text not null check (length(btrim(name)) between 1 and 60),
  seats integer check (seats is null or seats between 1 and 50),
  services text[] not null default '{}' check (cardinality(services) <= 100),
  days smallint[] not null default '{0,1,2,3,4,5,6}' check (days <@ array[0,1,2,3,4,5,6]::smallint[] and cardinality(days) >= 1),
  from_min integer check (from_min is null or from_min between 0 and 1439),
  to_min integer check (to_min is null or to_min between 1 and 1440),
  max_per_day integer check (max_per_day is null or max_per_day between 1 and 200),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((kind = 'table' and seats is not null) or (kind = 'staff' and seats is null)),
  check (from_min is null or to_min is null or to_min > from_min)
);
create unique index if not exists site_resources_name_idx on public.site_resources(website_id, kind, lower(btrim(name)));
alter table public.site_resources enable row level security;
revoke all on table public.site_resources from anon, authenticated;
grant select, insert, update, delete on table public.site_resources to authenticated;
do $$ begin
  create policy sr_sel on public.site_resources for select to authenticated using (public.owns_website(website_id));
exception when duplicate_object then null; end $$;
do $$ begin
  create policy sr_ins on public.site_resources for insert to authenticated with check (public.owns_website(website_id));
exception when duplicate_object then null; end $$;
do $$ begin
  create policy sr_upd on public.site_resources for update to authenticated using (public.owns_website(website_id)) with check (public.owns_website(website_id));
exception when duplicate_object then null; end $$;
do $$ begin
  create policy sr_del on public.site_resources for delete to authenticated using (public.owns_website(website_id));
exception when duplicate_object then null; end $$;
create or replace function public.sr_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  new.name := btrim(new.name);
  new.services := (select coalesce(array_agg(distinct lower(btrim(s))) filter (where btrim(s) <> ''), '{}') from unnest(new.services) s);
  if tg_op = 'INSERT' and (select count(*) from public.site_resources r where r.website_id = new.website_id) >= 60 then raise exception 'too_many_resources'; end if;
  if tg_op = 'UPDATE' and (new.website_id, new.kind) is distinct from (old.website_id, old.kind) then raise exception 'resource_fields_locked'; end if;
  return new;
end $$;
drop trigger if exists trg_sr_guard on public.site_resources;
create trigger trg_sr_guard before insert or update on public.site_resources for each row execute function public.sr_guard();
revoke all on function public.sr_guard() from public, anon, authenticated;

-- 4) coupons -----------------------------------------------------------------------------------------------------------------
create table if not exists public.site_coupons (
  id uuid primary key default gen_random_uuid(),
  website_id uuid not null references public.websites(id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9_-]{3,20}$'),
  kind text not null check (kind in ('pct', 'fixed')),
  value numeric(10,2) not null check (value > 0),
  min_total numeric(12,2) not null default 0 check (min_total >= 0),
  max_uses integer check (max_uses is null or max_uses between 1 and 1000000),
  used integer not null default 0 check (used >= 0),
  per_phone boolean not null default true,
  scope text not null default 'all' check (scope in ('all', 'orders', 'bookings')),
  valid_from date,
  valid_to date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (website_id, code),
  check (kind <> 'pct' or value <= 100),
  check (valid_from is null or valid_to is null or valid_to >= valid_from)
);
create table if not exists public.site_coupon_uses (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.site_coupons(id) on delete cascade,
  website_id uuid not null references public.websites(id) on delete cascade,
  phone_key text,
  kind text not null check (kind in ('order', 'booking')),
  ref_id uuid,
  amount numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists site_coupon_uses_idx on public.site_coupon_uses(coupon_id, phone_key);
alter table public.site_coupons enable row level security;
alter table public.site_coupon_uses enable row level security;
revoke all on table public.site_coupons from anon, authenticated;
revoke all on table public.site_coupon_uses from anon, authenticated;
grant select, insert, update, delete on table public.site_coupons to authenticated;
grant select on table public.site_coupon_uses to authenticated;
do $$ begin
  create policy sc_sel on public.site_coupons for select to authenticated using (public.owns_website(website_id));
exception when duplicate_object then null; end $$;
do $$ begin
  create policy sc_ins on public.site_coupons for insert to authenticated with check (public.owns_website(website_id));
exception when duplicate_object then null; end $$;
do $$ begin
  create policy sc_upd on public.site_coupons for update to authenticated using (public.owns_website(website_id)) with check (public.owns_website(website_id));
exception when duplicate_object then null; end $$;
do $$ begin
  create policy sc_del on public.site_coupons for delete to authenticated using (public.owns_website(website_id));
exception when duplicate_object then null; end $$;
do $$ begin
  create policy scuse_sel on public.site_coupon_uses for select to authenticated using (public.owns_website(website_id));
exception when duplicate_object then null; end $$;
create or replace function public.sc_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  new.code := upper(btrim(new.code));
  if coalesce(auth.role(), '') <> 'service_role' and coalesce(current_setting('ibk.system_write', true), '') <> '1' then
    if tg_op = 'INSERT' then new.used := 0;
    elsif new.used is distinct from old.used or new.website_id is distinct from old.website_id then raise exception 'coupon_fields_locked'; end if;
    if tg_op = 'INSERT' and (select count(*) from public.site_coupons c where c.website_id = new.website_id) >= 200 then raise exception 'too_many_coupons'; end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_sc_guard on public.site_coupons;
create trigger trg_sc_guard before insert or update on public.site_coupons for each row execute function public.sc_guard();
revoke all on function public.sc_guard() from public, anon, authenticated;

-- 5) new columns on the existing request tables ------------------------------------------------------------------------------
alter table public.site_bookings
  add column if not exists resource_id uuid references public.site_resources(id) on delete set null,
  add column if not exists party integer check (party is null or party between 1 and 50),
  add column if not exists coupon text,
  add column if not exists discount numeric(12,2) not null default 0 check (discount >= 0),
  add column if not exists customer_id uuid references public.site_customers(id) on delete set null;
create index if not exists site_bookings_res_idx on public.site_bookings(resource_id, slot_date) where resource_id is not null;

alter table public.site_orders
  add column if not exists subtotal numeric(12,2),
  add column if not exists discount numeric(12,2) not null default 0 check (discount >= 0),
  add column if not exists coupon text,
  add column if not exists customer_id uuid references public.site_customers(id) on delete set null,
  add column if not exists source text not null default 'site' check (source in ('site', 'quote'));

alter table public.site_quotes
  add column if not exists customer_id uuid references public.site_customers(id) on delete set null,
  add column if not exists converted_order_id uuid references public.site_orders(id) on delete set null;

-- the owner still only moves statuses: the new customer-supplied / server-computed columns are locked too
create or replace function public.sb_guard() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if coalesce(auth.role(), '') <> 'service_role'
     and (new.website_id, new.booking_no, new.service, new.options, new.slot_date, new.start_min, new.dur_min, new.customer_name, new.customer_phone, new.address, new.note, new.price, new.currency, new.created_at, new.resource_id, new.party, new.coupon, new.discount, new.customer_id)
     is distinct from (old.website_id, old.booking_no, old.service, old.options, old.slot_date, old.start_min, old.dur_min, old.customer_name, old.customer_phone, old.address, old.note, old.price, old.currency, old.created_at, old.resource_id, old.party, old.coupon, old.discount, old.customer_id) then
    raise exception 'booking_fields_locked';
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.so_guard() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if coalesce(auth.role(), '') <> 'service_role'
     and (new.website_id, new.order_no, new.items, new.total, new.customer_name, new.customer_phone, new.note, new.ref, new.created_at, new.subtotal, new.discount, new.coupon, new.customer_id, new.source)
     is distinct from (old.website_id, old.order_no, old.items, old.total, old.customer_name, old.customer_phone, old.note, old.ref, old.created_at, old.subtotal, old.discount, old.coupon, old.customer_id, old.source) then
    raise exception 'order_fields_locked';
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.sq_guard() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' and coalesce(current_setting('ibk.system_write', true), '') <> '1' then
    if (new.website_id, new.quote_no, new.service, new.details, new.customer_name, new.customer_phone, new.address, new.session, new.created_at, new.customer_id, new.converted_order_id)
       is distinct from (old.website_id, old.quote_no, old.service, old.details, old.customer_name, old.customer_phone, old.address, old.session, old.created_at, old.customer_id, old.converted_order_id) then
      raise exception 'quote_fields_locked';
    end if;
    -- only the customer accepts an answered quote; "converted" only through quote_to_order()
    if new.status = 'accepted' and old.status <> 'accepted' then raise exception 'only_customer_accepts'; end if;
    if new.status = 'converted' and old.status <> 'converted' then raise exception 'convert_with_quote_to_order'; end if;
    -- sending a price without a status change counts as answering
    if new.status = 'new' and new.price is not null then new.status := 'quoted'; end if;
    if new.status = 'quoted' and new.price is null and coalesce(btrim(new.reply), '') = '' then raise exception 'quote_needs_answer'; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- 6) invoices and the payment ledger (written only by the checked functions of part 2) ------------------------------------------
create table if not exists public.site_invoices (
  id uuid primary key default gen_random_uuid(),
  website_id uuid not null references public.websites(id) on delete cascade,
  invoice_no integer not null,
  source text not null check (source in ('booking', 'order', 'quote', 'manual')),
  source_id uuid,
  customer_id uuid references public.site_customers(id) on delete set null,
  customer_name text not null check (length(customer_name) between 1 and 80),
  customer_phone text check (customer_phone is null or length(customer_phone) <= 30),
  lines jsonb not null default '[]'::jsonb check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) <= 50),
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  tax_pct numeric(5,2) not null default 0,
  tax numeric(12,2) not null default 0,
  total numeric(12,2) not null check (total >= 0),
  paid numeric(12,2) not null default 0 check (paid >= 0),
  currency text,
  status text not null default 'issued' check (status in ('issued', 'partial', 'paid', 'void')),
  due_date date,
  note text check (note is null or length(note) <= 500),
  void_reason text check (void_reason is null or length(void_reason) <= 300),
  prefix text not null default 'INV',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz,
  unique (website_id, invoice_no),
  check (paid <= total)
);
create unique index if not exists site_invoices_source_idx on public.site_invoices(website_id, source, source_id) where source_id is not null and status <> 'void';
create index if not exists site_invoices_site_idx on public.site_invoices(website_id, created_at desc);
create table if not exists public.site_invoice_payments (
  id uuid primary key default gen_random_uuid(),
  website_id uuid not null references public.websites(id) on delete cascade,
  invoice_id uuid not null references public.site_invoices(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  method text not null check (method in ('cash', 'bank', 'card', 'link', 'other')),
  reference text check (reference is null or length(reference) <= 80),
  note text check (note is null or length(note) <= 300),
  recorded_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists site_invoice_payments_inv_idx on public.site_invoice_payments(invoice_id, created_at);
alter table public.site_invoices enable row level security;
alter table public.site_invoice_payments enable row level security;
revoke all on table public.site_invoices from anon, authenticated;
revoke all on table public.site_invoice_payments from anon, authenticated;
grant select on table public.site_invoices to authenticated;
grant select on table public.site_invoice_payments to authenticated;
do $$ begin
  create policy si_sel on public.site_invoices for select to authenticated using (public.owns_website(website_id));
exception when duplicate_object then null; end $$;
do $$ begin
  create policy sip_sel on public.site_invoice_payments for select to authenticated using (public.owns_website(website_id));
exception when duplicate_object then null; end $$;

-- 7) quote attachments: private bucket, type and size enforced by the bucket itself ---------------------------------------------
create table if not exists public.site_quote_files (
  id uuid primary key default gen_random_uuid(),
  website_id uuid not null references public.websites(id) on delete cascade,
  quote_id uuid not null references public.site_quotes(id) on delete cascade,
  path text not null unique,
  file_name text not null check (length(file_name) between 1 and 120),
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size integer not null check (size between 1 and 5242880),
  confirmed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists site_quote_files_q_idx on public.site_quote_files(quote_id);
alter table public.site_quote_files enable row level security;
revoke all on table public.site_quote_files from anon, authenticated;
grant select on table public.site_quote_files to authenticated;
do $$ begin
  create policy sqf_sel on public.site_quote_files for select to authenticated using (confirmed and public.owns_website(website_id));
exception when duplicate_object then null; end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('quote-files', 'quote-files', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

-- the owner reads (signed download links) and removes files of THEIR sites only; nobody inserts directly (signed upload URLs only)
do $$ begin
  create policy "quote files owner read" on storage.objects for select to authenticated
    using (bucket_id = 'quote-files' and case when (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' then public.owns_website(((storage.foldername(name))[1])::uuid) else false end);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "quote files owner delete" on storage.objects for delete to authenticated
    using (bucket_id = 'quote-files' and case when (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' then public.owns_website(((storage.foldername(name))[1])::uuid) else false end);
exception when duplicate_object then null; end $$;
