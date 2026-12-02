-- IBTIKAR SECURITY CORE — the read/write API behind the Security Command Center and the per-customer panel.
-- Everything here is a server-side function that re-checks WHO is asking; the dashboard is just a client of these.

-- 1) overview: a missing or stale verified backup now counts against the score (it is a real risk, so it must be visible)
create or replace function public.sec_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb; v_crit int; v_high int; v_med int; v_low int; v_fc int; v_fh int; v_fm int; v_score int; v_level text; v_reasons jsonb := '[]'::jsonb;
  v_bk_ok timestamptz; v_bk_any timestamptz; v_bk_age numeric; v_bk_pen int := 0;
begin
  if not public.sec_read() then raise exception 'forbidden'; end if;
  select count(*) filter (where severity = 'critical'), count(*) filter (where severity = 'high'),
         count(*) filter (where severity = 'medium'), count(*) filter (where severity = 'low')
    into v_crit, v_high, v_med, v_low from public.security_events where status in ('open', 'investigating') and at > now() - interval '7 days';
  select count(*) filter (where severity = 'critical'), count(*) filter (where severity = 'high'), count(*) filter (where severity = 'medium')
    into v_fc, v_fh, v_fm from public.security_findings where status = 'open';
  select max(finished_at) filter (where status = 'ok' and verified_at is not null), max(finished_at) into v_bk_ok, v_bk_any from public.backup_runs;
  v_bk_age := extract(epoch from (now() - v_bk_ok)) / 3600;
  if v_bk_ok is null or v_bk_age > 36 then v_bk_pen := 10; end if;
  v_score := least(100, v_crit * 40 + v_high * 15 + v_med * 4 + least(v_low, 10) + v_fc * 30 + v_fh * 12 + v_fm * 3 + v_bk_pen);
  if v_crit + v_fc > 0 then v_reasons := v_reasons || to_jsonb('critical items open: ' || (v_crit + v_fc)); end if;
  if v_high + v_fh > 0 then v_reasons := v_reasons || to_jsonb('high items open: ' || (v_high + v_fh)); end if;
  if v_med + v_fm > 0 then v_reasons := v_reasons || to_jsonb('medium items open: ' || (v_med + v_fm)); end if;
  if v_bk_pen > 0 then v_reasons := v_reasons || to_jsonb('no verified backup in the last 36 hours'::text); end if;
  v_level := case when v_score >= 70 then 'critical' when v_score >= 40 then 'high' when v_score >= 15 then 'medium' else 'low' end;
  v := jsonb_build_object(
    'risk', jsonb_build_object('score', v_score, 'level', v_level, 'reasons', v_reasons),
    'events', jsonb_build_object(
       'open_7d', jsonb_build_object('critical', v_crit, 'high', v_high, 'medium', v_med, 'low', v_low),
       'total_24h', (select count(*) from public.security_events where at > now() - interval '24 hours'),
       'failed_logins_24h', (select coalesce(sum(hits), 0) from public.security_events where kind = 'auth.failed' and at > now() - interval '24 hours'),
       'waf_blocks_24h', (select coalesce(sum(hits), 0) from public.security_events where kind like 'waf.%' and at > now() - interval '24 hours'),
       'last_at', (select max(at) from public.security_events)),
    'findings', jsonb_build_object('critical', v_fc, 'high', v_fh, 'medium', v_fm,
       'open', (select count(*) from public.security_findings where status = 'open'),
       'last_scan_at', (select max(finished_at) from public.security_scans where status = 'ok')),
    'blocks', jsonb_build_object('active', (select count(*) from public.security_blocks where lifted_at is null and expires_at > now())),
    'actions', jsonb_build_object('awaiting_approval', (select count(*) from public.security_actions where status = 'proposed' and needs_approval)),
    'sites', jsonb_build_object(
       'total', (select count(*) from public.websites),
       'published', (select count(*) from public.published_sites),
       'monitored_24h', (select count(distinct website_id) from public.uptime_checks where checked_at > now() - interval '24 hours'),
       'down_now', (select count(*) from (select distinct on (website_id) website_id, ok from public.uptime_checks where checked_at > now() - interval '30 minutes' order by website_id, checked_at desc) x where not ok),
       'quarantined', (select count(*) from public.site_quarantine where restored_at is null)),
    'database', jsonb_build_object(
       'tables', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p')),
       'tables_rls', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relrowsecurity)),
    'backup', jsonb_build_object('last_verified_at', v_bk_ok, 'last_run_at', v_bk_any, 'age_hours', round(v_bk_age, 1),
       'last_restore_ok', (select restore_ok from public.backup_runs where verified_at is not null order by id desc limit 1)),
    'uptime', jsonb_build_object('ok_ratio_24h', (select round(100.0 * count(*) filter (where ok) / nullif(count(*), 0), 2) from public.uptime_checks where checked_at > now() - interval '24 hours')),
    'users', jsonb_build_object('total', (select count(*) from public.profiles),
       'privileged', (select count(*) from public.profiles where role in ('super_admin', 'security_admin', 'admin') and status = 'active'),
       'suspended', (select count(*) from public.profiles where status <> 'active')),
    'generated_at', now());
  return v;
