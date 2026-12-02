-- IBTIKAR SECURITY CORE — audit of privileged changes, last-super-admin guard, optional MFA gate for the security console.

-- 1) MFA gate. OFF by default (platform_settings 'security.require_mfa' = 'on' turns it on).
--    It only gates the SECURITY CONSOLE (sec_read / sec_write): the Super Admin can always switch it off again from the
--    ordinary settings page, so enabling it can never lock the owner out of the platform.
create or replace function public.sec_aal_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select ps.value from public.platform_settings ps where ps.key = 'security.require_mfa'), 'off') <> 'on'
         or coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;
revoke all on function public.sec_aal_ok() from public, anon;
grant execute on function public.sec_aal_ok() to authenticated;

create or replace function public.sec_read() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.sec_aal_ok() and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.status = 'active'
                 and p.role in ('super_admin', 'security_admin', 'auditor'));
$$;
create or replace function public.sec_write() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.sec_aal_ok() and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.status = 'active'
                 and p.role in ('super_admin', 'security_admin'));
$$;

-- 2) never lose the last active Super Admin (demote / suspend / delete are refused, whoever asks — break-glass = drop this trigger)
create or replace function public.guard_last_super() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'super_admin' and old.status = 'active'
     and (tg_op = 'DELETE' or new.role <> 'super_admin' or new.status <> 'active')
     and not exists (select 1 from public.profiles p where p.role = 'super_admin' and p.status = 'active' and p.id <> old.id) then
    raise exception 'cannot remove, demote or suspend the last active super admin';
  end if;
  return coalesce(new, old);
end $$;
create trigger trg_guard_last_super before update or delete on public.profiles for each row execute function public.guard_last_super();

-- 3) privileged changes are written to security_events by the DATABASE (a modified browser cannot skip it).
--    Only changes made by a signed-in person count (service-role jobs have no auth.uid()); secret VALUES are never copied.
create or replace function public.sec_audit_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid(); v_old jsonb; v_new jsonb; v_kind text; v_sev text := 'info'; v_det jsonb; v_site uuid;
  v_priv text[] := array['super_admin', 'admin', 'security_admin'];
begin
  begin
    if v_actor is null then return coalesce(new, old); end if;
    if tg_op <> 'INSERT' then v_old := to_jsonb(old); end if;
    if tg_op <> 'DELETE' then v_new := to_jsonb(new); end if;

    if tg_table_name = 'profiles' then
      if tg_op <> 'UPDATE' then return coalesce(new, old); end if;
      if v_new ->> 'role' is distinct from v_old ->> 'role' then
        v_kind := 'admin.role_change'; v_sev := case when (v_new ->> 'role') = any (v_priv) then 'high' else 'medium' end;
        v_det := jsonb_build_object('summary', 'role ' || (v_old ->> 'role') || ' → ' || (v_new ->> 'role'), 'target', v_new ->> 'id', 'from', v_old ->> 'role', 'to', v_new ->> 'role');
      elsif v_new ->> 'status' is distinct from v_old ->> 'status' then
        v_kind := 'admin.user_status'; v_sev := 'medium';
        v_det := jsonb_build_object('summary', 'status ' || (v_old ->> 'status') || ' → ' || (v_new ->> 'status'), 'target', v_new ->> 'id');
      elsif v_new ->> 'apps_access' is distinct from v_old ->> 'apps_access' then
        v_kind := 'admin.apps_access'; v_sev := 'low';
        v_det := jsonb_build_object('summary', 'apps_access → ' || (v_new ->> 'apps_access'), 'target', v_new ->> 'id');
      else return new; end if;

    elsif tg_table_name = 'platform_settings' then
      v_kind := 'admin.setting'; v_sev := 'medium';
      v_det := jsonb_build_object('summary', tg_op || ' setting ' || coalesce(v_new ->> 'key', v_old ->> 'key'), 'key', coalesce(v_new ->> 'key', v_old ->> 'key'),
                                  'value_changed', tg_op = 'DELETE' or (v_old ->> 'value') is distinct from (v_new ->> 'value'));
      if tg_op = 'UPDATE' and not (v_det ->> 'value_changed')::boolean then return new; end if;

    elsif tg_table_name = 'role_permissions' then
      v_kind := 'admin.permission'; v_sev := 'high';
      v_det := jsonb_build_object('summary', tg_op || ' permission ' || coalesce(v_new ->> 'permission', v_old ->> 'permission') || ' for ' || coalesce(v_new ->> 'role', v_old ->> 'role'));

    elsif tg_table_name = 'integration_secrets' then
      v_kind := 'admin.secret_change'; v_sev := 'high';
      v_det := jsonb_build_object('summary', tg_op || ' integration secret ' || coalesce(v_new ->> 'name', v_old ->> 'name'));

    elsif tg_table_name = 'websites' then
      if tg_op <> 'UPDATE' or (v_new ->> 'status') is not distinct from (v_old ->> 'status') or (v_old ->> 'owner_id') = v_actor::text then return new; end if;
      v_kind := 'admin.site_status'; v_sev := 'medium'; v_site := (v_new ->> 'id')::uuid;
      v_det := jsonb_build_object('summary', 'site status ' || (v_old ->> 'status') || ' → ' || (v_new ->> 'status') || ' by someone other than the owner');

    elsif tg_table_name = 'site_payments' then
      if (coalesce(v_new, v_old) ->> 'created_by') = v_actor::text and tg_op = 'INSERT' and (v_new ->> 'customer_id') = v_actor::text then return new; end if;
      v_kind := 'admin.payment'; v_sev := 'medium'; v_site := (coalesce(v_new, v_old) ->> 'website_id')::uuid;
      v_det := jsonb_build_object('summary', tg_op || ' payment ' || coalesce(v_new ->> 'status', v_old ->> 'status'), 'amount', coalesce(v_new ->> 'amount_received', v_old ->> 'amount_received'));
    else
      return coalesce(new, old);
    end if;
    perform public.sec_log(v_kind, v_sev, 'admin', v_det, v_site, v_actor);
  exception when others then
    null;                                                     -- auditing must never block the business write
  end;
  return coalesce(new, old);
end $$;
revoke all on function public.sec_audit_change() from public, anon, authenticated;

create trigger trg_sec_audit after update on public.profiles          for each row execute function public.sec_audit_change();
create trigger trg_sec_audit after insert or update or delete on public.platform_settings  for each row execute function public.sec_audit_change();
create trigger trg_sec_audit after insert or delete on public.role_permissions              for each row execute function public.sec_audit_change();
create trigger trg_sec_audit after insert or update or delete on public.integration_secrets for each row execute function public.sec_audit_change();
create trigger trg_sec_audit after update on public.websites          for each row execute function public.sec_audit_change();
create trigger trg_sec_audit after insert or update on public.site_payments                for each row execute function public.sec_audit_change();
