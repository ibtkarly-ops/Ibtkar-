-- (1) WhatsApp: explicit opt-in, optional phone, super-admin only, assisted-manual statuses, dedup, audit.
-- (2) Immutable multi-file site releases (pages + assets) with rollback. Additive: legacy single-HTML sites keep working untouched.

------------------------------------------------------------------ WhatsApp corrections
alter table public.profiles alter column wa_ok set default false;           -- consent is opt-in, never assumed
update public.profiles set wa_ok = false where wa_ok and phone is null;     -- no number => no consent can exist
alter table public.profiles add column if not exists wa_consent_at timestamptz;
update public.profiles set wa_consent_at = coalesce(wa_consent_at, now()) where wa_ok and phone is not null;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare ph text := public.norm_phone(new.raw_user_meta_data->>'phone'); ok boolean := coalesce((new.raw_user_meta_data->>'wa_ok')::boolean, false);
begin
  insert into public.profiles (id, full_name, role, phone, wa_ok, wa_consent_at)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email,'@',1)), 'customer', ph, ok and ph is not null, case when ok and ph is not null then now() end)
  on conflict (id) do nothing;
  return new;
end $$;

-- own number: set, change or REMOVE (p_phone null/empty). Consent is stored only with an explicit true.
create or replace function public.set_my_phone(p_phone text, p_wa_ok boolean default null) returns text
language plpgsql security definer set search_path = '' as $$
declare n text; uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_phone is null or btrim(p_phone) = '' then
    update public.profiles set phone = null, wa_ok = false, wa_consent_at = null where id = uid;
    return null;
  end if;
  n := public.norm_phone(p_phone);
  if n is null then raise exception 'invalid_phone'; end if;
  update public.profiles set phone = n,
         wa_ok = coalesce(p_wa_ok, wa_ok),
         wa_consent_at = case when coalesce(p_wa_ok, wa_ok) then coalesce(wa_consent_at, now()) else null end
   where id = uid;
  return n;
end $$;
revoke all on function public.set_my_phone(text, boolean) from public, anon;
grant execute on function public.set_my_phone(text, boolean) to authenticated;

alter table public.wa_recipients add column if not exists opened_at timestamptz;
alter table public.wa_recipients add column if not exists confirmed_at timestamptz;
update public.wa_recipients set confirmed_at = sent_at where sent_at is not null and confirmed_at is null;
create unique index if not exists wa_recipients_bid_phone on public.wa_recipients (broadcast_id, phone);

drop policy if exists wa_b_admin on public.wa_broadcasts;
drop policy if exists wa_r_admin on public.wa_recipients;
create policy wa_b_super on public.wa_broadcasts for select to authenticated using ((select public.is_super()));
create policy wa_r_super on public.wa_recipients for select to authenticated using ((select public.is_super()));

create or replace function public.admin_wa_counts() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r jsonb := '{}'::jsonb; a text;
begin
  if not (select public.is_super()) then raise exception 'forbidden'; end if;
  foreach a in array array['all','owners','published','no_site','subscribers'] loop
    r := r || jsonb_build_object(a, jsonb_build_object(
      'ready', (select count(distinct p.phone) from public.profiles p where public.wa_aud(p.id, a) and p.phone is not null and p.wa_ok),
      'no_phone', (select count(*) from public.profiles p where public.wa_aud(p.id, a) and p.phone is null),
      'opted_out', (select count(*) from public.profiles p where public.wa_aud(p.id, a) and p.phone is not null and not p.wa_ok)));
  end loop;
  return r;
end $$;

create or replace function public.admin_wa_create(p_title text, p_body text, p_aud text) returns uuid language plpgsql security definer set search_path = '' as $$
declare bid uuid; n int;
begin
  if not (select public.is_super()) then raise exception 'forbidden'; end if;
  insert into public.wa_broadcasts (title, body, audience, created_by) values (btrim(p_title), p_body, p_aud, (select auth.uid())) returning id into bid;
  insert into public.wa_recipients (broadcast_id, user_id, name, phone)
    select distinct on (p.phone) bid, p.id, p.full_name, p.phone                       -- one row per phone number
    from public.profiles p where public.wa_aud(p.id, p_aud) and p.phone is not null and p.wa_ok
    order by p.phone, p.wa_consent_at nulls last, p.id;
  get diagnostics n = row_count;
  update public.wa_broadcasts set total = n where id = bid;
  insert into public.audit_logs (actor_id, action, entity, meta) values ((select auth.uid()), 'wa.campaign_create', 'wa_broadcasts', jsonb_build_object('id', bid, 'audience', p_aud, 'total', n));
  return bid;
