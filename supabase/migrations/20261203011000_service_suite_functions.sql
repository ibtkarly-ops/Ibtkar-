-- ============================================================================
-- Service-site suite (part 2: functions).
-- Service-only functions are called by the public "bookings" / "orders" edge functions AFTER they re-price and re-validate
-- everything against the published page; owner functions check ownership themselves. Every function has search_path = ''.
-- Refusals that must not be silent raise a coded exception (the edge function maps the code to a clean message).
-- ============================================================================

-- 1) which resource (staff member / table) takes this slot ----------------------------------------------------------------------
create or replace function public.pick_resource(p_site uuid, p_kind text, p_date date, p_start integer, p_dur integer, p_skey text, p_party integer, p_wanted uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select r.id from public.site_resources r
   where r.website_id = p_site and r.kind = p_kind and r.active
     and (p_wanted is null or r.id = p_wanted)
     and (p_kind <> 'staff' or cardinality(r.services) = 0 or p_skey = any(r.services))
     and (p_kind <> 'table' or r.seats >= coalesce(p_party, 1))
     and extract(dow from p_date)::int = any(r.days)
     and (r.from_min is null or p_start >= r.from_min) and (r.to_min is null or p_start + p_dur <= r.to_min)
     and not exists (select 1 from public.site_bookings b where b.resource_id = r.id and b.slot_date = p_date
                       and b.status in ('pending', 'confirmed', 'in_progress') and b.start_min < p_start + p_dur and p_start < b.start_min + b.dur_min)
     and (r.max_per_day is null or (select count(*) from public.site_bookings b where b.resource_id = r.id and b.slot_date = p_date and b.status in ('pending', 'confirmed', 'in_progress')) < r.max_per_day)
   order by case when p_kind = 'table' then r.seats end nulls last,
            (select count(*) from public.site_bookings b where b.resource_id = r.id and b.slot_date = p_date and b.status in ('pending', 'confirmed', 'in_progress')),
            r.created_at
   limit 1
$$;
revoke all on function public.pick_resource(uuid, text, date, integer, integer, text, integer, uuid) from public, anon, authenticated;
grant execute on function public.pick_resource(uuid, text, date, integer, integer, text, integer, uuid) to service_role;

-- 2) coupons: ONE calculation used by the preview and by the order/booking that redeems it ---------------------------------------
create or replace function public.coupon_calc(p_site uuid, p_code text, p_subtotal numeric, p_phone text, p_scope text, p_lock boolean)
returns table(coupon_id uuid, discount numeric, err text) language plpgsql security definer set search_path = '' as $$
declare c public.site_coupons; d numeric; pk text := public.phone_key(p_phone); v_code text := upper(btrim(coalesce(p_code, '')));
        today date := (now() at time zone 'Africa/Tripoli')::date;
begin
  if v_code = '' then return query select null::uuid, 0::numeric, null::text; return; end if;
  if p_lock then select * into c from public.site_coupons x where x.website_id = p_site and x.code = v_code for update;
  else select * into c from public.site_coupons x where x.website_id = p_site and x.code = v_code; end if;
  if not found or not c.active or (c.scope <> 'all' and c.scope <> p_scope) then return query select null::uuid, 0::numeric, 'coupon_invalid'::text; return; end if;
  if (c.valid_from is not null and today < c.valid_from) or (c.valid_to is not null and today > c.valid_to) then return query select null::uuid, 0::numeric, 'coupon_expired'::text; return; end if;
  if c.max_uses is not null and c.used >= c.max_uses then return query select null::uuid, 0::numeric, 'coupon_exhausted'::text; return; end if;
  if p_subtotal is null or p_subtotal <= 0 or p_subtotal < c.min_total then return query select null::uuid, 0::numeric, 'coupon_min'::text; return; end if;
  if c.per_phone then
    if length(pk) < 6 then return query select null::uuid, 0::numeric, 'coupon_needs_phone'::text; return; end if;
    if exists (select 1 from public.site_coupon_uses u where u.coupon_id = c.id and u.phone_key = pk) then return query select null::uuid, 0::numeric, 'coupon_used'::text; return; end if;
  end if;
  d := case when c.kind = 'pct' then round(p_subtotal * c.value / 100, 2) else least(c.value, p_subtotal) end;
  return query select c.id, least(d, p_subtotal), null::text;
end $$;
revoke all on function public.coupon_calc(uuid, text, numeric, text, text, boolean) from public, anon, authenticated;
grant execute on function public.coupon_calc(uuid, text, numeric, text, text, boolean) to service_role;