end $$;
revoke all on function public.sec_overview() from public, anon;
grant execute on function public.sec_overview() to authenticated;

-- 2) the per-customer panel. Visible to the Super Admin, Security Admin, Auditor AND ordinary Admins (read-only, same MFA gate).
create or replace function public.sec_customer_overview(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profiles; v_sites uuid[]; v_crit int; v_high int; v_med int; v_low int; v_fc int; v_fh int; v_fm int; v_score int; v_level text;
  v_reasons jsonb := '[]'::jsonb; v_susp int; v_quar int;
begin
  if not (public.sec_read() or (public.is_admin() and public.sec_aal_ok())) then raise exception 'forbidden'; end if;
  select * into p from public.profiles where id = p_user;
  if not found then raise exception 'not_found'; end if;
  select coalesce(array_agg(id), '{}') into v_sites from public.websites where owner_id = p_user;

  select count(*) filter (where severity = 'critical'), count(*) filter (where severity = 'high'),
         count(*) filter (where severity = 'medium'), count(*) filter (where severity = 'low')
    into v_crit, v_high, v_med, v_low
    from public.security_events e
   where e.status in ('open', 'investigating') and e.at > now() - interval '7 days'
     and (e.owner_id = p_user or e.actor_id = p_user or e.website_id = any (v_sites));
  select count(*) filter (where severity = 'critical'), count(*) filter (where severity = 'high'), count(*) filter (where severity = 'medium')
    into v_fc, v_fh, v_fm from public.security_findings where status = 'open' and website_id = any (v_sites);
  select count(*) into v_susp from public.websites where owner_id = p_user and status = 'stopped';
  select count(*) into v_quar from public.site_quarantine where website_id = any (v_sites) and restored_at is null;
  v_score := least(100, v_crit * 40 + v_high * 15 + v_med * 4 + least(v_low, 10) + v_fc * 30 + v_fh * 12 + v_fm * 3 + v_quar * 20);
  if v_crit + v_fc > 0 then v_reasons := v_reasons || to_jsonb('critical items: ' || (v_crit + v_fc)); end if;
  if v_high + v_fh > 0 then v_reasons := v_reasons || to_jsonb('high items: ' || (v_high + v_fh)); end if;
  if v_quar > 0 then v_reasons := v_reasons || to_jsonb('a published version is quarantined'::text); end if;
  if p.status <> 'active' then v_reasons := v_reasons || to_jsonb('account is ' || p.status); end if;
  v_level := case when v_score >= 70 then 'critical' when v_score >= 40 then 'high' when v_score >= 15 then 'medium' else 'low' end;

  return jsonb_build_object(
    'customer', jsonb_build_object('id', p.id, 'name', p.full_name, 'role', p.role, 'status', p.status, 'created_at', p.created_at, 'apps_access', p.apps_access,
        'last_sign_in_at', (select u.last_sign_in_at from auth.users u where u.id = p_user),
        'email_confirmed', (select u.email_confirmed_at is not null from auth.users u where u.id = p_user),
        'mfa_enrolled', exists (select 1 from auth.mfa_factors f where f.user_id = p_user and f.status = 'verified'),
        'sessions', (select count(*) from auth.sessions s where s.user_id = p_user and (s.not_after is null or s.not_after > now()))),
    'risk', jsonb_build_object('score', v_score, 'level', v_level, 'reasons', v_reasons),
    'isolation', jsonb_build_object('suspended_sites', v_susp, 'quarantined_versions', v_quar,
        'active_blocks_against_user_ips', (select count(*) from public.security_blocks b where b.lifted_at is null and b.expires_at > now()
              and b.ip in (select distinct e.ip from public.security_events e where e.actor_id = p_user and e.ip is not null))),
    'events', jsonb_build_object(
        'open_7d', jsonb_build_object('critical', v_crit, 'high', v_high, 'medium', v_med, 'low', v_low),
        'total_30d', (select count(*) from public.security_events e where e.at > now() - interval '30 days' and (e.owner_id = p_user or e.actor_id = p_user or e.website_id = any (v_sites))),
        'recent', coalesce((select jsonb_agg(x) from (select e.id, e.at, e.kind, e.severity, e.source, e.ip, e.path, e.status, e.website_id, e.hits, e.detail ->> 'summary' as summary
              from public.security_events e where e.owner_id = p_user or e.actor_id = p_user or e.website_id = any (v_sites) order by e.at desc limit 25) x), '[]'::jsonb)),
    'sites', coalesce((select jsonb_agg(jsonb_build_object(
          'id', w.id, 'name', w.name, 'type', w.site_type, 'status', w.status, 'url', w.url,
          'published', ps.website_id is not null, 'published_at', ps.published_at, 'hash', left(ps.hash, 12),
          'quarantined', exists (select 1 from public.site_quarantine q where q.website_id = w.id and q.restored_at is null),
          'uptime_24h', (select round(100.0 * count(*) filter (where u.ok) / nullif(count(*), 0), 2) from public.uptime_checks u where u.website_id = w.id and u.checked_at > now() - interval '24 hours'),
          'latency_ms_24h', (select round(avg(u.latency_ms)) from public.uptime_checks u where u.website_id = w.id and u.checked_at > now() - interval '24 hours'),
          'last_check_at', (select max(u.checked_at) from public.uptime_checks u where u.website_id = w.id),
          'last_ok', (select u.ok from public.uptime_checks u where u.website_id = w.id order by u.checked_at desc limit 1),
          'events_7d', (select count(*) from public.security_events e where e.website_id = w.id and e.at > now() - interval '7 days'),
          'open_findings', (select count(*) from public.security_findings f where f.website_id = w.id and f.status = 'open')) order by w.created_at desc)
        from public.websites w left join public.published_sites ps on ps.website_id = w.id where w.owner_id = p_user), '[]'::jsonb),
    'findings', coalesce((select jsonb_agg(x) from (select f.id, f.rule, f.severity, f.object, f.detail, f.suggestion, f.status, f.website_id, f.last_seen
              from public.security_findings f where f.website_id = any (v_sites) and f.status = 'open' order by f.last_seen desc limit 25) x), '[]'::jsonb),
    'actions', coalesce((select jsonb_agg(x) from (select a.id, a.at, a.action, a.status, a.severity, a.reason, a.website_id, a.automatic
              from public.security_actions a where a.website_id = any (v_sites) or (a.target_type = 'user' and a.target_id = p_user::text) order by a.at desc limit 15) x), '[]'::jsonb),
    'admin_changes', coalesce((select jsonb_agg(x) from (select e.at, e.kind, e.severity, e.detail ->> 'summary' as summary
              from public.security_events e where e.kind like 'admin.%' and (e.detail ->> 'target' = p_user::text or e.actor_id = p_user) order by e.at desc limit 10) x), '[]'::jsonb),
    'backup', jsonb_build_object('last_verified_at', (select max(finished_at) from public.backup_runs where status = 'ok' and verified_at is not null),
        'scope', 'platform-wide (one snapshot covers every customer)'),
    'generated_at', now());
end $$;
revoke all on function public.sec_customer_overview(uuid) from public, anon;
grant execute on function public.sec_customer_overview(uuid) to authenticated;

-- 3) settings: only whitelisted keys, validated; secrets are write-only (the console learns "set / not set", never the value)
create or replace function public.sec_settings_get() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if not public.sec_read() then raise exception 'forbidden'; end if;
  select jsonb_build_object(
    'require_mfa', coalesce((select value from public.platform_settings where key = 'security.require_mfa'), 'off'),
    'ip_allow', coalesce((select value from public.platform_settings where key = 'security.ip_allow'), ''),
    'report_key_set', coalesce((select length(value) >= 16 from public.platform_settings where key = 'security.report_key'), false),
    'ingest_key_set', coalesce((select length(value) >= 24 from public.platform_settings where key = 'security.ingest_key'), false),
    'jobs', coalesce((select jsonb_agg(jsonb_build_object('name', j.jobname, 'schedule', j.schedule, 'active', j.active,
              'last_status', (select d.status from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1),
              'last_run', (select d.start_time from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1)) order by j.jobname)
              from cron.job j where j.jobname like 'ibtikar-sec%'), '[]'::jsonb)) into v;
  return v;