end $$;

drop function if exists public.admin_wa_mark(uuid, uuid, boolean);
-- pending -> opened -> confirmed (manual). "delivered" does not exist here: it requires an official API receipt.
create or replace function public.admin_wa_status(p_bid uuid, p_uid uuid, p_status text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (select public.is_super()) then raise exception 'forbidden'; end if;
  if p_status not in ('pending','opened','confirmed') then raise exception 'bad_status'; end if;
  update public.wa_recipients set
    opened_at = case p_status when 'pending' then null else coalesce(opened_at, now()) end,
    confirmed_at = case p_status when 'confirmed' then now() else null end,
    sent_at = case p_status when 'confirmed' then now() else null end
  where broadcast_id = p_bid and user_id = p_uid;
end $$;

create or replace function public.admin_wa_optout(p_uid uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (select public.is_super()) then raise exception 'forbidden'; end if;
  update public.profiles set wa_ok = false, wa_consent_at = null where id = p_uid;
  insert into public.audit_logs (actor_id, action, entity, meta) values ((select auth.uid()), 'wa.optout', 'profiles', jsonb_build_object('user', p_uid));
end $$;

create or replace function public.admin_wa_log(p_action text, p_bid uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (select public.is_super()) then raise exception 'forbidden'; end if;
  if p_action not in ('wa.csv_export','wa.copy_numbers') then raise exception 'bad_action'; end if;
  insert into public.audit_logs (actor_id, action, entity, meta) values ((select auth.uid()), p_action, 'wa_broadcasts', jsonb_build_object('id', p_bid));
end $$;

revoke all on function public.admin_wa_status(uuid, uuid, text), public.admin_wa_optout(uuid), public.admin_wa_log(text, uuid) from public, anon;
grant execute on function public.admin_wa_status(uuid, uuid, text), public.admin_wa_optout(uuid), public.admin_wa_log(text, uuid) to authenticated;

------------------------------------------------------------------ Immutable site releases
create table if not exists public.site_releases (
  id uuid primary key default gen_random_uuid(),
  website_id uuid not null references public.websites(id) on delete cascade,
  version int not null,
  note text check (note is null or char_length(note) <= 200),
  file_count int not null default 0,
  total_bytes bigint not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (website_id, version)
);
create table if not exists public.site_files (
  release_id uuid not null references public.site_releases(id) on delete cascade,
  path text not null check (char_length(path) between 1 and 200 and path ~ '^/([A-Za-z0-9._~@+-]+/)*[A-Za-z0-9._~@+-]*$' and position('..' in path) = 0),
  kind text not null check (kind in ('page','asset')),
  mime text not null,
  size int not null,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  body text,
  body_b64 text,
  primary key (release_id, path),
  check ((body is not null) <> (body_b64 is not null))
);
create table if not exists public.site_active_release (
  website_id uuid primary key references public.websites(id) on delete cascade,
  release_id uuid not null references public.site_releases(id),
  activated_at timestamptz not null default now(),
  activated_by uuid references auth.users(id) on delete set null
);
alter table public.site_releases enable row level security;
alter table public.site_files enable row level security;
alter table public.site_active_release enable row level security;
create policy sr_sel on public.site_releases for select to authenticated using ((select public.owns_website(website_id)) or (select public.is_admin()));
create policy sar_sel on public.site_active_release for select to authenticated using ((select public.owns_website(website_id)) or (select public.is_admin()));
create policy sf_sel on public.site_files for select to authenticated using (exists (select 1 from public.site_releases r where r.id = release_id and ((select public.owns_website(r.website_id)) or (select public.is_admin()))));
-- no insert/update/delete policies: releases are written only by publish_release() and are immutable
create or replace function public.site_immutable() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'releases are immutable'; end $$;
create trigger site_files_immutable before update on public.site_files for each row execute function public.site_immutable();
-- a release is writable only until publish_release() finalises its counters (file_count > 0); after that it is frozen
create trigger site_releases_immutable before update on public.site_releases for each row when (old.file_count > 0) execute function public.site_immutable();
create index if not exists site_releases_site on public.site_releases (website_id, version desc);

create or replace function public.ext_mime(p_path text) returns text language sql immutable set search_path = '' as $$
  select case lower(substring(p_path from '\.([A-Za-z0-9]+)$'))
    when 'css' then 'text/css; charset=utf-8' when 'js' then 'text/javascript; charset=utf-8' when 'mjs' then 'text/javascript; charset=utf-8'
    when 'json' then 'application/json; charset=utf-8' when 'txt' then 'text/plain; charset=utf-8' when 'xml' then 'application/xml; charset=utf-8'
    when 'svg' then 'image/svg+xml' when 'png' then 'image/png' when 'jpg' then 'image/jpeg' when 'jpeg' then 'image/jpeg' when 'gif' then 'image/gif'
    when 'webp' then 'image/webp' when 'avif' then 'image/avif' when 'ico' then 'image/x-icon'
    when 'woff' then 'font/woff' when 'woff2' then 'font/woff2' when 'ttf' then 'font/ttf' when 'otf' then 'font/otf'
    when 'pdf' then 'application/pdf' when 'mp4' then 'video/mp4' when 'webm' then 'video/webm' else null end $$;

-- p_files: [{"path":"/","kind":"page","body":"<html>..."},{"path":"/css/app.css","kind":"asset","body":"..."},{"path":"/img/a.png","kind":"asset","body_b64":"..."}]
create or replace function public.publish_release(p_website uuid, p_files jsonb, p_note text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); rid uuid; ver int; f jsonb; pth text; kd text; mm text; bd text; b64 text; n int := 0; tot bigint := 0; sz int; idx text; blk text; st text;
        textual constant text[] := array['css','js','mjs','json','txt','xml','svg'];
begin
  if uid is null or not (select public.owns_website(p_website)) then raise exception 'forbidden'; end if;
  if jsonb_typeof(p_files) <> 'array' or jsonb_array_length(p_files) = 0 or jsonb_array_length(p_files) > 300 then raise exception 'bad_files'; end if;
  select status into st from public.websites where id = p_website;
  if coalesce(st,'draft') <> 'published' then blk := public.site_publish_block(p_website); if blk is not null then raise exception '%', blk; end if; end if;
  if not exists (select 1 from public.published_sites where website_id = p_website) then raise exception 'publish_first'; end if;   -- slug/domain bookkeeping lives in published_sites
  perform 1 from public.websites where id = p_website for update;                                       -- serialise concurrent publishes of one site
  select coalesce(max(version), 0) + 1 into ver from public.site_releases where website_id = p_website;
  insert into public.site_releases (website_id, version, note, created_by) values (p_website, ver, left(p_note, 200), uid) returning id into rid;
  for f in select * from jsonb_array_elements(p_files) loop
    pth := f->>'path'; kd := f->>'kind'; bd := f->>'body'; b64 := f->>'body_b64';
    if kd = 'page' then
      if pth !~ '^/([A-Za-z0-9_~@+-]+/?)*$' or pth ~ '//' then raise exception 'bad_path:%', left(pth, 60); end if;
      if length(pth) > 1 then pth := rtrim(pth, '/'); end if;
      mm := 'text/html; charset=utf-8';
      if bd is null or b64 is not null then raise exception 'bad_page:%', pth; end if;
    elsif kd = 'asset' then
      mm := public.ext_mime(pth);
      if mm is null then raise exception 'bad_type:%', left(pth, 60); end if;
      if (lower(substring(pth from '\.([A-Za-z0-9]+)$')) = any (textual)) then
        if bd is null or b64 is not null then raise exception 'bad_asset:%', left(pth, 60); end if;
      elsif b64 is null or bd is not null or b64 !~ '^[A-Za-z0-9+/=\s]+$' then raise exception 'bad_asset:%', left(pth, 60); end if;
    else raise exception 'bad_kind'; end if;
    sz := coalesce(octet_length(bd), octet_length(b64));
    if sz > 2000000 then raise exception 'file_too_large:%', left(pth, 60); end if;
    tot := tot + sz; if tot > 20000000 then raise exception 'release_too_large'; end if;
    insert into public.site_files (release_id, path, kind, mime, size, sha256, body, body_b64)
    values (rid, pth, kd, mm, sz, encode(sha256(convert_to(coalesce(bd, b64), 'utf8')), 'hex'), bd, regexp_replace(b64, '\s', '', 'g'));
    n := n + 1;
  end loop;
  select body into idx from public.site_files where release_id = rid and path = '/' and kind = 'page';
  if idx is null then raise exception 'index_required'; end if;
  update public.site_releases set file_count = n, total_bytes = tot where id = rid;
  insert into public.site_active_release (website_id, release_id, activated_by) values (p_website, rid, uid)
    on conflict (website_id) do update set release_id = excluded.release_id, activated_at = now(), activated_by = excluded.activated_by;
  update public.published_sites set html = idx, hash = md5(idx), published_at = now() where website_id = p_website;   -- legacy fallback = the latest index page
  insert into public.audit_logs (actor_id, action, entity, meta) values (uid, 'website.release_publish', 'websites', jsonb_build_object('id', p_website, 'release', rid, 'version', ver, 'files', n, 'bytes', tot));
  return rid;
end $$;

create or replace function public.rollback_release(p_website uuid, p_version int default null) returns int
language plpgsql security definer set search_path = '' as $$
declare uid uuid := (select auth.uid()); cur int; tgt public.site_releases%rowtype; idx text;
begin
  if uid is null or not ((select public.owns_website(p_website)) or (select public.is_super())) then raise exception 'forbidden'; end if;
  select r.version into cur from public.site_active_release a join public.site_releases r on r.id = a.release_id where a.website_id = p_website;
  if cur is null then raise exception 'no_release'; end if;
  select * into tgt from public.site_releases where website_id = p_website and version = coalesce(p_version, (select max(version) from public.site_releases where website_id = p_website and version < cur));
  if tgt.id is null then raise exception 'no_such_release'; end if;
  update public.site_active_release set release_id = tgt.id, activated_at = now(), activated_by = uid where website_id = p_website;
  select body into idx from public.site_files where release_id = tgt.id and path = '/' and kind = 'page';
  update public.published_sites set html = idx, hash = md5(idx), published_at = now() where website_id = p_website;
  insert into public.audit_logs (actor_id, action, entity, meta) values (uid, 'website.release_rollback', 'websites', jsonb_build_object('id', p_website, 'from', cur, 'to', tgt.version));
  return tgt.version;
end $$;

-- public read side used by the edge. Resolution is by site FIRST, then by path inside that site's release: no cross-tenant path exists.
create or replace function public.get_site_ptr(p_slug text, p_host text) returns table(website_id uuid, release_id uuid, version int, html text, hash text)
language sql stable security definer set search_path = '' as $$
  select p.website_id, ar.release_id, r.version,
         case when ar.release_id is null then p.html end,
         case when ar.release_id is null then p.hash else r.id::text end
  from public.published_sites p
  join public.websites w on w.id = p.website_id and w.status <> 'stopped'
  left join public.site_active_release ar on ar.website_id = p.website_id
  left join public.site_releases r on r.id = ar.release_id
  where (p_slug is not null and p.slug = lower(p_slug))
     or (p_host is not null and exists (select 1 from public.domains d where d.website_id = p.website_id and d.hostname = lower(p_host) and d.status = 'verified'))
  limit 1
$$;
create or replace function public.get_release_file(p_release uuid, p_path text) returns table(kind text, mime text, sha256 text, body text, body_b64 text)
language sql stable security definer set search_path = '' as $$
  select f.kind, f.mime, f.sha256, f.body, f.body_b64
  from public.site_files f
  join public.site_releases r on r.id = f.release_id
  join public.websites w on w.id = r.website_id and w.status <> 'stopped'
  where f.release_id = p_release and f.path = p_path
$$;
revoke all on function public.publish_release(uuid, jsonb, text), public.rollback_release(uuid, int) from public, anon;
grant execute on function public.publish_release(uuid, jsonb, text), public.rollback_release(uuid, int) to authenticated;
revoke all on function public.ext_mime(text), public.site_immutable() from public, anon, authenticated;
grant execute on function public.get_site_ptr(text, text), public.get_release_file(uuid, text) to anon, authenticated;
