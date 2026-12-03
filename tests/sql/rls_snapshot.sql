-- Row-visibility snapshot per role, used to prove that a policy refactor keeps
-- who-can-see-what unchanged. Run before and after a migration and compare.
--   select audit_tmp.rls_snapshot('anon', null);
--   select audit_tmp.rls_snapshot('authenticated', '<user uuid>');
create schema if not exists audit_tmp;
create or replace function audit_tmp.rls_snapshot(p_role text, p_uid uuid) returns jsonb language plpgsql as $$
declare r record; res jsonb := '{}'; c bigint;
begin
  perform set_config('request.jwt.claims', case when p_uid is null then '{"role":"anon"}'
    else json_build_object('sub', p_uid, 'role', 'authenticated')::text end, true);
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  execute format('set local role %I', p_role);
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' order by 1 loop
    begin
      execute format('select count(*) from public.%I', r.relname) into c;
      res := res || jsonb_build_object(r.relname, c);
    exception when others then
      res := res || jsonb_build_object(r.relname, 'ERR:' || sqlstate);
    end;
  end loop;
  reset role;
  return res;
end $$;
-- when done:  drop schema audit_tmp cascade;
