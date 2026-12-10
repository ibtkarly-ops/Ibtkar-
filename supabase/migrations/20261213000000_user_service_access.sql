-- Open a «coming soon» service for ONE user. The owner talks to a customer (for example on WhatsApp) and then opens the service for that
-- account alone, while it stays closed for everyone else. Rules:
--   * Only the super admin (with MFA when the platform requires it) can open or close a service for someone; every change is written to audit_logs.
--   * A user can read his own rows (the app needs them to know what is open for him); nobody can write the table directly.
--   * It opens the SWITCH only. The paid-plan rule of the smart assistants is a separate rule and stays in force.
-- Services: bot, apps, khatm, link, assistants, chatgpt (the keys of public.svc_*).
begin;

create table if not exists public.user_service_access (
  user_id uuid not null references public.profiles(id) on delete cascade,
  service text not null check (service in ('bot', 'apps', 'khatm', 'link', 'assistants', 'chatgpt')),
  granted_by uuid references public.profiles(id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (user_id, service)
);
alter table public.user_service_access enable row level security;
revoke all on public.user_service_access from anon, authenticated;
grant select on public.user_service_access to authenticated;
drop policy if exists usa_read on public.user_service_access;
create policy usa_read on public.user_service_access for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());

create or replace function public.admin_set_service_access(p_user uuid, p_service text, p_on boolean) returns void
language plpgsql security definer set search_path to '' as $$
begin
  if auth.uid() is null or not public.is_super() then raise exception 'forbidden'; end if;
  if p_service is null or p_service not in ('bot', 'apps', 'khatm', 'link', 'assistants', 'chatgpt') then raise exception 'bad_service'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'not_found'; end if;
  if coalesce(p_on, false) then
    insert into public.user_service_access (user_id, service, granted_by) values (p_user, p_service, auth.uid()) on conflict do nothing;
  else
    delete from public.user_service_access where user_id = p_user and service = p_service;
  end if;
  insert into public.audit_logs (actor_id, action, entity, meta)
  values (auth.uid(), 'user.service_access', 'profiles', jsonb_build_object('id', p_user, 'service', p_service, 'on', coalesce(p_on, false)));
end $$;
revoke execute on function public.admin_set_service_access(uuid, text, boolean) from public, anon;
grant execute on function public.admin_set_service_access(uuid, text, boolean) to authenticated;

-- the assistants gate: the switch is open for everyone OR was opened for this user (the paid-plan rule below is unchanged)
create or replace function public._mcp_gate(p_uid uuid) returns text
language plpgsql stable security definer set search_path to '' as $$
declare r record; sw text;
begin
  select role, status into r from public.profiles where id = p_uid;
  if not found or r.status is distinct from 'active' then return 'inactive'; end if;
  if r.role in ('super_admin', 'admin') then return 'ok'; end if;
  select value into sw from public.platform_settings where key = 'public.svc_assistants';
  if coalesce(sw, 'soon') <> 'open'
     and not exists (select 1 from public.user_service_access where user_id = p_uid and service = 'assistants') then return 'soon'; end if;
  if coalesce(public._plan_limits(p_uid) ->> 'code', 'free') = 'free' then return 'upgrade'; end if;
  return 'ok';
end $$;
revoke execute on function public._mcp_gate(uuid) from public, anon, authenticated, service_role;

commit;
