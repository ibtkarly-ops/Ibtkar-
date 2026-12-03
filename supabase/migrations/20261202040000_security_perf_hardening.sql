-- ============================================================================
-- Security + performance hardening (2026-12-02)
--
-- Every change here keeps who-can-see/do-what exactly as it was, except the
-- three intentional fixes marked [FIX]. Verified with a before/after row-count
-- snapshot per table for: anon, a customer, a super admin and an unknown user
-- (tests/sql/rls_snapshot.sql).
--
-- 1. [FIX] Apps gate also on UPDATE: a customer without apps access could
--    create a normal site and then `update websites set site_type='app'`.
-- 2. [FIX] websites.url must be http(s): owners can write this column and the
--    dashboard renders it as a link an admin may click (javascript: URLs).
-- 3. [FIX] site_payment_cleared() answered for any site id; now owner/admin
--    only, like its sibling site_is_contract_cleared().
-- 4. [FIX] score_project() let any signed-in user read the pricing weights
--    that RLS hides; only create_quote() (security definer) needs it.
-- 5. Policies: anonymous visitors get their own small policies (active
--    banners/plans, public.* settings, published site_content) and every
--    other policy is scoped to `authenticated`. That lets anon lose EXECUTE
--    on the helper functions (is_admin, has_perm, owns_website, ...) without
--    the 42501 error documented in 20261121030000_fix_anon_is_admin_grant.
-- 6. "ALL + SELECT" policy pairs merged into one SELECT + per-command
--    write policies (removes the multiple_permissive_policies warnings).
-- 7. auth.uid() wrapped in (select ...) in 5 policies (auth_rls_initplan).
-- 8. Explicit deny policy on ops_server_secrets (service role only).
-- 9. Missing FK indexes added, 2 duplicate indexes dropped.
-- ============================================================================

-- 1) apps gate on insert AND on changing site_type ---------------------------
create or replace function public.guard_app_insert()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.site_type = 'app'
     and (tg_op = 'INSERT' or old.site_type is distinct from 'app')
     and auth.uid() is not null and not public.can_build_apps() then
    raise exception 'apps_not_enabled';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_app_insert on public.websites;
create trigger trg_guard_app_insert before insert or update of site_type on public.websites
  for each row execute function public.guard_app_insert();

-- 2) only http(s) links in websites.url --------------------------------------
alter table public.websites drop constraint if exists websites_url_http;
alter table public.websites add constraint websites_url_http check (url is null or url ~* '^https?://');

-- 3) site_payment_cleared: owner / admin / server only -----------------------
create or replace function public.site_payment_cleared(p_site uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select (auth.uid() is null or public.owns_website(p_site) or public.is_admin()) and
    case when coalesce((select value from public.platform_settings where key = 'publish.require_payment'), 'false') <> 'true' then true
    else coalesce((select sum(approved_amount) from public.site_payments
                   where website_id = p_site and status = 'approved' and modification_id is null), 0)
         >= greatest(coalesce((select ibtkar_fee + ai_fee from public.project_quotes
                               where website_id = p_site and status = 'approved'
                               order by approved_at desc nulls last limit 1), 0), 0.01)
    end;
$$;

-- 4) score_project: internal only ----------------------------------------------
revoke execute on function public.score_project(jsonb) from public, anon, authenticated;
grant execute on function public.score_project(jsonb) to service_role;

-- 5a) helper-only policies: anon can never pass them, scope to authenticated ---
alter policy aia_all  on public.ai_agents          to authenticated;
alter policy aim_all  on public.ai_models          to authenticated;
alter policy aipr_all on public.ai_prompts         to authenticated;
alter policy aip_all  on public.ai_providers       to authenticated;
alter policy aiu_sel  on public.ai_usage           to authenticated;
alter policy ct_ins   on public.contracts          to authenticated;
alter policy ct_sel   on public.contracts          to authenticated;
alter policy ct_upd   on public.contracts          to authenticated;
alter policy dm_del   on public.domains            to authenticated;
alter policy dm_ins   on public.domains            to authenticated;
alter policy dm_sel   on public.domains            to authenticated;
alter policy dm_upd   on public.domains            to authenticated;
alter policy mr_sel   on public.modification_requests to authenticated;
alter policy mr_upd   on public.modification_requests to authenticated;
alter policy nt_ins   on public.notifications      to authenticated;
alter policy nt_sel   on public.notifications      to authenticated;
alter policy nt_upd   on public.notifications      to authenticated;
alter policy np_all   on public.notification_prefs to authenticated;
alter policy org_del  on public.organizations      to authenticated;
alter policy org_ins  on public.organizations      to authenticated;
alter policy org_sel  on public.organizations      to authenticated;
alter policy org_upd  on public.organizations      to authenticated;
alter policy pub_sel  on public.published_sites    to authenticated;
alter policy se_sel   on public.site_events        to authenticated;
alter policy st_del   on public.staff_tasks        to authenticated;
alter policy st_ins   on public.staff_tasks        to authenticated;
alter policy st_sel   on public.staff_tasks        to authenticated;
alter policy st_upd   on public.staff_tasks        to authenticated;
alter policy tk_ins   on public.support_tickets    to authenticated;
alter policy tk_sel   on public.support_tickets    to authenticated;
alter policy tk_upd   on public.support_tickets    to authenticated;
alter policy tm_ins   on public.ticket_messages    to authenticated;
alter policy tm_sel   on public.ticket_messages    to authenticated;
alter policy up_sel   on public.uptime_checks      to authenticated;
alter policy wv_ins   on public.website_versions   to authenticated;
alter policy wv_sel   on public.website_versions   to authenticated;

