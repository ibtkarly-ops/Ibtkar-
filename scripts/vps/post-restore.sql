-- يُشغَّل بعد استعادة db-auth-data.sql ثم db-public.sql ثم رفع الملفات (restore-storage.mjs).
--   psql "$NEW_DB_URL" -v api_url="'https://api.example.com'" -v anon_key="'<ANON_KEY الجديد>'" -f scripts/vps/post-restore.sql
-- هذه الأشياء تعيش خارج مخطط public فلا يلتقطها pg_dump --schema=public.

-- 1) مشغّلا الحسابات والتخزين
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

drop trigger if exists site_asset_quota_trigger on storage.objects;
create trigger site_asset_quota_trigger before insert on storage.objects for each row when (new.bucket_id = 'site-assets') execute function public.enforce_site_asset_quota();

-- 2) المهام المجدولة (pg_cron). المهمتان اللتان تنادِيان دوال الحافة تحتاجان العنوان الجديد والمفتاح العام (anon) الجديد.
select cron.schedule('ibtikar-sec-detect',   '*/5 * * * *', 'select public.sec_detect()');
select cron.schedule('ibtikar-sec-abuse',    '*/10 * * * *', 'select public.sec_detect_abuse()');
select cron.schedule('ibtikar-sec-scan',     '10 3 * * *',  $$select public.sec_run_scan('db', 'cron')$$);
select cron.schedule('ibtikar-sec-sites',    '20 3 * * *',  'select public.sec_audit_sites()');
select cron.schedule('ibtikar-sec-backup',   '30 2 * * *',  $$select public.sec_backup_run('cron')$$);
select cron.schedule('ibtikar-sec-purge',    '40 3 * * *',  'select public.sec_purge()');
select cron.schedule('ibtikar-suite-cleanup','17 * * * *',  'select public.suite_cleanup()');
select cron.schedule('ibtikar-uptime-check', '*/5 * * * *', format($c$
  select net.http_post(url := %L,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select value from public.platform_settings where key = 'cron.secret')),
    body := '{}'::jsonb, timeout_milliseconds := 25000)$c$, :api_url || '/functions/v1/uptime-check'));
select cron.schedule('ibtikar-ops-health',   '*/5 * * * *', format($c$
  select net.http_post(url := %L,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || %L, 'x-cron-secret', (select value from public.platform_settings where key = 'cron.secret')),
    body := '{"action":"health"}'::jsonb, timeout_milliseconds := 55000)$c$, :api_url || '/functions/v1/ops-ai', :anon_key));

-- 3) فحص سريع: يجب أن يُرجع 9 مهام وصفين (مشغّلين)
select count(*) as cron_jobs from cron.job where jobname like 'ibtikar-%';
select count(*) as triggers from pg_trigger where tgname in ('on_auth_user_created', 'site_asset_quota_trigger');