end $$;
revoke all on function public.sec_settings_get() from public, anon;
grant execute on function public.sec_settings_get() to authenticated;

create or replace function public.sec_setting_set(p_key text, p_value text) returns void
language plpgsql security definer set search_path = '' as $$
declare v text := coalesce(trim(p_value), ''); ip text;
begin
  if not (public.is_super() and public.sec_aal_ok()) then raise exception 'super_admin_required'; end if;
  if p_key not in ('security.require_mfa', 'security.ip_allow', 'security.report_key', 'security.ingest_key') then raise exception 'bad_key'; end if;
  if p_key = 'security.require_mfa' then
    if v not in ('on', 'off') then raise exception 'bad_value'; end if;
    -- lock-out guard: it can only be switched ON from a session that already passed MFA
    if v = 'on' and coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then raise exception 'mfa_required_to_enable'; end if;
  elsif p_key = 'security.ip_allow' then
    if v <> '' then
      for ip in select trim(x) from unnest(string_to_array(v, ',')) x loop
        begin perform ip::inet; exception when others then raise exception 'bad_ip: %', left(ip, 50); end;
      end loop;
    end if;
    if length(v) > 500 then raise exception 'too_long'; end if;
  elsif p_key = 'security.report_key' then
    if v <> '' and length(v) < 16 then raise exception 'key_too_short'; end if;
  elsif p_key = 'security.ingest_key' then
    if v <> '' and length(v) < 24 then raise exception 'key_too_short'; end if;
  end if;
  if v = '' and p_key in ('security.report_key', 'security.ingest_key', 'security.ip_allow') then
    delete from public.platform_settings where key = p_key;
  else
    insert into public.platform_settings (key, value, updated_at, updated_by) values (p_key, v, now(), auth.uid())
    on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
  end if;
