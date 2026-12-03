-- Security staff (security_admin / auditor) are not "admins", so row-level security hides other people's sites from them.
-- The isolation page needs the site list: this read-only function returns it to anyone who passes sec_read() (role + MFA gate), nothing more
-- than names, status and counters — never site content, customer e-mails or secrets.
create or replace function public.sec_sites_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.sec_read() then raise exception 'forbidden'; end if;
  return coalesce((select jsonb_agg(x) from (
      select w.id, w.name, w.status, w.site_type, w.owner_id, p.full_name as owner_name,
             (ps.website_id is not null) as published,
             (select count(*) from public.security_events e where e.website_id = w.id and e.at > now() - interval '7 days') as events_7d,
             exists (select 1 from public.site_quarantine q where q.website_id = w.id and q.restored_at is null) as quarantined
        from public.websites w
        left join public.profiles p on p.id = w.owner_id
        left join public.published_sites ps on ps.website_id = w.id
       order by w.created_at desc limit 300) x), '[]'::jsonb);
end $$;
revoke all on function public.sec_sites_overview() from public, anon;
grant execute on function public.sec_sites_overview() to authenticated;
