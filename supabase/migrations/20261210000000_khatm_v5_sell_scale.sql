-- ختم v5: جاهز للبيع (25 د.ل/شهر) — خطط يفرضها النظام، أدمن، فترة بين الأختام بالدقائق (افتراضي: بلا انتظار)،
-- حماية الأعمدة، إعدادات قابلة للتعديل، فهارس للتوسع. آمن لإعادة التشغيل (idempotent).

-- ---------- أعمدة ----------
alter table public.khatm_shops add column if not exists status text not null default 'active' check (status in ('active','suspended'));
alter table public.khatm_shops add column if not exists plan text not null default 'free' check (plan in ('free','pro'));
alter table public.khatm_shops add column if not exists plan_until timestamptz;
alter table public.khatm_shops add column if not exists cooldown_minutes int not null default 0 check (cooldown_minutes between 0 and 1440);
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema='public' and table_name='khatm_shops' and column_name='cooldown_hours') then
    update public.khatm_shops set cooldown_minutes = case when cooldown_hours = 5 then 0 else least(cooldown_hours * 60, 1440) end;
  end if;
end $$;

alter table public.khatm_visits drop constraint if exists khatm_visits_kind_check;
alter table public.khatm_visits add constraint khatm_visits_kind_check check (kind in ('stamp','reward','welcome'));

-- ---------- فهارس للتوسع ----------
create index if not exists khatm_visits_cust_kind_idx on public.khatm_visits(customer_id, kind, at desc);
create index if not exists khatm_customers_last_idx on public.khatm_customers(shop_id, last_visit desc nulls last);
create index if not exists khatm_customers_created_idx on public.khatm_customers(shop_id, created_at desc);

-- ---------- الإعدادات (يعدّلها الأدمن، لا شي مكتوب في الكود) ----------
create table if not exists public.khatm_settings(
  key text primary key,
  value text not null default '' check (char_length(value) <= 200),
  updated_at timestamptz not null default now()
);
alter table public.khatm_settings enable row level security;
drop policy if exists khatm_settings_read on public.khatm_settings;
create policy khatm_settings_read on public.khatm_settings for select to anon, authenticated
  using (key in ('price_pro','free_limit','contact_whatsapp','contact_text'));
insert into public.khatm_settings(key, value) values ('price_pro','25'),('free_limit','50'),('contact_whatsapp',''),('contact_text','') on conflict do nothing;
update public.khatm_settings set value = '25' where key = 'price_pro' and value = '39';

-- ---------- الصلاحيات: صاحب المحل ما يغيّر خطته ولا حالته ----------
drop policy if exists khatm_shops_read on public.khatm_shops;
create policy khatm_shops_read on public.khatm_shops for select to authenticated using (owner = (select auth.uid()) or public.is_admin());
revoke select on public.khatm_shops from anon;
revoke insert, update on public.khatm_shops from authenticated, anon;
grant insert (slug,name,emoji,color,stamps_needed,reward,message,logo_url,welcome_stamps,cooldown_minutes) on public.khatm_shops to authenticated;
grant update (name,emoji,color,stamps_needed,reward,message,logo_url,welcome_stamps,cooldown_minutes) on public.khatm_shops to authenticated;

-- ---------- دوال ----------
create or replace function public.khatm_limit(s public.khatm_shops) returns int
language sql stable security definer set search_path = public as $$
  select case when s.plan = 'pro' and (s.plan_until is null or s.plan_until > now()) then 2147483647
    else coalesce((select nullif(value,'')::int from khatm_settings where key = 'free_limit'), 50) end
$$;