-- 5b/6) ALL+SELECT pairs -> one SELECT policy per role + write policies -------
-- backups
drop policy if exists bk_all on public.backups;
drop policy if exists bk_sel on public.backups;
create policy bk_sel on public.backups for select to authenticated using (public.owns_website(website_id) or public.is_admin());
create policy bk_ins on public.backups for insert to authenticated with check (public.is_admin());
create policy bk_upd on public.backups for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy bk_del on public.backups for delete to authenticated using (public.is_admin());

-- banners (visitors see active ones)
drop policy if exists b_all on public.banners;
drop policy if exists b_sel on public.banners;
create policy b_sel_anon on public.banners for select to anon using (active);
create policy b_sel on public.banners for select to authenticated using (active or public.is_admin());
create policy b_ins on public.banners for insert to authenticated with check (public.is_admin());
create policy b_upd on public.banners for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy b_del on public.banners for delete to authenticated using (public.is_admin());

-- deployments
drop policy if exists dp_all on public.deployments;
drop policy if exists dp_sel on public.deployments;
create policy dp_sel on public.deployments for select to authenticated using (public.owns_website(website_id) or public.is_admin());
create policy dp_ins on public.deployments for insert to authenticated with check (public.is_admin());
create policy dp_upd on public.deployments for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy dp_del on public.deployments for delete to authenticated using (public.is_admin());

-- external_services
drop policy if exists es_all on public.external_services;
drop policy if exists es_sel on public.external_services;
create policy es_sel on public.external_services for select to authenticated using (active or public.is_super());
create policy es_ins on public.external_services for insert to authenticated with check (public.is_super());
create policy es_upd on public.external_services for update to authenticated using (public.is_super()) with check (public.is_super());
create policy es_del on public.external_services for delete to authenticated using (public.is_super());

-- invoices
drop policy if exists inv_all on public.invoices;
drop policy if exists inv_sel on public.invoices;
create policy inv_sel on public.invoices for select to authenticated
  using (user_id = (select auth.uid()) or public.has_perm('billing.read') or public.has_perm('billing.manage'));
create policy inv_ins on public.invoices for insert to authenticated with check (public.has_perm('billing.manage'));
create policy inv_upd on public.invoices for update to authenticated using (public.has_perm('billing.manage')) with check (public.has_perm('billing.manage'));
create policy inv_del on public.invoices for delete to authenticated using (public.has_perm('billing.manage'));

-- org_members (is_org_member() already covers the org owner)
drop policy if exists om_all on public.org_members;
drop policy if exists om_sel on public.org_members;
create policy om_sel on public.org_members for select to authenticated
  using (user_id = (select auth.uid()) or public.is_org_member(org_id) or public.is_admin());
create policy om_ins on public.org_members for insert to authenticated
  with check (exists (select 1 from public.organizations g where g.id = org_members.org_id and g.owner_id = (select auth.uid())) or public.is_admin());
create policy om_upd on public.org_members for update to authenticated
  using (exists (select 1 from public.organizations g where g.id = org_members.org_id and g.owner_id = (select auth.uid())) or public.is_admin())
  with check (exists (select 1 from public.organizations g where g.id = org_members.org_id and g.owner_id = (select auth.uid())) or public.is_admin());
create policy om_del on public.org_members for delete to authenticated
  using (exists (select 1 from public.organizations g where g.id = org_members.org_id and g.owner_id = (select auth.uid())) or public.is_admin());

-- plans (visitors see active ones; is_super() is a subset of is_admin())
drop policy if exists pl_all on public.plans;
drop policy if exists pl_sel on public.plans;
create policy pl_sel_anon on public.plans for select to anon using (active);
create policy pl_sel on public.plans for select to authenticated using (active or public.is_admin());
create policy pl_ins on public.plans for insert to authenticated with check (public.is_super());
create policy pl_upd on public.plans for update to authenticated using (public.is_super()) with check (public.is_super());
create policy pl_del on public.plans for delete to authenticated using (public.is_super());

