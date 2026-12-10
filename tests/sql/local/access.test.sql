-- Opening a service for ONE user (20261213000000_user_service_access.sql). Runs in the same scratch database as assistants.test.sql and oauth.test.sql, right
-- after them, and reuses chk(), usr(), as_user(), try(). Accounts: A super admin, B paid customer, C free customer, E suspended customer.
create function opn(p_by uuid, p_aal text, p_user uuid, p_service text, p_on boolean) returns text language plpgsql as $$
declare r text;
begin
  perform as_user(p_by, p_aal);
  r := try(format('select public.admin_set_service_access(%L, %L, %L)', p_user, p_service, p_on));
  perform as_user(null);
  return r;
end $$;
-- D was deleted by the OAuth tests, so a fresh paid-or-free account F stands in for "somebody else"
create function fuid() returns uuid language sql immutable as $$ select 'ffffffff-ffff-4fff-8fff-fffffffffff6'::uuid $$;
insert into public.profiles (id, full_name, role, status) values (fuid(), 'Customer F', 'customer', 'active');
create function gate(p_uid uuid) returns text language sql as $$ select public._mcp_gate(p_uid) $$;
create function seen(p_by uuid, p_aal text default 'aal1') returns text language plpgsql as $$
declare r text;
begin
  perform as_user(p_by, p_aal);
  r := try('select string_agg(service, '','' order by service) from public.user_service_access');
  perform as_user(null);
  return coalesce(r, '');
end $$;

