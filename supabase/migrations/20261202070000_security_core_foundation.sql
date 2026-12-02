-- IBTIKAR SECURITY CORE — phase 1/2 foundation.
-- Additive only: new tables + functions + two new roles. Nothing existing is dropped or rewritten except
-- the role CHECK on profiles (two values added) and is_staff() (auditors are not "staff").
--
-- Design rules (see docs/SECURITY_CORE.md):
--   * every write goes through a SECURITY DEFINER function that checks the caller; no direct DML grants on the new tables
--   * severities are decided on the SERVER from a whitelist of event kinds — a browser can never claim "critical"
--   * events from unauthenticated callers are marked verified=false and never count toward automatic blocking
--     (otherwise an attacker could get an innocent IP banned by reporting fake events about it)

-- 0) snapshot of the table grants we are about to tighten in phase 2 (so the change can be rolled back from SQL)
create table if not exists public.security_grants_backup_20261202 as
  select grantee::text, table_name::text, privilege_type::text
  from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('anon', 'authenticated');
alter table public.security_grants_backup_20261202 enable row level security;
revoke all on public.security_grants_backup_20261202 from anon, authenticated;
comment on table public.security_grants_backup_20261202 is
  'public-schema table grants of anon/authenticated as they were before the 2026-12-02 least-privilege hardening. Restore: GRANT <privilege_type> ON public.<table_name> TO <grantee>.';

-- 1) roles: Security Admin (full security console) and Read-Only Auditor
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role = any (array[
  'super_admin','admin','technical_manager','developer','ai_supervisor','support_manager','support_agent',
  'billing_manager','content_manager','marketing_manager','customer','security_admin','auditor']));

create or replace function public.sec_read() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.status = 'active'
                 and p.role in ('super_admin', 'security_admin', 'auditor'));
$$;
create or replace function public.sec_write() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.status = 'active'
                 and p.role in ('super_admin', 'security_admin'));
$$;
-- an auditor is read-only: not "staff" (staff may read servers / role_permissions policies)
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = 'public' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role not in ('customer', 'auditor') and p.status = 'active');
$$;
revoke all on function public.sec_read() from public, anon;
revoke all on function public.sec_write() from public, anon;
grant execute on function public.sec_read() to authenticated;
grant execute on function public.sec_write() to authenticated;

-- 2) security events (the log every module writes to)
create table public.security_events (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  last_at     timestamptz not null default now(),
  kind        text not null,
  severity    text not null default 'info' check (severity in ('info', 'low', 'medium', 'high', 'critical')),
  source      text not null default 'app',                    -- app | edge | waf | ids | scanner | backup | monitor | db | ci | admin
  actor_id    uuid,
  website_id  uuid references public.websites(id) on delete set null,
  owner_id    uuid,                                           -- the customer who owns the affected site (per-customer panel)
  ip          text,
  path        text,
  method      text,
  ua          text,
  detail      jsonb not null default '{}'::jsonb,
  verified    boolean not null default false,                 -- true only when written by a trusted server-side caller
  hits        integer not null default 1,
  dedupe_key  text,
  status      text not null default 'open' check (status in ('open', 'investigating', 'handled', 'false_positive')),
  handled_by  uuid,
  handled_at  timestamptz,
  note        text
);
create index security_events_at_idx on public.security_events (at desc);
create index security_events_sev_idx on public.security_events (severity, status, at desc);
create index security_events_site_idx on public.security_events (website_id, at desc) where website_id is not null;
create index security_events_owner_idx on public.security_events (owner_id, at desc) where owner_id is not null;
create index security_events_ip_idx on public.security_events (ip, at desc) where ip is not null;
create index security_events_dedupe_idx on public.security_events (dedupe_key, last_at desc) where dedupe_key is not null;

