-- ============================================================================
-- Move pg_net out of the public schema (Supabase linter 0014, WARN).
--
-- pg_net is not relocatable, so it is dropped and re-created in `extensions`,
-- as Supabase documents. Its functions live in the `net` schema either way,
-- so the two cron jobs (`select net.http_post(...)`) keep working unchanged,
-- and the `issue_pg_net_access` event trigger re-applies the usual grants.
-- Checked before writing this: nothing outside the extension depends on it
-- (pg_depend), and no database webhooks reference it. Only requests queued in
-- the very second of the migration would be lost; the jobs run every 5 minutes.
-- ============================================================================
drop extension if exists pg_net;
create extension if not exists pg_net with schema extensions;
