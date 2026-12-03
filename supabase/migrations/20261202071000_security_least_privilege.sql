-- IBTIKAR SECURITY CORE — least privilege on the public schema.
-- Found by a real test (rolled back): a plain customer role could TRUNCATE public.audit_logs because RLS does not apply to TRUNCATE
-- and the Supabase default grants hand TRUNCATE/TRIGGER/REFERENCES to anon and authenticated on every table.
-- Previous grants are kept in public.security_grants_backup_20261202 (restore: GRANT <privilege_type> ON public.<table_name> TO <grantee>).

-- 1) nobody on the API side needs these three on any table
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;

-- 2) anon (not signed in) only keeps what a public page really uses; the RLS policies of every other table already deny it
revoke all on all tables in schema public from anon;
grant select on public.banners, public.plans, public.platform_settings, public.site_content, public.khatm_shops to anon;
grant insert on public.account_help_requests, public.interest_signups to anon;

-- 3) tables created from now on start the same way (a developer must grant what a new table needs, on purpose)
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public revoke truncate, trigger, references on tables from authenticated;

-- 4) the two backup tables hold copies of private data: say "nobody through the API" explicitly (silences the "RLS without policy" lint on purpose)
create policy deny_api on public.ai_prompts_backup_20261202 as restrictive for all to anon, authenticated using (false) with check (false);
create policy deny_api on public.security_grants_backup_20261202 as restrictive for all to anon, authenticated using (false) with check (false);
create policy deny_api on public.security_rate as restrictive for all to anon, authenticated using (false) with check (false);