-- 3) scans and findings (DB audit, CI scanners, header scans…)
create table public.security_scans (
  id          bigint generated always as identity primary key,
  kind        text not null,                                  -- db | headers | deps | secrets | sast | tenant | backup
  source      text not null default 'manual',                 -- manual | cron | ci
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  status      text not null default 'running' check (status in ('running', 'ok', 'failed')),
  summary     jsonb not null default '{}'::jsonb,
  started_by  uuid
);
create table public.security_findings (
  id          bigint generated always as identity primary key,
  fingerprint text not null unique,                           -- kind:rule:object — the same problem is one row, not one per scan
  scan_id     bigint references public.security_scans(id) on delete set null,
  kind        text not null,
  rule        text not null,
  severity    text not null check (severity in ('info', 'low', 'medium', 'high', 'critical')),
  object      text,
  detail      text,
  suggestion  text,
  website_id  uuid references public.websites(id) on delete set null,
  status      text not null default 'open' check (status in ('open', 'fixed', 'accepted', 'false_positive')),
  first_seen  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  fixed_at    timestamptz,
  handled_by  uuid,
  note        text
);
create index security_findings_open_idx on public.security_findings (severity, status);

-- 4) incident response (filled by phase 7) and IP blocks
create table public.security_actions (
  id           bigint generated always as identity primary key,
  at           timestamptz not null default now(),
  event_id     bigint references public.security_events(id) on delete set null,
  action       text not null,                                 -- block_ip | suspend_site | quarantine_site | revoke_sessions | disable_key | …
  target_type  text not null,
  target_id    text not null,
  website_id   uuid references public.websites(id) on delete set null,
  severity     text not null default 'medium',
  status       text not null default 'proposed' check (status in ('proposed', 'approved', 'executed', 'rejected', 'failed', 'rolled_back')),
  automatic    boolean not null default false,
  needs_approval boolean not null default true,
  reason       text,
  evidence     jsonb not null default '{}'::jsonb,
  undo         jsonb,                                         -- what is needed to reverse it
  proposed_by  uuid,
  decided_by   uuid,
  decided_at   timestamptz,
  executed_at  timestamptz,
  rolled_back_by uuid,
  rolled_back_at timestamptz,
  result       text
);
create index security_actions_status_idx on public.security_actions (status, at desc);
create table public.security_blocks (
  id          bigint generated always as identity primary key,
  ip          text not null,
  reason      text,
  event_id    bigint references public.security_events(id) on delete set null,
  action_id   bigint references public.security_actions(id) on delete set null,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  created_by  uuid,
  automatic   boolean not null default false,
  lifted_at   timestamptz,
  lifted_by   uuid
);
create index security_blocks_ip_idx on public.security_blocks (ip) where lifted_at is null;

-- 5) cheap shared counters for rate limiting (edge functions call sec_rate_hit with the service role)
create table public.security_rate (
  k         text primary key,
  win_start timestamptz not null default now(),
  n         integer not null default 0
);

-- 6) RLS: read for security staff only; no DML policy at all → every write goes through the functions below
alter table public.security_events   enable row level security;
alter table public.security_scans    enable row level security;
alter table public.security_findings enable row level security;
alter table public.security_actions  enable row level security;
alter table public.security_blocks   enable row level security;
alter table public.security_rate     enable row level security;
create policy se_read on public.security_events   for select to authenticated using (public.sec_read());
create policy ss_read on public.security_scans    for select to authenticated using (public.sec_read());
create policy sf_read on public.security_findings for select to authenticated using (public.sec_read());
create policy sa_read on public.security_actions  for select to authenticated using (public.sec_read());
create policy sb_read on public.security_blocks   for select to authenticated using (public.sec_read());
revoke all on public.security_events, public.security_scans, public.security_findings, public.security_actions,
              public.security_blocks, public.security_rate from anon, authenticated;
grant select on public.security_events, public.security_scans, public.security_findings, public.security_actions,
                public.security_blocks to authenticated;

-- 7) writing events: sec_log is internal (service role / other definer functions); sec_report is the throttled public intake
create or replace function public.sec_log(
  p_kind text, p_sev text, p_source text, p_detail jsonb default '{}'::jsonb, p_site uuid default null, p_actor uuid default null,
  p_ip text default null, p_path text default null, p_method text default null, p_ua text default null,
  p_verified boolean default true, p_dedupe text default null)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_id bigint; v_owner uuid; v_sev text := case when p_sev in ('info', 'low', 'medium', 'high', 'critical') then p_sev else 'info' end;