create or replace function public.khatm_shop_public(p_slug text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('name', name, 'emoji', emoji, 'color', color, 'logo_url', logo_url, 'stamps_needed', stamps_needed, 'reward', reward, 'message', message, 'active', status = 'active')
  from khatm_shops where slug = p_slug
$$;

create or replace function public.khatm_join(p_slug text, p_name text, p_phone text)
returns json language plpgsql security definer set search_path = public as $$
declare s public.khatm_shops; c public.khatm_customers; ph text := khatm_norm_phone(p_phone); cid uuid; w int := 0; nm text := left(trim(coalesce(p_name,'')), 40);
begin
  select * into s from khatm_shops where slug = p_slug;
  if not found then raise exception 'shop_not_found'; end if;
  if s.status <> 'active' then raise exception 'shop_suspended'; end if;
  if ph !~ '^[0-9]{8,15}$' then raise exception 'bad_phone'; end if;
  if nm = '' then nm := 'زبون'; end if;
  select * into c from khatm_customers where shop_id = s.id and phone = ph;
  if not found then
    if (select count(*) from khatm_customers where shop_id = s.id) >= khatm_limit(s) then raise exception 'plan_limit'; end if;
    if (select count(*) from khatm_customers where shop_id = s.id and created_at > now() - interval '1 minute') >= 30 then raise exception 'busy'; end if;
    w := least(s.welcome_stamps, s.stamps_needed - 1);
    insert into khatm_customers(shop_id, name, phone, stamps, last_visit) values (s.id, nm, ph, w, case when w > 0 then now() end) returning id into cid;
    if w > 0 then insert into khatm_visits(shop_id, customer_id, kind) values (s.id, cid, 'welcome'); end if;
    select * into c from khatm_customers where id = cid;
  end if;
  return json_build_object('name', c.name, 'stamps', c.stamps, 'rewards', c.rewards, 'needed', s.stamps_needed, 'welcome', cid is not null and w > 0,
    'next_at', (select max(at) + make_interval(mins => s.cooldown_minutes) from khatm_visits where customer_id = c.id and kind = 'stamp' having s.cooldown_minutes > 0 and max(at) + make_interval(mins => s.cooldown_minutes) > now()));
end $$;

create or replace function public.khatm_card(p_slug text, p_phone text)
returns json language sql security definer set search_path = public stable as $$
  select json_build_object('name', c.name, 'stamps', c.stamps, 'rewards', c.rewards, 'needed', s.stamps_needed,
    'next_at', (select max(at) + make_interval(mins => s.cooldown_minutes) from khatm_visits where customer_id = c.id and kind = 'stamp' having s.cooldown_minutes > 0 and max(at) + make_interval(mins => s.cooldown_minutes) > now()))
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
  if s.status <> 'active' then raise exception 'shop_suspended'; end if;
  if ph !~ '^[0-9]{8,15}$' then raise exception 'bad_phone'; end if;
  select * into c from khatm_customers where shop_id = s.id and phone = ph for update;
  if not found then
    if p_claim then raise exception 'customer_not_found'; end if;
    if (select count(*) from khatm_customers where shop_id = s.id) >= khatm_limit(s) then raise exception 'plan_limit'; end if;
    insert into khatm_customers(shop_id, name, phone) values (s.id, coalesce(nullif(left(trim(coalesce(p_name,'')),40),''), 'زبون'), ph) returning * into c;
    created := true;
  end if;
  if p_claim then
    if c.stamps < s.stamps_needed then raise exception 'not_enough_stamps'; end if;
    update khatm_customers set stamps = stamps - s.stamps_needed, rewards = rewards + 1, last_visit = now() where id = c.id returning * into c;
    insert into khatm_visits(shop_id, customer_id, kind) values (s.id, c.id, 'reward');
  else
    if c.stamps >= s.stamps_needed then raise exception 'card_full'; end if;
    -- فترة الانتظار اللي حددها صاحب المحل (0 = بلا انتظار) + حماية من الضغط المزدوج (20 ثانية)
    select max(at) + greatest(make_interval(mins => s.cooldown_minutes), interval '20 seconds') into nxt from khatm_visits where customer_id = c.id and kind = 'stamp';
    if nxt is not null and nxt > now() then raise exception 'too_soon:%', greatest(1, ceil(extract(epoch from (nxt - now())) / 60)::int); end if;
    update khatm_customers set stamps = stamps + 1, last_visit = now() where id = c.id returning * into c;
    insert into khatm_visits(shop_id, customer_id, kind) values (s.id, c.id, 'stamp');
  end if;
  return json_build_object('name', c.name, 'stamps', c.stamps, 'rewards', c.rewards, 'needed', s.stamps_needed, 'created', created,
    'next_at', case when p_claim or s.cooldown_minutes = 0 then null else now() + make_interval(mins => s.cooldown_minutes) end);
end $$;

alter table public.khatm_shops drop column if exists cooldown_hours;

-- ---------- الأدمن (أرقام وإحصائيات فقط — ما يقرأ أسماء ولا أرقام زبائن المحلات) ----------
create or replace function public.khatm_admin_overview() returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return json_build_object(
    'totals', json_build_object(
      'shops', (select count(*) from khatm_shops),
      'customers', (select count(*) from khatm_customers),
      'stamps7', (select count(*) from khatm_visits where kind = 'stamp' and at > now() - interval '7 days'),
      'pro', (select count(*) from khatm_shops where plan = 'pro' and (plan_until is null or plan_until > now()))),
    'shops', (select coalesce(json_agg(x order by x.created_at desc), '[]'::json) from (
       select s.id, s.slug, s.name, s.status, s.plan, s.plan_until, s.created_at, u.email,
              (select count(*) from khatm_customers c where c.shop_id = s.id) as customers
       from khatm_shops s left join auth.users u on u.id = s.owner) x),
    'settings', (select coalesce(json_object_agg(key, value), '{}'::json) from khatm_settings));
end $$;

create or replace function public.khatm_admin_set(p_shop uuid, p_status text, p_plan text, p_months int default 0) returns void
language plpgsql security definer set search_path = public as $$
declare s public.khatm_shops;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_status not in ('active','suspended') or p_plan not in ('free','pro') then raise exception 'bad_value'; end if;
  select * into s from khatm_shops where id = p_shop; if not found then raise exception 'shop_not_found'; end if;
  update khatm_shops set status = p_status, plan = p_plan,
    plan_until = case when p_plan = 'free' then null
                      when coalesce(p_months,0) <= 0 then null
                      else greatest(coalesce(case when s.plan = 'pro' then s.plan_until end, now()), now()) + make_interval(days => 30 * p_months) end
  where id = p_shop;
end $$;

create or replace function public.khatm_admin_delete(p_shop uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  delete from khatm_shops where id = p_shop;
end $$;

create or replace function public.khatm_admin_setting(p_key text, p_value text) returns void
language plpgsql security definer set search_path = public as $$
declare v text := trim(coalesce(p_value,''));
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_key not in ('price_pro','free_limit','contact_whatsapp','contact_text') then raise exception 'bad_key'; end if;
  if p_key in ('price_pro','free_limit') and v !~ '^[0-9]{1,6}$' then raise exception 'bad_value'; end if;
  if p_key = 'contact_whatsapp' then v := regexp_replace(v, '[^0-9]', '', 'g'); end if;
  insert into khatm_settings(key, value, updated_at) values (p_key, left(v, 200), now())
    on conflict (key) do update set value = excluded.value, updated_at = now();
end $$;

revoke all on function public.khatm_limit(public.khatm_shops), public.khatm_admin_overview(), public.khatm_admin_set(uuid,text,text,int), public.khatm_admin_delete(uuid), public.khatm_admin_setting(text,text), public.khatm_stamp(text,boolean,text) from public, anon, authenticated;
revoke all on function public.khatm_join(text,text,text), public.khatm_card(text,text), public.khatm_shop_public(text) from public;
grant execute on function public.khatm_join(text,text,text), public.khatm_card(text,text), public.khatm_shop_public(text) to anon, authenticated;
grant execute on function public.khatm_stamp(text,boolean,text), public.khatm_admin_overview(), public.khatm_admin_set(uuid,text,text,int), public.khatm_admin_delete(uuid), public.khatm_admin_setting(text,text) to authenticated;