-- platform_settings (visitors see public.* keys only)
drop policy if exists pset_all on public.platform_settings;
drop policy if exists pset_sel on public.platform_settings;
create policy pset_sel_anon on public.platform_settings for select to anon using (key like 'public.%');
create policy pset_sel on public.platform_settings for select to authenticated using (key like 'public.%' or public.is_super());
create policy pset_ins on public.platform_settings for insert to authenticated with check (public.is_super());
create policy pset_upd on public.platform_settings for update to authenticated using (public.is_super()) with check (public.is_super());
create policy pset_del on public.platform_settings for delete to authenticated using (public.is_super());

-- pricing_rules
drop policy if exists pr_all on public.pricing_rules;
drop policy if exists pr_sel on public.pricing_rules;
create policy pr_sel on public.pricing_rules for select to authenticated using (active or public.is_super());
create policy pr_ins on public.pricing_rules for insert to authenticated with check (public.is_super());
create policy pr_upd on public.pricing_rules for update to authenticated using (public.is_super()) with check (public.is_super());
create policy pr_del on public.pricing_rules for delete to authenticated using (public.is_super());

-- role_permissions (is_admin() is a subset of is_staff())
drop policy if exists rp_all on public.role_permissions;
drop policy if exists rp_sel on public.role_permissions;
create policy rp_sel on public.role_permissions for select to authenticated using (public.is_staff());
create policy rp_ins on public.role_permissions for insert to authenticated with check (public.is_admin());
create policy rp_upd on public.role_permissions for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy rp_del on public.role_permissions for delete to authenticated using (public.is_admin());

-- servers (is_admin() is a subset of is_staff())
drop policy if exists sv_all on public.servers;
drop policy if exists sv_sel on public.servers;
create policy sv_sel on public.servers for select to authenticated using (public.is_staff());
create policy sv_ins on public.servers for insert to authenticated with check (public.is_admin());
create policy sv_upd on public.servers for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy sv_del on public.servers for delete to authenticated using (public.is_admin());

-- site_content (visitors see published content)
drop policy if exists sc_all on public.site_content;
drop policy if exists sc_sel on public.site_content;
create policy sc_sel_anon on public.site_content for select to anon using (status = 'published');
create policy sc_sel on public.site_content for select to authenticated using (status = 'published' or public.has_perm('content.edit'));
create policy sc_ins on public.site_content for insert to authenticated with check (public.has_perm('content.edit'));
create policy sc_upd on public.site_content for update to authenticated using (public.has_perm('content.edit')) with check (public.has_perm('content.edit'));
create policy sc_del on public.site_content for delete to authenticated using (public.has_perm('content.edit'));

-- subscriptions
drop policy if exists s_all on public.subscriptions;
drop policy if exists s_sel on public.subscriptions;
create policy s_sel on public.subscriptions for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
create policy s_ins on public.subscriptions for insert to authenticated with check (public.is_admin());
create policy s_upd on public.subscriptions for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy s_del on public.subscriptions for delete to authenticated using (public.is_admin());

-- 7) evaluate auth.uid() once per query, not per row --------------------------
alter policy pq_sel on public.project_quotes
  using (public.is_admin() or (customer_id = (select auth.uid()) and status = 'approved'));
alter policy qi_sel on public.quote_external_items
  using (public.is_admin() or exists (select 1 from public.project_quotes q
         where q.id = quote_external_items.quote_id and q.customer_id = (select auth.uid()) and q.status = 'approved'));
alter policy cx_c_sel on public.project_contracts
  using (public.is_admin() or customer_id = (select auth.uid()));
alter policy cx_s_sel on public.contract_signatures
  using (public.is_admin() or customer_id = (select auth.uid()));
alter policy cx_e_sel on public.contract_events
  using (public.is_admin() or exists (select 1 from public.project_contracts c
         where c.id = contract_events.contract_id and c.customer_id = (select auth.uid())));

-- 5c) helpers: signed-in users only (anon policies above no longer call them)
revoke execute on function public.is_admin(), public.is_super(), public.is_staff(),
  public.has_perm(text), public.owns_website(uuid), public.is_org_member(uuid) from public, anon;
grant execute on function public.is_admin(), public.is_super(), public.is_staff(),
  public.has_perm(text), public.owns_website(uuid), public.is_org_member(uuid) to authenticated, service_role;

-- 8) ops_server_secrets: no API access at all (Edge Functions use service role)
drop policy if exists oss_no_api_access on public.ops_server_secrets;
create policy oss_no_api_access on public.ops_server_secrets for all to anon, authenticated using (false) with check (false);

-- 9) indexes ------------------------------------------------------------------
do $$
declare r record;
begin
  for r in
    select c.conrelid::regclass as tbl, c.conname, a.attname
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and c.conname in ('contract_templates_active_version_fk', 'pricing_rules_updated_by_fkey',
      'project_quotes_rule_code_fkey', 'quote_external_items_service_id_fkey')
  loop
    execute format('create index if not exists %I on %s (%I)', r.conname || '_idx', r.tbl, r.attname);
  end loop;
end $$;
drop index if exists public.websites_owner_id_idx;      -- identical to idx_websites_owner
drop index if exists public.subscriptions_user_id_idx;  -- identical to idx_subs_user
