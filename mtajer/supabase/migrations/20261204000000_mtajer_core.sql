-- متاجر | MTAJER — core schema. A separate Supabase project from IBTIKAR (everything is prefixed mt_ so it can never collide).
--
-- Model
--   * Visitors never touch a table: they only call the public RPCs (mt_home, mt_list_stores, mt_search, mt_store_page,
--     mt_place_order, mt_public_config). Every other function is closed to anon.
--   * A merchant (authenticated) reads/writes ONLY his own store through RLS. Platform staff (mt_staff) can do the same for
--     every store, which is how products are added on a merchant's behalf.
--   * Subscription: the first `free_slots` stores get `free_days` free; the clock starts when the first product is added.
--     A store is visible only while mt_live() is true (trial/active and not expired). Expired = hidden, never deleted.
--   * Security centre: mt_security_scan() turns the state of the platform into findings with a severity; mt_security_summary()
--     gives the risk %, and mt_security_fix() repairs the known ones.
-- Run once on a fresh project (SQL editor or `supabase db push`). Idempotent where it can be.

create extension if not exists pg_trgm with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ───────────────────────── helpers ─────────────────────────
-- Arabic-insensitive text: lower-case, no tashkeel/tatweel, أإآ→ا ة→ه ى→ي ؤ→و ئ→ي, Arabic digits → latin.
create or replace function public.mt_norm(t text) returns text language sql immutable parallel safe set search_path = '' as $$
  select btrim(regexp_replace(regexp_replace(
    translate(lower(coalesce(t, '')), 'أإآٱةىؤئ٠١٢٣٤٥٦٧٨٩', 'ااااهيوي0123456789'),
    '[ً-ٰٟـ]', '', 'g'), '\s+', ' ', 'g'))
$$;

-- phone → digits with country code (Libya: 09xxxxxxxx → 2189xxxxxxxx); null when it cannot be a phone number
create or replace function public.mt_phone(t text) returns text language plpgsql immutable set search_path = '' as $$
declare d text := regexp_replace(translate(coalesce(t, ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '\D', '', 'g');
begin
  if d like '00%' then d := substr(d, 3); end if;
  if d like '0%' and length(d) = 10 then d := '218' || substr(d, 2); end if;
  if length(d) < 9 or length(d) > 15 then return null; end if;
  return d;
end $$;

create or replace function public.mt_live(p_status text, p_trial timestamptz, p_paid timestamptz) returns boolean
language sql stable set search_path = '' as $$
  select case p_status when 'trial' then coalesce(p_trial > now(), false) when 'active' then coalesce(p_paid > now(), false) else false end
$$;

-- ───────────────────────── tables ─────────────────────────
create table if not exists public.mt_staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'staff' check (role in ('owner', 'staff')),
  created_at timestamptz not null default now()
);

create or replace function public.mt_is_staff() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.mt_staff where user_id = auth.uid())
$$;
create or replace function public.mt_is_owner() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.mt_staff where user_id = auth.uid() and role = 'owner')
$$;

create table if not exists public.mt_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.mt_settings(key, value) values
  ('price_month', '100'), ('currency', '"د.ل"'), ('free_slots', '20'), ('free_days', '30'),
  ('max_products', '500'), ('max_stores_per_user', '3'), ('signups_open', 'true'),
  ('rate_phone_hour', '5'), ('rate_session_10min', '6'), ('rate_store_minute', '30'),
  ('high_value_order', '5000'), ('orders_require_login', 'true'), ('flood_orders_hour', '60'), ('unusual_reg_hour', '10')
on conflict (key) do nothing;

create or replace function public.mt_setting(k text) returns jsonb language sql stable security definer set search_path = public as $$
  select value from public.mt_settings where key = k