begin
  if p_site is not null then select w.owner_id into v_owner from public.websites w where w.id = p_site; end if;
  if p_dedupe is not null then
    update public.security_events set hits = hits + 1, last_at = now()
      where id = (select e.id from public.security_events e where e.dedupe_key = p_dedupe and e.last_at > now() - interval '10 minutes' order by e.last_at desc limit 1)
      returning id into v_id;
    if v_id is not null then return v_id; end if;
  end if;
  insert into public.security_events (kind, severity, source, actor_id, website_id, owner_id, ip, path, method, ua, detail, verified, dedupe_key)
  values (left(p_kind, 64), v_sev, left(coalesce(p_source, 'app'), 24), p_actor, p_site, v_owner, left(p_ip, 64), left(p_path, 200),
          left(p_method, 10), left(p_ua, 200), coalesce(p_detail, '{}'::jsonb), p_verified, left(p_dedupe, 200))
  returning id into v_id;
  if v_sev in ('high', 'critical') then          -- in-dashboard alert for everyone who can act on it
    insert into public.notifications (user_id, type, title, body)
    select p.id, 'security', (case v_sev when 'critical' then '🚨 ' else '⚠️ ' end) || left(p_kind, 64), left(coalesce(p_detail ->> 'summary', p_detail::text), 300)
    from public.profiles p where p.status = 'active' and p.role in ('super_admin', 'security_admin');
  end if;
  return v_id;
end $$;
revoke all on function public.sec_log(text, text, text, jsonb, uuid, uuid, text, text, text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.sec_log(text, text, text, jsonb, uuid, uuid, text, text, text, text, boolean, text) to service_role;

-- kinds a public caller may report, with the severity the SERVER assigns
create or replace function public.sec_report_kinds() returns jsonb language sql immutable set search_path = '' as $$
  select '{"waf.block":"low","waf.probe":"low","waf.rate":"low","auth.failed":"low","auth.locked":"medium",
           "client.denied":"info","client.error":"info","csp.violation":"info"}'::jsonb;
