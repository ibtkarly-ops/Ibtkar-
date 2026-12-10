-- One-click connect (20261212000000_assistant_oauth.sql). Runs in the same scratch database as assistants.test.sql, right after it, and reuses its helpers:
-- chk(), usr(), as_user(), try(). Accounts: A admin, B paid customer, C free customer, E suspended (D was deleted by the last group).
create function try_as(p_role text, p_sql text) returns text language plpgsql as $$
declare r text;
begin
  execute format('set local role %I', p_role);
  begin execute p_sql into r; exception when others then r := 'ERR:' || sqlerrm; end;
  execute 'reset role';
  return r;
end $$;
create function pkce(v text) returns text language sql immutable as $$ select translate(rtrim(encode(sha256(convert_to(v, 'utf8')), 'base64'), '='), '+/', '-_') $$;
create function reg(p_name text, p_uris text) returns text language sql as $$
  select try_as('service_role', format('select public.oauth_client_register(%L, %L::text[])->>''client_id''', p_name, p_uris)) $$;
-- the exchange as the Edge Function calls it (answer as text; access_token masked into 'TOKEN' unless asked)
create function xchg(p_code text, p_client text, p_uri text, p_verifier text) returns jsonb language plpgsql as $$
declare r text;
begin
  execute 'set local role service_role';
  begin select public.oauth_token_exchange(p_code, p_client, p_uri, p_verifier)::text into r; exception when others then r := jsonb_build_object('exception', sqlerrm)::text; end;
  execute 'reset role';
  return r::jsonb;
end $$;
create function approve(p_uid uuid, p_client text, p_uri text, p_verifier text, p_scope text default 'read', p_phones boolean default false) returns text language plpgsql as $$
declare r text;
begin
  perform as_user(p_uid);
  r := try(format('select public.oauth_approve(%L, %L, %L, %L, %L)', p_client, p_uri, pkce(p_verifier), p_scope, p_phones));
  perform as_user(null);
  return r;
end $$;

-- fixtures: switch open, B paid, C free, links cleared
update public.platform_settings set value = 'open' where key = 'public.svc_assistants';
delete from public.mcp_links where user_id in (usr('A'), usr('B'), usr('C'));
delete from public.test_plans;
insert into public.test_plans values (usr('B'), 'pro');
delete from public.security_rate;

-- ================================================================= O0 shape and who may call what
do $$ begin
  perform chk('RLS on oauth_clients and oauth_codes', (select bool_and(relrowsecurity) from pg_class where oid in ('public.oauth_clients'::regclass, 'public.oauth_codes'::regclass)));
  perform chk('anon/authenticated have no table privileges on the oauth tables',
    not has_table_privilege('authenticated', 'public.oauth_clients', 'select') and not has_table_privilege('authenticated', 'public.oauth_codes', 'select')
    and not has_table_privilege('anon', 'public.oauth_codes', 'select') and not has_table_privilege('anon', 'public.oauth_clients', 'insert'));
  perform chk('register + exchange: service_role only', has_function_privilege('service_role', 'public.oauth_client_register(text,text[])', 'execute')
    and has_function_privilege('service_role', 'public.oauth_token_exchange(text,text,text,text)', 'execute')
    and not has_function_privilege('authenticated', 'public.oauth_client_register(text,text[])', 'execute') and not has_function_privilege('anon', 'public.oauth_client_register(text,text[])', 'execute')
    and not has_function_privilege('authenticated', 'public.oauth_token_exchange(text,text,text,text)', 'execute') and not has_function_privilege('anon', 'public.oauth_token_exchange(text,text,text,text)', 'execute'));
  perform chk('Allow page RPCs: signed-in only', has_function_privilege('authenticated', 'public.oauth_authorize_info(text,text)', 'execute') and has_function_privilege('authenticated', 'public.oauth_approve(text,text,text,text,boolean)', 'execute')
    and not has_function_privilege('anon', 'public.oauth_authorize_info(text,text)', 'execute') and not has_function_privilege('anon', 'public.oauth_approve(text,text,text,text,boolean)', 'execute'));
  perform chk('_oauth_kind is internal', not has_function_privilege('authenticated', 'public._oauth_kind(text)', 'execute') and not has_function_privilege('service_role', 'public._oauth_kind(text)', 'execute') and not has_function_privilege('anon', 'public._oauth_kind(text)', 'execute'));
  perform chk('mcp and oauth are reserved names, the rest of the list stays', public.reserved_slugs() @> array['mcp', 'oauth', 'khatm', 'khatmat', 'auth', 'www', 'admin']);
  perform chk('slug_ok refuses mcp / oauth and still accepts a normal name', not public.slug_ok('mcp') and not public.slug_ok('oauth') and public.slug_ok('mycafe'));
  perform chk('anon cannot call the service functions', try_as('anon', 'select public.oauth_client_register(''x'', array[''https://claude.ai/cb''])::text') like 'ERR:permission denied%');
  perform as_user(usr('B'));
  perform chk('a signed-in customer cannot call the service functions', try('select public.oauth_client_register(''x'', array[''https://claude.ai/cb''])::text') like 'ERR:permission denied%'
    and try('select public.oauth_token_exchange(''c'', ''i'', ''u'', ''v'')::text') like 'ERR:permission denied%');
  perform as_user(null);
