-- ختم v2: توحيد الأرقام (ليبيا + أرقام عربية)، ختم ترحيبي، وتسجيل تلقائي عند الختم
alter table public.khatm_shops add column if not exists welcome_stamps int not null default 1 check (welcome_stamps between 0 and 3);

create or replace function public.khatm_norm_phone(p text) returns text
language sql immutable set search_path = public as $$
  select case
    when d ~ '^00' then substr(d, 3)
    when d ~ '^0[0-9]{9}$' then '218' || substr(d, 2)
    when d ~ '^9[0-9]{8}$' then '218' || d
    else d end
  from (select regexp_replace(translate(coalesce(p,''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[^0-9]', '', 'g') d) s
$$;

create or replace function public.khatm_join(p_slug text, p_name text, p_phone text)
returns json language plpgsql security definer set search_path = public as $$
declare s public.khatm_shops; c public.khatm_customers; ph text := khatm_norm_phone(p_phone); cid uuid; w int; nm text := left(trim(coalesce(p_name,'')), 40);
begin
  select * into s from khatm_shops where slug = p_slug;
  if not found then raise exception 'shop_not_found'; end if;
  if ph !~ '^[0-9]{8,15}$' then raise exception 'bad_phone'; end if;
  if nm = '' then nm := 'زبون'; end if;
  w := least(s.welcome_stamps, s.stamps_needed - 1);
  insert into khatm_customers(shop_id, name, phone, stamps, last_visit) values (s.id, nm, ph, w, case when w > 0 then now() end)
    on conflict (shop_id, phone) do nothing returning id into cid;
  if cid is not null and w > 0 then insert into khatm_visits(shop_id, customer_id, kind) values (s.id, cid, 'stamp'); end if;
  select * into c from khatm_customers where shop_id = s.id and phone = ph;
  return json_build_object('name', c.name, 'stamps', c.stamps, 'rewards', c.rewards, 'needed', s.stamps_needed, 'welcome', cid is not null and w > 0);
end $$;

create or replace function public.khatm_card(p_slug text, p_phone text)
returns json language sql security definer set search_path = public stable as $$
  select json_build_object('name', c.name, 'stamps', c.stamps, 'rewards', c.rewards, 'needed', s.stamps_needed)
  from khatm_shops s join khatm_customers c on c.shop_id = s.id
  where s.slug = p_slug and c.phone = khatm_norm_phone(p_phone)
$$;

drop function if exists public.khatm_stamp(text, boolean);
create or replace function public.khatm_stamp(p_phone text, p_claim boolean default false, p_name text default null)
returns json language plpgsql security definer set search_path = public as $$
declare s public.khatm_shops; c public.khatm_customers; ph text := khatm_norm_phone(p_phone); created boolean := false;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into s from khatm_shops where owner = auth.uid();
  if not found then raise exception 'no_shop'; end if;
  if ph !~ '^[0-9]{8,15}$' then raise exception 'bad_phone'; end if;
  select * into c from khatm_customers where shop_id = s.id and phone = ph for update;
  if not found then
    if p_claim then raise exception 'customer_not_found'; end if;
    insert into khatm_customers(shop_id, name, phone) values (s.id, coalesce(nullif(left(trim(coalesce(p_name,'')),40),''), 'زبون'), ph) returning * into c;
    created := true;
  end if;
  if p_claim then
    if c.stamps < s.stamps_needed then raise exception 'not_enough_stamps'; end if;
    update khatm_customers set stamps = stamps - s.stamps_needed, rewards = rewards + 1, last_visit = now() where id = c.id returning * into c;
    insert into khatm_visits(shop_id, customer_id, kind) values (s.id, c.id, 'reward');
  else
    if c.stamps >= s.stamps_needed then raise exception 'card_full'; end if;
    update khatm_customers set stamps = stamps + 1, last_visit = now() where id = c.id returning * into c;
    insert into khatm_visits(shop_id, customer_id, kind) values (s.id, c.id, 'stamp');
  end if;
  return json_build_object('name', c.name, 'stamps', c.stamps, 'rewards', c.rewards, 'needed', s.stamps_needed, 'created', created);
end $$;

revoke all on function public.khatm_stamp(text,boolean,text), public.khatm_norm_phone(text) from public, anon;
grant execute on function public.khatm_stamp(text,boolean,text) to authenticated;
grant execute on function public.khatm_join(text,text,text), public.khatm_card(text,text) to anon, authenticated;
