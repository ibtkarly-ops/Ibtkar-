-- متاجر | MTAJER — app layer (customers): profiles (Google sign-in + phone), favourites, order history, merchant stats.
-- Additive to 20261204000000_mtajer_core.sql. Everything here is for SIGNED-IN users only; nothing is opened to anon.

create table if not exists public.mt_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text check (length(full_name) <= 80),
  phone text check (phone is null or phone ~ '^[0-9]{9,15}$'),
  avatar_url text check (avatar_url is null or avatar_url ~ '^https://'),
  city text check (length(city) <= 40),
  address text check (length(address) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.mt_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  store_id uuid not null references public.mt_stores(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, store_id)
);
create index if not exists mt_favorites_store on public.mt_favorites(store_id);

do $$ declare t text; begin
  foreach t in array array['mt_profiles', 'mt_favorites'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, public, authenticated', t);
    execute format('grant select on table public.%I to authenticated', t);
  end loop;
end $$;
do $$ begin
  create policy prof_read on public.mt_profiles for select to authenticated using (user_id = auth.uid() or public.mt_is_staff());
  create policy fav_read on public.mt_favorites for select to authenticated using (user_id = auth.uid());
exception when duplicate_object then null; end $$;

-- the signed-in person: creates the profile on first use from what Google gave us (name, photo)
create or replace function public.mta_my_profile() returns jsonb language plpgsql security definer set search_path = public as $$
declare u record; p public.mt_profiles; v_name text; v_avatar text;
begin
  if auth.uid() is null then return null; end if;
  select id, email, raw_user_meta_data m into u from auth.users where id = auth.uid();
  v_name := left(coalesce(nullif(u.m ->> 'full_name', ''), nullif(u.m ->> 'name', ''), split_part(coalesce(u.email, ''), '@', 1)), 80);
  v_avatar := coalesce(nullif(u.m ->> 'avatar_url', ''), nullif(u.m ->> 'picture', ''));
  if v_avatar !~ '^https://' then v_avatar := null; end if;
  insert into public.mt_profiles(user_id, full_name, avatar_url) values (auth.uid(), v_name, v_avatar) on conflict (user_id) do nothing;
  select * into p from public.mt_profiles where user_id = auth.uid();
  return jsonb_build_object('user_id', p.user_id, 'email', u.email, 'full_name', p.full_name, 'phone', p.phone, 'has_phone', p.phone is not null,
    'avatar_url', p.avatar_url, 'city', p.city, 'address', p.address, 'is_staff', public.mt_is_staff(), 'is_owner', public.mt_is_owner(),
    'fav_ids', coalesce((select jsonb_agg(store_id) from public.mt_favorites where user_id = auth.uid()), '[]'::jsonb),
    'owns_store', exists (select 1 from public.mt_stores where owner_id = auth.uid()));
end $$;

create or replace function public.mta_save_profile(p_name text, p_phone text, p_city text, p_address text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_phone text := public.mt_phone(p_phone); v_name text := btrim(coalesce(p_name, ''));
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'auth_required'); end if;
  if length(v_name) not between 2 and 80 then return jsonb_build_object('ok', false, 'error', 'bad_name'); end if;
  if v_phone is null then return jsonb_build_object('ok', false, 'error', 'bad_phone'); end if;
  if length(coalesce(p_city, '')) > 40 or length(coalesce(p_address, '')) > 200 then return jsonb_build_object('ok', false, 'error', 'too_long'); end if;
  insert into public.mt_profiles(user_id, full_name, phone, city, address) values (auth.uid(), v_name, v_phone, nullif(btrim(coalesce(p_city, '')), ''), nullif(btrim(coalesce(p_address, '')), ''))
  on conflict (user_id) do update set full_name = excluded.full_name, phone = excluded.phone, city = excluded.city, address = excluded.address, updated_at = now();
  return jsonb_build_object('ok', true, 'phone', v_phone);
end $$;

create or replace function public.mta_toggle_fav(p_store uuid) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'auth_required'); end if;
  if not exists (select 1 from public.mt_stores where id = p_store) then return jsonb_build_object('ok', false, 'error', 'no_store'); end if;
  if exists (select 1 from public.mt_favorites where user_id = auth.uid() and store_id = p_store) then
    delete from public.mt_favorites where user_id = auth.uid() and store_id = p_store; return jsonb_build_object('ok', true, 'fav', false);
  end if;
  if (select count(*) from public.mt_favorites where user_id = auth.uid()) >= 200 then return jsonb_build_object('ok', false, 'error', 'limit'); end if;
  insert into public.mt_favorites(user_id, store_id) values (auth.uid(), p_store);
  return jsonb_build_object('ok', true, 'fav', true);