end $$;

-- ================================================================= O1 which return addresses are accepted
do $$ declare r record; begin
  for r in select * from (values
    ('https://claude.ai/api/mcp/auth_callback', 'claude'), ('https://claude.com/api/mcp/auth_callback', 'claude'), ('HTTPS://Claude.AI/api/mcp/auth_callback', 'claude'),
    ('https://chatgpt.com/connector_platform_oauth_redirect', 'chatgpt'), ('https://chatgpt.com/connector/oauth/AbC123xyz', 'chatgpt'),
    ('https://platform.openai.com/apps-manage/oauth', 'chatgpt'), ('https://chat.openai.com/aip/g-1/oauth/callback', 'chatgpt'),
    ('http://localhost:6274/oauth/callback', 'other'), ('http://127.0.0.1:33333/cb', 'other'), ('http://[::1]:5000/cb', 'other'), ('http://localhost/cb', 'other'),
    ('https://claude.ai/cb?x=1&y=2', 'claude'), ('https://claude.ai', 'claude')
  ) v(u, k) loop
    perform chk('address accepted: ' || r.u, public._oauth_kind(r.u) = r.k, coalesce(public._oauth_kind(r.u), 'null'));
  end loop;
  for r in select * from (values
    ('https://evil.com/cb'), ('https://claude.ai.evil.com/cb'), ('https://evilclaude.ai/cb'), ('https://evil.com/?u=https://claude.ai/'), ('https://claude.ai@evil.com/cb'),
    ('http://claude.ai/api/mcp/auth_callback'), ('https://claude.ai/cb#frag'), ('https://claude.ai/c b'), ('javascript:alert(1)'), ('claude://callback'),
    ('http://localhost.evil.com/cb'), ('http://evil.com/localhost'), ('https://claude.ai:8443/cb'), ('https://localhost/cb'), ('http://localhost:abc/cb'),
    ('https://claude.ai/' || repeat('a', 400)), (''), ('https://claude.ai/cb' || chr(9)), ('https://claude.ai/é'), ('//claude.ai/cb'), ('ftp://claude.ai/cb'),
    ('https://chatgpt.com.evil.com/x'), ('https://claude.ai\@evil.com/'), ('data:text/html,x')
  ) v(u) loop
    perform chk('address refused: ' || left(r.u, 60), public._oauth_kind(r.u) is null, public._oauth_kind(r.u));
  end loop;
  perform chk('a missing address is refused', public._oauth_kind(null) is null);
end $$;

