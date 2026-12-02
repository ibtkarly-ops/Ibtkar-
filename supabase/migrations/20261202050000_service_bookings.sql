-- ============================================================================
-- Service-provider sites: REAL bookings and quote requests.
--
-- Same pattern as orders (20261201020000): visitors never touch these tables. The public "bookings" edge
-- function validates everything against the PUBLISHED page (services, prices, durations, working hours) and
-- calls the service-role-only functions below. The site owner reads and moves the status from the dashboard.
--
--  * A booking is a slot on a local calendar day (slot_date + start_min + dur_min), in the business's own time,
--    so there is no time-zone arithmetic in the database. Two bookings may not overlap beyond the site's capacity
--    (default 1): book_service() takes a per-site advisory lock, so two visitors choosing the same slot at the same
--    moment cannot both succeed.
--  * The owner only moves the booking status; what the customer sent stays as it was (trigger).
--  * Quote requests: the owner answers with a price / estimate / note; only the customer can accept or reject an
--    answered quote (matched by quote number + phone), the owner cannot accept on their behalf.
-- ============================================================================

-- 1) bookings ---------------------------------------------------------------
create table if not exists public.site_bookings (
  id uuid primary key default gen_random_uuid(),
  website_id uuid not null references public.websites(id) on delete cascade,
  booking_no integer not null,
  service text not null check (length(service) between 1 and 80),
  options jsonb not null default '[]'::jsonb,
  slot_date date not null,
  start_min integer not null check (start_min between 0 and 1439),
  dur_min integer not null check (dur_min between 5 and 1440),
  customer_name text not null check (length(customer_name) between 1 and 80),
  customer_phone text not null check (length(customer_phone) between 5 and 30),
  address text check (address is null or length(address) <= 300),
  note text check (note is null or length(note) <= 500),
  price numeric(12,2),
  currency text,
  status text not null default 'pending' check (status in ('pending','confirmed','in_progress','completed','cancelled','rejected')),
  session text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (website_id, booking_no)
);
create index if not exists site_bookings_slot_idx on public.site_bookings(website_id, slot_date, start_min);
create index if not exists site_bookings_site_idx on public.site_bookings(website_id, created_at desc);
alter table public.site_bookings enable row level security;
do $$ begin
  create policy sb_sel on public.site_bookings for select to authenticated using (public.owns_website(website_id));
exception when duplicate_object then null; end $$;
do $$ begin
  create policy sb_upd on public.site_bookings for update to authenticated using (public.owns_website(website_id)) with check (public.owns_website(website_id));
exception when duplicate_object then null; end $$;

create or replace function public.sb_guard() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' and (new.website_id, new.booking_no, new.service, new.options, new.slot_date, new.start_min, new.dur_min, new.customer_name, new.customer_phone, new.address, new.note, new.price, new.currency, new.created_at)
     is distinct from (old.website_id, old.booking_no, old.service, old.options, old.slot_date, old.start_min, old.dur_min, old.customer_name, old.customer_phone, old.address, old.note, old.price, old.currency, old.created_at) then
    raise exception 'booking_fields_locked';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists trg_sb_guard on public.site_bookings;
create trigger trg_sb_guard before update on public.site_bookings for each row execute function public.sb_guard();
revoke all on function public.sb_guard() from public, anon, authenticated;

-- 2) quote requests ---------------------------------------------------------
create table if not exists public.site_quotes (
  id uuid primary key default gen_random_uuid(),
  website_id uuid not null references public.websites(id) on delete cascade,
  quote_no integer not null,
  service text check (service is null or length(service) between 1 and 80),
  details text not null check (length(details) between 5 and 1500),
  customer_name text not null check (length(customer_name) between 1 and 80),
  customer_phone text not null check (length(customer_phone) between 5 and 30),
  address text check (address is null or length(address) <= 300),
  status text not null default 'new' check (status in ('new','quoted','accepted','rejected','converted')),
  price numeric(12,2) check (price is null or (price >= 0 and price <= 100000000)),
  currency text,
  eta text check (eta is null or length(eta) <= 80),
  reply text check (reply is null or length(reply) <= 1000),
  session text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (website_id, quote_no)
);
create index if not exists site_quotes_site_idx on public.site_quotes(website_id, created_at desc);
alter table public.site_quotes enable row level security;
do $$ begin
  create policy sq_sel on public.site_quotes for select to authenticated using (public.owns_website(website_id));
