-- Smart assistants: one-click connect (OAuth 2.1 authorization code + PKCE), on top of 20261211000000_assistant_links.sql.
--
-- Until now the owner had to create a private link, copy it and paste it into Claude / ChatGPT. With this file the assistant signs the owner in
-- itself: the owner presses "Connect" in the dashboard, Claude / ChatGPT opens its own "add connector" page with the server address filled in,
-- and when they press Connect there they come back to ibtkar.ly, see what is being asked, and press Allow. No secret is ever shown or copied.
--
--   * oauth_clients  the assistant apps that registered themselves (RFC 7591 dynamic client registration). Only addresses on claude.ai,
--                    claude.com, chatgpt.com, platform.openai.com or the owner's own computer (localhost) are accepted as return addresses.
--   * oauth_codes    one-time authorization codes (only the SHA-256 is stored, valid 5 minutes, PKCE S256 required, single use).
--   * The access token is the same thing as a private link's key: exchanging a code writes a row in mcp_links (kind claude / chatgpt / other,
--     scope and phone setting chosen by the owner on the Allow page), so listing, switching the scope, the activity log, the admin page and
--     "Unlink" all keep working with no change. Connecting again replaces the previous connection of that assistant.
--
-- Who may do what:
--   oauth_client_register, oauth_token_exchange   service_role only (the Edge Function)
--   oauth_authorize_info, oauth_approve           signed-in accounts; approve re-checks the same gate as creating a link (service switch, paid plan)
--
-- Also reserves the names mcp and oauth (ibtkar.ly/mcp and ibtkar.ly/oauth are now platform addresses). Stops and changes nothing if a site
-- already holds one of them. Safe to run twice.

begin;