end $$;
revoke all on function public.sec_setting_set(text, text) from public, anon;
grant execute on function public.sec_setting_set(text, text) to authenticated;

-- 4) findings from real scanners (Gitleaks, Semgrep, Trivy, npm audit, ZAP…) run in CI or locally.
--    Callers: (a) CI with the shared ingest key, (b) a Security Admin / Super Admin from the console, (c) a direct privileged DB session.
create or replace function public.sec_ingest_findings(p_key text, p_tool text, p_findings jsonb, p_complete boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_secret text; v_ok boolean := false; v_scan bigint; f jsonb; v_sev text; v_fp text; v_ins boolean; v_new int := 0; v_total int := 0; v_fixed int := 0;
  v_seen text[] := '{}'; v_kind text; v_object text;
begin
  if p_tool not in ('gitleaks', 'semgrep', 'trivy', 'npm-audit', 'zap', 'headers', 'osv') then raise exception 'bad_tool'; end if;
  if jsonb_typeof(p_findings) <> 'array' or jsonb_array_length(p_findings) > 500 then raise exception 'bad_payload'; end if;
  if auth.uid() is not null then
    v_ok := public.sec_write();
  elsif auth.role() = 'service_role' or session_user in ('postgres', 'supabase_admin') then
    v_ok := true;
  else
    select ps.value into v_secret from public.platform_settings ps where ps.key = 'security.ingest_key';
    v_ok := p_key is not null and v_secret is not null and length(v_secret) >= 24 and p_key = v_secret;
    -- wrong key: refuse, and leave a trace — but only the first 30 per hour, so guessing cannot flood the log (or lock out the real CI key)
    if not v_ok and public.sec_rate_hit('ingest_bad', 3600, 30) then
      perform public.sec_log('scan.bad_key', 'medium', 'scanner', jsonb_build_object('summary', 'findings upload with a wrong key', 'tool', p_tool), null, null);
    end if;
  end if;
  if not v_ok then raise exception 'forbidden'; end if;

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
  return jsonb_build_object('scan', v_scan, 'findings', v_total, 'new', v_new, 'fixed', v_fixed);
end $$;
revoke all on function public.sec_ingest_findings(text, text, jsonb, boolean) from public;
grant execute on function public.sec_ingest_findings(text, text, jsonb, boolean) to anon, authenticated, service_role;

-- 5) data for the PDF / CSV report (one call, capped, read-only)
create or replace function public.sec_report_pack(p_days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d integer := least(greatest(coalesce(p_days, 30), 1), 365);
begin
  if not public.sec_read() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'period_days', d, 'generated_at', now(), 'generated_by', auth.uid(),
    'overview', public.sec_overview(),
    'events_by_severity', coalesce((select jsonb_object_agg(severity, n) from (select severity, sum(hits)::int n from public.security_events where at > now() - make_interval(days => d) group by 1) x), '{}'::jsonb),
    'events_by_day', coalesce((select jsonb_agg(x order by x.day) from (select date_trunc('day', at)::date as day, count(*) n, count(*) filter (where severity in ('high', 'critical')) severe
                         from public.security_events where at > now() - make_interval(days => d) group by 1) x), '[]'::jsonb),
    'top_kinds', coalesce((select jsonb_agg(x) from (select kind, sum(hits)::int n from public.security_events where at > now() - make_interval(days => d) group by 1 order by 2 desc limit 10) x), '[]'::jsonb),
    'top_ips', coalesce((select jsonb_agg(x) from (select ip, sum(hits)::int n from public.security_events where ip is not null and at > now() - make_interval(days => d) group by 1 order by 2 desc limit 10) x), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(x) from (select id, at, kind, severity, source, ip, path, status, hits, verified, detail ->> 'summary' as summary
                         from public.security_events where at > now() - make_interval(days => d) order by at desc limit 1000) x), '[]'::jsonb),
    'findings', coalesce((select jsonb_agg(x) from (select id, kind, rule, severity, object, detail, suggestion, status, first_seen, last_seen
                         from public.security_findings where status in ('open', 'accepted') or last_seen > now() - make_interval(days => d) order by case severity when 'critical' then 1 when 'high' then 2 when 'medium' then 3 else 4 end, last_seen desc limit 500) x), '[]'::jsonb),
    'actions', coalesce((select jsonb_agg(x) from (select id, at, action, target_type, target_id, severity, status, automatic, reason, result, decided_at, executed_at, rolled_back_at
                         from public.security_actions where at > now() - make_interval(days => d) order by at desc limit 300) x), '[]'::jsonb),
    'blocks', coalesce((select jsonb_agg(x) from (select id, ip, reason, created_at, expires_at, automatic, lifted_at from public.security_blocks where created_at > now() - make_interval(days => d) order by created_at desc limit 300) x), '[]'::jsonb),
    'backups', coalesce((select jsonb_agg(x) from (select id, trigger, started_at, finished_at, status, tables, rows, bytes, verified_at, restore_ok, error from public.backup_runs order by id desc limit 20) x), '[]'::jsonb),
    'scans', coalesce((select jsonb_agg(x) from (select id, kind, source, started_at, finished_at, status, summary from public.security_scans order by id desc limit 30) x), '[]'::jsonb),
    'admin_changes', coalesce((select jsonb_agg(x) from (select at, kind, severity, actor_id, detail ->> 'summary' as summary from public.security_events
                         where kind like 'admin.%' and at > now() - make_interval(days => d) order by at desc limit 300) x), '[]'::jsonb));
end $$;
revoke all on function public.sec_report_pack(integer) from public, anon;
grant execute on function public.sec_report_pack(integer) to authenticated;