exception when duplicate_object then null; end $$;
do $$ begin
  create policy sq_upd on public.site_quotes for update to authenticated using (public.owns_website(website_id)) with check (public.owns_website(website_id));
exception when duplicate_object then null; end $$;

create or replace function public.sq_guard() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' and coalesce(current_setting('ibk.system_write', true), '') <> '1' then
    if (new.website_id, new.quote_no, new.service, new.details, new.customer_name, new.customer_phone, new.address, new.session, new.created_at)
       is distinct from (old.website_id, old.quote_no, old.service, old.details, old.customer_name, old.customer_phone, old.address, old.session, old.created_at) then
      raise exception 'quote_fields_locked';
    end if;
    -- only the customer accepts an answered quote
    if new.status = 'accepted' and old.status <> 'accepted' then raise exception 'only_customer_accepts'; end if;
    if new.status <> old.status and new.status = 'converted' and old.status <> 'accepted' then raise exception 'convert_needs_acceptance'; end if;
    -- sending a price without a status change counts as answering
    if new.status = 'new' and new.price is not null then new.status := 'quoted'; end if;
    if new.status = 'quoted' and new.price is null and coalesce(btrim(new.reply), '') = '' then raise exception 'quote_needs_answer'; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists trg_sq_guard on public.site_quotes;
create trigger trg_sq_guard before update on public.site_quotes for each row execute function public.sq_guard();
revoke all on function public.sq_guard() from public, anon, authenticated;

-- 3) functions called ONLY by the "bookings" edge function (service role), with values already checked against the page
create or replace function public.book_service(
  p_site uuid, p_service text, p_options jsonb, p_date date, p_start integer, p_dur integer, p_cap integer,
  p_price numeric, p_currency text, p_name text, p_phone text, p_address text, p_note text, p_session text
) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare w record; v_no integer; v_id uuid; busy integer;
begin
  select id, owner_id, status into w from public.websites where id = p_site;
  if w.id is null or w.status <> 'published' then raise exception 'site_not_published'; end if;
  if p_start < 0 or p_dur < 5 or p_start + p_dur > 1440 then raise exception 'bad_slot'; end if;
  perform pg_advisory_xact_lock(hashtext('site_bookings:' || p_site::text));
  select count(*) into busy from public.site_bookings
   where website_id = p_site and slot_date = p_date and status in ('pending','confirmed','in_progress')
     and start_min < p_start + p_dur and p_start < start_min + dur_min;
  if busy >= greatest(1, least(coalesce(p_cap, 1), 50)) then raise exception 'slot_taken'; end if;
  select coalesce(max(booking_no), 0) + 1 into v_no from public.site_bookings where website_id = p_site;
  insert into public.site_bookings(website_id, booking_no, service, options, slot_date, start_min, dur_min, customer_name, customer_phone, address, note, price, currency, session)
  values (p_site, v_no, left(p_service, 80), coalesce(p_options, '[]'::jsonb), p_date, p_start, p_dur, left(p_name, 80), left(p_phone, 30), nullif(left(p_address, 300), ''), nullif(left(p_note, 500), ''), p_price, left(p_currency, 8), left(p_session, 32))
  returning id into v_id;
  insert into public.notifications(user_id, type, title, body) values (w.owner_id, 'new_booking', 'new_booking', p_site::text);
  return jsonb_build_object('id', v_id, 'booking_no', v_no, 'status', 'pending');