-- ---------------------------------------------------------------- tables
create table if not exists public.oauth_clients (
  client_id text primary key check (client_id ~ '^ibk_[0-9a-f]{32}$'),
  name text not null,
  redirect_uris text[] not null check (cardinality(redirect_uris) between 1 and 5),
  created_at timestamptz not null default now(),
  last_used timestamptz
);
create table if not exists public.oauth_codes (
  code_hash text primary key,
  client_id text not null references public.oauth_clients(client_id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  redirect_uri text not null,
  code_challenge text not null check (code_challenge ~ '^[A-Za-z0-9_-]{43}$'),
  kind text not null check (kind in ('claude', 'chatgpt', 'other')),
  scope text not null check (scope in ('read', 'edit')),
  show_phones boolean not null default false,
  expires_at timestamptz not null,
  used_at timestamptz,
  link_hash text,
  created_at timestamptz not null default now()
);
create index if not exists oauth_codes_expires_idx on public.oauth_codes (expires_at);
create index if not exists oauth_codes_user_idx on public.oauth_codes (user_id);
create index if not exists oauth_clients_created_idx on public.oauth_clients (created_at);

alter table public.oauth_clients enable row level security;
alter table public.oauth_codes enable row level security;
drop policy if exists deny_api on public.oauth_clients;
create policy deny_api on public.oauth_clients for all using (false) with check (false);
drop policy if exists deny_api on public.oauth_codes;
create policy deny_api on public.oauth_codes for all using (false) with check (false);
revoke all on public.oauth_clients from anon, authenticated;
revoke all on public.oauth_codes from anon, authenticated;

-- ---------------------------------------------------------------- helper (internal)
-- Which assistant a return address belongs to; null = this address is not allowed at all.
--   https only, no user-info, no fragment, no spaces; host on the allow-list. Loopback (http://localhost, 127.0.0.1, [::1]) is for apps that run on
--   the owner's own computer (Claude Code and similar): the code can only come back to the machine that asked for it.
create or replace function public._oauth_kind(p_uri text) returns text
language sql immutable set search_path to '' as $$
  select case
    when p_uri is null or length(p_uri) > 400 then null
    when p_uri ~* '^https://(claude\.ai|claude\.com)(:443)?(/[!"$-~]*)?$' then 'claude'
    when p_uri ~* '^https://(chatgpt\.com|chat\.openai\.com|platform\.openai\.com)(:443)?(/[!"$-~]*)?$' then 'chatgpt'
    when p_uri ~* '^http://(localhost|127\.0\.0\.1|\[::1\])(:[0-9]{1,5})?(/[!"$-~]*)?$' then 'other'
    else null
  end
$$;
revoke execute on function public._oauth_kind(text) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------- the Edge Function's two doors
-- Dynamic client registration. Returns the new client id, or {error}.
create or replace function public.oauth_client_register(p_name text, p_redirect_uris text[]) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare cid text; nm text; u text;
begin
  if not public.sec_rate_hit('oauth:register', 600, 120) then return jsonb_build_object('error', 'rate_limited'); end if;
  if p_redirect_uris is null or cardinality(p_redirect_uris) not between 1 and 5 then return jsonb_build_object('error', 'invalid_redirect_uri'); end if;
  foreach u in array p_redirect_uris loop
    if public._oauth_kind(u) is null then return jsonb_build_object('error', 'invalid_redirect_uri'); end if;
  end loop;
  nm := btrim(left(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]<>"]', '', 'g'), 60));
  if nm = '' then nm := 'Assistant'; end if;
  cid := 'ibk_' || replace(gen_random_uuid()::text, '-', '');
  insert into public.oauth_clients (client_id, name, redirect_uris) values (cid, nm, p_redirect_uris);
  delete from public.oauth_clients where last_used is null and created_at < now() - interval '30 days';
  return jsonb_build_object('client_id', cid, 'client_name', nm, 'redirect_uris', to_jsonb(p_redirect_uris));
end $$;

-- Code -> access token. PKCE is checked here, in the same statement that spends the code, so a code can be used once and only with its verifier.
-- A spent code presented again WITH its verifier (a retry, or a thief who also has the verifier) removes the connection the first answer created.
create or replace function public.oauth_token_exchange(p_code text, p_client_id text, p_redirect_uri text, p_verifier text) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare c public.oauth_codes; h text := encode(sha256(convert_to(coalesce(p_code, ''), 'utf8')), 'hex'); t text; g text;
begin
  if coalesce(p_verifier, '') !~ '^[A-Za-z0-9._~-]{43,128}$' then return jsonb_build_object('error', 'invalid_grant'); end if;
  select * into c from public.oauth_codes where code_hash = h for update;
  if not found then return jsonb_build_object('error', 'invalid_grant'); end if;
  if c.client_id is distinct from p_client_id or c.redirect_uri is distinct from p_redirect_uri then return jsonb_build_object('error', 'invalid_grant'); end if;
  if translate(rtrim(encode(sha256(convert_to(p_verifier, 'utf8')), 'base64'), '='), '+/', '-_') <> c.code_challenge then return jsonb_build_object('error', 'invalid_grant'); end if;
  -- from here on the caller holds the right verifier, so a spent code means the same client asked twice: drop the connection the first answer created
  if c.used_at is not null then
    delete from public.mcp_links where hash = c.link_hash;
    return jsonb_build_object('error', 'invalid_grant');
  end if;
  if c.expires_at < now() then
    delete from public.oauth_codes where code_hash = h;
    return jsonb_build_object('error', 'invalid_grant');
  end if;
  g := public._mcp_gate(c.user_id);
  if g <> 'ok' then
    update public.oauth_codes set used_at = now() where code_hash = h;
    return jsonb_build_object('error', 'invalid_grant', 'reason', g);
  end if;
  t := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.mcp_links (user_id, kind, scope, show_phones, hash) values (c.user_id, c.kind, c.scope, c.show_phones, encode(sha256(convert_to(t, 'utf8')), 'hex'))
    on conflict (user_id, kind) do update set scope = excluded.scope, show_phones = excluded.show_phones, hash = excluded.hash, created_at = now(), last_used = null, calls = 0;
  update public.oauth_codes set used_at = now(), link_hash = encode(sha256(convert_to(t, 'utf8')), 'hex') where code_hash = h;
  update public.oauth_clients set last_used = now() where client_id = c.client_id;
  insert into public.audit_logs (actor_id, action, entity, meta)
    values (c.user_id, 'mcp.link_created', 'mcp_links', jsonb_build_object('kind', c.kind, 'scope', c.scope, 'phones', c.show_phones, 'via', 'oauth'));
  return jsonb_build_object('access_token', t, 'scope', c.scope, 'kind', c.kind);
end $$;

revoke execute on function public.oauth_client_register(text, text[]) from public, anon, authenticated;
revoke execute on function public.oauth_token_exchange(text, text, text, text) from public, anon, authenticated;
grant execute on function public.oauth_client_register(text, text[]) to service_role;
grant execute on function public.oauth_token_exchange(text, text, text, text) to service_role;

-- ---------------------------------------------------------------- what the Allow page calls (signed-in account)
-- Who is asking, and may this account connect at all? Raises invalid_request for an unknown client or a return address it did not register.
create or replace function public.oauth_authorize_info(p_client_id text, p_redirect_uri text) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare u uuid := auth.uid(); c public.oauth_clients;
begin
  if u is null then raise exception 'not_authenticated'; end if;
  select * into c from public.oauth_clients where client_id = p_client_id and p_redirect_uri = any (redirect_uris);
  if not found then raise exception 'invalid_request'; end if;
  return jsonb_build_object('name', c.name, 'kind', public._oauth_kind(p_redirect_uri), 'host', substring(p_redirect_uri from '^[a-zA-Z]+://(\[[^]]*\]|[^/:?#]+)'), 'access', public._mcp_gate(u));
end $$;

-- The owner pressed Allow: remember the choice and hand back a one-time code (the page sends the browser to the assistant with it).
create or replace function public.oauth_approve(p_client_id text, p_redirect_uri text, p_code_challenge text, p_scope text default 'read', p_show_phones boolean default false) returns text
language plpgsql security definer set search_path to '' as $$
declare u uuid := auth.uid(); g text; k text; code text;
begin
  if u is null then raise exception 'not_authenticated'; end if;
  if not public.sec_rate_hit('oauthapp:' || u, 600, 20) then raise exception 'rate_limited'; end if;
  if p_scope is null or p_scope not in ('read', 'edit') then raise exception 'bad_scope'; end if;
  if coalesce(p_code_challenge, '') !~ '^[A-Za-z0-9_-]{43}$' then raise exception 'invalid_request'; end if;
  perform 1 from public.oauth_clients where client_id = p_client_id and p_redirect_uri = any (redirect_uris);
  if not found then raise exception 'invalid_request'; end if;
  k := public._oauth_kind(p_redirect_uri);
  if k is null then raise exception 'invalid_request'; end if;
  g := public._mcp_gate(u);
  if g <> 'ok' then raise exception 'assistants_%', g; end if;
  code := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.oauth_codes (code_hash, client_id, user_id, redirect_uri, code_challenge, kind, scope, show_phones, expires_at)
    values (encode(sha256(convert_to(code, 'utf8')), 'hex'), p_client_id, u, p_redirect_uri, p_code_challenge, k, p_scope, coalesce(p_show_phones, false), now() + interval '5 minutes');
  delete from public.oauth_codes where expires_at < now() - interval '1 day';
  insert into public.audit_logs (actor_id, action, entity, meta) values (u, 'mcp.oauth_approved', 'oauth_codes', jsonb_build_object('kind', k, 'scope', p_scope, 'phones', coalesce(p_show_phones, false)));
  return code;
end $$;

revoke execute on function public.oauth_authorize_info(text, text) from public, anon;
revoke execute on function public.oauth_approve(text, text, text, text, boolean) from public, anon;
grant execute on function public.oauth_authorize_info(text, text) to authenticated;
grant execute on function public.oauth_approve(text, text, text, text, boolean) to authenticated;

-- ---------------------------------------------------------------- reserved names: ibtkar.ly/mcp and ibtkar.ly/oauth belong to the platform
do $$
declare clash text; merged text[];
begin
  if to_regprocedure('public.reserved_slugs()') is null then return; end if;
  select string_agg(slug, ', ') into clash from public.websites where slug = any (array['mcp', 'oauth']);
  if clash is not null then
    raise exception 'assistant_oauth: these sites already use a name the platform needs now: %', clash;
  end if;
  select array_agg(x order by x) into merged from (select distinct unnest(public.reserved_slugs() || array['mcp', 'oauth']) as x) s;
  execute format('create or replace function public.reserved_slugs() returns text[] language sql immutable set search_path to ''public'' as $f$ select %L::text[]; $f$', merged);
end $$;

commit;
