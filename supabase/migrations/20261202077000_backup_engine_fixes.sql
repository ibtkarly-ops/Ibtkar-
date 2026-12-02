-- Found by the permission test of the backup engine (not by review):
--   sec_backup_verify raised `forbidden` INSIDE the block guarded by `exception when others`, so the handler swallowed the refusal and ran
--   with definer rights: ANY signed-in customer could call it, mark backup #N as failed and delete its data. The access checks now sit
--   outside the guarded block, and a failed *verification* no longer deletes the snapshot (it stays for diagnosis; retention removes it).
-- Also: run duration was always 0 because now() is the transaction start; clock_timestamp() is used instead.

alter table public.backup_runs alter column started_at set default clock_timestamp();

create or replace function public.sec_backup_verify(p_run bigint) returns jsonb
language plpgsql security definer set search_path = '' set timezone = 'UTC' as $$
declare r record; v_key text := public._sec_backup_key(); v_txt text; v_json jsonb; v_cnt integer; v_a text; v_b text; v_tables integer; v_rows bigint; v_note text;
begin
  if auth.uid() is not null and not public.sec_write() then raise exception 'forbidden'; end if;
  if not exists (select 1 from public.backup_data where run_id = p_run) then raise exception 'run_not_found'; end if;
  begin
    for r in select d.table_name, d.row_count, d.checksum, d.payload from public.backup_data d where d.run_id = p_run order by d.table_name loop
      v_txt := extensions.pgp_sym_decrypt(r.payload, v_key);
      if public._sec_sha(v_txt) <> r.checksum then raise exception 'checksum mismatch in table %', r.table_name; end if;
      v_json := v_txt::jsonb;
      if jsonb_array_length(v_json) <> r.row_count then raise exception 'row count mismatch in table %', r.table_name; end if;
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
    update public.backup_runs set verified_at = clock_timestamp(), verify_note = v_note, restore_tested_at = clock_timestamp(), restore_ok = true, restore_note = v_note where id = p_run;
    return jsonb_build_object('ok', true, 'tables', v_tables, 'rows', v_rows);
  exception when others then
    update public.backup_runs set status = 'failed', error = left(sqlerrm, 400), restore_tested_at = clock_timestamp(), restore_ok = false, restore_note = left(sqlerrm, 400) where id = p_run;
    perform public.sec_log('backup.failed', 'critical', 'backup', jsonb_build_object('summary', 'backup verification failed: ' || left(sqlerrm, 200), 'run', p_run), null, auth.uid());
    return jsonb_build_object('ok', false, 'error', sqlerrm);
  end;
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
    update public.backup_runs set status = 'ok', finished_at = clock_timestamp(), tables = v_tabs, rows = v_rows, bytes = v_bytes, checksum = public._sec_sha(v_all) where id = v_run;
  exception when others then
    update public.backup_runs set status = 'failed', finished_at = clock_timestamp(), error = left(sqlerrm, 400) where id = v_run;
    delete from public.backup_data where run_id = v_run;           -- a half-written snapshot is useless
    perform public.sec_log('backup.failed', 'critical', 'backup', jsonb_build_object('summary', 'backup failed: ' || left(sqlerrm, 200), 'run', v_run), null, auth.uid());
    return jsonb_build_object('ok', false, 'run', v_run, 'error', sqlerrm);
  end;
  v_ver := public.sec_backup_verify(v_run);
  if (v_ver ->> 'ok')::boolean then
    -- keep the 7 newest verified runs; failed runs are kept 30 days for diagnosis
    delete from public.backup_runs b where b.status = 'ok' and b.id not in (
      select x.id from (select r.id, row_number() over (order by r.id desc) rn from public.backup_runs r where r.status = 'ok' and r.verified_at is not null) x where x.rn <= 7);
    delete from public.backup_runs where status = 'failed' and started_at < now() - interval '30 days';
    perform public.sec_log('backup.ok', 'info', 'backup', jsonb_build_object('summary', 'backup #' || v_run || ' verified: ' || v_tabs || ' tables, ' || v_rows || ' rows, ' || v_bytes || ' bytes (encrypted)', 'run', v_run), null, auth.uid());
  end if;
  return jsonb_build_object('ok', (v_ver ->> 'ok')::boolean, 'run', v_run, 'tables', v_tabs, 'rows', v_rows, 'bytes', v_bytes, 'verify', v_ver);
end $$;
revoke all on function public.sec_backup_run(text) from public, anon;
grant execute on function public.sec_backup_run(text) to authenticated, service_role;
