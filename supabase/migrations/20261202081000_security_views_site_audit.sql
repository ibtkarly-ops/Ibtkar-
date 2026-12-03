-- IBTIKAR SECURITY CORE — data for the console sections (access, API, database) and the Code Auditor for customer sites.
-- The auditor is READ-ONLY: it reads published HTML and writes findings; it never edits a customer's site or any production file.

-- 1) IAM overview: every non-customer account with the facts that matter (MFA, last sign-in, live sessions)
create or replace function public.sec_access_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.sec_read() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'mfa_required', coalesce((select value from public.platform_settings where key = 'security.require_mfa'), 'off'),
    'staff', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name, 'role', p.role, 'status', p.status, 'created_at', p.created_at,
        'last_sign_in_at', (select u.last_sign_in_at from auth.users u where u.id = p.id),
        'mfa_enrolled', exists (select 1 from auth.mfa_factors f where f.user_id = p.id and f.status = 'verified'),
        'sessions', (select count(*) from auth.sessions s where s.user_id = p.id and (s.not_after is null or s.not_after > now()))) order by p.role, p.created_at)
      from public.profiles p where p.role <> 'customer'), '[]'::jsonb),
    'recent_changes', coalesce((select jsonb_agg(x) from (select e.at, e.kind, e.severity, e.detail ->> 'summary' as summary from public.security_events e
        where e.kind in ('admin.role_change', 'admin.user_status', 'admin.apps_access', 'admin.permission', 'admin.setting') order by e.at desc limit 15) x), '[]'::jsonb));
end $$;
revoke all on function public.sec_access_overview() from public, anon;
grant execute on function public.sec_access_overview() to authenticated;

-- 2) API surface: what an anonymous visitor can reach (measured from the catalog, not assumed)
create or replace function public.sec_api_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.sec_read() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'anon_functions', coalesce((select jsonb_agg(p.proname order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.prokind = 'f' and has_function_privilege('anon', p.oid, 'execute')), '[]'::jsonb),
    'anon_tables', coalesce((select jsonb_agg(jsonb_build_object('table', c.relname,
          'priv', concat(case when has_table_privilege('anon', c.oid, 'select') then 'S' end, case when has_table_privilege('anon', c.oid, 'insert') then 'I' end,
                         case when has_table_privilege('anon', c.oid, 'update') then 'U' end, case when has_table_privilege('anon', c.oid, 'delete') then 'D' end)) order by c.relname)
        from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p')
         and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('anon', c.oid, 'insert') or has_table_privilege('anon', c.oid, 'update') or has_table_privilege('anon', c.oid, 'delete'))), '[]'::jsonb),
    'definer_for_users', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prokind = 'f' and p.prosecdef and has_function_privilege('authenticated', p.oid, 'execute')),
    'by_day', coalesce((select jsonb_agg(x order by x.day) from (select date_trunc('day', at)::date as day,
          coalesce(sum(hits) filter (where kind like 'auth.%'), 0)::int as auth, coalesce(sum(hits) filter (where kind like 'waf.%'), 0)::int as waf,
          coalesce(sum(hits) filter (where kind like 'client.%'), 0)::int as client, coalesce(sum(hits) filter (where kind like 'app.%'), 0)::int as app
        from public.security_events where at > now() - interval '7 days' group by 1) x), '[]'::jsonb),
    'top_paths', coalesce((select jsonb_agg(x) from (select path, sum(hits)::int n from public.security_events where path is not null and kind like 'waf.%' and at > now() - interval '7 days' group by 1 order by 2 desc limit 8) x), '[]'::jsonb));
end $$;
revoke all on function public.sec_api_overview() from public, anon;
grant execute on function public.sec_api_overview() to authenticated;

-- 3) database matrix: RLS / policies / API-role privileges per table
create or replace function public.sec_db_matrix() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.sec_read() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('table', c.relname, 'rls', c.relrowsecurity, 'policies', (select count(*) from pg_policy p where p.polrelid = c.oid),
      'anon', concat(case when has_table_privilege('anon', c.oid, 'select') then 'S' end, case when has_table_privilege('anon', c.oid, 'insert') then 'I' end,
                     case when has_table_privilege('anon', c.oid, 'update') then 'U' end, case when has_table_privilege('anon', c.oid, 'delete') then 'D' end),
      'authenticated', concat(case when has_table_privilege('authenticated', c.oid, 'select') then 'S' end, case when has_table_privilege('authenticated', c.oid, 'insert') then 'I' end,
                     case when has_table_privilege('authenticated', c.oid, 'update') then 'U' end, case when has_table_privilege('authenticated', c.oid, 'delete') then 'D' end),
      'rows', greatest(c.reltuples, 0)::bigint) order by c.relname)
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p')), '[]'::jsonb);
end $$;
revoke all on function public.sec_db_matrix() from public, anon;
grant execute on function public.sec_db_matrix() to authenticated;