do $$ declare r text; n int; begin
  perform chk('RLS is on user_service_access', (select relrowsecurity from pg_class where oid = 'public.user_service_access'::regclass));
  perform chk('anon has no privileges on the table', not has_table_privilege('anon', 'public.user_service_access', 'select') and not has_table_privilege('anon', 'public.user_service_access', 'insert'));
  perform chk('authenticated can only read the table (no insert, update or delete)', has_table_privilege('authenticated', 'public.user_service_access', 'select')
    and not has_table_privilege('authenticated', 'public.user_service_access', 'insert') and not has_table_privilege('authenticated', 'public.user_service_access', 'update') and not has_table_privilege('authenticated', 'public.user_service_access', 'delete'));
  perform chk('anon cannot execute admin_set_service_access, authenticated can', not has_function_privilege('anon', 'public.admin_set_service_access(uuid,text,boolean)', 'execute') and has_function_privilege('authenticated', 'public.admin_set_service_access(uuid,text,boolean)', 'execute'));
  perform chk('the assistants gate is still not callable from the outside', not has_function_privilege('authenticated', 'public._mcp_gate(uuid)', 'execute') and not has_function_privilege('anon', 'public._mcp_gate(uuid)', 'execute'));

  -- set the stage: switch closed, B on a paid plan, C on the free one
  update public.platform_settings set value = 'soon' where key = 'public.svc_assistants';
  insert into public.test_plans (uid, code) values (usr('B'), 'pro') on conflict (uid) do update set code = 'pro';
  delete from public.test_plans where uid = usr('C');
  delete from public.user_service_access;
  perform chk('before: a paid customer is "soon" while the switch is closed', gate(usr('B')) = 'soon', gate(usr('B')));

  -- who can open
  r := opn(usr('B'), 'aal1', usr('B'), 'assistants', true);
  perform chk('a customer cannot open a service for himself', r = 'ERR:forbidden', r);
  r := opn(usr('B'), 'aal1', usr('C'), 'assistants', true);
  perform chk('a customer cannot open a service for someone else', r = 'ERR:forbidden', r);
  r := opn(null, 'aal1', usr('B'), 'assistants', true);
  perform chk('nobody signed in cannot open anything', r = 'ERR:forbidden', r);
  insert into public.platform_settings (key, value) values ('security.require_mfa', 'on') on conflict (key) do update set value = 'on';
  r := opn(usr('A'), 'aal1', usr('B'), 'assistants', true);
  perform chk('the super admin without the second factor is refused when the platform requires it', r = 'ERR:forbidden', r);
  perform chk('...and nothing was written', (select count(*) from public.user_service_access) = 0);
  r := opn(usr('A'), 'aal2', usr('B'), 'assistants', true);
  perform chk('the super admin with the second factor can open it', r = '', r);
  delete from public.platform_settings where key = 'security.require_mfa';

  -- what opening does
  perform chk('one row, with who opened it', (select count(*) from public.user_service_access where user_id = usr('B') and service = 'assistants' and granted_by = usr('A')) = 1);
  perform chk('every change is in the audit log', (select count(*) from public.audit_logs where action = 'user.service_access' and actor_id = usr('A') and (meta ->> 'id')::uuid = usr('B') and meta ->> 'service' = 'assistants' and (meta -> 'on')::text = 'true') = 1);
  r := opn(usr('A'), 'aal1', usr('B'), 'assistants', true);
  perform chk('opening twice is harmless and leaves one row', r = '' and (select count(*) from public.user_service_access where user_id = usr('B')) = 1, r);
  perform chk('the gate for B is now open (paid plan, switch still closed)', gate(usr('B')) = 'ok', gate(usr('B')));
  perform chk('the switch itself is untouched', (select value from public.platform_settings where key = 'public.svc_assistants') = 'soon');
  perform chk('it does not open the service for anyone else', gate(fuid()) = 'soon' and gate(usr('C')) = 'soon', gate(fuid()) || ',' || gate(usr('C')));

  -- the paid-plan rule stays
  r := opn(usr('A'), 'aal1', usr('C'), 'assistants', true);
  perform chk('a free account opened by the owner still needs a paid plan', gate(usr('C')) = 'upgrade', gate(usr('C')));
  perform opn(usr('A'), 'aal1', usr('C'), 'assistants', false);

  -- other services and bad input
  r := opn(usr('A'), 'aal1', fuid(), 'chatgpt', true);
  perform chk('opening chatgpt works', r = '' and (select count(*) from public.user_service_access where user_id = fuid() and service = 'chatgpt') = 1, r);
  perform chk('...and does not open the assistants gate', gate(fuid()) = 'soon', gate(fuid()));
  r := opn(usr('A'), 'aal1', fuid(), 'nonsense', true);
  perform chk('an unknown service is refused', r = 'ERR:bad_service', r);
  r := opn(usr('A'), 'aal1', fuid(), null, true);
  perform chk('a missing service is refused', r = 'ERR:bad_service', r);
  r := opn(usr('A'), 'aal1', '99999999-9999-4999-8999-999999999999', 'chatgpt', true);
  perform chk('an unknown user is refused', r = 'ERR:not_found', r);
  begin insert into public.user_service_access (user_id, service) values (fuid(), 'bogus'); perform chk('the table itself only holds known services', false); exception when check_violation then perform chk('the table itself only holds known services', true); end;

  -- who can read
  perform chk('a customer reads only his own rows', seen(usr('B')) = 'assistants' and seen(fuid()) = 'chatgpt' and seen(usr('C')) = '', seen(usr('B')) || '|' || seen(fuid()) || '|' || seen(usr('C')));
  perform chk('staff read all rows', seen(usr('A')) = 'assistants,chatgpt', seen(usr('A')));
  perform chk('a customer cannot write the table directly', (select try(format('insert into public.user_service_access (user_id, service) values (%L, ''link'')', usr('B')))) like 'ERR:%');
  perform chk('...nor delete from it', (select try(format('delete from public.user_service_access where user_id = %L', usr('B')))) like 'ERR:%' and (select count(*) from public.user_service_access where user_id = usr('B')) = 1);

  -- closing it again, a suspended account, and a deleted account
  r := opn(usr('A'), 'aal1', usr('B'), 'assistants', false);
  perform chk('closing it removes the row and closes the gate again', r = '' and gate(usr('B')) = 'soon' and (select count(*) from public.user_service_access where user_id = usr('B')) = 0, r || '/' || gate(usr('B')));
  perform chk('the close is in the audit log too', (select count(*) from public.audit_logs where action = 'user.service_access' and (meta ->> 'id')::uuid = usr('B') and (meta -> 'on')::text = 'false') = 1);
  perform opn(usr('A'), 'aal1', usr('E'), 'assistants', true);
  perform chk('a suspended account stays inactive even when opened', gate(usr('E')) = 'inactive', gate(usr('E')));
  delete from public.profiles where id = usr('E');
  perform chk('deleting an account removes what was opened for it', (select count(*) from public.user_service_access where user_id = usr('E')) = 0);
end $$;