create or replace function public.coupon_preview(p_site uuid, p_code text, p_subtotal numeric, p_phone text, p_scope text, p_ip text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if not public.sec_rate_hit('cp:' || coalesce(p_ip, 'x'), 600, 40) then return jsonb_build_object('error', 'rate_limited'); end if;
  if not exists (select 1 from public.websites w where w.id = p_site and w.status = 'published') then return jsonb_build_object('error', 'site_not_published'); end if;
  select * into r from public.coupon_calc(p_site, p_code, p_subtotal, p_phone, case when p_scope = 'orders' then 'orders' else 'bookings' end, false);
  if r.err is not null then return jsonb_build_object('error', r.err); end if;
  return jsonb_build_object('ok', true, 'discount', r.discount);
end $$;
revoke all on function public.coupon_preview(uuid, text, numeric, text, text, text) from public, anon, authenticated;
grant execute on function public.coupon_preview(uuid, text, numeric, text, text, text) to service_role;

-- 3) bookings with staff / tables / coupons / customer account ------------------------------------------------------------------
create or replace function public.book_service2(
  p_site uuid, p_service text, p_options jsonb, p_date date, p_start integer, p_dur integer, p_cap integer,
  p_price numeric, p_currency text, p_name text, p_phone text, p_address text, p_note text, p_session text,
  p_kind text, p_resource uuid, p_party integer, p_coupon text, p_customer uuid
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare w record; v_no integer; v_id uuid; busy integer; v_res uuid; v_has boolean; cc record; v_disc numeric := 0; v_final numeric; v_rname text;
begin
  select id, owner_id, status into w from public.websites where id = p_site;
  if w.id is null or w.status <> 'published' then raise exception 'site_not_published'; end if;
  if p_start < 0 or p_dur < 5 or p_start + p_dur > 1440 then raise exception 'bad_slot'; end if;
  if p_kind not in ('staff', 'table') then raise exception 'bad_kind'; end if;
  if p_kind = 'table' and (p_party is null or p_party < 1 or p_party > 50) then raise exception 'bad_party'; end if;
  if p_customer is not null and not exists (select 1 from public.site_customers c where c.id = p_customer and c.website_id = p_site) then raise exception 'bad_customer'; end if;
  perform pg_advisory_xact_lock(hashtext('site_bookings:' || p_site::text));
  v_has := exists (select 1 from public.site_resources r where r.website_id = p_site and r.kind = p_kind and r.active);
  if v_has then
    v_res := public.pick_resource(p_site, p_kind, p_date, p_start, p_dur, lower(btrim(p_service)), p_party, case when p_kind = 'staff' then p_resource end);
    if v_res is null then raise exception 'slot_taken'; end if;
  else
    if p_resource is not null then raise exception 'bad_resource'; end if;
    select count(*) into busy from public.site_bookings
     where website_id = p_site and slot_date = p_date and status in ('pending', 'confirmed', 'in_progress')
       and start_min < p_start + p_dur and p_start < start_min + dur_min;
    if busy >= greatest(1, least(coalesce(p_cap, 1), 50)) then raise exception 'slot_taken'; end if;
  end if;
  if coalesce(btrim(p_coupon), '') <> '' then
    select * into cc from public.coupon_calc(p_site, p_coupon, p_price, p_phone, 'bookings', true);
    if cc.err is not null then raise exception '%', cc.err; end if;
    v_disc := cc.discount;
  end if;
  v_final := case when p_price is null then null else greatest(0, p_price - v_disc) end;
  select coalesce(max(booking_no), 0) + 1 into v_no from public.site_bookings where website_id = p_site;
  insert into public.site_bookings(website_id, booking_no, service, options, slot_date, start_min, dur_min, customer_name, customer_phone, address, note, price, currency, session,
                                   resource_id, party, coupon, discount, customer_id)
  values (p_site, v_no, left(p_service, 80), coalesce(p_options, '[]'::jsonb), p_date, p_start, p_dur, left(p_name, 80), left(p_phone, 30), nullif(left(p_address, 300), ''), nullif(left(p_note, 500), ''),
          v_final, left(p_currency, 8), left(p_session, 32), v_res, case when p_kind = 'table' then p_party end, case when v_disc > 0 then upper(btrim(p_coupon)) end, v_disc, p_customer)
  returning id into v_id;
  if v_disc > 0 then
    perform set_config('ibk.system_write', '1', true);
    update public.site_coupons set used = used + 1 where id = cc.coupon_id;
    perform set_config('ibk.system_write', '', true);
    insert into public.site_coupon_uses(coupon_id, website_id, phone_key, kind, ref_id, amount) values (cc.coupon_id, p_site, public.phone_key(p_phone), 'booking', v_id, v_disc);
  end if;
  if v_res is not null then select name into v_rname from public.site_resources where id = v_res; end if;
  insert into public.notifications(user_id, type, title, body) values (w.owner_id, 'new_booking', 'new_booking', p_site::text);
  return jsonb_build_object('id', v_id, 'booking_no', v_no, 'status', 'pending', 'resource', v_rname, 'discount', v_disc, 'price', v_final);
end $$;
revoke all on function public.book_service2(uuid, text, jsonb, date, integer, integer, integer, numeric, text, text, text, text, text, text, text, uuid, integer, text, uuid) from public, anon, authenticated;
grant execute on function public.book_service2(uuid, text, jsonb, date, integer, integer, integer, numeric, text, text, text, text, text, text, text, uuid, integer, text, uuid) to service_role;

create or replace function public.request_quote2(p_site uuid, p_service text, p_details text, p_name text, p_phone text, p_address text, p_session text, p_customer uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare w record; v_no integer; v_id uuid;
begin
  select id, owner_id, status into w from public.websites where id = p_site;
  if w.id is null or w.status <> 'published' then raise exception 'site_not_published'; end if;
  if p_customer is not null and not exists (select 1 from public.site_customers c where c.id = p_customer and c.website_id = p_site) then raise exception 'bad_customer'; end if;
  perform pg_advisory_xact_lock(hashtext('site_quotes:' || p_site::text));
  select coalesce(max(quote_no), 0) + 1 into v_no from public.site_quotes where website_id = p_site;
  insert into public.site_quotes(website_id, quote_no, service, details, customer_name, customer_phone, address, session, customer_id)
  values (p_site, v_no, nullif(left(p_service, 80), ''), left(p_details, 1500), left(p_name, 80), left(p_phone, 30), nullif(left(p_address, 300), ''), left(p_session, 32), p_customer)
  returning id into v_id;
  insert into public.notifications(user_id, type, title, body) values (w.owner_id, 'new_quote', 'new_quote', p_site::text);
  return jsonb_build_object('id', v_id, 'quote_no', v_no, 'status', 'new');
end $$;
revoke all on function public.request_quote2(uuid, text, text, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.request_quote2(uuid, text, text, text, text, text, text, uuid) to service_role;

-- 4) orders with coupon / customer account (the old place_order stays for callers that have not moved yet) ----------------------
create or replace function public.place_order2(p_site uuid, p_lines jsonb, p_total numeric, p_currency text, p_name text, p_phone text, p_note text, p_ref text, p_session text, p_coupon text, p_customer uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare w record; l jsonb; k text; q integer; s public.site_stock; short boolean := false; v_no integer; v_id uuid; cc record; v_disc numeric := 0; v_final numeric;
begin
  select id, owner_id, status into w from public.websites where id = p_site;
  if w.id is null or w.status <> 'published' then raise exception 'site_not_published'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 or jsonb_array_length(p_lines) > 50 then raise exception 'bad_items'; end if;
  if p_customer is not null and not exists (select 1 from public.site_customers c where c.id = p_customer and c.website_id = p_site) then raise exception 'bad_customer'; end if;
  if coalesce(btrim(p_coupon), '') <> '' then
    select * into cc from public.coupon_calc(p_site, p_coupon, p_total, p_phone, 'orders', true);
    if cc.err is not null then raise exception '%', cc.err; end if;
    v_disc := cc.discount;
  end if;
  v_final := case when p_total is null then null else greatest(0, p_total - v_disc) end;
  for l in select * from jsonb_array_elements(p_lines) loop
    k := lower(btrim(l->>'n')); q := greatest(1, least(99, coalesce((l->>'q')::integer, 1)));
    select * into s from public.site_stock where website_id = p_site and item_key = k for update;
    if found and s.qty is not null then
      if s.qty < q then short := true; end if;
      update public.site_stock set qty = greatest(0, s.qty - q), updated_at = now() where website_id = p_site and item_key = k;
    end if;
  end loop;
  perform pg_advisory_xact_lock(hashtext('site_orders:' || p_site::text));
  select coalesce(max(order_no), 0) + 1 into v_no from public.site_orders where website_id = p_site;
  insert into public.site_orders(website_id, order_no, ref, customer_name, customer_phone, note, items, total, currency, stock_short, session, subtotal, discount, coupon, customer_id)
  values (p_site, v_no, left(p_ref, 16), left(p_name, 80), left(p_phone, 30), left(p_note, 500), p_lines, v_final, left(p_currency, 8), short, left(p_session, 32),
          p_total, v_disc, case when v_disc > 0 then upper(btrim(p_coupon)) end, p_customer)
  returning id into v_id;
  if v_disc > 0 then
    perform set_config('ibk.system_write', '1', true);
    update public.site_coupons set used = used + 1 where id = cc.coupon_id;
    perform set_config('ibk.system_write', '', true);
    insert into public.site_coupon_uses(coupon_id, website_id, phone_key, kind, ref_id, amount) values (cc.coupon_id, p_site, public.phone_key(p_phone), 'order', v_id, v_disc);
  end if;
  insert into public.notifications(user_id, type, title, body) values (w.owner_id, 'new_order', 'new_order', p_site::text);
  return jsonb_build_object('id', v_id, 'order_no', v_no, 'stock_short', short, 'discount', v_disc, 'total', v_final);
end $$;
revoke all on function public.place_order2(uuid, jsonb, numeric, text, text, text, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.place_order2(uuid, jsonb, numeric, text, text, text, text, text, text, text, uuid) to service_role;

-- 5) customer accounts (phone + password, bcrypt; temporary lock after repeated failures; sessions are opaque tokens, stored hashed) -
create or replace function public.cust_signup(p_site uuid, p_name text, p_phone text, p_password text, p_ip text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.site_features; v_id uuid; v_tok text; k text := public.phone_key(p_phone); d text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'); v_name text := btrim(coalesce(p_name, ''));
begin
  if not public.sec_rate_hit('cs:' || coalesce(p_ip, 'x'), 3600, 10) then return jsonb_build_object('error', 'rate_limited'); end if;
  select * into f from public.site_features where website_id = p_site;
  if not found or not f.accounts or not exists (select 1 from public.websites w where w.id = p_site and w.status = 'published') then return jsonb_build_object('error', 'accounts_off'); end if;
  if length(v_name) < 2 then return jsonb_build_object('error', 'bad_name'); end if;
  if length(d) < 7 or length(d) > 15 then return jsonb_build_object('error', 'bad_phone'); end if;
  if length(coalesce(p_password, '')) < 8 or length(p_password) > 72 then return jsonb_build_object('error', 'bad_password'); end if;
  begin
    insert into public.site_customers(website_id, name, phone, phone_key, pw_hash, last_login)
    values (p_site, left(v_name, 80), left(btrim(p_phone), 30), k, extensions.crypt(p_password, extensions.gen_salt('bf', 10)), now()) returning id into v_id;
  exception when unique_violation then
    return jsonb_build_object('error', 'phone_taken');
  end;
  v_tok := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.site_customer_sessions(token_hash, customer_id, website_id, expires_at)
  values (encode(extensions.digest(v_tok, 'sha256'), 'hex'), v_id, p_site, now() + interval '30 days');
  return jsonb_build_object('ok', true, 'token', v_tok, 'customer', jsonb_build_object('name', left(v_name, 80), 'phone', left(btrim(p_phone), 30)));
end $$;

create or replace function public.cust_login(p_site uuid, p_phone text, p_password text, p_ip text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.site_customers; v_tok text; k text := public.phone_key(p_phone); f public.site_features;
begin
  if not public.sec_rate_hit('cl:' || coalesce(p_ip, 'x'), 600, 30) then return jsonb_build_object('error', 'rate_limited'); end if;
  select * into f from public.site_features where website_id = p_site;
  if not found or not f.accounts or not exists (select 1 from public.websites w where w.id = p_site and w.status = 'published') then return jsonb_build_object('error', 'accounts_off'); end if;
  select * into c from public.site_customers where website_id = p_site and phone_key = k and length(k) >= 6 for update;
  if not found then
    perform extensions.crypt(coalesce(p_password, ''), extensions.gen_salt('bf', 10));   -- same work as a real check, so timing does not reveal who has an account
    return jsonb_build_object('error', 'bad_credentials');
  end if;
  if c.locked_until is not null and c.locked_until > now() then return jsonb_build_object('error', 'locked'); end if;
  if c.pw_hash is distinct from extensions.crypt(coalesce(p_password, ''), c.pw_hash) then
    update public.site_customers
       set locked_until = case when c.failed + 1 >= 5 then now() + interval '15 minutes' else locked_until end,
           failed = case when c.failed + 1 >= 5 then 0 else c.failed + 1 end
     where id = c.id;
    perform public.sec_log('auth.failed', 'low', 'site-account', jsonb_build_object('site', p_site), p_site, null, p_ip, null, null, null, true, 'cf:' || p_site::text || ':' || coalesce(p_ip, 'x'));
    return jsonb_build_object('error', 'bad_credentials');
  end if;
  update public.site_customers set failed = 0, locked_until = null, last_login = now() where id = c.id;
  v_tok := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.site_customer_sessions(token_hash, customer_id, website_id, expires_at)
  values (encode(extensions.digest(v_tok, 'sha256'), 'hex'), c.id, p_site, now() + interval '30 days');
  return jsonb_build_object('ok', true, 'token', v_tok, 'customer', jsonb_build_object('name', c.name, 'phone', c.phone));
end $$;

create or replace function public.cust_from_token(p_site uuid, p_token text) returns uuid
language sql stable security definer set search_path = '' as $$
  select s.customer_id from public.site_customer_sessions s
   where s.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex') and s.website_id = p_site and s.expires_at > now()
$$;

create or replace function public.cust_logout(p_site uuid, p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.site_customer_sessions where website_id = p_site and token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
  return true;
end $$;

create or replace function public.cust_delete(p_site uuid, p_token text, p_password text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare c public.site_customers; v uuid := public.cust_from_token(p_site, p_token);
begin
  if v is null then return false; end if;
  select * into c from public.site_customers where id = v;
  if c.pw_hash is distinct from extensions.crypt(coalesce(p_password, ''), c.pw_hash) then return false; end if;
  delete from public.site_customers where id = v;   -- sessions go with it; their bookings/orders stay for the owner (customer_id -> null)
  return true;
end $$;

create or replace function public.cust_overview(p_site uuid, p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid := public.cust_from_token(p_site, p_token); c public.site_customers;
begin
  if v is null then return null; end if;
  select * into c from public.site_customers where id = v;
  return jsonb_build_object(
    'customer', jsonb_build_object('name', c.name, 'phone', c.phone),
    'bookings', coalesce((select jsonb_agg(jsonb_build_object('no', b.booking_no, 'service', b.service, 'date', b.slot_date, 'start', b.start_min, 'dur', b.dur_min, 'status', b.status, 'price', b.price, 'currency', b.currency) order by b.created_at desc)
                            from (select * from public.site_bookings x where x.customer_id = v order by x.created_at desc limit 30) b), '[]'::jsonb),
    'quotes', coalesce((select jsonb_agg(jsonb_build_object('no', q.quote_no, 'service', q.service, 'status', q.status, 'price', q.price, 'currency', q.currency, 'eta', q.eta, 'reply', q.reply) order by q.created_at desc)
                          from (select * from public.site_quotes x where x.customer_id = v order by x.created_at desc limit 30) q), '[]'::jsonb),
    'orders', coalesce((select jsonb_agg(jsonb_build_object('no', o.order_no, 'items', o.items, 'total', o.total, 'currency', o.currency, 'status', o.status, 'at', o.created_at) order by o.created_at desc)
                          from (select * from public.site_orders x where x.customer_id = v order by x.created_at desc limit 30) o), '[]'::jsonb),
    'invoices', coalesce((select jsonb_agg(jsonb_build_object('no', i.invoice_no, 'prefix', i.prefix, 'total', i.total, 'paid', i.paid, 'status', i.status, 'currency', i.currency, 'due', i.due_date) order by i.created_at desc)
                            from (select * from public.site_invoices x where x.customer_id = v and x.status <> 'void' order by x.created_at desc limit 30) i), '[]'::jsonb));
end $$;
revoke all on function public.cust_signup(uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function public.cust_login(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.cust_from_token(uuid, text) from public, anon, authenticated;
revoke all on function public.cust_logout(uuid, text) from public, anon, authenticated;
revoke all on function public.cust_delete(uuid, text, text) from public, anon, authenticated;
revoke all on function public.cust_overview(uuid, text) from public, anon, authenticated;
grant execute on function public.cust_signup(uuid, text, text, text, text) to service_role;
grant execute on function public.cust_login(uuid, text, text, text) to service_role;
grant execute on function public.cust_from_token(uuid, text) to service_role;
grant execute on function public.cust_logout(uuid, text) to service_role;
grant execute on function public.cust_delete(uuid, text, text) to service_role;
grant execute on function public.cust_overview(uuid, text) to service_role;

-- 6) quote attachments ------------------------------------------------------------------------------------------------------------
create or replace function public.quote_file_slot(p_site uuid, p_no integer, p_phone text, p_name text, p_mime text, p_size integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare f public.site_features; q public.site_quotes; v_path text; ext text; n integer; v_fn text; pk text := public.phone_key(p_phone);
begin
  select * into f from public.site_features where website_id = p_site;
  if not found or not f.quote_files then return jsonb_build_object('error', 'files_off'); end if;
  if p_mime not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf') then return jsonb_build_object('error', 'bad_type'); end if;
  if p_size is null or p_size < 1 or p_size > 5242880 then return jsonb_build_object('error', 'too_big'); end if;
  if length(pk) < 6 then return jsonb_build_object('error', 'not_found'); end if;
  select * into q from public.site_quotes where website_id = p_site and quote_no = p_no and public.phone_key(customer_phone) = pk;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if q.status not in ('new', 'quoted') then return jsonb_build_object('error', 'not_open'); end if;
  select count(*) into n from public.site_quote_files where quote_id = q.id and (confirmed or created_at > now() - interval '1 hour');
  if n >= 3 then return jsonb_build_object('error', 'too_many'); end if;
  ext := case p_mime when 'image/jpeg' then 'jpg' when 'image/png' then 'png' when 'image/webp' then 'webp' else 'pdf' end;
  v_path := p_site::text || '/' || q.id::text || '/' || encode(extensions.gen_random_bytes(12), 'hex') || '.' || ext;
  v_fn := coalesce(nullif(left(btrim(regexp_replace(coalesce(p_name, ''), '[^[:alnum:]._ -]', '_', 'g')), 120), ''), 'file');
  insert into public.site_quote_files(website_id, quote_id, path, file_name, mime, size) values (p_site, q.id, v_path, v_fn, p_mime, p_size);
  return jsonb_build_object('ok', true, 'path', v_path);
end $$;

create or replace function public.quote_file_confirm(p_path text, p_size integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare r public.site_quote_files; w uuid;
begin
  select * into r from public.site_quote_files where path = p_path and not confirmed for update;
  if not found then return false; end if;
  update public.site_quote_files set confirmed = true, size = greatest(1, least(coalesce(p_size, size), 5242880)) where id = r.id;
  select owner_id into w from public.websites where id = r.website_id;
  insert into public.notifications(user_id, type, title, body) values (w, 'quote_file', 'quote_file', r.website_id::text);
  return true;
end $$;

create or replace function public.quote_file_discard(p_path text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.site_quote_files where path = p_path and not confirmed;
  return true;
end $$;
revoke all on function public.quote_file_slot(uuid, integer, text, text, text, integer) from public, anon, authenticated;
revoke all on function public.quote_file_confirm(text, integer) from public, anon, authenticated;
revoke all on function public.quote_file_discard(text) from public, anon, authenticated;
grant execute on function public.quote_file_slot(uuid, integer, text, text, text, integer) to service_role;
grant execute on function public.quote_file_confirm(text, integer) to service_role;
grant execute on function public.quote_file_discard(text) to service_role;

-- 7) owner: features, quote -> order, invoices and payments --------------------------------------------------------------------
create or replace function public.set_site_features(p_site uuid, p_patch jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.site_features;
begin
  if not public.owns_website(p_site) then raise exception 'forbidden'; end if;
  if jsonb_typeof(p_patch) <> 'object' then raise exception 'bad_patch'; end if;
  insert into public.site_features(website_id) values (p_site) on conflict (website_id) do nothing;
  update public.site_features set
    accounts = coalesce((p_patch->>'accounts')::boolean, accounts),
    quote_files = coalesce((p_patch->>'quote_files')::boolean, quote_files),
    pay_link = case when p_patch ? 'pay_link' then nullif(btrim(p_patch->>'pay_link'), '') else pay_link end,
    pay_note = case when p_patch ? 'pay_note' then nullif(btrim(p_patch->>'pay_note'), '') else pay_note end,
    tax_pct = coalesce((p_patch->>'tax_pct')::numeric, tax_pct),
    inv_prefix = coalesce(upper(nullif(btrim(p_patch->>'inv_prefix'), '')), inv_prefix),
    updated_at = now()
  where website_id = p_site returning * into r;
  insert into public.audit_logs(actor_id, action, entity, meta) values (auth.uid(), 'site.features', 'site_features', jsonb_build_object('site', p_site, 'accounts', r.accounts, 'quote_files', r.quote_files, 'tax_pct', r.tax_pct, 'pay_link', r.pay_link is not null));
  return to_jsonb(r);
end $$;

create or replace function public.quote_to_order(p_quote uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q public.site_quotes; v_no integer; v_oid uuid; v_name text;
begin
  select * into q from public.site_quotes where id = p_quote for update;
  if not found or not public.owns_website(q.website_id) then raise exception 'forbidden'; end if;
  if q.status = 'converted' and q.converted_order_id is not null then return jsonb_build_object('ok', true, 'existing', true, 'order_id', q.converted_order_id); end if;
  if q.status <> 'accepted' then raise exception 'convert_needs_acceptance'; end if;
  if q.price is null then raise exception 'no_price'; end if;
  v_name := coalesce(q.service, 'quote #' || q.quote_no);
  perform pg_advisory_xact_lock(hashtext('site_orders:' || q.website_id::text));
  select coalesce(max(order_no), 0) + 1 into v_no from public.site_orders where website_id = q.website_id;
  insert into public.site_orders(website_id, order_no, customer_name, customer_phone, note, items, total, subtotal, currency, status, customer_id, source)
  values (q.website_id, v_no, left(q.customer_name, 80), left(q.customer_phone, 30), left('#Q' || q.quote_no || ' ' || q.details, 500),
          jsonb_build_array(jsonb_build_object('n', left(v_name, 80), 'q', 1, 'p', q.price::text)), q.price, q.price, q.currency, 'new', q.customer_id, 'quote')
  returning id into v_oid;
  perform set_config('ibk.system_write', '1', true);
  update public.site_quotes set status = 'converted', converted_order_id = v_oid where id = q.id;
  perform set_config('ibk.system_write', '', true);
  insert into public.audit_logs(actor_id, action, entity, meta) values (auth.uid(), 'quote.convert', 'site_quotes', jsonb_build_object('site', q.website_id, 'quote', q.quote_no, 'order', v_no));
  return jsonb_build_object('ok', true, 'order_id', v_oid, 'order_no', v_no);
end $$;

-- shared by the three invoice constructors: numbering + tax from the site's settings
create or replace function public.invoice_insert(p_site uuid, p_source text, p_source_id uuid, p_customer uuid, p_name text, p_phone text, p_lines jsonb,
                                                 p_subtotal numeric, p_discount numeric, p_currency text, p_due date, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare f public.site_features; v_no integer; v_tax numeric; v_total numeric; v_id uuid; v_pct numeric; v_prefix text;
begin
  select * into f from public.site_features where website_id = p_site;
  v_pct := coalesce(f.tax_pct, 0); v_prefix := coalesce(f.inv_prefix, 'INV');
  p_discount := least(coalesce(p_discount, 0), p_subtotal);
  v_tax := round((p_subtotal - p_discount) * v_pct / 100, 2);
  v_total := (p_subtotal - p_discount) + v_tax;
  perform pg_advisory_xact_lock(hashtext('site_invoices:' || p_site::text));
  select coalesce(max(invoice_no), 0) + 1 into v_no from public.site_invoices where website_id = p_site;
  insert into public.site_invoices(website_id, invoice_no, source, source_id, customer_id, customer_name, customer_phone, lines, subtotal, discount, tax_pct, tax, total, currency, due_date, note, prefix)
  values (p_site, v_no, p_source, p_source_id, p_customer, left(p_name, 80), nullif(left(p_phone, 30), ''), p_lines, p_subtotal, p_discount, v_pct, v_tax, v_total, left(p_currency, 8), p_due, nullif(left(p_note, 500), ''), v_prefix)
  returning id into v_id;
  insert into public.audit_logs(actor_id, action, entity, meta) values (auth.uid(), 'invoice.create', 'site_invoices', jsonb_build_object('site', p_site, 'no', v_no, 'total', v_total, 'source', p_source));
  return jsonb_build_object('ok', true, 'id', v_id, 'invoice_no', v_no, 'total', v_total);
end $$;
revoke all on function public.invoice_insert(uuid, text, uuid, uuid, text, text, jsonb, numeric, numeric, text, date, text) from public, anon, authenticated;

create or replace function public.invoice_create(p_site uuid, p_source text, p_source_id uuid, p_due date, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b public.site_bookings; o public.site_orders; q public.site_quotes; ex uuid; v_lines jsonb;
begin
  if not public.owns_website(p_site) then raise exception 'forbidden'; end if;
  select id into ex from public.site_invoices where website_id = p_site and source = p_source and source_id = p_source_id and status <> 'void';
  if ex is not null then return jsonb_build_object('ok', true, 'existing', true, 'id', ex); end if;
  if p_source = 'booking' then
    select * into b from public.site_bookings where id = p_source_id and website_id = p_site;
    if not found then raise exception 'not_found'; end if;
    if b.price is null then raise exception 'no_price'; end if;
    v_lines := jsonb_build_array(jsonb_build_object('n', b.service || coalesce((select ' + ' || string_agg(x, ', ') from jsonb_array_elements_text(b.options) x), ''), 'q', 1, 'p', (b.price + b.discount)::text));
    return public.invoice_insert(p_site, 'booking', b.id, b.customer_id, b.customer_name, b.customer_phone, v_lines, b.price + b.discount, b.discount, b.currency, p_due, p_note);
  elsif p_source = 'order' then
    select * into o from public.site_orders where id = p_source_id and website_id = p_site;
    if not found then raise exception 'not_found'; end if;
    if o.total is null then raise exception 'no_price'; end if;
    return public.invoice_insert(p_site, 'order', o.id, o.customer_id, coalesce(nullif(o.customer_name, ''), '#' || o.order_no), o.customer_phone, o.items, coalesce(o.subtotal, o.total + o.discount), o.discount, o.currency, p_due, p_note);
  elsif p_source = 'quote' then
    select * into q from public.site_quotes where id = p_source_id and website_id = p_site;
    if not found then raise exception 'not_found'; end if;
    if q.status not in ('accepted', 'converted') then raise exception 'quote_not_accepted'; end if;
    if q.price is null then raise exception 'no_price'; end if;
    v_lines := jsonb_build_array(jsonb_build_object('n', coalesce(q.service, 'quote #' || q.quote_no), 'q', 1, 'p', q.price::text));
    return public.invoice_insert(p_site, 'quote', q.id, q.customer_id, q.customer_name, q.customer_phone, v_lines, q.price, 0, q.currency, p_due, p_note);
  end if;
  raise exception 'bad_source';
end $$;

create or replace function public.invoice_create_manual(p_site uuid, p_name text, p_phone text, p_lines jsonb, p_discount numeric, p_due date, p_note text, p_currency text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e jsonb; sub numeric := 0; v_lines jsonb := '[]'::jsonb; n text; qn integer; pr numeric;
begin
  if not public.owns_website(p_site) then raise exception 'forbidden'; end if;
  if length(btrim(coalesce(p_name, ''))) < 1 then raise exception 'bad_name'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 or jsonb_array_length(p_lines) > 50 then raise exception 'bad_lines'; end if;
  begin
    for e in select * from jsonb_array_elements(p_lines) loop
      n := left(btrim(coalesce(e->>'n', '')), 80); qn := coalesce((e->>'q')::integer, 1); pr := (e->>'p')::numeric;
      if n = '' or qn < 1 or qn > 999 or pr is null or pr < 0 or pr > 100000000 then raise exception 'bad_lines'; end if;
      sub := sub + qn * pr;
      v_lines := v_lines || jsonb_build_array(jsonb_build_object('n', n, 'q', qn, 'p', pr::text));
    end loop;
  exception when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'bad_lines';
  end;
  if coalesce(p_discount, 0) < 0 then raise exception 'bad_discount'; end if;
  return public.invoice_insert(p_site, 'manual', null, null, btrim(p_name), p_phone, v_lines, round(sub, 2), round(coalesce(p_discount, 0), 2), p_currency, p_due, p_note);
end $$;

create or replace function public.invoice_pay(p_invoice uuid, p_amount numeric, p_method text, p_ref text, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i public.site_invoices; v_paid numeric; w uuid;
begin
  select * into i from public.site_invoices where id = p_invoice for update;
  if not found or not public.owns_website(i.website_id) then raise exception 'forbidden'; end if;
  if i.status = 'void' then raise exception 'invoice_void'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'bad_amount'; end if;
  if p_method not in ('cash', 'bank', 'card', 'link', 'other') then raise exception 'bad_method'; end if;
  if round(p_amount, 2) > i.total - i.paid then raise exception 'overpay'; end if;
  insert into public.site_invoice_payments(website_id, invoice_id, amount, method, reference, note, recorded_by)
  values (i.website_id, i.id, round(p_amount, 2), p_method, nullif(left(btrim(coalesce(p_ref, '')), 80), ''), nullif(left(btrim(coalesce(p_note, '')), 300), ''), auth.uid());
  v_paid := i.paid + round(p_amount, 2);
  update public.site_invoices set paid = v_paid, status = case when v_paid >= total then 'paid' else 'partial' end,
         paid_at = case when v_paid >= total then now() else paid_at end, updated_at = now() where id = i.id;
  insert into public.audit_logs(actor_id, action, entity, meta) values (auth.uid(), 'invoice.payment', 'site_invoices', jsonb_build_object('site', i.website_id, 'no', i.invoice_no, 'amount', round(p_amount, 2), 'method', p_method));
  return jsonb_build_object('ok', true, 'paid', v_paid, 'status', case when v_paid >= i.total then 'paid' else 'partial' end);
end $$;

create or replace function public.invoice_void(p_invoice uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i public.site_invoices;
begin
  select * into i from public.site_invoices where id = p_invoice for update;
  if not found or not public.owns_website(i.website_id) then raise exception 'forbidden'; end if;
  if i.status = 'void' then return jsonb_build_object('ok', true, 'existing', true); end if;
  if i.paid > 0 then raise exception 'has_payments'; end if;   -- refunds are not modelled: a paid invoice cannot be cancelled silently
  update public.site_invoices set status = 'void', void_reason = nullif(left(btrim(coalesce(p_reason, '')), 300), ''), updated_at = now() where id = i.id;
  insert into public.audit_logs(actor_id, action, entity, meta) values (auth.uid(), 'invoice.void', 'site_invoices', jsonb_build_object('site', i.website_id, 'no', i.invoice_no));
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.set_site_features(uuid, jsonb) from public, anon;
revoke all on function public.quote_to_order(uuid) from public, anon;
revoke all on function public.invoice_create(uuid, text, uuid, date, text) from public, anon;
revoke all on function public.invoice_create_manual(uuid, text, text, jsonb, numeric, date, text, text) from public, anon;
revoke all on function public.invoice_pay(uuid, numeric, text, text, text) from public, anon;
revoke all on function public.invoice_void(uuid, text) from public, anon;
grant execute on function public.set_site_features(uuid, jsonb) to authenticated;
grant execute on function public.quote_to_order(uuid) to authenticated;
grant execute on function public.invoice_create(uuid, text, uuid, date, text) to authenticated;
grant execute on function public.invoice_create_manual(uuid, text, text, jsonb, numeric, date, text, text) to authenticated;
grant execute on function public.invoice_pay(uuid, numeric, text, text, text) to authenticated;
grant execute on function public.invoice_void(uuid, text) to authenticated;

-- 8) the customer's own view: request status (now with its invoice) and the invoice itself ----------------------------------------
create or replace function public.lookup_request(p_site uuid, p_kind text, p_no integer, p_phone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k text := public.phone_key(p_phone); b record; q record; inv record;
begin
  if length(k) < 6 then return null; end if;
  if p_kind = 'booking' then
    select id, service, slot_date, start_min, dur_min, status, price, currency, discount, party, resource_id into b from public.site_bookings
     where website_id = p_site and booking_no = p_no and public.phone_key(customer_phone) = k;
    if not found then return null; end if;
    select invoice_no, prefix, total, paid, status into inv from public.site_invoices where website_id = p_site and source = 'booking' and source_id = b.id and status <> 'void';
    return jsonb_build_object('kind', 'booking', 'no', p_no, 'service', b.service, 'date', b.slot_date, 'start', b.start_min, 'dur', b.dur_min, 'status', b.status, 'price', b.price, 'currency', b.currency,
      'discount', b.discount, 'party', b.party, 'resource', (select r.name from public.site_resources r where r.id = b.resource_id),
      'invoice', case when inv.invoice_no is null then null else jsonb_build_object('no', inv.invoice_no, 'prefix', inv.prefix, 'total', inv.total, 'paid', inv.paid, 'status', inv.status) end);
  elsif p_kind = 'quote' then
    select id, service, status, price, currency, eta, reply into q from public.site_quotes
     where website_id = p_site and quote_no = p_no and public.phone_key(customer_phone) = k;
    if not found then return null; end if;
    select invoice_no, prefix, total, paid, status into inv from public.site_invoices where website_id = p_site and source = 'quote' and source_id = q.id and status <> 'void';
    return jsonb_build_object('kind', 'quote', 'no', p_no, 'service', q.service, 'status', q.status, 'price', q.price, 'currency', q.currency, 'eta', q.eta, 'reply', q.reply,
      'files', (select count(*) from public.site_quote_files f where f.quote_id = q.id and f.confirmed),
      'invoice', case when inv.invoice_no is null then null else jsonb_build_object('no', inv.invoice_no, 'prefix', inv.prefix, 'total', inv.total, 'paid', inv.paid, 'status', inv.status) end);
  end if;
  return null;
end $$;

create or replace function public.invoice_lookup(p_site uuid, p_no integer, p_phone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k text := public.phone_key(p_phone); i public.site_invoices; f public.site_features;
begin
  if length(k) < 6 then return null; end if;
  select * into i from public.site_invoices where website_id = p_site and invoice_no = p_no and public.phone_key(customer_phone) = k;
  if not found then return null; end if;
  select * into f from public.site_features where website_id = p_site;
  return jsonb_build_object('no', i.invoice_no, 'prefix', i.prefix, 'name', i.customer_name, 'lines', i.lines, 'subtotal', i.subtotal, 'discount', i.discount, 'tax_pct', i.tax_pct, 'tax', i.tax,
    'total', i.total, 'paid', i.paid, 'status', i.status, 'currency', i.currency, 'due', i.due_date, 'issued', i.created_at, 'note', i.note,
    'payments', coalesce((select jsonb_agg(jsonb_build_object('amount', p.amount, 'method', p.method, 'at', p.created_at) order by p.created_at) from public.site_invoice_payments p where p.invoice_id = i.id), '[]'::jsonb),
    'pay_link', case when i.status in ('issued', 'partial') then f.pay_link end, 'pay_note', case when i.status in ('issued', 'partial') then f.pay_note end);
end $$;
revoke all on function public.lookup_request(uuid, text, integer, text) from public, anon, authenticated;
revoke all on function public.invoice_lookup(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.lookup_request(uuid, text, integer, text) to service_role;
grant execute on function public.invoice_lookup(uuid, integer, text) to service_role;

-- 9) housekeeping -------------------------------------------------------------------------------------------------------------------
create or replace function public.suite_cleanup() returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.site_customer_sessions where expires_at < now();
  delete from public.site_quote_files where not confirmed and created_at < now() - interval '2 hours';
end $$;
revoke all on function public.suite_cleanup() from public, anon, authenticated;
grant execute on function public.suite_cleanup() to service_role;
do $$ begin
  perform cron.unschedule('ibtikar-suite-cleanup');
exception when others then null; end $$;
select cron.schedule('ibtikar-suite-cleanup', '17 * * * *', $$select public.suite_cleanup()$$);
