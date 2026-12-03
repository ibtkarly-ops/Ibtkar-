-- Found by the platform's own database audit (rule definer.anon_exec), confirmed by Supabase's linter:
--  * guard_last_super() is a trigger function. PostgreSQL does not check EXECUTE when a trigger fires, so no API role needs it.
--  * sec_is_blocked(ip) is not used by the app or the worker (the worker reads sec_blocklist with its key); anyone could use it to probe which IPs are blocked.
revoke execute on function public.guard_last_super() from public, anon, authenticated;
revoke execute on function public.sec_is_blocked(text) from public, anon, authenticated;