end $$;
revoke all on function public.book_service(uuid, text, jsonb, date, integer, integer, integer, numeric, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.book_service(uuid, text, jsonb, date, integer, integer, integer, numeric, text, text, text, text, text, text) to service_role;

create or replace function public.request_quote(p_site uuid, p_service text, p_details text, p_name text, p_phone text, p_address text, p_session text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare w record; v_no integer; v_id uuid;
begin
  select id, owner_id, status into w from public.websites where id = p_site;
  if w.id is null or w.status <> 'published' then raise exception 'site_not_published'; end if;
  perform pg_advisory_xact_lock(hashtext('site_quotes:' || p_site::text));
  select coalesce(max(quote_no), 0) + 1 into v_no from public.site_quotes where website_id = p_site;
  insert into public.site_quotes(website_id, quote_no, service, details, customer_name, customer_phone, address, session)
  values (p_site, v_no, nullif(left(p_service, 80), ''), left(p_details, 1500), left(p_name, 80), left(p_phone, 30), nullif(left(p_address, 300), ''), left(p_session, 32))
  returning id into v_id;
  insert into public.notifications(user_id, type, title, body) values (w.owner_id, 'new_quote', 'new_quote', p_site::text);
  return jsonb_build_object('id', v_id, 'quote_no', v_no, 'status', 'new');
end $$;
revoke all on function public.request_quote(uuid, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.request_quote(uuid, text, text, text, text, text, text) to service_role;

-- the customer looks a request up by its number + the phone it was made with (last 8 digits), nothing else
create or replace function public.lookup_request(p_site uuid, p_kind text, p_no integer, p_phone text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare k text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 8); b record; q record;
begin
  if length(k) < 6 then return null; end if;
  if p_kind = 'booking' then
    select service, slot_date, start_min, dur_min, status, price, currency into b from public.site_bookings
     where website_id = p_site and booking_no = p_no and right(regexp_replace(customer_phone, '\D', '', 'g'), 8) = k;
    if not found then return null; end if;
    return jsonb_build_object('kind', 'booking', 'no', p_no, 'service', b.service, 'date', b.slot_date, 'start', b.start_min, 'dur', b.dur_min, 'status', b.status, 'price', b.price, 'currency', b.currency);
  elsif p_kind = 'quote' then
    select service, status, price, currency, eta, reply into q from public.site_quotes
     where website_id = p_site and quote_no = p_no and right(regexp_replace(customer_phone, '\D', '', 'g'), 8) = k;
    if not found then return null; end if;
    return jsonb_build_object('kind', 'quote', 'no', p_no, 'service', q.service, 'status', q.status, 'price', q.price, 'currency', q.currency, 'eta', q.eta, 'reply', q.reply);
  end if;
  return null;
end $$;
revoke all on function public.lookup_request(uuid, text, integer, text) from public, anon, authenticated;
grant execute on function public.lookup_request(uuid, text, integer, text) to service_role;

create or replace function public.respond_quote(p_site uuid, p_no integer, p_phone text, p_accept boolean) returns text
language plpgsql security definer set search_path to 'public' as $$
declare k text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 8); q record; w record;
begin
  if length(k) < 6 then return 'not_found'; end if;
  select * into q from public.site_quotes where website_id = p_site and quote_no = p_no and right(regexp_replace(customer_phone, '\D', '', 'g'), 8) = k for update;
  if not found then return 'not_found'; end if;
  if q.status <> 'quoted' then return 'not_open'; end if;
  perform set_config('ibk.system_write', '1', true);   -- this function is the one place a quote may be accepted
  update public.site_quotes set status = case when p_accept then 'accepted' else 'rejected' end where id = q.id;
  perform set_config('ibk.system_write', '', true);
  select owner_id into w from public.websites where id = p_site;
  insert into public.notifications(user_id, type, title, body) values (w.owner_id, 'quote_response', 'quote_response', p_site::text);
  return case when p_accept then 'accepted' else 'rejected' end;
end $$;
revoke all on function public.respond_quote(uuid, integer, text, boolean) from public, anon, authenticated;
grant execute on function public.respond_quote(uuid, integer, text, boolean) to service_role;

-- 4) a prompt row for the new site type (admin-editable like the others)
alter table public.ai_prompts drop constraint if exists ai_prompts_key_check;
alter table public.ai_prompts add constraint ai_prompts_key_check check (key = any (array['master','restaurant','company','landing','store','services']));