-- 4) CODE AUDITOR for customer sites (rule-based, read-only; note: in PostgreSQL regexes \y is the word boundary — \b would be a backspace). One finding per (site, rule); a rule that stops matching is marked fixed.
create or replace function public.sec_audit_sites(p_site uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s record; m text[]; v_scan bigint; v_total int := 0; v_new int := 0; v_fixed int := 0; v_ins boolean; v_fp text; v_seen text[] := '{}'; v_pay text; v_json text;
  v_rules jsonb; r jsonb; v_n int; v_sample text; v_sites int := 0;
  v_hosts text := '^https?://(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|www\.googletagmanager\.com|www\.google-analytics\.com|maps\.googleapis\.com|ppegbmqkcdwopakewetl\.supabase\.co)/';
begin
  if auth.uid() is not null and not public.sec_write() then raise exception 'forbidden'; end if;
  insert into public.security_scans (kind, source, started_by) values ('site', case when auth.uid() is null then 'cron' else 'manual' end, auth.uid()) returning id into v_scan;
  for s in select ps.website_id, ps.html, w.name from public.published_sites ps join public.websites w on w.id = ps.website_id where p_site is null or ps.website_id = p_site loop
    v_sites := v_sites + 1;
    v_rules := '[]'::jsonb;
    -- critical: a service-role JWT or a private key inside a public page
    v_n := 0;
    for m in select regexp_matches(s.html, 'eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}', 'g') loop
      begin
        v_pay := translate(m[1], '-_', '+/'); v_pay := v_pay || repeat('=', (4 - length(v_pay) % 4) % 4);
        v_json := convert_from(decode(v_pay, 'base64'), 'UTF8');
        if v_json like '%service_role%' then v_n := v_n + 1; end if;
      exception when others then null; end;
    end loop;
    if v_n > 0 then v_rules := v_rules || jsonb_build_object('rule', 'site.service_role_key', 'sev', 'critical', 'n', v_n, 'detail', 'A service-role key is embedded in the published page: anyone can read it and bypass every access rule.', 'fix', 'Remove it from the page immediately and rotate the key in Supabase.'); end if;
    select count(*) into v_n from regexp_matches(s.html, '-----BEGIN (?:RSA |EC |OPENSSH |)PRIVATE KEY-----', 'g');
    if v_n > 0 then v_rules := v_rules || jsonb_build_object('rule', 'site.private_key', 'sev', 'critical', 'n', v_n, 'detail', 'A private key block is embedded in the published page.', 'fix', 'Remove it and rotate the key.'); end if;
    select count(*) into v_n from regexp_matches(s.html, '(?:AKIA[0-9A-Z]{16}|sk_live_[0-9a-zA-Z]{16,}|sk-[A-Za-z0-9]{32,}|ghp_[A-Za-z0-9]{30,}|xox[baprs]-[A-Za-z0-9-]{10,})', 'g');
    if v_n > 0 then v_rules := v_rules || jsonb_build_object('rule', 'site.secret_token', 'sev', 'high', 'n', v_n, 'detail', 'Text shaped like a cloud/API secret token is embedded in the page.', 'fix', 'Verify it, remove it and rotate it if real.'); end if;
    select count(*) into v_n from regexp_matches(s.html, '\yeval\s*\(|new\s+Function\s*\(', 'g');
    if v_n > 0 then v_rules := v_rules || jsonb_build_object('rule', 'site.eval', 'sev', 'medium', 'n', v_n, 'detail', 'The page runs strings as code (eval / new Function).', 'fix', 'Replace with direct code; this pattern turns any injected text into code.'); end if;
    select count(*) into v_n from regexp_matches(s.html, 'href\s*=\s*["'']\s*javascript:', 'gi');
    if v_n > 0 then v_rules := v_rules || jsonb_build_object('rule', 'site.javascript_url', 'sev', 'medium', 'n', v_n, 'detail', 'Links use javascript: URLs.', 'fix', 'Use real links or event listeners.'); end if;
    select count(*) into v_n from regexp_matches(s.html, '<form\y[^>]*\yaction\s*=\s*["'']https?://', 'gi');
    if v_n > 0 then v_rules := v_rules || jsonb_build_object('rule', 'site.form_external', 'sev', 'medium', 'n', v_n, 'detail', 'A form sends visitor input to another website.', 'fix', 'Confirm the destination is trusted; otherwise post to the platform (bookings/orders).'); end if;
    v_n := 0;
    for m in select regexp_matches(s.html, '<script\y[^>]*\ysrc\s*=\s*["'']([^"'']+)["''][^>]*>', 'gi') loop
      if m[1] ~* '^(https?:)?//' and not (m[1] ~* v_hosts) then v_n := v_n + 1; v_sample := left(m[1], 80); end if;
    end loop;
    if v_n > 0 then v_rules := v_rules || jsonb_build_object('rule', 'site.script_untrusted_host', 'sev', 'medium', 'n', v_n, 'detail', 'Scripts load from hosts outside the platform allow-list (e.g. ' || v_sample || ').', 'fix', 'Self-host the script or use a trusted CDN with an integrity hash.'); end if;
    select count(*) into v_n from regexp_matches(s.html, '(?:src|href|action)\s*=\s*["'']http://(?!localhost)', 'gi');
    if v_n > 0 then v_rules := v_rules || jsonb_build_object('rule', 'site.mixed_content', 'sev', 'low', 'n', v_n, 'detail', 'The page references plain http:// resources (mixed content).', 'fix', 'Use https:// for every resource.'); end if;
    select count(*) into v_n from regexp_matches(s.html, 'document\.cookie\s*=', 'g');
    if v_n > 0 then v_rules := v_rules || jsonb_build_object('rule', 'site.cookie_write', 'sev', 'low', 'n', v_n, 'detail', 'The page writes cookies from JavaScript.', 'fix', 'Avoid storing identifiers or tokens in cookies set by page scripts.'); end if;
    select count(*) into v_n from regexp_matches(s.html, 'document\.write\s*\(', 'g');
    if v_n > 0 then v_rules := v_rules || jsonb_build_object('rule', 'site.document_write', 'sev', 'low', 'n', v_n, 'detail', 'document.write is used.', 'fix', 'Build DOM nodes instead.'); end if;
    if length(s.html) > 2000000 then v_rules := v_rules || jsonb_build_object('rule', 'site.oversized', 'sev', 'low', 'n', 1, 'detail', 'The published page is larger than 2 MB.', 'fix', 'Move large images/data to storage.'); end if;

    for r in select * from jsonb_array_elements(v_rules) loop
      v_total := v_total + 1; v_fp := 'site:' || (r ->> 'rule') || ':' || s.website_id; v_seen := v_seen || v_fp;
      insert into public.security_findings as f (fingerprint, scan_id, kind, rule, severity, object, detail, suggestion, website_id)
      values (v_fp, v_scan, 'site', r ->> 'rule', r ->> 'sev', left(s.name, 120), (r ->> 'detail') || ' (' || (r ->> 'n') || ' match' || case when (r ->> 'n')::int > 1 then 'es' else '' end || ')', r ->> 'fix', s.website_id)
      on conflict (fingerprint) do update set last_seen = now(), scan_id = v_scan, severity = excluded.severity, detail = excluded.detail, object = excluded.object,
        status = case when f.status = 'fixed' then 'open' else f.status end, fixed_at = case when f.status = 'fixed' then null else f.fixed_at end
      returning (xmax = 0) into v_ins;
      if v_ins then v_new := v_new + 1; end if;
    end loop;
  end loop;
  update public.security_findings set status = 'fixed', fixed_at = now()
   where kind = 'site' and status = 'open' and fingerprint <> all (v_seen) and (p_site is null or website_id = p_site);
  get diagnostics v_fixed = row_count;
  update public.security_scans set finished_at = now(), status = 'ok', summary = jsonb_build_object('tool', 'site-auditor', 'sites', v_sites, 'findings', v_total, 'new', v_new, 'fixed', v_fixed) where id = v_scan;
  if v_new > 0 then
    perform public.sec_log('scan.new_findings', 'low', 'scanner', jsonb_build_object('summary', v_new || ' new finding(s) in published customer sites', 'scan', v_scan), null, auth.uid());
  end if;
  return jsonb_build_object('scan', v_scan, 'sites', v_sites, 'findings', v_total, 'new', v_new, 'fixed', v_fixed);
end $$;
revoke all on function public.sec_audit_sites(uuid) from public, anon;
grant execute on function public.sec_audit_sites(uuid) to authenticated, service_role;

select cron.schedule('ibtikar-sec-sites', '20 3 * * *', $$select public.sec_audit_sites()$$);
