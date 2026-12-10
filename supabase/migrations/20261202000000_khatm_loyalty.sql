-- ختم: بطاقات ولاء (جداول مستقلة بادئتها khatm_ ولا تلمس جداول ابتكار)
create table if not exists public.khatm_shops(
  id uuid primary key default gen_random_uuid(),
  owner uuid not null unique default auth.uid() references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,30}$'),
  name text not null check (char_length(name) between 2 and 40),
  emoji text not null default '☕' check (char_length(emoji) <= 8),
  color text not null default '#0f9d6b' check (color ~ '^#[0-9a-fA-F]{6}$'),
  stamps_needed int not null default 6 check (stamps_needed between 3 and 12),
  reward text not null default 'مشروب مجاني' check (char_length(reward) <= 60),
  message text not null default '' check (char_length(message) <= 140),
  logo_url text check (logo_url is null or logo_url ~ '^https://'),
  created_at timestamptz not null default now()
);
create table if not exists public.khatm_customers(
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.khatm_shops(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  phone text not null check (phone ~ '^[0-9+]{8,16}$'),
  stamps int not null default 0 check (stamps >= 0),
  rewards int not null default 0 check (rewards >= 0),
  last_visit timestamptz,
  created_at timestamptz not null default now(),
  unique(shop_id, phone)
);
create table if not exists public.khatm_visits(
  id bigint generated always as identity primary key,
  shop_id uuid not null references public.khatm_shops(id) on delete cascade,
  customer_id uuid not null references public.khatm_customers(id) on delete cascade,
  kind text not null check (kind in ('stamp','reward')),
  at timestamptz not null default now()
);
create index if not exists khatm_customers_shop_idx on public.khatm_customers(shop_id);
create index if not exists khatm_visits_shop_idx on public.khatm_visits(shop_id, at desc);
create index if not exists khatm_visits_customer_idx on public.khatm_visits(customer_id);

alter table public.khatm_shops enable row level security;
alter table public.khatm_customers enable row level security;
alter table public.khatm_visits enable row level security;

create policy khatm_shops_read on public.khatm_shops for select using (true);
create policy khatm_shops_ins on public.khatm_shops for insert to authenticated with check (owner = (select auth.uid()));
create policy khatm_shops_upd on public.khatm_shops for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy khatm_shops_del on public.khatm_shops for delete to authenticated using (owner = (select auth.uid()));
create policy khatm_cust_read on public.khatm_customers for select to authenticated
  using (exists (select 1 from public.khatm_shops s where s.id = shop_id and s.owner = (select auth.uid())));
create policy khatm_visits_read on public.khatm_visits for select to authenticated
  using (exists (select 1 from public.khatm_shops s where s.id = shop_id and s.owner = (select auth.uid())));

-- الزبون ينضم (بدون حساب)
create or replace function public.khatm_join(p_slug text, p_name text, p_phone text)
returns json language plpgsql security definer set search_path = public as $$
declare s public.khatm_shops; c public.khatm_customers; ph text := regexp_replace(coalesce(p_phone,''), '[^0-9+]', '', 'g');
begin
  select * into s from khatm_shops where slug = p_slug;
  if not found then raise exception 'shop_not_found'; end if;
  if ph !~ '^[0-9+]{8,16}$' then raise exception 'bad_phone'; end if;
  insert into khatm_customers(shop_id, name, phone) values (s.id, left(trim(coalesce(p_name,'')),40), ph)
    on conflict (shop_id, phone) do nothing;
  select * into c from khatm_customers where shop_id = s.id and phone = ph;
  return json_build_object('name', c.name, 'stamps', c.stamps, 'rewards', c.rewards, 'needed', s.stamps_needed);
end $$;

-- الزبون يشوف رصيده
create or replace function public.khatm_card(p_slug text, p_phone text)
returns json language sql security definer set search_path = public stable as $$
  select json_build_object('name', c.name, 'stamps', c.stamps, 'rewards', c.rewards, 'needed', s.stamps_needed)
  from khatm_shops s join khatm_customers c on c.shop_id = s.id
  where s.slug = p_slug and c.phone = regexp_replace(coalesce(p_phone,''), '[^0-9+]', '', 'g')
$$;

-- صاحب المحل يختم أو يصرف الهدية
create or replace function public.khatm_stamp(p_phone text, p_claim boolean default false)
returns json language plpgsql security definer set search_path = public as $$
declare s public.khatm_shops; c public.khatm_customers; ph text := regexp_replace(coalesce(p_phone,''), '[^0-9+]', '', 'g');
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into s from khatm_shops where owner = auth.uid();
  if not found then raise exception 'no_shop'; end if;
  select * into c from khatm_customers where shop_id = s.id and phone = ph for update;
  if not found then raise exception 'customer_not_found'; end if;
  if p_claim then
    if c.stamps < s.stamps_needed then raise exception 'not_enough_stamps'; end if;
    update khatm_customers set stamps = stamps - s.stamps_needed, rewards = rewards + 1, last_visit = now() where id = c.id returning * into c;
    insert into khatm_visits(shop_id, customer_id, kind) values (s.id, c.id, 'reward');
  else
    if c.stamps >= s.stamps_needed then raise exception 'card_full'; end if;
    update khatm_customers set stamps = stamps + 1, last_visit = now() where id = c.id returning * into c;
    insert into khatm_visits(shop_id, customer_id, kind) values (s.id, c.id, 'stamp');
  end if;
  return json_build_object('name', c.name, 'stamps', c.stamps, 'rewards', c.rewards, 'needed', s.stamps_needed);
end $$;

revoke all on function public.khatm_join(text,text,text), public.khatm_card(text,text), public.khatm_stamp(text,boolean) from public;
grant execute on function public.khatm_join(text,text,text), public.khatm_card(text,text) to anon, authenticated;
grant execute on function public.khatm_stamp(text,boolean) to authenticated;

-- شعارات المحلات (باكت عام، صور فقط، 512KB)
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('khatm-logos','khatm-logos', true, 524288, array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;
create policy khatm_logo_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'khatm-logos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy khatm_logo_upd on storage.objects for update to authenticated
  using (bucket_id = 'khatm-logos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy khatm_logo_del on storage.objects for delete to authenticated
  using (bucket_id = 'khatm-logos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- الختم لصاحب المحل المسجّل فقط
revoke execute on function public.khatm_stamp(text,boolean) from anon;