-- ================================================================= O2 client registration
do $$ declare c text; j jsonb; i int; ok_n int := 0; begin
  c := reg('Claude', '{https://claude.ai/api/mcp/auth_callback}');
  perform chk('a client registers and gets an ibk_ id', c ~ '^ibk_[0-9a-f]{32}$', c);
  perform chk('the client row keeps its name and return addresses', exists (select 1 from public.oauth_clients where client_id = c and name = 'Claude' and redirect_uris = '{https://claude.ai/api/mcp/auth_callback}'));
  j := try_as('service_role', 'select public.oauth_client_register(''<img src=x onerror=1>"Evil"'', array[''https://claude.ai/cb'', ''https://claude.com/cb''])::text')::jsonb;
  perform chk('the name is cleaned (no tags, no quotes) and the answer echoes the clean values', j ->> 'client_name' = 'img src=x onerror=1Evil' and jsonb_array_length(j -> 'redirect_uris') = 2, j::text);
  perform chk('a very long name is cut to 60', length(try_as('service_role', format('select public.oauth_client_register(%L, array[''https://claude.ai/cb''])->>''client_name''', repeat('x', 300)))) = 60);
  perform chk('an empty or control-only name becomes Assistant', try_as('service_role', 'select public.oauth_client_register(' || quote_literal(chr(1) || chr(2)) || ', array[''https://claude.ai/cb''])->>''client_name''') = 'Assistant'
    and try_as('service_role', 'select public.oauth_client_register(null, array[''https://claude.ai/cb''])->>''client_name''') = 'Assistant');
  perform chk('an address that is not on the list is refused', try_as('service_role', 'select public.oauth_client_register(''x'', array[''https://evil.com/cb''])->>''error''') = 'invalid_redirect_uri');
  perform chk('one bad address spoils the whole registration', try_as('service_role', 'select public.oauth_client_register(''x'', array[''https://claude.ai/cb'', ''https://evil.com/cb''])->>''error''') = 'invalid_redirect_uri');
  perform chk('no addresses / null / more than 5 are refused', try_as('service_role', 'select public.oauth_client_register(''x'', array[]::text[])->>''error''') = 'invalid_redirect_uri'
    and try_as('service_role', 'select public.oauth_client_register(''x'', null)->>''error''') = 'invalid_redirect_uri'
    and try_as('service_role', 'select public.oauth_client_register(''x'', array[''https://claude.ai/1'',''https://claude.ai/2'',''https://claude.ai/3'',''https://claude.ai/4'',''https://claude.ai/5'',''https://claude.ai/6''])->>''error''') = 'invalid_redirect_uri');
  perform chk('a refused registration stores nothing', (select count(*) from public.oauth_clients where name = 'x') = 0);
  insert into public.oauth_clients (client_id, name, redirect_uris, created_at) values ('ibk_' || repeat('0', 32), 'stale', '{https://claude.ai/cb}', now() - interval '31 days');
  insert into public.oauth_clients (client_id, name, redirect_uris, created_at, last_used) values ('ibk_' || repeat('1', 32), 'used-long-ago', '{https://claude.ai/cb}', now() - interval '31 days', now() - interval '2 days');
  perform reg('Another', '{https://claude.ai/cb}');
  perform chk('clients that never connected are dropped after 30 days, used ones stay', not exists (select 1 from public.oauth_clients where name = 'stale') and exists (select 1 from public.oauth_clients where name = 'used-long-ago'));
  delete from public.security_rate;
  for i in 1..125 loop
    if reg('Flood', '{https://claude.ai/cb}') ~ '^ibk_' then ok_n := ok_n + 1; end if;
  end loop;
  perform chk('registration is limited (120 per 10 minutes)', ok_n = 120 and try_as('service_role', 'select public.oauth_client_register(''x'', array[''https://claude.ai/cb''])->>''error''') = 'rate_limited', 'ok=' || ok_n);
  delete from public.security_rate;
  delete from public.oauth_clients where name in ('Flood', 'stale', 'used-long-ago', 'Another');
end $$;