$$;
create or replace function public.mt_setting_n(k text, d numeric) returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select (value #>> '{}')::numeric from public.mt_settings where key = k and jsonb_typeof(value) = 'number'), d)
$$;

create table if not exists public.mt_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (length(name) between 2 and 40),
  icon text not null default '🛍️' check (length(icon) <= 8),
  sort integer not null default 100,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
insert into public.mt_categories(slug, name, icon, sort) values
  ('restaurants', 'مطاعم ومأكولات', '🍔', 10), ('sweets', 'حلويات', '🍰', 20), ('grocery', 'بقالة وسوبرماركت', '🛒', 30),
  ('fashion', 'ملابس وأزياء', '👗', 40), ('electronics', 'إلكترونيات', '📱', 50), ('beauty', 'عناية وتجميل', '💄', 60),
  ('pharmacy', 'صيدلية', '💊', 70), ('gifts', 'هدايا وورود', '🎁', 80), ('home', 'منزل وأثاث', '🛋️', 90), ('other', 'أخرى', '✨', 999)
on conflict (slug) do nothing;

-- storefront design config: only known keys with known values (the UI never injects free CSS)
create or replace function public.mt__valid_theme(t jsonb) returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(t) = 'object' and not exists (
    select 1 from jsonb_each_text(t) e
     where not ((e.key = 'preset' and e.value in ('classic', 'soft', 'sharp', 'bold'))
             or (e.key = 'btn' and e.value in ('round', 'pill', 'square'))
             or (e.key = 'card' and e.value in ('shadow', 'outline', 'flat'))
             or (e.key = 'font' and e.value in ('readex', 'tajawal', 'amiri'))
             or (e.key = 'layout' and e.value in ('grid', 'list'))
             or (e.key = 'hero' and e.value in ('cover', 'banner'))
             or (e.key = 'tagline' and length(e.value) <= 90)))
$$;

create table if not exists public.mt_stores (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  name text not null check (length(btrim(name)) between 2 and 60),
  description text check (length(description) <= 400),
  phone text not null check (phone ~ '^[0-9]{9,15}$'),
  city text check (length(city) <= 40),
  address text check (length(address) <= 160),
  logo_url text check (logo_url ~ '^https://' and length(logo_url) <= 500),
  cover_url text check (cover_url ~ '^https://' and length(cover_url) <= 500),
  color text not null default '#0B737A' check (color ~ '^#[0-9a-fA-F]{6}$'),
  min_order numeric(12, 2) not null default 0 check (min_order >= 0 and min_order < 10000000),
  delivery_fee numeric(12, 2) not null default 0 check (delivery_fee >= 0 and delivery_fee < 100000),
  free_delivery_min numeric(12, 2) check (free_delivery_min is null or (free_delivery_min >= 0 and free_delivery_min < 10000000)),
  accepts_orders boolean not null default true,
  theme jsonb not null default '{}'::jsonb check (public.mt__valid_theme(theme)),
  owner_id uuid references auth.users(id) on delete set null,
  claim_code text unique,
  status text not null default 'pending' check (status in ('pending', 'trial', 'active', 'suspended')),
  trial_granted boolean not null default false,
  trial_ends_at timestamptz,
  paid_until timestamptz,
  order_counter integer not null default 0,
  search_text text not null default '',
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mt_stores_owner on public.mt_stores(owner_id);
create index if not exists mt_stores_city on public.mt_stores(city);
create index if not exists mt_stores_search on public.mt_stores using gin (search_text extensions.gin_trgm_ops);

create table if not exists public.mt_store_categories (
  store_id uuid not null references public.mt_stores(id) on delete cascade,
  category_id uuid not null references public.mt_categories(id) on delete cascade,
  primary key (store_id, category_id)
);
create index if not exists mt_store_categories_cat on public.mt_store_categories(category_id);

create table if not exists public.mt_sections (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.mt_stores(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 40),
  sort integer not null default 100,
  created_at timestamptz not null default now()
);
create index if not exists mt_sections_store on public.mt_sections(store_id, sort);

create table if not exists public.mt_products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.mt_stores(id) on delete cascade,
  section_id uuid references public.mt_sections(id) on delete set null,
  name text not null check (length(btrim(name)) between 1 and 80),
  description text check (length(description) <= 500),
  price numeric(12, 2) not null check (price >= 0 and price < 10000000),
  image_url text check (image_url ~ '^https://' and length(image_url) <= 500),
  stock integer check (stock is null or (stock >= 0 and stock <= 1000000)),
  active boolean not null default true,
  sort integer not null default 100,
  search_text text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mt_products_store on public.mt_products(store_id, active, sort);
create index if not exists mt_products_search on public.mt_products using gin (search_text extensions.gin_trgm_ops);

create table if not exists public.mt_orders (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.mt_stores(id) on delete cascade,
  order_no integer not null,
  customer_name text not null,
  phone text not null,
  address text,
  note text,
  items jsonb not null,
  subtotal numeric(12, 2) not null default 0,
  delivery_fee numeric(12, 2) not null default 0,
  total numeric(12, 2) not null,
  user_id uuid references auth.users(id) on delete set null,
  status text not null default 'new' check (status in ('new', 'confirmed', 'preparing', 'delivered', 'cancelled')),
  flag text check (flag in ('high_value')),
  session text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, order_no)
);
create index if not exists mt_orders_store on public.mt_orders(store_id, created_at desc);
create index if not exists mt_orders_phone on public.mt_orders(store_id, phone, created_at desc);
create index if not exists mt_orders_recent on public.mt_orders(created_at desc);
create index if not exists mt_orders_user on public.mt_orders(user_id, created_at desc);

create table if not exists public.mt_payments (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.mt_stores(id) on delete cascade,
  amount numeric(12, 2) not null check (amount >= 0),
  months integer not null default 1 check (months between 1 and 36),
  method text not null default 'cash' check (method in ('cash', 'transfer', 'wallet', 'other')),
  note text check (length(note) <= 300),
  period_end timestamptz not null,
  recorded_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists mt_payments_store on public.mt_payments(store_id, created_at desc);

create table if not exists public.mt_audit (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  target_type text,
  target_id text,
  detail jsonb,
  created_at timestamptz not null default now()
);
create index if not exists mt_audit_time on public.mt_audit(created_at desc);

create table if not exists public.mt_sec_events (
  id bigint generated always as identity primary key,
  kind text not null,
  severity text not null check (severity in ('low', 'medium', 'high', 'critical')),
  store_id uuid references public.mt_stores(id) on delete cascade,
  ref text,
  detail jsonb,
  created_at timestamptz not null default now()
);
create index if not exists mt_sec_events_time on public.mt_sec_events(created_at desc);

create table if not exists public.mt_sec_findings (
  id uuid primary key default gen_random_uuid(),
  key text not null,
  severity text not null check (severity in ('low', 'medium', 'high', 'critical')),
  category text not null check (category in ('database', 'orders', 'stores', 'accounts', 'settings')),
  title text not null,
  detail text,
  store_id uuid references public.mt_stores(id) on delete cascade,
  evidence jsonb not null default '{}',
  fix text,
  status text not null default 'open' check (status in ('open', 'resolved', 'ignored')),
  note text,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid
);
create unique index if not exists mt_sec_findings_open on public.mt_sec_findings(key) where status = 'open';
create index if not exists mt_sec_findings_status on public.mt_sec_findings(status, severity);

-- ───────────────────────── logging ─────────────────────────
create or replace function public.mt__log(p_action text, p_type text, p_id text, p_detail jsonb default null) returns void
language sql security definer set search_path = public as $$
  insert into public.mt_audit(actor, action, target_type, target_id, detail) values (auth.uid(), p_action, p_type, p_id, p_detail)
$$;
create or replace function public.mt__event(p_kind text, p_sev text, p_store uuid, p_ref text, p_detail jsonb default null) returns void
language sql security definer set search_path = public as $$
  insert into public.mt_sec_events(kind, severity, store_id, ref, detail) values (p_kind, p_sev, p_store, left(p_ref, 80), p_detail)
$$;

-- ───────────────────────── triggers ─────────────────────────
create or replace function public.mt__touch() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;

create or replace function public.mt__store_search(p_store uuid) returns void language sql security definer set search_path = public as $$
  update public.mt_stores s set search_text = public.mt_norm(
    s.name || ' ' || coalesce(s.description, '') || ' ' || coalesce(s.city, '') || ' ' ||
    coalesce((select string_agg(c.name, ' ') from public.mt_store_categories sc join public.mt_categories c on c.id = sc.category_id where sc.store_id = s.id), ''))
  where s.id = p_store
$$;

create or replace function public.mt__stores_biu() returns trigger language plpgsql set search_path = public as $$
begin
  new.search_text := public.mt_norm(new.name || ' ' || coalesce(new.description, '') || ' ' || coalesce(new.city, '') || ' ' ||
    coalesce((select string_agg(c.name, ' ') from public.mt_store_categories sc join public.mt_categories c on c.id = sc.category_id where sc.store_id = new.id), ''));
  if tg_op = 'UPDATE' then
    -- a merchant (PostgREST role) can edit his storefront, never the commercial/ownership fields
    if current_user in ('authenticated', 'anon') and not public.mt_is_staff() then
      if (new.slug, new.owner_id, new.claim_code, new.status, new.trial_granted, new.trial_ends_at, new.paid_until, new.order_counter, new.created_by)
         is distinct from (old.slug, old.owner_id, old.claim_code, old.status, old.trial_granted, old.trial_ends_at, old.paid_until, old.order_counter, old.created_by) then
        raise exception 'store_fields_locked' using errcode = '42501';
      end if;
    end if;
    new.updated_at := now();
    if new.status is distinct from old.status or new.owner_id is distinct from old.owner_id or new.paid_until is distinct from old.paid_until or new.trial_ends_at is distinct from old.trial_ends_at then
      perform public.mt__log('store_change', 'store', new.id::text, jsonb_build_object('status', jsonb_build_array(old.status, new.status),
        'owner', jsonb_build_array(old.owner_id, new.owner_id), 'paid_until', new.paid_until, 'trial_ends_at', new.trial_ends_at));
    end if;
  end if;
  return new;
end $$;
drop trigger if exists mt_stores_biu on public.mt_stores;
create trigger mt_stores_biu before insert or update on public.mt_stores for each row execute function public.mt__stores_biu();

create or replace function public.mt__store_cats_aiud() returns trigger language plpgsql security definer set search_path = public as $$
begin perform public.mt__store_search(coalesce(new.store_id, old.store_id)); return null; end $$;
drop trigger if exists mt_store_cats_aiud on public.mt_store_categories;
create trigger mt_store_cats_aiud after insert or update or delete on public.mt_store_categories for each row execute function public.mt__store_cats_aiud();

create or replace function public.mt__products_biu() returns trigger language plpgsql security definer set search_path = public as $$
declare n integer; s public.mt_stores;
begin
  new.search_text := public.mt_norm(new.name || ' ' || coalesce(new.description, ''));
  new.updated_at := now();
  if new.section_id is not null and not exists (select 1 from public.mt_sections where id = new.section_id and store_id = new.store_id) then
    raise exception 'section_other_store' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    select count(*) into n from public.mt_products where store_id = new.store_id;
    if n >= public.mt_setting_n('max_products', 500) then raise exception 'product_limit' using errcode = '54000'; end if;
  end if;
  return new;
end $$;
drop trigger if exists mt_products_biu on public.mt_products;
create trigger mt_products_biu before insert or update on public.mt_products for each row execute function public.mt__products_biu();

-- the free month starts with the first product, not with the sign-up
create or replace function public.mt__products_ai() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.mt_stores set status = 'trial', trial_ends_at = now() + make_interval(days => public.mt_setting_n('free_days', 30)::int)
  where id = new.store_id and trial_granted and status = 'pending' and trial_ends_at is null;
  return null;
end $$;
drop trigger if exists mt_products_ai on public.mt_products;
create trigger mt_products_ai after insert on public.mt_products for each row execute function public.mt__products_ai();

create or replace function public.mt__orders_bu() returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and (new.store_id, new.order_no, new.customer_name, new.phone, new.address, new.note, new.items, new.subtotal, new.delivery_fee, new.total, new.user_id, new.flag, new.session, new.created_at)
     is distinct from (old.store_id, old.order_no, old.customer_name, old.phone, old.address, old.note, old.items, old.subtotal, old.delivery_fee, old.total, old.user_id, old.flag, old.session, old.created_at) then
    raise exception 'order_fields_locked' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists mt_orders_bu on public.mt_orders;
create trigger mt_orders_bu before update on public.mt_orders for each row execute function public.mt__orders_bu();

-- ───────────────────────── access (RLS) ─────────────────────────
create or replace function public.mt_owns_store(p_store uuid) returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (public.mt_is_staff() or exists (select 1 from public.mt_stores where id = p_store and owner_id = auth.uid()))
$$;

do $$ declare t text; begin
  foreach t in array array['mt_staff', 'mt_settings', 'mt_categories', 'mt_stores', 'mt_store_categories', 'mt_sections', 'mt_products', 'mt_orders', 'mt_payments', 'mt_audit', 'mt_sec_events', 'mt_sec_findings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, public', t);
    execute format('revoke all on table public.%I from authenticated', t);
  end loop;
end $$;

grant select on public.mt_categories to anon, authenticated;
grant select, insert, update, delete on public.mt_categories to authenticated;
grant select on public.mt_staff, public.mt_settings, public.mt_audit, public.mt_sec_events, public.mt_sec_findings, public.mt_payments to authenticated;
grant select, update on public.mt_stores to authenticated;
grant select, insert, update, delete on public.mt_store_categories, public.mt_sections, public.mt_products to authenticated;
grant select, update on public.mt_orders to authenticated;

do $$ begin
  create policy cat_read on public.mt_categories for select to anon, authenticated using (active or public.mt_is_staff());
  create policy cat_write on public.mt_categories for all to authenticated using (public.mt_is_staff()) with check (public.mt_is_staff());
  create policy staff_read on public.mt_staff for select to authenticated using (public.mt_is_staff());
  create policy settings_read on public.mt_settings for select to authenticated using (public.mt_is_staff());
  create policy audit_read on public.mt_audit for select to authenticated using (public.mt_is_staff());
  create policy events_read on public.mt_sec_events for select to authenticated using (public.mt_is_staff());
  create policy findings_read on public.mt_sec_findings for select to authenticated using (public.mt_is_staff());
  create policy pay_read on public.mt_payments for select to authenticated using (public.mt_owns_store(store_id));
  create policy stores_read on public.mt_stores for select to authenticated using (owner_id = auth.uid() or public.mt_is_staff());
  create policy stores_upd on public.mt_stores for update to authenticated using (owner_id = auth.uid() or public.mt_is_staff()) with check (owner_id = auth.uid() or public.mt_is_staff());
  create policy sc_all on public.mt_store_categories for all to authenticated using (public.mt_owns_store(store_id)) with check (public.mt_owns_store(store_id));
  create policy sec_all on public.mt_sections for all to authenticated using (public.mt_owns_store(store_id)) with check (public.mt_owns_store(store_id));
  create policy prod_all on public.mt_products for all to authenticated using (public.mt_owns_store(store_id)) with check (public.mt_owns_store(store_id));
  create policy ord_read on public.mt_orders for select to authenticated using (public.mt_owns_store(store_id));
  create policy ord_upd on public.mt_orders for update to authenticated using (public.mt_owns_store(store_id)) with check (public.mt_owns_store(store_id));
exception when duplicate_object then null; end $$;

-- ───────────────────────── public RPCs (visitors) ─────────────────────────
create or replace function public.mt_public_config() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'price', public.mt_setting_n('price_month', 100), 'currency', coalesce(public.mt_setting('currency') #>> '{}', 'د.ل'),
    'free_days', public.mt_setting_n('free_days', 30), 'free_slots', public.mt_setting_n('free_slots', 20),
    'free_left', greatest(0, public.mt_setting_n('free_slots', 20) - (select count(*) from public.mt_stores where trial_granted)),
    'signups_open', coalesce((public.mt_setting('signups_open') #>> '{}')::boolean, true),
    'orders_require_login', coalesce((public.mt_setting('orders_require_login') #>> '{}')::boolean, true))
$$;

create or replace function public.mt__card(p_id uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', s.id, 'slug', s.slug, 'name', s.name, 'description', s.description, 'city', s.city, 'address', s.address,
    'logo_url', s.logo_url, 'cover_url', s.cover_url, 'color', s.color, 'accepts_orders', s.accepts_orders, 'min_order', s.min_order, 'delivery_fee', s.delivery_fee, 'free_delivery_min', s.free_delivery_min, 'theme', s.theme, 'phone', s.phone,
    'categories', coalesce((select jsonb_agg(c.name order by c.sort) from public.mt_store_categories sc join public.mt_categories c on c.id = sc.category_id where sc.store_id = s.id), '[]'::jsonb))
  from public.mt_stores s where s.id = p_id
$$;

create or replace function public.mt_home() returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name, 'icon', c.icon,
        'count', (select count(*) from public.mt_store_categories sc join public.mt_stores s on s.id = sc.store_id where sc.category_id = c.id and public.mt_live(s.status, s.trial_ends_at, s.paid_until))) order by c.sort, c.name)
      from public.mt_categories c where c.active), '[]'::jsonb),
    'cities', coalesce((select jsonb_agg(x.city order by x.n desc, x.city) from (select city, count(*) n from public.mt_stores
      where city is not null and public.mt_live(status, trial_ends_at, paid_until) group by city) x), '[]'::jsonb),
    'config', public.mt_public_config())
$$;

create or replace function public.mt_list_stores(p_cat text default null, p_city text default null, p_limit integer default 24, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_lim integer := greatest(1, least(coalesce(p_limit, 24), 60)); v_off integer := greatest(0, coalesce(p_offset, 0)); r jsonb; n integer;
begin
  select count(*) into n from public.mt_stores s
   where public.mt_live(s.status, s.trial_ends_at, s.paid_until)
     and (p_city is null or p_city = '' or s.city = p_city)
     and (p_cat is null or p_cat = '' or exists (select 1 from public.mt_store_categories sc join public.mt_categories c on c.id = sc.category_id where sc.store_id = s.id and c.slug = p_cat));
  select coalesce(jsonb_agg(public.mt__card(x.id) - 'phone'), '[]'::jsonb) into r from (
    select s.* from public.mt_stores s
     where public.mt_live(s.status, s.trial_ends_at, s.paid_until)
       and (p_city is null or p_city = '' or s.city = p_city)
       and (p_cat is null or p_cat = '' or exists (select 1 from public.mt_store_categories sc join public.mt_categories c on c.id = sc.category_id where sc.store_id = s.id and c.slug = p_cat))
     order by (select count(*) from public.mt_orders o where o.store_id = s.id and o.created_at > now() - interval '30 days') desc, s.created_at desc
     limit v_lim offset v_off) x;
  return jsonb_build_object('stores', r, 'total', n);
end $$;

-- Smart search: Arabic-normalised, every word must match a store or product (substring or typo-tolerant). It NEVER comes back empty:
-- when nothing matches it says so (mode = 'popular') and hands back the busiest stores so the visitor always has somewhere to go.
create or replace function public.mt_search(p_q text, p_cat text default null, p_city text default null)
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare v_q text := left(public.mt_norm(p_q), 80); toks text[]; st jsonb; pr jsonb; mode text := 'exact'; popular jsonb;
begin
  select coalesce(array_agg(replace(replace(replace(t, '\', '\\'), '%', '\%'), '_', '\_')), '{}') into toks from unnest(regexp_split_to_array(v_q, ' ')) t where length(t) > 0;
  if cardinality(toks) = 0 then
    mode := 'popular';
  else
    select coalesce(jsonb_agg(public.mt__card(x.id) - 'phone'), '[]'::jsonb) into st from (
      select s.* from public.mt_stores s
       where public.mt_live(s.status, s.trial_ends_at, s.paid_until)
         and (p_city is null or p_city = '' or s.city = p_city)
         and (p_cat is null or p_cat = '' or exists (select 1 from public.mt_store_categories sc join public.mt_categories c on c.id = sc.category_id where sc.store_id = s.id and c.slug = p_cat))
         and not exists (select 1 from unnest(toks) t where not (s.search_text like '%' || t || '%' or word_similarity(replace(t, '\', ''), s.search_text) >= 0.55))
       order by (public.mt_norm(s.name) like v_q || '%') desc, word_similarity(v_q, s.search_text) desc limit 20) x;
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'price', p.price, 'image_url', p.image_url, 'available', (p.stock is null or p.stock > 0),
        'store_slug', s.slug, 'store_name', s.name, 'store_color', s.color)), '[]'::jsonb) into pr from (
      select p.* from public.mt_products p join public.mt_stores s on s.id = p.store_id
       where p.active and public.mt_live(s.status, s.trial_ends_at, s.paid_until)
         and (p_city is null or p_city = '' or s.city = p_city)
         and not exists (select 1 from unnest(toks) t where not (p.search_text like '%' || t || '%' or word_similarity(replace(t, '\', ''), p.search_text) >= 0.55))
       order by (public.mt_norm(p.name) like v_q || '%') desc, word_similarity(v_q, p.search_text) desc limit 30) p join public.mt_stores s on s.id = p.store_id;
    if jsonb_array_length(st) = 0 and jsonb_array_length(pr) = 0 then mode := 'popular'; end if;
  end if;
  if mode = 'popular' then
    select coalesce(jsonb_agg(public.mt__card(x.id) - 'phone'), '[]'::jsonb) into popular from (
      select s.* from public.mt_stores s where public.mt_live(s.status, s.trial_ends_at, s.paid_until)
       order by (select count(*) from public.mt_orders o where o.store_id = s.id and o.created_at > now() - interval '30 days') desc, s.created_at desc limit 8) x;
    st := popular; pr := '[]'::jsonb;
  end if;
  return jsonb_build_object('mode', mode, 'q', p_q, 'stores', coalesce(st, '[]'::jsonb), 'products', coalesce(pr, '[]'::jsonb));
end $$;

-- A store's whole page in one round trip. An unknown / hidden slug is not an error: it returns the closest stores instead.
create or replace function public.mt_store_page(p_slug text) returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare s public.mt_stores; v_slug text := lower(btrim(coalesce(p_slug, ''))); preview boolean := false; sugg jsonb;
begin
  select * into s from public.mt_stores where slug = v_slug;
  if found and not public.mt_live(s.status, s.trial_ends_at, s.paid_until) then
    if public.mt_owns_store(s.id) then preview := true; else s := null; end if;
  elsif not found then s := null;
  end if;
  if s.id is null then
    select coalesce(jsonb_agg(public.mt__card(x.id) - 'phone'), '[]'::jsonb) into sugg from (
      select t.* from public.mt_stores t where public.mt_live(t.status, t.trial_ends_at, t.paid_until)
       order by word_similarity(public.mt_norm(replace(v_slug, '-', ' ')), t.search_text) desc,
                (select count(*) from public.mt_orders o where o.store_id = t.id and o.created_at > now() - interval '30 days') desc limit 6) x;
    return jsonb_build_object('store', null, 'suggestions', sugg);
  end if;
  return jsonb_build_object('store', public.mt__card(s.id), 'preview', preview,
    'sections', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.sort, c.created_at) from public.mt_sections c where c.store_id = s.id), '[]'::jsonb),
    'products', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'section_id', p.section_id, 'name', p.name, 'description', p.description, 'price', p.price,
        'image_url', p.image_url, 'available', (p.stock is null or p.stock > 0), 'low', case when p.stock is not null and p.stock between 1 and 5 then p.stock end) order by p.sort, p.created_at)
      from public.mt_products p where p.store_id = s.id and p.active), '[]'::jsonb));
end $$;

-- Place an order: prices and names come from the database (never from the visitor), stock is taken atomically, abuse is throttled.
-- Errors come back as {ok:false,error} (not exceptions) so the security event that explains a refusal is kept.
create or replace function public.mt_place_order(p_store text, p_items jsonb, p_name text, p_phone text, p_address text, p_note text, p_session text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s public.mt_stores; v_phone text := public.mt_phone(p_phone); v_name text := btrim(coalesce(p_name, '')); v_sess text := left(regexp_replace(coalesce(p_session, ''), '[^A-Za-z0-9_-]', '', 'g'), 64);
  el jsonb; ids uuid[] := '{}'; qs jsonb := '{}'::jsonb; q integer; pid text; v_lines jsonb := '[]'::jsonb; v_sub numeric(12, 2) := 0; v_fee numeric(12, 2) := 0; v_total numeric(12, 2); r record; no integer; v_flag text; unavailable text[] := '{}';
begin
  if auth.uid() is null and coalesce((public.mt_setting('orders_require_login') #>> '{}')::boolean, true) then return jsonb_build_object('ok', false, 'error', 'auth_required'); end if;
  if length(v_name) < 2 or length(v_name) > 80 then return jsonb_build_object('ok', false, 'error', 'bad_name'); end if;
  if v_phone is null then return jsonb_build_object('ok', false, 'error', 'bad_phone'); end if;
  if length(coalesce(p_address, '')) > 200 or length(coalesce(p_note, '')) > 500 then return jsonb_build_object('ok', false, 'error', 'too_long'); end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 50 then return jsonb_build_object('ok', false, 'error', 'no_items'); end if;
  for el in select * from jsonb_array_elements(p_items) loop
    pid := el ->> 'id';
    if pid is null or pid !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or coalesce(el ->> 'q', '') !~ '^\d{1,2}$' then
      return jsonb_build_object('ok', false, 'error', 'bad_items'); end if;
    q := (el ->> 'q')::integer;
    if q < 1 then return jsonb_build_object('ok', false, 'error', 'bad_items'); end if;
    qs := jsonb_set(qs, array[lower(pid)], to_jsonb(coalesce((qs ->> lower(pid))::integer, 0) + q));
  end loop;
  select array_agg(k::uuid order by k) into ids from jsonb_object_keys(qs) k;

  select * into s from public.mt_stores where slug = lower(btrim(coalesce(p_store, ''))) for update;
  if not found or not public.mt_live(s.status, s.trial_ends_at, s.paid_until) or not s.accepts_orders then return jsonb_build_object('ok', false, 'error', 'store_unavailable'); end if;

  -- throttles
  if (select count(*) from public.mt_orders where store_id = s.id and phone = v_phone and created_at > now() - interval '1 hour') >= public.mt_setting_n('rate_phone_hour', 5) then
    perform public.mt__event('rate_limit_phone', 'medium', s.id, v_phone, jsonb_build_object('store', s.slug));
    return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  if v_sess <> '' and (select count(*) from public.mt_orders where session = v_sess and created_at > now() - interval '10 minutes') >= public.mt_setting_n('rate_session_10min', 6) then
    perform public.mt__event('rate_limit_session', 'medium', s.id, v_sess, jsonb_build_object('store', s.slug));
    return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  if (select count(*) from public.mt_orders where store_id = s.id and created_at > now() - interval '1 minute') >= public.mt_setting_n('rate_store_minute', 30) then
    perform public.mt__event('rate_limit_store', 'high', s.id, s.slug, null);
    return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;

  -- lock the products in a fixed order (no deadlocks), price them from the table, check stock
  for r in select p.id, p.name, p.price, p.stock, p.active from public.mt_products p where p.store_id = s.id and p.id = any(ids) order by p.id for update loop
    q := (qs ->> r.id::text)::integer;
    if not r.active then unavailable := unavailable || r.name; continue; end if;
    if r.stock is not null and r.stock < q then unavailable := unavailable || r.name; continue; end if;
    v_lines := v_lines || jsonb_build_object('id', r.id, 'name', r.name, 'price', r.price, 'q', q);
    v_sub := v_sub + r.price * q;
  end loop;
  if jsonb_array_length(v_lines) + cardinality(unavailable) < cardinality(ids) then
    return jsonb_build_object('ok', false, 'error', 'bad_items'); end if;     -- an id that is not this store's product
  if cardinality(unavailable) > 0 then return jsonb_build_object('ok', false, 'error', 'unavailable', 'items', to_jsonb(unavailable)); end if;
  if v_sub < s.min_order then return jsonb_build_object('ok', false, 'error', 'below_min', 'min', s.min_order); end if;
  v_fee := case when s.free_delivery_min is not null and v_sub >= s.free_delivery_min then 0 else s.delivery_fee end;
  v_total := v_sub + v_fee;

  update public.mt_products p set stock = p.stock - (qs ->> p.id::text)::integer where p.id = any(ids) and p.store_id = s.id and p.stock is not null;
  update public.mt_stores set order_counter = order_counter + 1 where id = s.id returning order_counter into no;
  if v_total >= public.mt_setting_n('high_value_order', 5000) then
    v_flag := 'high_value';
    perform public.mt__event('high_value_order', 'low', s.id, v_phone, jsonb_build_object('total', v_total, 'order_no', no));
  end if;
  insert into public.mt_orders(store_id, order_no, customer_name, phone, address, note, items, subtotal, delivery_fee, total, flag, session, user_id)
  values (s.id, no, v_name, v_phone, nullif(btrim(coalesce(p_address, '')), ''), nullif(btrim(coalesce(p_note, '')), ''), v_lines, v_sub, v_fee, v_total, v_flag, nullif(v_sess, ''), auth.uid());
  return jsonb_build_object('ok', true, 'order_no', no, 'subtotal', v_sub, 'fee', v_fee, 'total', v_total, 'lines', v_lines, 'store', jsonb_build_object('name', s.name, 'phone', s.phone));
end $$;

-- ───────────────────────── merchants & staff ─────────────────────────
create or replace function public.mt__make_store(p_owner uuid, p_name text, p_slug text, p_phone text, p_city text, p_cats uuid[], p_claim boolean)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_slug text := lower(btrim(coalesce(p_slug, ''))); v_phone text := public.mt_phone(p_phone); s public.mt_stores; v_code text; v_grant boolean;
begin
  if coalesce((public.mt_setting('signups_open') #>> '{}')::boolean, true) = false and not public.mt_is_staff() then
    return jsonb_build_object('ok', false, 'error', 'signups_closed'); end if;
  if length(btrim(coalesce(p_name, ''))) not between 2 and 60 then return jsonb_build_object('ok', false, 'error', 'bad_name'); end if;
  if v_slug !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' or v_slug in ('www', 'api', 'app', 'admin', 'mtajer', 'merchant', 'account', 'login', 'static', 'assets', 'mail', 'support', 'search', 'cart', 'store', 'stores') then
    return jsonb_build_object('ok', false, 'error', 'bad_slug'); end if;
  if v_phone is null then return jsonb_build_object('ok', false, 'error', 'bad_phone'); end if;
  if p_owner is not null and (select count(*) from public.mt_stores where owner_id = p_owner) >= public.mt_setting_n('max_stores_per_user', 3) then
    return jsonb_build_object('ok', false, 'error', 'store_limit'); end if;
  if exists (select 1 from public.mt_stores where slug = v_slug) then return jsonb_build_object('ok', false, 'error', 'slug_taken'); end if;
  v_grant := (select count(*) from public.mt_stores where trial_granted) < public.mt_setting_n('free_slots', 20);
  v_code := case when p_claim then encode(extensions.gen_random_bytes(6), 'hex') end;
  insert into public.mt_stores(slug, name, phone, city, owner_id, claim_code, trial_granted, created_by)
  values (v_slug, btrim(p_name), v_phone, nullif(btrim(coalesce(p_city, '')), ''), p_owner, v_code, v_grant, auth.uid()) returning * into s;
  insert into public.mt_store_categories(store_id, category_id) select s.id, c.id from public.mt_categories c where c.id = any(coalesce(p_cats, '{}')) and c.active limit 5;
  perform public.mt__log('store_created', 'store', s.id::text, jsonb_build_object('slug', v_slug, 'trial', v_grant, 'by_staff', public.mt_is_staff()));
  return jsonb_build_object('ok', true, 'id', s.id, 'slug', s.slug, 'trial', v_grant, 'claim_code', v_code);
end $$;

create or replace function public.mt_create_store(p_name text, p_slug text, p_phone text, p_city text, p_cats uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'auth_required'); end if;
  if (select count(*) from public.mt_stores where created_by = auth.uid() and created_at > now() - interval '1 hour') >= 3 and not public.mt_is_staff() then
    perform public.mt__event('signup_throttle', 'medium', null, auth.uid()::text, null);
    return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  r := public.mt__make_store(auth.uid(), p_name, p_slug, p_phone, p_city, p_cats, false);
  if (r ->> 'ok')::boolean then perform public.mt__event('store_signup', 'low', (r ->> 'id')::uuid, auth.uid()::text, null); end if;
  return r;
end $$;

-- staff creates a store for a merchant who has no account yet; the merchant later enters the claim code to take it over
create or replace function public.mt_staff_create_store(p_name text, p_slug text, p_phone text, p_city text, p_cats uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.mt_is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  return public.mt__make_store(null, p_name, p_slug, p_phone, p_city, p_cats, true);
end $$;

create or replace function public.mt_claim_store(p_code text) returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.mt_stores; v_code text := lower(btrim(coalesce(p_code, '')));
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'auth_required'); end if;
  if (select count(*) from public.mt_sec_events where kind = 'claim_failed' and ref = auth.uid()::text and created_at > now() - interval '1 hour') >= 8 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  select * into s from public.mt_stores where claim_code = v_code and owner_id is null for update;
  if not found then
    perform public.mt__event('claim_failed', 'medium', null, auth.uid()::text, null);
    return jsonb_build_object('ok', false, 'error', 'bad_code'); end if;
  update public.mt_stores set owner_id = auth.uid(), claim_code = null where id = s.id;
  perform public.mt__log('store_claimed', 'store', s.id::text, null);
  return jsonb_build_object('ok', true, 'slug', s.slug);
end $$;

create or replace function public.mt_record_payment(p_store uuid, p_amount numeric, p_months integer, p_method text, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.mt_stores; v_end timestamptz;
begin
  if not public.mt_is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  if coalesce(p_months, 0) not between 1 and 36 or coalesce(p_amount, -1) < 0 then return jsonb_build_object('ok', false, 'error', 'bad_input'); end if;
  select * into s from public.mt_stores where id = p_store for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'no_store'); end if;
  v_end := greatest(now(), coalesce(s.paid_until, now())) + make_interval(days => 30 * p_months);
  update public.mt_stores set status = 'active', paid_until = v_end where id = s.id;
  insert into public.mt_payments(store_id, amount, months, method, note, period_end, recorded_by) values (s.id, p_amount, p_months, coalesce(p_method, 'cash'), left(p_note, 300), v_end, auth.uid());
  perform public.mt__log('payment', 'store', s.id::text, jsonb_build_object('amount', p_amount, 'months', p_months, 'until', v_end));
  return jsonb_build_object('ok', true, 'paid_until', v_end);
end $$;

create or replace function public.mt_set_store_state(p_store uuid, p_status text, p_trial_ends timestamptz default null, p_paid_until timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.mt_is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status not in ('pending', 'trial', 'active', 'suspended') then return jsonb_build_object('ok', false, 'error', 'bad_status'); end if;
  update public.mt_stores set status = p_status, trial_ends_at = coalesce(p_trial_ends, trial_ends_at), paid_until = coalesce(p_paid_until, paid_until) where id = p_store;
  return jsonb_build_object('ok', found);
end $$;

create or replace function public.mt_staff_add(p_email text, p_role text) returns jsonb language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if not public.mt_is_owner() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_role not in ('owner', 'staff') then return jsonb_build_object('ok', false, 'error', 'bad_role'); end if;
  select id into u from auth.users where lower(email) = lower(btrim(p_email));
  if u is null then return jsonb_build_object('ok', false, 'error', 'no_user'); end if;
  insert into public.mt_staff(user_id, role) values (u, p_role) on conflict (user_id) do update set role = excluded.role;
  perform public.mt__log('staff_add', 'user', u::text, jsonb_build_object('role', p_role));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.mt_set_setting(p_key text, p_value jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare lim jsonb := '{"price_month":[0,100000],"free_slots":[0,10000],"free_days":[0,365],"max_products":[1,5000],"max_stores_per_user":[1,20],"rate_phone_hour":[1,100],"rate_session_10min":[1,100],"rate_store_minute":[1,1000],"high_value_order":[1,10000000],"flood_orders_hour":[5,10000],"unusual_reg_hour":[1,1000]}';
begin
  if not public.mt_is_owner() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_key in ('signups_open', 'orders_require_login') then
    if jsonb_typeof(p_value) <> 'boolean' then return jsonb_build_object('ok', false, 'error', 'bad_value'); end if;
  elsif p_key = 'currency' then
    if jsonb_typeof(p_value) <> 'string' or length(p_value #>> '{}') not between 1 and 10 then return jsonb_build_object('ok', false, 'error', 'bad_value'); end if;
  elsif lim ? p_key then
    if jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric < (lim -> p_key ->> 0)::numeric or (p_value #>> '{}')::numeric > (lim -> p_key ->> 1)::numeric then
      return jsonb_build_object('ok', false, 'error', 'bad_value'); end if;
  else return jsonb_build_object('ok', false, 'error', 'unknown_key'); end if;
  insert into public.mt_settings(key, value, updated_by) values (p_key, p_value, auth.uid()) on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
  perform public.mt__log('setting', 'setting', p_key, jsonb_build_object('value', p_value));
  return jsonb_build_object('ok', true);
end $$;

-- ───────────────────────── security centre ─────────────────────────
create or replace function public.mt__finding(p_key text, p_sev text, p_cat text, p_title text, p_detail text, p_store uuid, p_ev jsonb, p_fix text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.mt_sec_findings where key = p_key and status = 'ignored') then
    update public.mt_sec_findings set last_seen = clock_timestamp() where key = p_key and status = 'ignored'; return; end if;
  insert into public.mt_sec_findings(key, severity, category, title, detail, store_id, evidence, fix, last_seen) values (p_key, p_sev, p_cat, p_title, p_detail, p_store, coalesce(p_ev, '{}'), p_fix, clock_timestamp())
  on conflict (key) where status = 'open' do update set severity = excluded.severity, title = excluded.title, detail = excluded.detail, evidence = excluded.evidence, fix = excluded.fix, last_seen = clock_timestamp();
end $$;

create or replace function public.mt_security_scan() returns jsonb language plpgsql security definer set search_path = public as $$
declare v_start timestamptz := clock_timestamp(); r record; closed integer; seen integer;
  allowed text[] := array['mt_home', 'mt_list_stores', 'mt_search', 'mt_store_page', 'mt_place_order', 'mt_public_config', 'mt_is_staff', 'mt_is_owner', 'mt_owns_store'];
begin
  if not (public.mt_is_staff() or coalesce(auth.role(), '') = 'service_role') then raise exception 'forbidden' using errcode = '42501'; end if;

  -- database: RLS, anon reachability
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and c.relname ~ '^mta?_' and not c.relrowsecurity loop
    perform public.mt__finding('rls_off:' || r.relname, 'critical', 'database', 'جدول بدون حماية الصفوف: ' || r.relname, 'أي شخص يستطيع قراءة هذا الجدول وتعديله. فعّل RLS فورًا.', null, jsonb_build_object('table', r.relname), 'enable_rls');
  end loop;
  for r in select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname ~ '^mta?_' and p.prosecdef and p.proname <> all (allowed) and has_function_privilege('anon', p.oid, 'execute') loop
    perform public.mt__finding('anon_fn:' || r.oid, 'high', 'database', 'دالة إدارية مكشوفة للزوار: ' || r.proname, 'هذه الدالة تعمل بصلاحيات مرتفعة وتستطيع أي جلسة غير مسجّلة استدعاءها.', null, jsonb_build_object('oid', r.oid, 'fn', r.proname), 'revoke_anon');
  end loop;
  for r in select c.oid, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind = 'r' and c.relname ~ '^mta?_' and c.relname <> 'mt_categories' and has_table_privilege('anon', c.oid, 'select,insert,update,delete') loop
    perform public.mt__finding('anon_tbl:' || r.relname, 'high', 'database', 'صلاحيات جدول مفتوحة للزوار: ' || r.relname, 'الزائر غير المسجّل يملك صلاحية مباشرة على الجدول (RLS وحده ليس كافيًا).', null, jsonb_build_object('table', r.relname), 'revoke_anon_table');
  end loop;

  -- orders / abuse
  for r in select s.id, s.name, count(*) n from public.mt_orders o join public.mt_stores s on s.id = o.store_id where o.created_at > now() - interval '1 hour' group by s.id, s.name having count(*) >= public.mt_setting_n('flood_orders_hour', 60) loop
    perform public.mt__finding('flood:' || r.id, 'high', 'orders', 'سيل طلبات غير طبيعي على «' || r.name || '»', r.n || ' طلبًا في آخر ساعة. قد تكون هجمة أو طلبات وهمية.', r.id, jsonb_build_object('orders_1h', r.n), 'pause_orders');
  end loop;
  for r in select s.id, s.name, count(*) n from public.mt_sec_events e join public.mt_stores s on s.id = e.store_id where e.kind like 'rate_limit%' and e.created_at > now() - interval '1 hour' group by s.id, s.name having count(*) >= 10 loop
    perform public.mt__finding('throttled:' || r.id, 'medium', 'orders', 'محاولات متكررة تم صدّها على «' || r.name || '»', r.n || ' محاولة طلب مرفوضة بسبب الحد الأقصى في آخر ساعة.', r.id, jsonb_build_object('blocked_1h', r.n), 'pause_orders');
  end loop;
  for r in select s.id, s.name, count(*) n from public.mt_orders o join public.mt_stores s on s.id = o.store_id where o.flag = 'high_value' and o.status = 'new' group by s.id, s.name loop
    perform public.mt__finding('high_value:' || r.id, 'medium', 'orders', 'طلبات بقيمة مرتفعة بانتظار المراجعة في «' || r.name || '»', r.n || ' طلب جديد فوق حدّ القيمة المرتفعة. تحقّق منها قبل التجهيز.', r.id, jsonb_build_object('orders', r.n), 'clear_flags');
  end loop;
  for r in select s.id, s.name, count(*) filter (where o.status = 'cancelled') c, count(*) n from public.mt_orders o join public.mt_stores s on s.id = o.store_id
            where o.created_at > now() - interval '7 days' group by s.id, s.name having count(*) >= 10 and count(*) filter (where o.status = 'cancelled') * 2 > count(*) loop
    perform public.mt__finding('cancelled:' || r.id, 'low', 'orders', 'أكثر من نصف الطلبات ملغاة في «' || r.name || '»', r.c || ' من ' || r.n || ' طلبات خلال أسبوع. مؤشر على مشكلة في المخزون أو الخدمة.', r.id, jsonb_build_object('cancelled', r.c, 'total', r.n), null);
  end loop;

  -- stores / accounts
  for r in select s.id, s.name, count(*) n from public.mt_products p join public.mt_stores s on s.id = p.store_id where p.active and p.price = 0 group by s.id, s.name loop
    perform public.mt__finding('zero_price:' || r.id, 'medium', 'stores', 'منتجات بسعر صفر في «' || r.name || '»', r.n || ' منتج فعّال سعره 0. غالبًا خطأ إدخال وقد يسبب خسارة.', r.id, jsonb_build_object('products', r.n), 'deactivate_zero_price');
  end loop;
  for r in select s.id, s.name from public.mt_stores s where s.owner_id is null and s.created_at < now() - interval '7 days' loop
    perform public.mt__finding('unclaimed:' || r.id, 'low', 'accounts', 'متجر «' || r.name || '» لم يُستلم من صاحبه منذ أكثر من أسبوع', 'رمز الاستلام ما زال سارياً ويمكن تسريبه. جدّد الرمز أو أوقف المتجر.', r.id, '{}', 'regen_claim');
  end loop;
  for r in select phone, count(*) n from public.mt_stores where status in ('trial', 'active') group by phone having count(*) >= 3 loop
    perform public.mt__finding('dup_phone:' || r.phone, 'medium', 'accounts', 'رقم واتساب واحد مستخدم في ' || r.n || ' متاجر', 'قد يكون تكرارًا أو حسابات وهمية. راجع المتاجر.', null, jsonb_build_object('phone', r.phone, 'stores', r.n), null);
  end loop;
  select count(*) into seen from public.mt_sec_events where kind = 'store_signup' and created_at > now() - interval '1 hour';
  if seen >= public.mt_setting_n('unusual_reg_hour', 10) then
    perform public.mt__finding('signup_burst', 'high', 'accounts', 'تسجيل متاجر بكثرة غير معتادة', seen || ' متجرًا جديدًا في آخر ساعة.', null, jsonb_build_object('signups_1h', seen), 'pause_signups');
  end if;
  select count(*) into seen from public.mt_sec_events where kind = 'claim_failed' and created_at > now() - interval '1 hour';
  if seen >= 10 then
    perform public.mt__finding('claim_guessing', 'high', 'accounts', 'محاولات تخمين رموز استلام المتاجر', seen || ' محاولة فاشلة في آخر ساعة.', null, jsonb_build_object('failed_1h', seen), null);
  end if;
  if not exists (select 1 from public.mt_staff where role = 'owner') then
    perform public.mt__finding('no_owner', 'critical', 'accounts', 'لا يوجد مالك للمنصة', 'لا أحد يستطيع تغيير الإعدادات أو إضافة موظفين.', null, '{}', null);
  elsif (select count(*) from public.mt_staff where role = 'owner') = 1 then
    perform public.mt__finding('single_owner', 'low', 'accounts', 'مالك واحد فقط للمنصة', 'إن فقدت هذا الحساب تفقد التحكم. أضف مالكًا احتياطيًا موثوقًا.', null, '{}', null);
  end if;

  -- settings
  if public.mt_setting_n('rate_phone_hour', 5) > 20 or public.mt_setting_n('rate_session_10min', 6) > 30 or public.mt_setting_n('rate_store_minute', 30) > 200 then
    perform public.mt__finding('weak_limits', 'medium', 'settings', 'حدود منع الإساءة مرتفعة جدًا', 'حدود الطلبات لكل رقم/جلسة/متجر أعلى من الموصى به، فتضعف الحماية.', null, '{}', 'reset_rate_limits');
  end if;
  if not coalesce((public.mt_setting('signups_open') #>> '{}')::boolean, true) then
    perform public.mt__finding('signups_paused', 'low', 'settings', 'تسجيل المتاجر الجديدة موقوف', 'لن يستطيع أحد فتح متجر جديد حتى تُعيد التفعيل من الإعدادات.', null, '{}', null);
  end if;

  -- retention + close what is no longer detected
  delete from public.mt_sec_events where created_at < now() - interval '60 days';
  update public.mt_sec_findings set status = 'resolved', resolved_at = now(), note = 'عولج تلقائيًا: لم يعد مرصودًا' where status = 'open' and last_seen < v_start;
  get diagnostics closed = row_count;
  return jsonb_build_object('ok', true, 'open', (select count(*) from public.mt_sec_findings where status = 'open'), 'auto_closed', closed);
end $$;

create or replace function public.mt_security_summary() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare sev jsonb; cat jsonb; score integer; lvl text; hours jsonb; kinds jsonb; w jsonb := '{"critical":40,"high":20,"medium":8,"low":2}';
begin
  if not public.mt_is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  select coalesce(jsonb_object_agg(severity, n), '{}') into sev from (select severity, count(*) n from public.mt_sec_findings where status = 'open' group by severity) x;
  select least(100, coalesce(sum(n * (w ->> severity)::integer), 0)) into score from (select severity, count(*) n from public.mt_sec_findings where status = 'open' group by severity) x;
  select coalesce(jsonb_object_agg(category, v), '{}') into cat from (
    select c category, least(100, coalesce((select sum((w ->> f.severity)::integer) from public.mt_sec_findings f where f.status = 'open' and f.category = c), 0)) v
      from unnest(array['database', 'orders', 'stores', 'accounts', 'settings']) c) x;
  lvl := case when score < 10 then 'safe' when score < 30 then 'watch' when score < 60 then 'high' else 'critical' end;
  select jsonb_agg(jsonb_build_object('h', to_char(g, 'HH24:00'),
      'events', (select count(*) from public.mt_sec_events e where e.created_at >= g and e.created_at < g + interval '1 hour' and e.severity <> 'low'),
      'orders', (select count(*) from public.mt_orders o where o.created_at >= g and o.created_at < g + interval '1 hour')) order by g) into hours
    from generate_series(date_trunc('hour', now()) - interval '23 hours', date_trunc('hour', now()), interval '1 hour') g;
  select coalesce(jsonb_object_agg(kind, n), '{}') into kinds from (select kind, count(*) n from public.mt_sec_events where created_at > now() - interval '24 hours' group by kind) x;
  return jsonb_build_object('score', score, 'level', lvl, 'open', sev, 'categories', cat, 'hourly', hours, 'kinds', kinds,
    'orders_24h', (select count(*) from public.mt_orders where created_at > now() - interval '24 hours'),
    'blocked_24h', (select count(*) from public.mt_sec_events where kind like 'rate_limit%' and created_at > now() - interval '24 hours'),
    'last_scan', (select max(last_seen) from public.mt_sec_findings),
    'stores', jsonb_build_object('total', (select count(*) from public.mt_stores), 'live', (select count(*) from public.mt_stores where public.mt_live(status, trial_ends_at, paid_until)),
      'pending', (select count(*) from public.mt_stores where status = 'pending'), 'suspended', (select count(*) from public.mt_stores where status = 'suspended'),
      'expiring_7d', (select count(*) from public.mt_stores where public.mt_live(status, trial_ends_at, paid_until) and coalesce(case when status = 'trial' then trial_ends_at else paid_until end, now()) < now() + interval '7 days')));
end $$;

create or replace function public.mt_security_resolve(p_id uuid, p_status text, p_note text) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.mt_is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status not in ('open', 'resolved', 'ignored') then return jsonb_build_object('ok', false, 'error', 'bad_status'); end if;
  update public.mt_sec_findings set status = p_status, note = left(p_note, 300), resolved_at = case when p_status = 'open' then null else now() end, resolved_by = auth.uid() where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  perform public.mt__log('finding_' || p_status, 'finding', p_id::text, jsonb_build_object('note', left(p_note, 300)));
  return jsonb_build_object('ok', true);
exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'already_open');
end $$;

create or replace function public.mt_security_fix(p_id uuid) returns jsonb language plpgsql security definer set search_path = public as $$
declare f public.mt_sec_findings; t text; d jsonb := '{"price_month":100,"rate_phone_hour":5,"rate_session_10min":6,"rate_store_minute":30}'; k text;
begin
  if not public.mt_is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into f from public.mt_sec_findings where id = p_id and status = 'open';
  if not found then return jsonb_build_object('ok', false, 'error', 'not_open'); end if;
  case f.fix
    when 'enable_rls' then
      t := f.evidence ->> 'table';
      if t !~ '^mta?_[a-z_]+$' or to_regclass('public.' || t) is null then return jsonb_build_object('ok', false, 'error', 'bad_target'); end if;
      execute format('alter table public.%I enable row level security', t);
    when 'revoke_anon' then
      if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where p.oid = (f.evidence ->> 'oid')::oid and n.nspname = 'public' and p.proname ~ '^mta?_') then return jsonb_build_object('ok', false, 'error', 'bad_target'); end if;
      execute format('revoke all on function %s from public, anon', ((f.evidence ->> 'oid')::oid)::regprocedure);
    when 'revoke_anon_table' then
      t := f.evidence ->> 'table';
      if t !~ '^mta?_[a-z_]+$' or to_regclass('public.' || t) is null then return jsonb_build_object('ok', false, 'error', 'bad_target'); end if;
      execute format('revoke all on table public.%I from anon, public', t);
    when 'pause_orders' then update public.mt_stores set accepts_orders = false where id = f.store_id;
    when 'clear_flags' then update public.mt_orders set flag = null where store_id = f.store_id and flag = 'high_value';
    when 'deactivate_zero_price' then update public.mt_products set active = false where store_id = f.store_id and price = 0;
    when 'regen_claim' then update public.mt_stores set claim_code = encode(extensions.gen_random_bytes(6), 'hex') where id = f.store_id and owner_id is null;
    when 'pause_signups' then
      if not public.mt_is_owner() then raise exception 'forbidden' using errcode = '42501'; end if;
      update public.mt_settings set value = 'false', updated_at = now(), updated_by = auth.uid() where key = 'signups_open';
    when 'reset_rate_limits' then
      if not public.mt_is_owner() then raise exception 'forbidden' using errcode = '42501'; end if;
      for k in select jsonb_object_keys(d) loop
        if k <> 'price_month' then update public.mt_settings set value = d -> k, updated_at = now(), updated_by = auth.uid() where key = k; end if;
      end loop;
    else return jsonb_build_object('ok', false, 'error', 'no_fix');
  end case;
  update public.mt_sec_findings set status = 'resolved', resolved_at = now(), resolved_by = auth.uid(), note = 'أُصلح تلقائيًا (' || f.fix || ')' where id = f.id;
  perform public.mt__log('finding_fix', 'finding', f.id::text, jsonb_build_object('fix', f.fix, 'key', f.key));
  return jsonb_build_object('ok', true, 'fix', f.fix);
end $$;

-- ───────────────────────── function grants ─────────────────────────
-- everything closed by default; only the visitor RPCs are open to anon
do $$ declare r record; begin
  for r in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'mt\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
    if r.proname in ('mt_home', 'mt_list_stores', 'mt_search', 'mt_store_page', 'mt_place_order', 'mt_public_config') then
      execute format('grant execute on function %s to anon, authenticated', r.sig);
    elsif r.proname in ('mt_create_store', 'mt_claim_store', 'mt_owns_store', 'mt_is_staff', 'mt_is_owner', 'mt_staff_create_store', 'mt_record_payment', 'mt_set_store_state',
                        'mt_staff_add', 'mt_set_setting', 'mt_security_scan', 'mt_security_summary', 'mt_security_resolve', 'mt_security_fix') then
      execute format('grant execute on function %s to authenticated', r.sig);
    end if;
  end loop;
end $$;
-- public RPCs call these helpers while running as the (definer) owner; policies call the helpers as the caller
grant execute on function public.mt_owns_store(uuid), public.mt_is_staff(), public.mt_is_owner() to anon;
grant execute on function public.mt__valid_theme(jsonb), public.mt_norm(text), public.mt_phone(text), public.mt_live(text, timestamptz, timestamptz) to anon, authenticated;

-- ───────────────────────── storage (product / store images) ─────────────────────────
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
    values ('mtajer-media', 'mtajer-media', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do update set public = true, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];
    begin
      create policy mt_media_write on storage.objects for insert to authenticated
        with check (bucket_id = 'mtajer-media' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' and public.mt_owns_store(((storage.foldername(name))[1])::uuid));
      create policy mt_media_update on storage.objects for update to authenticated
        using (bucket_id = 'mtajer-media' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' and public.mt_owns_store(((storage.foldername(name))[1])::uuid));
      create policy mt_media_delete on storage.objects for delete to authenticated
        using (bucket_id = 'mtajer-media' and (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$' and public.mt_owns_store(((storage.foldername(name))[1])::uuid));
    exception when duplicate_object then null; end;
  end if;
end $$;