$$;
create or replace function public.sec_report(p_kind text, p_path text default null, p_ip text default null, p_detail jsonb default '{}'::jsonb, p_key text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_sev text := public.sec_report_kinds() ->> p_kind; v_hdr json; v_ip text; v_ok boolean := false; v_secret text; v_recent int;
begin
  if v_sev is null then return false; end if;
  if length(coalesce(p_detail::text, '')) > 2000 or length(coalesce(p_path, '')) > 300 then return false; end if;
  -- global brake: a flood of reports cannot fill the table
  select count(*) into v_recent from public.security_events where source in ('waf', 'client') and at > now() - interval '1 minute';
  if v_recent > 600 then return false; end if;
  begin v_hdr := current_setting('request.headers', true)::json; exception when others then v_hdr := null; end;
  v_ip := coalesce(nullif(left(p_ip, 64), ''), v_hdr ->> 'cf-connecting-ip', split_part(coalesce(v_hdr ->> 'x-forwarded-for', ''), ',', 1));
  -- a caller that proves it holds the shared report key (set in Cloudflare + platform_settings) is "verified"
  select ps.value into v_secret from public.platform_settings ps where ps.key = 'security.report_key';
  v_ok := p_key is not null and v_secret is not null and length(v_secret) >= 16 and p_key = v_secret;
  perform public.sec_log(p_kind, v_sev, case when p_kind like 'waf.%' then 'waf' else 'client' end, p_detail, null, auth.uid(), nullif(trim(v_ip), ''),
                         p_path, null, null, v_ok, p_kind || ':' || coalesce(nullif(trim(v_ip), ''), '-') || ':' || left(coalesce(p_path, ''), 60));
  return true;
end $$;
revoke all on function public.sec_report(text, text, text, jsonb, text) from public;
grant execute on function public.sec_report(text, text, text, jsonb, text) to anon, authenticated;

-- 8) rate limiting primitive (fixed window). Returns true when the call is allowed.
create or replace function public.sec_rate_hit(p_key text, p_window_s integer, p_max integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare r public.security_rate;
begin
  insert into public.security_rate as s (k, win_start, n) values (left(p_key, 200), now(), 1)
  on conflict (k) do update set
    win_start = case when s.win_start < now() - make_interval(secs => p_window_s) then now() else s.win_start end,
    n = case when s.win_start < now() - make_interval(secs => p_window_s) then 1 else s.n + 1 end
  returning * into r;
  return r.n <= p_max;
end $$;
revoke all on function public.sec_rate_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.sec_rate_hit(text, integer, integer) to service_role;

-- 9) handling: status changes by security staff, always leaving a trace
create or replace function public.sec_event_update(p_id bigint, p_status text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.sec_write() then raise exception 'forbidden'; end if;
  if p_status not in ('open', 'investigating', 'handled', 'false_positive') then raise exception 'bad_status'; end if;
  update public.security_events set status = p_status, note = coalesce(left(p_note, 1000), note),
         handled_by = case when p_status = 'open' then null else auth.uid() end,
         handled_at = case when p_status = 'open' then null else now() end where id = p_id;
  perform public.sec_log('admin.event_status', 'info', 'admin', jsonb_build_object('event', p_id, 'status', p_status), null, auth.uid());
end $$;
create or replace function public.sec_finding_update(p_id bigint, p_status text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.sec_write() then raise exception 'forbidden'; end if;
  if p_status not in ('open', 'fixed', 'accepted', 'false_positive') then raise exception 'bad_status'; end if;
  update public.security_findings set status = p_status, note = coalesce(left(p_note, 1000), note), handled_by = auth.uid(),
         fixed_at = case when p_status = 'fixed' then now() else null end where id = p_id;
  perform public.sec_log('admin.finding_status', 'info', 'admin', jsonb_build_object('finding', p_id, 'status', p_status), null, auth.uid());
end $$;
revoke all on function public.sec_event_update(bigint, text, text) from public, anon;
revoke all on function public.sec_finding_update(bigint, text, text) from public, anon;
grant execute on function public.sec_event_update(bigint, text, text) to authenticated;
grant execute on function public.sec_finding_update(bigint, text, text) to authenticated;

-- 10) the live database audit (real catalog queries, not a checklist)
create or replace function public.sec_db_audit()
returns table(rule text, severity text, object text, detail text, suggestion text)
language plpgsql stable security definer set search_path = '' as $$
declare r record;
  pub text[] := array['get_published_by_host', 'get_published_by_subdomain', 'get_published_site', 'khatm_card', 'khatm_join', 'sec_report'];
begin
  if auth.uid() is not null and not public.sec_read() then raise exception 'forbidden'; end if;

  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity loop
    rule := 'rls.disabled'; severity := 'critical'; object := r.relname;
    detail := 'Row Level Security is off: every row is reachable through the public API with the table grants.';
    suggestion := 'ALTER TABLE public.' || r.relname || ' ENABLE ROW LEVEL SECURITY; then add owner-scoped policies.'; return next;
  end loop;

  for r in select p.proname, pg_get_function_identity_arguments(p.oid) a from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prokind = 'f' and p.prosecdef
             and not exists (select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) c where c like 'search_path=%') loop
    rule := 'definer.search_path'; severity := 'high'; object := r.proname || '(' || r.a || ')';
    detail := 'SECURITY DEFINER function without a fixed search_path can be hijacked by a schema the caller controls.';
    suggestion := 'ALTER FUNCTION … SET search_path = '''';'; return next;
  end loop;

  for r in select p.proname, pg_get_function_identity_arguments(p.oid) a from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prokind = 'f' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')
             and p.proname <> all (pub) loop
    rule := 'definer.anon_exec'; severity := 'medium'; object := r.proname || '(' || r.a || ')';
    detail := 'A SECURITY DEFINER function runs with the owner''s rights and is callable without signing in.';
    suggestion := 'REVOKE EXECUTE … FROM anon, public; unless the function is a deliberate public endpoint.'; return next;
  end loop;

  for r in select t.tablename, t.policyname, t.cmd, array_to_string(t.roles, ',') roles from pg_policies t
           where t.schemaname = 'public' and (t.roles && array['anon', 'public']::name[])
             and ((t.cmd = 'INSERT' and (t.with_check is null or t.with_check = 'true'))
               or (t.cmd in ('UPDATE', 'DELETE', 'ALL') and coalesce(t.qual, 'true') = 'true')) loop
    rule := 'policy.open_write'; severity := 'high'; object := r.tablename || '.' || r.policyname;
    detail := r.cmd || ' policy open to ' || r.roles || ' without a condition.';
    suggestion := 'Add a WITH CHECK / USING that ties the row to the caller or validates the payload and rate-limits it.'; return next;
  end loop;

  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'v'
             and not coalesce((select o.option_value::boolean from pg_options_to_table(c.reloptions) o where o.option_name = 'security_invoker'), false) loop
    rule := 'view.definer'; severity := 'high'; object := r.relname;
    detail := 'View runs with its owner''s rights and bypasses the RLS of the tables it reads.';
    suggestion := 'ALTER VIEW … SET (security_invoker = true);'; return next;
  end loop;

  for r in select b.id from storage.buckets b where b.public loop
    rule := 'storage.public_bucket'; severity := 'info'; object := r.id;
    detail := 'Storage bucket is public: anyone with the object URL can read it.';
    suggestion := 'Keep only deliberately public assets there; use signed URLs for anything private.'; return next;
  end loop;

  if (select count(*) from information_schema.role_table_grants g where g.table_schema = 'public'
        and g.grantee in ('anon', 'authenticated') and g.privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES')) > 0 then
    rule := 'grants.excess'; severity := 'medium'; object := 'public.*';
    detail := 'anon/authenticated hold TRUNCATE/TRIGGER/REFERENCES on public tables. RLS does not apply to TRUNCATE.';
    suggestion := 'REVOKE TRUNCATE, TRIGGER, REFERENCES ON ALL TABLES IN SCHEMA public FROM anon, authenticated;'; return next;
  end if;
  if (select count(*) from information_schema.role_table_grants g where g.table_schema = 'public' and g.grantee = 'anon'
        and g.privilege_type in ('INSERT', 'UPDATE', 'DELETE')
        and g.table_name not in ('account_help_requests', 'interest_signups')) > 0 then
    rule := 'grants.anon_write'; severity := 'low'; object := 'public.*';
    detail := 'anon holds write privileges on tables that only signed-in users or the service role should write (RLS currently blocks them).';
    suggestion := 'REVOKE INSERT, UPDATE, DELETE ON … FROM anon for every table except the public intake forms.'; return next;
  end if;
end $$;
revoke all on function public.sec_db_audit() from public, anon;
grant execute on function public.sec_db_audit() to authenticated, service_role;

-- run the audit and keep the result: one finding per (rule, object), "fixed" automatically when it stops appearing
create or replace function public.sec_run_scan(p_kind text default 'db', p_source text default 'manual')
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_scan bigint; r record; v_ins boolean; v_new int := 0; v_fixed int := 0; v_total int := 0; v_fp text; v_seen text[] := '{}';
begin
  if auth.uid() is not null and not public.sec_write() then raise exception 'forbidden'; end if;
  if p_kind <> 'db' then raise exception 'unsupported_scan_kind'; end if;
  insert into public.security_scans (kind, source, started_by) values (p_kind, p_source, auth.uid()) returning id into v_scan;
  for r in select * from public.sec_db_audit() loop
    v_total := v_total + 1; v_fp := 'db:' || r.rule || ':' || coalesce(r.object, '');
    v_seen := v_seen || v_fp;
    insert into public.security_findings as f (fingerprint, scan_id, kind, rule, severity, object, detail, suggestion)
    values (v_fp, v_scan, 'db', r.rule, r.severity, r.object, r.detail, r.suggestion)
    on conflict (fingerprint) do update set last_seen = now(), scan_id = v_scan, severity = excluded.severity, detail = excluded.detail,
      status = case when f.status = 'fixed' then 'open' else f.status end, fixed_at = case when f.status = 'fixed' then null else f.fixed_at end
    returning (xmax = 0) into v_ins;                                     -- xmax = 0 → freshly inserted
    if v_ins then v_new := v_new + 1; end if;
  end loop;
  update public.security_findings set status = 'fixed', fixed_at = now()
   where kind = 'db' and status = 'open' and fingerprint <> all (v_seen);
  get diagnostics v_fixed = row_count;
  update public.security_scans set finished_at = now(), status = 'ok',
         summary = jsonb_build_object('findings', v_total, 'new', v_new, 'fixed', v_fixed) where id = v_scan;
  if v_new > 0 then
    perform public.sec_log('scan.new_findings', case when exists (select 1 from public.security_findings where scan_id = v_scan and status = 'open' and severity in ('high', 'critical')) then 'high' else 'low' end,
                           'scanner', jsonb_build_object('summary', v_new || ' new finding(s) in the database audit', 'scan', v_scan), null, auth.uid());
  end if;
  return v_scan;
end $$;
revoke all on function public.sec_run_scan(text, text) from public, anon;
grant execute on function public.sec_run_scan(text, text) to authenticated, service_role;

-- 11) the numbers on the Security Overview — all measured, none invented
create or replace function public.sec_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb; v_crit int; v_high int; v_med int; v_low int; v_fc int; v_fh int; v_fm int; v_score int; v_level text; v_reasons jsonb := '[]'::jsonb;
  v_bk_ok timestamptz; v_bk_any timestamptz; v_bk_age numeric;
begin
  if not public.sec_read() then raise exception 'forbidden'; end if;
  select count(*) filter (where severity = 'critical'), count(*) filter (where severity = 'high'),
         count(*) filter (where severity = 'medium'), count(*) filter (where severity = 'low')
    into v_crit, v_high, v_med, v_low from public.security_events where status in ('open', 'investigating') and at > now() - interval '7 days';
  select count(*) filter (where severity = 'critical'), count(*) filter (where severity = 'high'), count(*) filter (where severity = 'medium')
    into v_fc, v_fh, v_fm from public.security_findings where status = 'open';
  v_score := least(100, v_crit * 40 + v_high * 15 + v_med * 4 + least(v_low, 10) + v_fc * 30 + v_fh * 12 + v_fm * 3);
  if v_crit + v_fc > 0 then v_reasons := v_reasons || to_jsonb('critical items open: ' || (v_crit + v_fc)); end if;
  if v_high + v_fh > 0 then v_reasons := v_reasons || to_jsonb('high items open: ' || (v_high + v_fh)); end if;
  if v_med + v_fm > 0 then v_reasons := v_reasons || to_jsonb('medium items open: ' || (v_med + v_fm)); end if;
  if to_regclass('public.backup_runs') is not null then
    execute 'select max(finished_at) filter (where status = ''ok'' and verified_at is not null), max(finished_at) from public.backup_runs' into v_bk_ok, v_bk_any;
    v_bk_age := extract(epoch from (now() - v_bk_ok)) / 3600;
  end if;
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
       'down_now', (select count(*) from (select distinct on (website_id) website_id, ok from public.uptime_checks where checked_at > now() - interval '30 minutes' order by website_id, checked_at desc) x where not ok)),
    'database', jsonb_build_object(
       'tables', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p')),
       'tables_rls', (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relrowsecurity)),
    'backup', jsonb_build_object('last_verified_at', v_bk_ok, 'last_run_at', v_bk_any, 'age_hours', round(v_bk_age, 1)),
    'uptime', jsonb_build_object('ok_ratio_24h', (select round(100.0 * count(*) filter (where ok) / nullif(count(*), 0), 2) from public.uptime_checks where checked_at > now() - interval '24 hours')),
    'generated_at', now());
  return v;
end $$;
revoke all on function public.sec_overview() from public, anon;
grant execute on function public.sec_overview() to authenticated;
