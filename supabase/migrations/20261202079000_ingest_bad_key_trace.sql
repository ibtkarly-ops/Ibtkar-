-- Found by the black-box API test: a wrong ingest key was refused with RAISE, and the RAISE rolled back the `scan.bad_key` trace written
-- a line earlier, so the attempt left no event. The refusal for an unknown caller is now a normal result ({ok:false}) so the trace commits.
create or replace function public.sec_ingest_findings(p_key text, p_tool text, p_findings jsonb, p_complete boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_secret text; v_ok boolean := false; v_scan bigint; f jsonb; v_sev text; v_fp text; v_ins boolean; v_new int := 0; v_total int := 0; v_fixed int := 0;
  v_seen text[] := '{}'; v_kind text; v_object text;
begin
  if p_tool not in ('gitleaks', 'semgrep', 'trivy', 'npm-audit', 'zap', 'headers', 'osv') then raise exception 'bad_tool'; end if;
  if jsonb_typeof(p_findings) <> 'array' or jsonb_array_length(p_findings) > 500 then raise exception 'bad_payload'; end if;
  if auth.uid() is not null then
    if not public.sec_write() then raise exception 'forbidden'; end if;
  elsif auth.role() = 'service_role' or session_user in ('postgres', 'supabase_admin') then
    null;
  else
    select ps.value into v_secret from public.platform_settings ps where ps.key = 'security.ingest_key';
    v_ok := p_key is not null and v_secret is not null and length(v_secret) >= 24 and p_key = v_secret;
    if not v_ok then
      -- only the first 30 per hour are logged, so guessing cannot flood the log; a normal return (not RAISE) keeps the trace
      if public.sec_rate_hit('ingest_bad', 3600, 30) then
        perform public.sec_log('scan.bad_key', 'medium', 'scanner', jsonb_build_object('summary', 'findings upload with a wrong key', 'tool', p_tool), null, null);
      end if;
      return jsonb_build_object('ok', false, 'error', 'forbidden');
    end if;
  end if;

  v_kind := case p_tool when 'gitleaks' then 'secrets' when 'semgrep' then 'code' when 'zap' then 'dast' when 'headers' then 'dast' else 'deps' end;
  insert into public.security_scans (kind, source, started_by) values (v_kind, case when auth.uid() is null then 'ci' else 'manual' end, auth.uid()) returning id into v_scan;
  for f in select * from jsonb_array_elements(p_findings) loop
    v_sev := case lower(coalesce(f ->> 'severity', ''))
               when 'critical' then 'critical' when 'high' then 'high' when 'error' then 'high' when 'medium' then 'medium' when 'moderate' then 'medium'
               when 'warning' then 'medium' when 'info' then 'info' else 'low' end;
    v_object := left(coalesce(f ->> 'object', ''), 300);
    v_fp := p_tool || ':' || left(coalesce(f ->> 'rule', 'unknown'), 120) || ':' || v_object;
    if v_fp = any (v_seen) then continue; end if;
    v_seen := v_seen || v_fp; v_total := v_total + 1;
    insert into public.security_findings as sf (fingerprint, scan_id, kind, rule, severity, object, detail, suggestion)
    values (v_fp, v_scan, p_tool, left(coalesce(f ->> 'rule', 'unknown'), 120), v_sev, v_object, left(coalesce(f ->> 'detail', ''), 600), left(coalesce(f ->> 'suggestion', ''), 400))
    on conflict (fingerprint) do update set last_seen = now(), scan_id = v_scan, severity = excluded.severity, detail = excluded.detail,
      status = case when sf.status = 'fixed' then 'open' else sf.status end, fixed_at = case when sf.status = 'fixed' then null else sf.fixed_at end
    returning (xmax = 0) into v_ins;
    if v_ins then v_new := v_new + 1; end if;
  end loop;
  if p_complete then
    update public.security_findings set status = 'fixed', fixed_at = now() where kind = p_tool and status = 'open' and fingerprint <> all (v_seen);
    get diagnostics v_fixed = row_count;
  end if;
  update public.security_scans set finished_at = now(), status = 'ok', summary = jsonb_build_object('tool', p_tool, 'findings', v_total, 'new', v_new, 'fixed', v_fixed) where id = v_scan;
  if v_new > 0 then
    perform public.sec_log('scan.new_findings', 'low', 'scanner', jsonb_build_object('summary', v_new || ' new finding(s) from ' || p_tool, 'scan', v_scan), null, auth.uid());
  end if;
  return jsonb_build_object('ok', true, 'scan', v_scan, 'findings', v_total, 'new', v_new, 'fixed', v_fixed);
end $$;
revoke all on function public.sec_ingest_findings(text, text, jsonb, boolean) from public;
grant execute on function public.sec_ingest_findings(text, text, jsonb, boolean) to anon, authenticated, service_role;
