-- IBTIKAR BACKUP ENGINE.
-- A run snapshots every public table (except telemetry/backup tables), encrypts each table with AES-256 (pgcrypto, key in Supabase Vault)
-- and counts as SUCCESSFUL only after it has been decrypted again, matched against its checksum and RESTORED into temporary copies whose
-- rows are compared with the snapshot. Restore tests never touch live tables.
-- Honest limits (also in docs/SECURITY_CORE.md): the snapshot lives in the same Supabase project; the "off-server copy" is the encrypted
-- export a Super Admin downloads (sec_backup_export + sec_backup_key_export). Storage files (site images) and auth.users are not part of
-- the SQL snapshot (Supabase's own project backups / PITR cover auth).

create table public.backup_runs (
  id                bigint generated always as identity primary key,
  kind              text not null default 'db',
  trigger           text not null default 'manual',
  started_at        timestamptz not null default now(),
  finished_at       timestamptz,
  status            text not null default 'running' check (status in ('running', 'ok', 'failed')),
  tables            integer,
  rows              bigint,
  bytes             bigint,
  checksum          text,
  verified_at       timestamptz,
  verify_note       text,
  restore_tested_at timestamptz,
  restore_ok        boolean,
  restore_note      text,
  error             text,
  created_by        uuid
);
create table public.backup_data (
  run_id     bigint not null references public.backup_runs(id) on delete cascade,
  table_name text not null,
  row_count  integer not null,
  checksum   text not null,
  payload    bytea not null,
  primary key (run_id, table_name)
);
alter table public.backup_runs enable row level security;
alter table public.backup_data enable row level security;
create policy br_read on public.backup_runs for select to authenticated using (public.sec_read());
create policy deny_api on public.backup_data as restrictive for all to anon, authenticated using (false) with check (false);
revoke all on public.backup_runs, public.backup_data from anon, authenticated;
grant select on public.backup_runs to authenticated;

-- encryption key (created once; never returned by any API except the logged Super-Admin export below)
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'ibtikar_backup_key', 'AES key for IBTIKAR logical backups')
where not exists (select 1 from vault.secrets where name = 'ibtikar_backup_key');

create or replace function public._sec_backup_key() returns text
language sql stable security definer set search_path = '' as $$
  select ds.decrypted_secret from vault.decrypted_secrets ds where ds.name = 'ibtikar_backup_key';
$$;
revoke all on function public._sec_backup_key() from public, anon, authenticated;

create or replace function public._sec_backup_tables() returns setof text
language sql stable security definer set search_path = '' as $$
  select c.relname::text from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'
    and c.relname not in ('backup_runs', 'backup_data', 'security_rate', 'uptime_checks')
  order by 1;
$$;
revoke all on function public._sec_backup_tables() from public, anon, authenticated;

create or replace function public._sec_sha(p text) returns text
language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex'); $$;
revoke all on function public._sec_sha(text) from public, anon, authenticated;

-- verification: decrypt, checksum, row count, then a real restore into a temporary copy compared with the snapshot
create or replace function public.sec_backup_verify(p_run bigint) returns jsonb
language plpgsql security definer set search_path = '' set timezone = 'UTC' as $$
declare r record; v_key text := public._sec_backup_key(); v_txt text; v_json jsonb; v_cnt integer; v_a text; v_b text; v_tables integer; v_rows bigint; v_note text;
begin
  if auth.uid() is not null and not public.sec_write() then raise exception 'forbidden'; end if;
  if not exists (select 1 from public.backup_data where run_id = p_run) then raise exception 'run_not_found'; end if;
  for r in select d.table_name, d.row_count, d.checksum, d.payload from public.backup_data d where d.run_id = p_run order by d.table_name loop
    v_txt := extensions.pgp_sym_decrypt(r.payload, v_key);
    if public._sec_sha(v_txt) <> r.checksum then raise exception 'checksum mismatch in table %', r.table_name; end if;
    v_json := v_txt::jsonb;
    if jsonb_array_length(v_json) <> r.row_count then raise exception 'row count mismatch in table %', r.table_name; end if;
    -- restore test: rebuild the table from the snapshot into a temporary copy
    execute format('create temp table _rt on commit drop as select * from jsonb_populate_recordset(null::public.%I, $1)', r.table_name) using v_json;
    execute 'select count(*) from _rt' into v_cnt;
    if v_cnt <> r.row_count then raise exception 'restore row count mismatch in table %', r.table_name; end if;
    execute 'select coalesce(md5(string_agg(j::text, '''' order by j::text)), '''') from (select to_jsonb(x) j from _rt x) q' into v_a;
    select coalesce(md5(string_agg(e::text, '' order by e::text)), '') into v_b from jsonb_array_elements(v_json) e;
    if v_a <> v_b then raise exception 'restored content differs from snapshot in table %', r.table_name; end if;
    execute 'drop table _rt';
  end loop;
  select count(*), coalesce(sum(row_count), 0) into v_tables, v_rows from public.backup_data where run_id = p_run;
  v_note := v_tables || ' tables / ' || v_rows || ' rows: decrypted, checksums matched, restored into temporary copies and compared with the snapshot';
  update public.backup_runs set verified_at = now(), verify_note = v_note, restore_tested_at = now(), restore_ok = true, restore_note = v_note where id = p_run;
  return jsonb_build_object('ok', true, 'tables', v_tables, 'rows', v_rows);
