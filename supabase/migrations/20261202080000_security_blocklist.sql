-- The edge worker enforces IP blocks. It needs the whole active list at once (one cheap call every 30 s per worker instance, not one
-- database round trip per visitor). The list is returned only to a caller holding the shared worker key (platform_settings
-- 'security.report_key' == Cloudflare variable SEC_REPORT_KEY); anyone else gets an empty list, so attacker IPs are not published.
-- Allow-listed IPs (platform_settings 'security.ip_allow') are never included, so the owner cannot block their own office by mistake.
create or replace function public.sec_blocklist(p_key text) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare v_secret text; v_allow text[];
begin
  select ps.value into v_secret from public.platform_settings ps where ps.key = 'security.report_key';
  if p_key is null or v_secret is null or length(v_secret) < 16 or p_key <> v_secret then return '{}'; end if;
  select coalesce(string_to_array(replace(ps.value, ' ', ''), ','), '{}') into v_allow from public.platform_settings ps where ps.key = 'security.ip_allow';
  return coalesce((select array_agg(x.ip) from (
            select distinct b.ip from public.security_blocks b
             where b.lifted_at is null and b.expires_at > now() and b.ip <> all (coalesce(v_allow, '{}')) limit 2000) x), '{}');
end $$;
revoke all on function public.sec_blocklist(text) from public;
grant execute on function public.sec_blocklist(text) to anon, authenticated, service_role;
