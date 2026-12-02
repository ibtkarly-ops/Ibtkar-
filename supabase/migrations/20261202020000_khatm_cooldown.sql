-- ختم v3: فترة انتظار بين الأختام (افتراضي 5 ساعات) — تُطبَّق في القاعدة مش في الواجهة
alter table public.khatm_shops add column if not exists cooldown_hours int not null default 5 check (cooldown_hours between 0 and 72);
alter table public.khatm_visits drop constraint if exists khatm_visits_kind_check;
alter table public.khatm_visits add constraint khatm_visits_kind_check check (kind in ('stamp','reward','welcome'));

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
  if cid is not null and w > 0 then insert into khatm_visits(shop_id, customer_id, kind) values (s.id, cid, 'welcome'); end if;
  select * into c from khatm_customers where shop_id = s.id and phone = ph;
  return json_build_object('name', c.name, 'stamps', c.stamps, 'rewards', c.rewards, 'needed', s.stamps_needed, 'welcome', cid is not null and w > 0,
    'next_at', (select max(at) + make_interval(hours => s.cooldown_hours) from khatm_visits where customer_id = c.id and kind = 'stamp' having max(at) + make_interval(hours => s.cooldown_hours) > now()));
end $$;

create or replace function public.khatm_card(p_slug text, p_phone text)
returns json language sql security definer set search_path = public stable as $$
  select json_build_object('name', c.name, 'stamps', c.stamps, 'rewards', c.rewards, 'needed', s.stamps_needed,
    'next_at', (select max(at) + make_interval(hours => s.cooldown_hours) from khatm_visits where customer_id = c.id and kind = 'stamp' having max(at) + make_interval(hours => s.cooldown_hours) > now()))
  from khatm_shops s join khatm_customers c on c.shop_id = s.id
  where s.slug = p_slug and c.phone = khatm_norm_phone(p_phone)
$$;

create or replace function public.khatm_stamp(p_phone text, p_claim boolean default false, p_name text default null)
returns json language plpgsql security definer set search_path = public as $$
declare s public.khatm_shops; c public.khatm_customers; ph text := khatm_norm_phone(p_phone); created boolean := false; nxt timestamptz;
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
    select max(at) + make_interval(hours => s.cooldown_hours) into nxt from khatm_visits where customer_id = c.id and kind = 'stamp';
    if nxt is not null and nxt > now() then raise exception 'too_soon:%', ceil(extract(epoch from (nxt - now())) / 60)::int; end if;
    update khatm_customers set stamps = stamps + 1, last_visit = now() where id = c.id returning * into c;
    insert into khatm_visits(shop_id, customer_id, kind) values (s.id, c.id, 'stamp');
  end if;
  return json_build_object('name', c.name, 'stamps', c.stamps, 'rewards', c.rewards, 'needed', s.stamps_needed, 'created', created,
    'next_at', case when p_claim or s.cooldown_hours = 0 then null else now() + make_interval(hours => s.cooldown_hours) end);
end $$;

revoke all on function public.khatm_stamp(text,boolean,text) from public, anon;
grant execute on function public.khatm_stamp(text,boolean,text) to authenticated;
grant execute on function public.khatm_join(text,text,text), public.khatm_card(text,text) to anon, authenticated;
