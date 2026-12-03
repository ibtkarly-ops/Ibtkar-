-- Public endpoints that are open to visitors on purpose (published pages, khatm loyalty cards, key-guarded security intake)
-- get the abuse limits they were missing:
--   * khatm_card / khatm_join: per-address rate limits (a visitor who knows a shop link could otherwise try phone numbers without end
--     and read the customer's name and stamps, or flood a shop with fake customers). Behaviour and return types are unchanged;
--     a limited caller gets the error 'rate_limited'. If the address is unknown no per-address limit is applied (never lock everyone out).
--   * sec_blocklist: a wrong (non-empty) key is now counted and traced, like sec_ingest_findings already did.
-- The functions stay executable by anon (create or replace keeps the grants); the helper below is not.

create or replace function public.sec_req_ip() returns text language plpgsql stable set search_path = '' as $$
declare h json; v text;
begin
  begin h := current_setting('request.headers', true)::json; exception when others then h := null; end;
  v := nullif(btrim(coalesce(h ->> 'cf-connecting-ip', split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1))), '');
  return left(v, 64);
end $$;
revoke all on function public.sec_req_ip() from public, anon, authenticated;

create or replace function public.khatm_card(p_slug text, p_phone text) returns json
language plpgsql volatile security definer set search_path to 'public' as $$
declare v_ip text := public.sec_req_ip();
begin
  if v_ip is not null and not public.sec_rate_hit('kc:' || v_ip, 600, 40) then raise exception 'rate_limited'; end if;
  return (
    select json_build_object('name', c.name, 'stamps', c.stamps, 'rewards', c.rewards, 'needed', s.stamps_needed,
      'next_at', (select max(at) + make_interval(hours => s.cooldown_hours) from khatm_visits where customer_id = c.id and kind = 'stamp' having max(at) + make_interval(hours => s.cooldown_hours) > now()))
    from khatm_shops s join khatm_customers c on c.shop_id = s.id
    where s.slug = p_slug and c.phone = khatm_norm_phone(p_phone));
end $$;

create or replace function public.khatm_join(p_slug text, p_name text, p_phone text) returns json
language plpgsql volatile security definer set search_path to 'public' as $$
declare s public.khatm_shops; c public.khatm_customers; ph text := khatm_norm_phone(p_phone); cid uuid; w int; nm text := left(trim(coalesce(p_name,'')), 40); v_ip text := public.sec_req_ip();
begin
  if v_ip is not null and not public.sec_rate_hit('kj:' || v_ip, 3600, 15) then raise exception 'rate_limited'; end if;
  select * into s from khatm_shops where slug = p_slug;
  if not found then raise exception 'shop_not_found'; end if;
  if ph !~ '^[0-9]{8,15}$' then raise exception 'bad_phone'; end if;
  if nm = '' then nm := 'زبون'; end if;
  w := least(s.welcome_stamps, s.stamps_needed - 1);
  insert into khatm_customers(shop_id, name, phone, stamps, last_visit) values (s.id, nm, ph, w, case when w > 0 then now() end)
    on conflict (shop_id, phone) do nothing returning id into cid;
  if cid is not null and w > 0 then insert into khatm_visits(shop_id, customer_id, kind) values (s.id, cid, 'welcome'); end if;
  select * into c from khatm_customers where shop_id = s.id and phone = ph;
  return json_build_object('name', c.name, 'stamps', c.stamps, 'rewards', c.rewards, 'needed', s.stamps_needed, 'welcome', cid is not null and w > 0,
    'next_at', (select max(at) + make_interval(hours => s.cooldown_hours) from khatm_visits where customer_id = c.id and kind = 'stamp' having max(at) + make_interval(hours => s.cooldown_hours) > now()));
end $$;

create or replace function public.sec_blocklist(p_key text) returns text[]
language plpgsql volatile security definer set search_path to '' as $$
declare v_secret text; v_allow text[];
begin
  select ps.value into v_secret from public.platform_settings ps where ps.key = 'security.report_key';
  if p_key is null or v_secret is null or length(v_secret) < 16 or p_key <> v_secret then
    if p_key is not null and p_key <> '' and public.sec_rate_hit('blocklist_bad', 3600, 30) then
      perform public.sec_log('scan.bad_key', 'medium', 'scanner', jsonb_build_object('summary', 'block list requested with a wrong key'), null, null);
    end if;
    return '{}';
  end if;
  select coalesce(string_to_array(replace(ps.value, ' ', ''), ','), '{}') into v_allow from public.platform_settings ps where ps.key = 'security.ip_allow';
  return coalesce((select array_agg(x.ip) from (
            select distinct b.ip from public.security_blocks b
             where b.lifted_at is null and b.expires_at > now() and b.ip <> all (coalesce(v_allow, '{}')) limit 2000) x), '{}');
end $$;