-- ================================================================= O3 the Allow page: who is asking, and approving
create table oc (name text primary key, v text);
do $$ declare c text; code text; r text; j jsonb; begin
  c := reg('Claude', '{https://claude.ai/api/mcp/auth_callback}');           insert into oc values ('claude', c);
  insert into oc values ('chatgpt', reg('ChatGPT', '{https://chatgpt.com/connector_platform_oauth_redirect}'));
  insert into oc values ('local', reg('Claude Code', '{http://localhost:6274/cb}'));
  perform as_user(null);
  perform chk('info needs a session', try('select public.oauth_authorize_info(''x'', ''y'')::text') = 'ERR:not_authenticated');
  perform chk('approve needs a session', try('select public.oauth_approve(''x'', ''y'', ''z'')') = 'ERR:not_authenticated');
  perform as_user(usr('B'));
  j := try('select public.oauth_authorize_info(''' || c || ''', ''https://claude.ai/api/mcp/auth_callback'')::text')::jsonb;
  perform chk('info names the app, its kind and its host, and says the account may connect', j ->> 'name' = 'Claude' and j ->> 'kind' = 'claude' and j ->> 'host' = 'claude.ai' and j ->> 'access' = 'ok', j::text);
  perform chk('info for a loopback address names the host without the port', (try('select public.oauth_authorize_info(''' || (select v from oc where name = 'local') || ''', ''http://localhost:6274/cb'')::text')::jsonb) ->> 'host' = 'localhost');
  perform chk('info refuses an unknown client', try('select public.oauth_authorize_info(''ibk_' || repeat('f', 32) || ''', ''https://claude.ai/api/mcp/auth_callback'')::text') = 'ERR:invalid_request');
  perform chk('info refuses an address the client did not register', try('select public.oauth_authorize_info(''' || c || ''', ''https://claude.com/api/mcp/auth_callback'')::text') = 'ERR:invalid_request');
  perform chk('info refuses garbage', try('select public.oauth_authorize_info(null, null)::text') = 'ERR:invalid_request');
  perform as_user(usr('C'));
  perform chk('a free customer is told to upgrade', (try('select public.oauth_authorize_info(''' || c || ''', ''https://claude.ai/api/mcp/auth_callback'')::text')::jsonb) ->> 'access' = 'upgrade');
  perform as_user(usr('E'));
  perform chk('a suspended account is told it is inactive', (try('select public.oauth_authorize_info(''' || c || ''', ''https://claude.ai/api/mcp/auth_callback'')::text')::jsonb) ->> 'access' = 'inactive');

  -- approve: input checks
  perform as_user(usr('B'));
  perform chk('approve refuses a bad challenge', try('select public.oauth_approve(''' || c || ''', ''https://claude.ai/api/mcp/auth_callback'', ''short'')') = 'ERR:invalid_request'
    and try('select public.oauth_approve(''' || c || ''', ''https://claude.ai/api/mcp/auth_callback'', null)') = 'ERR:invalid_request'
    and try('select public.oauth_approve(''' || c || ''', ''https://claude.ai/api/mcp/auth_callback'', ''' || repeat('a', 44) || ''')') = 'ERR:invalid_request');
  perform chk('approve refuses a bad scope', try('select public.oauth_approve(''' || c || ''', ''https://claude.ai/api/mcp/auth_callback'', ''' || pkce('v1' || repeat('x', 42)) || ''', ''admin'')') = 'ERR:bad_scope'
    and try('select public.oauth_approve(''' || c || ''', ''https://claude.ai/api/mcp/auth_callback'', ''' || pkce('v1' || repeat('x', 42)) || ''', null)') = 'ERR:bad_scope');
  perform chk('approve refuses an unregistered address or client', try('select public.oauth_approve(''' || c || ''', ''https://evil.com/cb'', ''' || pkce('v1' || repeat('x', 42)) || ''')') = 'ERR:invalid_request'
    and try('select public.oauth_approve(''ibk_' || repeat('f', 32) || ''', ''https://claude.ai/api/mcp/auth_callback'', ''' || pkce('v1' || repeat('x', 42)) || ''')') = 'ERR:invalid_request');
  perform chk('nothing was stored by the refused approvals', (select count(*) from public.oauth_codes) = 0);
  -- approve: the gate
  perform as_user(usr('C'));
  perform chk('a free customer cannot approve', approve(usr('C'), c, 'https://claude.ai/api/mcp/auth_callback', 'v2' || repeat('x', 42)) = 'ERR:assistants_upgrade');
  perform chk('a suspended account cannot approve', approve(usr('E'), c, 'https://claude.ai/api/mcp/auth_callback', 'v2' || repeat('x', 42)) = 'ERR:assistants_inactive');
  update public.platform_settings set value = 'soon' where key = 'public.svc_assistants';
  perform chk('a paid customer cannot approve while the switch is closed', approve(usr('B'), c, 'https://claude.ai/api/mcp/auth_callback', 'v2' || repeat('x', 42)) = 'ERR:assistants_soon');
  r := approve(usr('A'), c, 'https://claude.ai/api/mcp/auth_callback', 'v2' || repeat('x', 42));
  perform chk('an admin can approve while the switch is closed', r ~ '^[0-9a-f]{64}$', r);
  delete from public.oauth_codes;
  update public.platform_settings set value = 'open' where key = 'public.svc_assistants';
  -- approve: the happy path
  code := approve(usr('B'), c, 'https://claude.ai/api/mcp/auth_callback', 'v3' || repeat('x', 42), 'edit', true);
  insert into oc values ('code_b', code);
  perform chk('approve returns a 64-hex one-time code', code ~ '^[0-9a-f]{64}$', code);
  perform chk('only the hash of the code is stored', not exists (select 1 from public.oauth_codes where code_hash = code) and exists (select 1 from public.oauth_codes where code_hash = encode(sha256(convert_to(code, 'utf8')), 'hex')));
  perform chk('the code remembers the account, the app, the choices and expires in about 5 minutes', exists (select 1 from public.oauth_codes where user_id = usr('B') and client_id = c
    and redirect_uri = 'https://claude.ai/api/mcp/auth_callback' and kind = 'claude' and scope = 'edit' and show_phones and used_at is null
    and expires_at between now() + interval '4 minutes 50 seconds' and now() + interval '5 minutes 10 seconds' and code_challenge = pkce('v3' || repeat('x', 42))));
  perform chk('approving is audited without the code', exists (select 1 from public.audit_logs where actor_id = usr('B') and action = 'mcp.oauth_approved' and meta ->> 'kind' = 'claude' and meta ->> 'scope' = 'edit')
    and not exists (select 1 from public.audit_logs where meta::text like '%' || code || '%'));
  perform chk('approving creates no connection yet', not exists (select 1 from public.mcp_links where user_id = usr('B') and kind = 'claude'));
  -- approve: limit and housekeeping
  delete from public.security_rate;
  perform as_user(usr('B'));
  for i in 1..20 loop perform try('select public.oauth_approve(''' || c || ''', ''https://claude.ai/api/mcp/auth_callback'', ''' || pkce('v4' || repeat('x', 42)) || ''')'); end loop;
  perform chk('approving is limited to 20 per 10 minutes per account', try('select public.oauth_approve(''' || c || ''', ''https://claude.ai/api/mcp/auth_callback'', ''' || pkce('v4' || repeat('x', 42)) || ''')') = 'ERR:rate_limited');
  delete from public.security_rate;
  delete from public.oauth_codes where code_hash <> encode(sha256(convert_to(code, 'utf8')), 'hex');
  insert into public.oauth_codes (code_hash, client_id, user_id, redirect_uri, code_challenge, kind, scope, expires_at, created_at)
    values ('stale-code', c, usr('B'), 'https://claude.ai/api/mcp/auth_callback', pkce('old' || repeat('x', 42)), 'claude', 'read', now() - interval '2 days', now() - interval '2 days');
  perform approve(usr('B'), c, 'https://claude.ai/api/mcp/auth_callback', 'v5' || repeat('x', 42));
  perform chk('codes that expired more than a day ago are removed on the next approval', not exists (select 1 from public.oauth_codes where code_hash = 'stale-code'));
  perform as_user(null);
end $$;

-- ================================================================= O4 code -> access token
do $$ declare cl text := (select v from oc where name = 'claude'); cg text := (select v from oc where name = 'chatgpt'); cx text := (select v from oc where name = 'local');
  U text := 'https://claude.ai/api/mcp/auth_callback'; V text := 'ver' || repeat('k', 45); code text; code2 text; j jsonb; tk text; old_tk text; n int; begin
  delete from public.oauth_codes; delete from public.mcp_links where user_id in (usr('B'), usr('C'), usr('A'));
  -- the happy path
  code := approve(usr('B'), cl, U, V, 'edit', true);
  perform chk('a wrong verifier is refused and does not spend the code', xchg(code, cl, U, 'wrong' || repeat('z', 45)) ->> 'error' = 'invalid_grant' and exists (select 1 from public.oauth_codes where used_at is null));
  perform chk('a wrong client is refused', xchg(code, 'ibk_' || repeat('e', 32), U, V) ->> 'error' = 'invalid_grant');
  perform chk('a wrong return address is refused', xchg(code, cl, 'https://claude.com/api/mcp/auth_callback', V) ->> 'error' = 'invalid_grant');
  perform chk('a missing return address is refused', xchg(code, cl, null, V) ->> 'error' = 'invalid_grant');
  perform chk('an unknown code is refused', xchg(repeat('a', 64), cl, U, V) ->> 'error' = 'invalid_grant' and xchg(null, cl, U, V) ->> 'error' = 'invalid_grant');
  perform chk('a verifier that is too short or has bad characters is refused', xchg(code, cl, U, 'short') ->> 'error' = 'invalid_grant' and xchg(code, cl, U, repeat('a b', 20)) ->> 'error' = 'invalid_grant' and xchg(code, cl, U, null) ->> 'error' = 'invalid_grant');
  perform chk('none of the refusals created a connection', not exists (select 1 from public.mcp_links where user_id = usr('B') and kind = 'claude'));
  j := xchg(code, cl, U, V);
  tk := j ->> 'access_token';
  perform chk('the right code and verifier give a 64-hex access token with the owner''s choices', tk ~ '^[0-9a-f]{64}$' and j ->> 'scope' = 'edit' and j ->> 'kind' = 'claude', j::text);
  perform chk('the connection is a normal link: kind, scope, phones, hash only', exists (select 1 from public.mcp_links where user_id = usr('B') and kind = 'claude' and scope = 'edit' and show_phones
    and hash = encode(sha256(convert_to(tk, 'utf8')), 'hex')) and not exists (select 1 from public.mcp_links where hash = tk));
  perform chk('the token works on the MCP door', public.mcp_exec(tk, 'check', '{}') ->> 'ok' = 'true' and public.mcp_exec(tk, 'check', '{}') ->> 'kind' = 'claude' and public.mcp_exec(tk, 'check', '{}') ->> 'scope' = 'edit');
  perform chk('and runs a tool as that owner', public.mcp_exec(tk, 'account_overview', '{}') ? 'plan' or public.mcp_exec(tk, 'account_overview', '{}') ? 'usage', public.mcp_exec(tk, 'account_overview', '{}')::text);
  perform chk('the exchange is audited as an OAuth connection', exists (select 1 from public.audit_logs where actor_id = usr('B') and action = 'mcp.link_created' and meta ->> 'via' = 'oauth' and meta ->> 'scope' = 'edit'));
  perform chk('the client''s last_used is stamped', (select last_used is not null from public.oauth_clients where client_id = cl));
  perform chk('the code is spent', exists (select 1 from public.oauth_codes where used_at is not null and link_hash = encode(sha256(convert_to(tk, 'utf8')), 'hex')));
  -- using the same code again, with the right verifier, is a replay: refused, and the connection it made is removed
  perform chk('a spent code is refused', xchg(code, cl, U, V) ->> 'error' = 'invalid_grant');
  perform chk('and the connection it created is gone', public.mcp_exec(tk, 'check', '{}') ->> 'error' = 'unauthorized' and not exists (select 1 from public.mcp_links where user_id = usr('B') and kind = 'claude'));
  -- a replay with the WRONG verifier must not be able to break anyone's connection
  code := approve(usr('B'), cl, U, V, 'read', false);
  j := xchg(code, cl, U, V); tk := j ->> 'access_token';
  perform chk('(setup) second connection works', public.mcp_exec(tk, 'check', '{}') ->> 'ok' = 'true' and j ->> 'scope' = 'read');
  perform chk('a spent code with a wrong verifier is refused without touching the connection', xchg(code, cl, U, 'nope' || repeat('q', 45)) ->> 'error' = 'invalid_grant' and public.mcp_exec(tk, 'check', '{}') ->> 'ok' = 'true');
  -- connecting again replaces the previous connection of that assistant
  old_tk := tk;
  perform public.mcp_exec(old_tk, 'list_sites', '{}');
  perform chk('(setup) the old connection has been used once', (select calls = 1 and last_used is not null from public.mcp_links where user_id = usr('B') and kind = 'claude'));
  code := approve(usr('B'), cl, U, 'second' || repeat('s', 40), 'read', false);
  j := xchg(code, cl, U, 'second' || repeat('s', 40)); tk := j ->> 'access_token';
  perform chk('the new connection starts with fresh counters', (select calls = 0 and last_used is null from public.mcp_links where user_id = usr('B') and kind = 'claude'));
  perform chk('connecting again replaces the old key (old stops, new works, one row)', tk <> old_tk and public.mcp_exec(old_tk, 'check', '{}') ->> 'error' = 'unauthorized' and public.mcp_exec(tk, 'check', '{}') ->> 'ok' = 'true'
    and (select count(*) from public.mcp_links where user_id = usr('B') and kind = 'claude') = 1);
  -- expiry
  code := approve(usr('B'), cl, U, V);
  update public.oauth_codes set expires_at = now() - interval '1 second' where code_hash = encode(sha256(convert_to(code, 'utf8')), 'hex');
  j := xchg(code, cl, U, V);
  perform chk('an expired code is refused (and removed)', j ->> 'error' = 'invalid_grant' and not exists (select 1 from public.oauth_codes where code_hash = encode(sha256(convert_to(code, 'utf8')), 'hex')), j::text || ' code=' || coalesce(code, 'null'));
  -- the gate is checked again when the code is spent
  code := approve(usr('B'), cl, U, 'gate' || repeat('g', 40));
  update public.platform_settings set value = 'soon' where key = 'public.svc_assistants';
  old_tk := tk;
  j := xchg(code, cl, U, 'gate' || repeat('g', 40));
  perform chk('closing the service between Allow and the exchange stops it, and the code is spent', j ->> 'error' = 'invalid_grant' and j ->> 'reason' = 'soon' and public.mcp_exec(old_tk, 'check', '{}') ->> 'error' = 'not_available');
  update public.platform_settings set value = 'open' where key = 'public.svc_assistants';
  code := approve(usr('B'), cl, U, 'susp' || repeat('s', 40));
  update public.profiles set status = 'suspended' where id = usr('B');
  perform chk('a suspended account gets no token', xchg(code, cl, U, 'susp' || repeat('s', 40)) ->> 'error' = 'invalid_grant');
  update public.profiles set status = 'active' where id = usr('B');
  -- the other assistants and kinds
  code := approve(usr('B'), cg, 'https://chatgpt.com/connector_platform_oauth_redirect', 'gpt' || repeat('p', 42));
  j := xchg(code, cg, 'https://chatgpt.com/connector_platform_oauth_redirect', 'gpt' || repeat('p', 42));
  perform chk('a ChatGPT connection is kind chatgpt and sits next to the Claude one', j ->> 'kind' = 'chatgpt' and (select count(*) from public.mcp_links where user_id = usr('B') and kind in ('claude', 'chatgpt')) = 2);
  code := approve(usr('B'), cx, 'http://localhost:6274/cb', 'loc' || repeat('l', 42));
  j := xchg(code, cx, 'http://localhost:6274/cb', 'loc' || repeat('l', 42));
  perform chk('an app on the owner''s own computer is kind other', j ->> 'kind' = 'other' and exists (select 1 from public.mcp_links where user_id = usr('B') and kind = 'other'));
  -- an admin on a closed switch still connects
  update public.platform_settings set value = 'soon' where key = 'public.svc_assistants';
  code := approve(usr('A'), cl, U, 'adm' || repeat('a', 42));
  perform chk('an admin connects while the switch is closed', xchg(code, cl, U, 'adm' || repeat('a', 42)) ->> 'access_token' ~ '^[0-9a-f]{64}$');
  update public.platform_settings set value = 'open' where key = 'public.svc_assistants';
  -- cascade: removing the account removes its codes
  code := approve(usr('C'), cl, U, 'x');  -- free plan: refused, nothing stored
  perform chk('a refused approval leaves no code behind', (select count(*) from public.oauth_codes where user_id = usr('C')) = 0);
end $$;

-- ================================================================= O5 a connection made this way is managed like any other link
do $$ declare s jsonb; tk text; code text; r text; cl text := (select v from oc where name = 'claude'); U text := 'https://claude.ai/api/mcp/auth_callback'; V text := 'five' || repeat('f', 42); n int; begin
  delete from public.mcp_links where user_id = usr('B');
  code := approve(usr('B'), cl, U, V, 'read', false);
  tk := xchg(code, cl, U, V) ->> 'access_token';
  perform as_user(usr('B'));
  s := try('select public.assistant_status()::text')::jsonb;
  perform chk('the dashboard lists it', exists (select 1 from jsonb_array_elements(s -> 'links') l where l ->> 'kind' = 'claude' and l ->> 'scope' = 'read'), s::text);
  r := try('select public.assistant_link_update(''claude'', ''edit'', true)');
  perform chk('the owner can switch the scope and the phone setting', r = '' and public.mcp_exec(tk, 'check', '{}') ->> 'scope' = 'edit' and (select show_phones from public.mcp_links where user_id = usr('B') and kind = 'claude'), r);
  perform chk('the token keeps working after the scope change', public.mcp_exec(tk, 'check', '{}') ->> 'ok' = 'true');
  perform chk('Unlink removes it at once', try('select public.assistant_link_revoke(''claude'')') = '' and public.mcp_exec(tk, 'check', '{}') ->> 'error' = 'unauthorized');
  code := approve(usr('B'), cl, U, 'adm' || repeat('b', 42), 'read', false);
  tk := xchg(code, cl, U, 'adm' || repeat('b', 42)) ->> 'access_token';
  perform as_user(usr('A'));
  s := try('select public.admin_assistants_overview()::text')::jsonb;
  perform chk('the admin overview lists the OAuth connection with the owner''s name', exists (select 1 from jsonb_array_elements(s -> 'links') l where l ->> 'kind' = 'claude' and l ->> 'name' = 'Customer B'), left(s::text, 300));
  perform chk('the admin can revoke it', try('select public.admin_assistant_revoke(''' || usr('B') || ''', ''claude'')') = '' and public.mcp_exec(tk, 'check', '{}') ->> 'error' = 'unauthorized');
  perform as_user(null);
  perform chk('the oauth tables are not readable by a signed-in customer', (select try('select count(*)::text from public.oauth_codes')) like 'ERR:permission denied%' and (select try('select count(*)::text from public.oauth_clients')) like 'ERR:permission denied%');
  -- deleting an account removes its codes and connections
  insert into public.profiles (id, full_name, role, status) values ('99999999-9999-4999-8999-999999999999', 'Temp', 'customer', 'active');
  insert into public.test_plans values ('99999999-9999-4999-8999-999999999999', 'pro');
  code := approve('99999999-9999-4999-8999-999999999999', cl, U, 'tmp' || repeat('t', 42));
  perform chk('(setup) a code exists for the temporary account', code ~ '^[0-9a-f]{64}$');
  delete from public.profiles where id = '99999999-9999-4999-8999-999999999999';
  perform chk('deleting the account removes its codes', not exists (select 1 from public.oauth_codes where user_id = '99999999-9999-4999-8999-999999999999'));
  delete from public.oauth_clients where client_id = cl;
  perform chk('removing a client removes its codes', not exists (select 1 from public.oauth_codes where client_id = cl));
end $$;
