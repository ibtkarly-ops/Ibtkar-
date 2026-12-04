-- Applied live via MCP.
-- 1) Deleting a website keeps its contract/payment records (website_id nullable, ON DELETE SET NULL).
alter table public.project_contracts alter column website_id drop not null;
alter table public.site_payments alter column website_id drop not null;
alter table public.project_contracts drop constraint if exists project_contracts_website_id_fkey;
alter table public.project_contracts add constraint project_contracts_website_id_fkey foreign key (website_id) references public.websites(id) on delete set null;
alter table public.site_payments drop constraint if exists site_payments_website_id_fkey;
alter table public.site_payments add constraint site_payments_website_id_fkey foreign key (website_id) references public.websites(id) on delete set null;
-- 2) Service switches (public.svc_bot / public.svc_apps = soon|open) and maintenance mode.
insert into public.platform_settings(key,value) values ('public.svc_bot','soon'),('public.svc_apps','soon'),('public.maintenance','off'),('public.maintenance_msg','نقوم حاليًا بأعمال صيانة وتحسين. سنعود قريبًا.') on conflict (key) do nothing;
-- svc_guard() trigger function (blocks inserts into bot_topups / app_addons for non-admins while the service is "soon") is defined on the project.
