-- Minimal replica of the Supabase pieces the assistants migration touches (column lists and CHECKs copied from production).
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub', '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

create table public.profiles (id uuid primary key, full_name text, role text not null default 'customer', status text not null default 'active', created_at timestamptz default now());
create table public.platform_settings (key text primary key, value text, updated_at timestamptz default now(), updated_by uuid);
create table public.audit_logs (id bigint generated always as identity primary key, actor_id uuid, action text, entity text, meta jsonb, created_at timestamptz default now());
create table public.security_rate (k text primary key, win_start timestamptz not null, n int not null);
create table public.websites (id uuid primary key default gen_random_uuid(), owner_id uuid, name text, site_type text, status text default 'draft', url text, config jsonb default '{}',
  created_at timestamptz default now(), updated_at timestamptz default now(), org_id uuid, slug text, subdomain text);
create table public.website_versions (id uuid primary key default gen_random_uuid(), website_id uuid, version int, snapshot jsonb, note text, created_by uuid, created_at timestamptz default now());
create table public.site_orders (id uuid primary key default gen_random_uuid(), website_id uuid, order_no int, ref text, customer_name text, customer_phone text, note text, items jsonb, total numeric,
  currency text, status text not null default 'new' check (status = any (array['new','confirmed','preparing','delivered','cancelled'])), stock_short boolean, session text,
  created_at timestamptz default now(), updated_at timestamptz default now(), subtotal numeric, discount numeric, coupon text, customer_id uuid, source text);
create table public.site_bookings (id uuid primary key default gen_random_uuid(), website_id uuid, booking_no int, service text, options jsonb, slot_date date, start_min int, dur_min int,
  customer_name text, customer_phone text, address text, note text, price numeric, currency text,
  status text not null default 'pending' check (status = any (array['pending','confirmed','in_progress','completed','cancelled','rejected'])),
  session text, created_at timestamptz default now(), updated_at timestamptz default now(), resource_id uuid, party int, coupon text, discount numeric, customer_id uuid);
create table public.site_customers (id uuid primary key default gen_random_uuid(), website_id uuid, name text, phone text, phone_key text, pw_hash text, failed int default 0, locked_until timestamptz,
  created_at timestamptz default now(), last_login timestamptz);
create table public.site_invoices (id uuid primary key default gen_random_uuid(), website_id uuid, invoice_no int, source text, source_id uuid, customer_id uuid, customer_name text, customer_phone text,
  lines jsonb, subtotal numeric, discount numeric, tax_pct numeric, tax numeric, total numeric, paid numeric not null default 0, currency text,
  status text not null default 'issued' check (status = any (array['issued','partial','paid','void'])), due_date date, note text, void_reason text, prefix text,
  created_at timestamptz default now(), updated_at timestamptz default now(), paid_at timestamptz);
create table public.site_coupons (id uuid primary key default gen_random_uuid(), website_id uuid, code text, kind text check (kind = any (array['pct','fixed'])), value numeric, min_total numeric,
  max_uses int, used int default 0, per_phone boolean, scope text, valid_from date, valid_to date, active boolean default true, created_at timestamptz default now());
create table public.site_stock (website_id uuid, item_key text, qty int, updated_at timestamptz default now(), primary key (website_id, item_key));
create table public.site_events (id bigint generated always as identity primary key, website_id uuid, path text, referrer text, device text, country text, visitor text,
  created_at timestamptz default now(), event text, item text, value numeric, session text);
create table public.service_requests (id uuid primary key default gen_random_uuid(), user_id uuid, kind text, status text);
create table public.subscription_orders (id uuid primary key default gen_random_uuid(), user_id uuid, status text);
create table public.mcp_tokens (user_id uuid primary key references public.profiles(id) on delete cascade, hash text not null unique, created_at timestamptz not null default now(), last_used timestamptz);
create table public.test_plans (uid uuid primary key, code text not null);

-- stand-ins for functions that are too big to replicate (production owns the real ones)
create function public._plan_limits(p_uid uuid) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('code', coalesce((select code from public.test_plans where uid = p_uid), 'free'), 'name_ar', 'باقة', 'name_en', 'Plan', 'sites', 3, 'edits', 5, 'ai', true, 'ends_at', null) $$;
create function public._edits_used(p_uid uuid) returns int language sql stable security definer set search_path to 'public' as $$ select 2 $$;
revoke execute on function public._plan_limits(uuid), public._edits_used(uuid) from public, anon, authenticated;

-- real definitions copied from production
create function public.sec_rate_hit(p_key text, p_window_s integer, p_max integer) returns boolean language plpgsql security definer set search_path to '' as $$
declare r public.security_rate;
begin
  insert into public.security_rate as s (k, win_start, n) values (left(p_key, 200), now(), 1)
  on conflict (k) do update set
    win_start = case when s.win_start < now() - make_interval(secs => p_window_s) then now() else s.win_start end,
    n = case when s.win_start < now() - make_interval(secs => p_window_s) then 1 else s.n + 1 end
  returning * into r;
  return r.n <= p_max;
end $$;
create function public.sec_aal_ok() returns boolean language sql stable security definer set search_path to '' as $$
  select coalesce((select ps.value from public.platform_settings ps where ps.key = 'security.require_mfa'), 'off') <> 'on' or coalesce(auth.jwt() ->> 'aal', '') = 'aal2' $$;
create function public.is_admin() returns boolean language sql stable security definer set search_path to '' as $$
  select exists(select 1 from public.profiles where id = (select auth.uid()) and role in ('super_admin','admin') and status = 'active') and public.sec_aal_ok() $$;
create function public.is_super() returns boolean language sql stable security definer set search_path to '' as $$
  select exists(select 1 from public.profiles where id = (select auth.uid()) and role = 'super_admin' and status = 'active') and public.sec_aal_ok() $$;
revoke execute on function public.sec_rate_hit(text, integer, integer) from public, anon, authenticated;

-- the platform's reserved names, as 20261210000000_reserved_subdomains.sql leaves them in production (the OAuth migration extends this list)
create function public.reserved_slugs() returns text[] language sql immutable set search_path to 'public' as $$
  select array['www','app','api','admin','mail','smtp','ftp','dashboard','status','support','help','blog','cdn','static','assets','login','register','ibtikar','ibtkar','sites','dev',
    'test','staging','billing','pay','docs','ns1','ns2','root','email','webmail','auth','khatm','khatmat'];
$$;
create function public.slug_ok(p text) returns boolean language sql immutable set search_path to 'public' as $$
  select p ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$' and p !~ '--' and p <> all (public.reserved_slugs());
$$;