end $$;

create or replace function public.mta_my_favs() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.mt__card(s.id) - 'phone' order by f.created_at desc), '[]'::jsonb)
    from public.mt_favorites f join public.mt_stores s on s.id = f.store_id
   where f.user_id = auth.uid() and public.mt_live(s.status, s.trial_ends_at, s.paid_until)
$$;

-- order history of the signed-in customer (live status, so the customer can follow the order)
create or replace function public.mta_my_orders(p_limit integer default 50) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x.created_at desc), '[]'::jsonb) from (
    select o.id, o.order_no, o.status, o.items, o.subtotal, o.delivery_fee, o.total, o.created_at, o.updated_at,
           jsonb_build_object('slug', s.slug, 'name', s.name, 'phone', s.phone, 'color', s.color, 'logo_url', s.logo_url) as store
      from public.mt_orders o join public.mt_stores s on s.id = o.store_id
     where o.user_id = auth.uid() order by o.created_at desc limit greatest(1, least(coalesce(p_limit, 50), 100))) x
$$;

-- merchant analytics for one store (owner or staff)
create or replace function public.mta_store_stats(p_store uuid, p_days integer default 30) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d integer := greatest(1, least(coalesce(p_days, 30), 365)); since timestamptz;
begin
  if not public.mt_owns_store(p_store) then raise exception 'forbidden' using errcode = '42501'; end if;
  since := date_trunc('day', now()) - make_interval(days => d - 1);
  return jsonb_build_object('days', d,
    'orders', (select count(*) from public.mt_orders where store_id = p_store and created_at >= since and status <> 'cancelled'),
    'revenue', (select coalesce(sum(total), 0) from public.mt_orders where store_id = p_store and created_at >= since and status in ('confirmed', 'preparing', 'delivered')),
    'delivered', (select count(*) from public.mt_orders where store_id = p_store and created_at >= since and status = 'delivered'),
    'cancelled', (select count(*) from public.mt_orders where store_id = p_store and created_at >= since and status = 'cancelled'),
    'customers', (select count(distinct phone) from public.mt_orders where store_id = p_store and created_at >= since),
    'repeat_customers', (select count(*) from (select phone from public.mt_orders where store_id = p_store and created_at >= since group by phone having count(*) > 1) r),
    'by_day', (select coalesce(jsonb_agg(jsonb_build_object('d', to_char(g, 'MM-DD'), 'orders', (select count(*) from public.mt_orders o where o.store_id = p_store and o.status <> 'cancelled' and o.created_at >= g and o.created_at < g + interval '1 day'),
        'revenue', (select coalesce(sum(o.total), 0) from public.mt_orders o where o.store_id = p_store and o.status in ('confirmed', 'preparing', 'delivered') and o.created_at >= g and o.created_at < g + interval '1 day')) order by g), '[]'::jsonb)
      from generate_series(since, date_trunc('day', now()), interval '1 day') g),
    'top', (select coalesce(jsonb_agg(t), '[]'::jsonb) from (select i ->> 'name' as name, sum((i ->> 'q')::integer) as qty, sum((i ->> 'q')::integer * (i ->> 'price')::numeric) as revenue
        from public.mt_orders o, jsonb_array_elements(o.items) i where o.store_id = p_store and o.created_at >= since and o.status <> 'cancelled'
        group by 1 order by qty desc, revenue desc limit 5) t),
    'favorites', (select count(*) from public.mt_favorites where store_id = p_store));
end $$;

do $$ declare r record; begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'mta\_%' loop
    execute format('revoke all on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end $$;
