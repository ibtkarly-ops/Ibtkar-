-- The admin panel changed role / status / apps_access with `sb.from('profiles').update(...)`, but the live database only grants
-- UPDATE on (full_name, lang) to the API roles, so those three actions were refused ("permission denied for table profiles")
-- even for the Super Admin. Opening the columns would also let any customer promote themselves, so instead one server function
-- checks WHO is asking (same rules as guard_profile_update) and does the change.
create or replace function public.admin_set_user(p_user uuid, p_role text default null, p_status text default null, p_apps boolean default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_old public.profiles;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'forbidden'; end if;
  select * into v_old from public.profiles where id = p_user;
  if not found then raise exception 'not_found'; end if;
  if p_role is not null and p_role <> v_old.role and not public.is_super() then raise exception 'only super admin can change roles'; end if;
  if p_apps is not null and p_apps is distinct from v_old.apps_access and not public.is_super() then raise exception 'only super admin can enable apps'; end if;
  if v_old.role = 'super_admin' and not public.is_super() then raise exception 'cannot change a super admin'; end if;
  if p_role is not null and p_role not in ('super_admin','admin','technical_manager','developer','ai_supervisor','support_manager','support_agent',
                                           'billing_manager','content_manager','marketing_manager','customer','security_admin','auditor') then raise exception 'bad_role'; end if;
  if p_status is not null and p_status not in ('active', 'suspended', 'banned') then raise exception 'bad_status'; end if;
  update public.profiles set role = coalesce(p_role, role), status = coalesce(p_status, status), apps_access = coalesce(p_apps, apps_access) where id = p_user;
end $$;
revoke all on function public.admin_set_user(uuid, text, text, boolean) from public, anon;
grant execute on function public.admin_set_user(uuid, text, text, boolean) to authenticated;