exception when others then
  update public.backup_runs set status = 'failed', error = left(sqlerrm, 400), restore_tested_at = now(), restore_ok = false, restore_note = left(sqlerrm, 400) where id = p_run;
  delete from public.backup_data where run_id = p_run;
  perform public.sec_log('backup.failed', 'critical', 'backup', jsonb_build_object('summary', 'backup verification failed: ' || left(sqlerrm, 200), 'run', p_run), null, auth.uid());
  return jsonb_build_object('ok', false, 'error', sqlerrm);
end $$;
revoke all on function public.sec_backup_verify(bigint) from public, anon;
grant execute on function public.sec_backup_verify(bigint) to authenticated, service_role;

create or replace function public.sec_backup_run(p_trigger text default 'manual') returns jsonb
language plpgsql security definer set search_path = '' set timezone = 'UTC' as $$
declare v_run bigint; v_key text := public._sec_backup_key(); t text; v_json jsonb; v_txt text; v_n integer; v_rows bigint := 0; v_tabs integer := 0; v_bytes bigint := 0; v_all text := ''; v_ver jsonb; v_chk text;
begin
  if auth.uid() is not null and not public.sec_write() then raise exception 'forbidden'; end if;
  if v_key is null then raise exception 'backup key missing'; end if;
  insert into public.backup_runs (trigger, created_by) values (case when p_trigger = 'cron' then 'cron' else 'manual' end, auth.uid()) returning id into v_run;
  begin
    for t in select * from public._sec_backup_tables() loop
      execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t) into v_json;
      v_txt := v_json::text; v_n := jsonb_array_length(v_json); v_chk := public._sec_sha(v_txt);
      insert into public.backup_data (run_id, table_name, row_count, checksum, payload)
      values (v_run, t, v_n, v_chk, extensions.pgp_sym_encrypt(v_txt, v_key, 'cipher-algo=aes256, compress-algo=1'));
      v_rows := v_rows + v_n; v_tabs := v_tabs + 1; v_all := v_all || t || ':' || v_chk || ';';
    end loop;
    select coalesce(sum(length(payload)), 0) into v_bytes from public.backup_data where run_id = v_run;
    update public.backup_runs set status = 'ok', finished_at = now(), tables = v_tabs, rows = v_rows, bytes = v_bytes, checksum = public._sec_sha(v_all) where id = v_run;
  exception when others then
    update public.backup_runs set status = 'failed', finished_at = now(), error = left(sqlerrm, 400) where id = v_run;
    delete from public.backup_data where run_id = v_run;
    perform public.sec_log('backup.failed', 'critical', 'backup', jsonb_build_object('summary', 'backup failed: ' || left(sqlerrm, 200), 'run', v_run), null, auth.uid());
    return jsonb_build_object('ok', false, 'run', v_run, 'error', sqlerrm);
  end;
  v_ver := public.sec_backup_verify(v_run);
  if (v_ver ->> 'ok')::boolean then
    -- keep the 7 newest verified runs, drop failed runs older than 30 days
    delete from public.backup_runs b where b.status = 'ok' and b.id not in (
      select x.id from (select r.id, row_number() over (order by r.id desc) rn from public.backup_runs r where r.status = 'ok' and r.verified_at is not null) x where x.rn <= 7);
    delete from public.backup_runs where status = 'failed' and started_at < now() - interval '30 days';
    perform public.sec_log('backup.ok', 'info', 'backup', jsonb_build_object('summary', 'backup #' || v_run || ' verified: ' || v_tabs || ' tables, ' || v_rows || ' rows, ' || v_bytes || ' bytes (encrypted)', 'run', v_run), null, auth.uid());
  end if;
  return jsonb_build_object('ok', (v_ver ->> 'ok')::boolean, 'run', v_run, 'tables', v_tabs, 'rows', v_rows, 'bytes', v_bytes, 'verify', v_ver);
end $$;
revoke all on function public.sec_backup_run(text) from public, anon;
grant execute on function public.sec_backup_run(text) to authenticated, service_role;

-- off-server copy: the encrypted bundle (Super Admin) and, separately, the key — both leave a high-severity trace
create or replace function public.sec_backup_export(p_run bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare v_out jsonb;
begin
  if not (public.is_super() and public.sec_aal_ok()) then raise exception 'forbidden'; end if;
  if not exists (select 1 from public.backup_runs where id = p_run and status = 'ok' and verified_at is not null) then raise exception 'run_not_verified'; end if;
  select jsonb_build_object('format', 'ibtikar-backup-v1', 'run', p_run, 'created', now(), 'cipher', 'OpenPGP symmetric AES-256 (pgcrypto pgp_sym_encrypt)',
                            'tables', jsonb_object_agg(d.table_name, jsonb_build_object('rows', d.row_count, 'sha256', d.checksum, 'data', encode(d.payload, 'base64'))))
    into v_out from public.backup_data d where d.run_id = p_run;
  perform public.sec_log('admin.backup_export', 'high', 'admin', jsonb_build_object('summary', 'backup #' || p_run || ' exported (encrypted)'), null, auth.uid());
  return v_out::text;
end $$;
create or replace function public.sec_backup_key_export() returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_super() and public.sec_aal_ok()) then raise exception 'forbidden'; end if;
  perform public.sec_log('admin.backup_key_export', 'high', 'admin', jsonb_build_object('summary', 'backup encryption key revealed to a Super Admin'), null, auth.uid());
  return public._sec_backup_key();
end $$;
revoke all on function public.sec_backup_export(bigint) from public, anon;
revoke all on function public.sec_backup_key_export() from public, anon;
grant execute on function public.sec_backup_export(bigint) to authenticated;
grant execute on function public.sec_backup_key_export() to authenticated;

select cron.schedule('ibtikar-sec-backup', '30 2 * * *', $$select public.sec_backup_run('cron')$$);
