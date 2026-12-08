-- Customer phone (required at sign-up from now on) + manual WhatsApp broadcast lists for admins.
-- No automatic sending: the platform prepares message + recipients; an admin opens WhatsApp (wa.me) and sends.
-- Additive only: nothing is dropped or rewritten. Existing customers have phone = NULL until they add it.

alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists wa_ok boolean not null default true;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='profiles_phone_e164') then
    alter table public.profiles add constraint profiles_phone_e164 check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$');
  end if;
end $$;

-- normalise anything a person might type: +218 91 234 5678 / 0912345678 / 00218912345678 / 218912345678
create or replace function public.norm_phone(p text) returns text language plpgsql immutable set search_path = '' as $$
declare d text; v text;
begin
  if p is null then return null; end if;
  v := regexp_replace(p, '[\s\-().]', '', 'g');
  if v ~ '^\+' then d := substr(v, 2);
  elsif v ~ '^00' then d := substr(v, 3);
  elsif v ~ '^0[0-9]{9}$' then d := '218' || substr(v, 2);          -- Libyan national format 09XXXXXXXX
  elsif v ~ '^9[0-9]{8}$' then d := '218' || v;                      -- 9XXXXXXXX
  else d := v; end if;
  if d !~ '^[0-9]+$' then return null; end if;
  v := '+' || d;
  return case when v ~ '^\+[1-9][0-9]{7,14}$' then v else null end;
end $$;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  insert into public.profiles (id, full_name, role, phone, wa_ok)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)), 'customer',
          public.norm_phone(new.raw_user_meta_data->>'phone'),
          coalesce((new.raw_user_meta_data->>'wa_ok')::boolean, true))
  on conflict (id) do nothing;
  return new;
end $$;

create or replace function public.set_my_phone(p_phone text, p_wa_ok boolean default null) returns text
language plpgsql security definer set search_path = '' as $$
declare n text;
begin
  if (select auth.uid()) is null then raise exception 'not signed in'; end if;
  n := public.norm_phone(p_phone);
  if n is null then raise exception 'invalid_phone'; end if;
  update public.profiles set phone = n, wa_ok = coalesce(p_wa_ok, wa_ok) where id = (select auth.uid());
  return n;
end $$;
revoke all on function public.set_my_phone(text, boolean) from public, anon;
grant execute on function public.set_my_phone(text, boolean) to authenticated;

create table if not exists public.wa_broadcasts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 1500),
  audience text not null check (audience in ('all','owners','published','no_site','subscribers')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  total int not null default 0
);
create table if not exists public.wa_recipients (
  broadcast_id uuid not null references public.wa_broadcasts(id) on delete cascade,
  user_id uuid not null,
  name text,
  phone text not null,
  sent_at timestamptz,
  primary key (broadcast_id, user_id)
);
create index if not exists wa_recipients_bid on public.wa_recipients (broadcast_id);
alter table public.wa_broadcasts enable row level security;
alter table public.wa_recipients enable row level security;
drop policy if exists wa_b_admin on public.wa_broadcasts;
drop policy if exists wa_r_admin on public.wa_recipients;
create policy wa_b_admin on public.wa_broadcasts for select to authenticated using ((select public.is_admin()));
create policy wa_r_admin on public.wa_recipients for select to authenticated using ((select public.is_admin()));
-- writes only through the RPCs below

-- how many people each audience would reach, and how many are skipped (no phone / opted out)
create or replace function public.admin_wa_counts() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r jsonb := '{}'::jsonb; a text;
begin
  if not (select public.is_admin()) then raise exception 'forbidden'; end if;
  foreach a in array array['all','owners','published','no_site','subscribers'] loop
    r := r || jsonb_build_object(a, jsonb_build_object(
      'ready', (select count(*) from public.profiles p where public.wa_aud(p.id, a) and p.phone is not null and p.wa_ok),
      'no_phone', (select count(*) from public.profiles p where public.wa_aud(p.id, a) and p.phone is null),
      'opted_out', (select count(*) from public.profiles p where public.wa_aud(p.id, a) and p.phone is not null and not p.wa_ok)));
  end loop;
  return r;
end $$;

create or replace function public.wa_aud(p_uid uuid, a text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = p_uid and p.role = 'customer' and p.status = 'active') and case a
    when 'all' then true
    when 'owners' then exists (select 1 from public.websites w where w.owner_id = p_uid)
    when 'published' then exists (select 1 from public.websites w where w.owner_id = p_uid and w.status = 'published')
    when 'no_site' then not exists (select 1 from public.websites w where w.owner_id = p_uid)
    when 'subscribers' then exists (select 1 from public.subscriptions s where s.user_id = p_uid and s.status = 'active')
    else false end
$$;
revoke all on function public.wa_aud(uuid, text) from public, anon, authenticated;   -- internal helper only

create or replace function public.admin_wa_create(p_title text, p_body text, p_aud text) returns uuid language plpgsql security definer set search_path = '' as $$
declare bid uuid; n int;
begin
  if not (select public.is_admin()) then raise exception 'forbidden'; end if;
  insert into public.wa_broadcasts (title, body, audience, created_by) values (btrim(p_title), p_body, p_aud, (select auth.uid())) returning id into bid;
  insert into public.wa_recipients (broadcast_id, user_id, name, phone)
    select bid, p.id, p.full_name, p.phone from public.profiles p where public.wa_aud(p.id, p_aud) and p.phone is not null and p.wa_ok;
  get diagnostics n = row_count;
  update public.wa_broadcasts set total = n where id = bid;
  return bid;
end $$;

create or replace function public.admin_wa_mark(p_bid uuid, p_uid uuid, p_sent boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (select public.is_admin()) then raise exception 'forbidden'; end if;
  update public.wa_recipients set sent_at = case when p_sent then now() else null end where broadcast_id = p_bid and user_id = p_uid;
end $$;

revoke all on function public.admin_wa_counts() from public, anon;
revoke all on function public.admin_wa_create(text, text, text) from public, anon;
revoke all on function public.admin_wa_mark(uuid, uuid, boolean) from public, anon;
grant execute on function public.admin_wa_counts() to authenticated;
grant execute on function public.admin_wa_create(text, text, text) to authenticated;
grant execute on function public.admin_wa_mark(uuid, uuid, boolean) to authenticated;
