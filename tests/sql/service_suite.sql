-- Live database test of the service-site suite (migrations 20261203010000 / 20261203011000).
-- Everything runs in ONE transaction that ends with RAISE EXCEPTION, so nothing is kept: the result is the exception text.
-- Run with a privileged session (SQL editor / MCP execute_sql). Roles are simulated with SET LOCAL ROLE + request.jwt.claims.
do $test$
declare
  w record; other uuid; v_owner uuid; v_site uuid; d date; d2 date; d3 date;
  r jsonb; r2 jsonb; n int; t text; v_q uuid; v_q2 uuid; v_b uuid; v_o uuid; v_inv uuid; v_tok text; v_tok2 text; v_cust uuid; v_cust2 uuid;
  a uuid; b uuid; t1 uuid; t2 uuid; c record; v_no int; p1 text; p2 text; p3 text; p4 text;
  out text := ''; fails int;
begin
  create temp table res(i serial, ok boolean, n text) on commit drop;
  grant all on res to public; grant all on res_i_seq to public;
  create function pg_temp.ck(n text, c boolean) returns void language sql as $f$ insert into res(ok, n) values (coalesce(c, false), n) $f$;

  select id, owner_id into w from public.websites where status = 'published' limit 1;
  v_site := w.id; v_owner := w.owner_id;
  select id into other from public.profiles where id <> v_owner limit 1;
  d := current_date + 7; d := d + ((1 - extract(dow from d)::int + 7) % 7);   -- a Monday at least a week ahead
  d2 := d + 1; d3 := d + 14;

  -- ===== A. features =====
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  set local role authenticated;
  r := public.set_site_features(v_site, '{"accounts":true,"quote_files":true,"tax_pct":10,"inv_prefix":"inv","pay_link":"https://pay.example.com/p?a={amount}","pay_note":"Bank 123"}'::jsonb);
  perform pg_temp.ck('A1 owner sets features (prefix upper-cased)', (r->>'accounts')::boolean and r->>'inv_prefix' = 'INV' and (r->>'tax_pct')::numeric = 10);
  begin perform public.set_site_features(v_site, '{"pay_link":"http://insecure.example.com"}'::jsonb); perform pg_temp.ck('A2 http pay link refused', false);
  exception when check_violation then perform pg_temp.ck('A2 http pay link refused', true); end;
  begin perform public.set_site_features(v_site, '{"pay_link":"https://x.example.com/<script>"}'::jsonb); perform pg_temp.ck('A3 html in pay link refused', false);
  exception when check_violation then perform pg_temp.ck('A3 html in pay link refused', true); end;
  begin perform public.set_site_features(v_site, '{"tax_pct":150}'::jsonb); perform pg_temp.ck('A4 tax over 100 refused', false);
  exception when check_violation then perform pg_temp.ck('A4 tax over 100 refused', true); end;
  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  begin perform public.set_site_features(v_site, '{"accounts":false}'::jsonb); perform pg_temp.ck('A5 stranger cannot change features', false);
  exception when others then perform pg_temp.ck('A5 stranger cannot change features', sqlerrm = 'forbidden'); end;
  select count(*) into n from public.site_features where website_id = v_site; perform pg_temp.ck('A6 stranger sees no features row (RLS)', n = 0);
  reset role;

  -- ===== B. resources: staff + tables =====
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.site_resources(website_id, kind, name) values (v_site, 'staff', 'Ali') returning id into a;
  insert into public.site_resources(website_id, kind, name) values (v_site, 'staff', 'Omar') returning id into b;
  insert into public.site_resources(website_id, kind, name, seats) values (v_site, 'table', 'T-small', 2) returning id into t1;
  insert into public.site_resources(website_id, kind, name, seats) values (v_site, 'table', 'T-big', 4) returning id into t2;
  begin insert into public.site_resources(website_id, kind, name) values (v_site, 'staff', ' ali '); perform pg_temp.ck('B1 duplicate staff name refused', false);
  exception when unique_violation then perform pg_temp.ck('B1 duplicate staff name refused', true); end;
  begin insert into public.site_resources(website_id, kind, name) values (v_site, 'table', 'noSeats'); perform pg_temp.ck('B2 table needs seats', false);
  exception when check_violation then perform pg_temp.ck('B2 table needs seats', true); end;
  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  begin insert into public.site_resources(website_id, kind, name) values (v_site, 'staff', 'Intruder'); perform pg_temp.ck('B3 stranger cannot add staff to my site', false);
  exception when insufficient_privilege then perform pg_temp.ck('B3 stranger cannot add staff to my site', true); end;
  reset role;

  r  := public.book_service2(v_site, 'Haircut', '[]', d, 600, 60, 1, 50, 'LYD', 'Sara', '0911111111', null, null, 's1', 'staff', null, null, null, null);
  r2 := public.book_service2(v_site, 'Haircut', '[]', d, 600, 60, 1, 50, 'LYD', 'Huda', '0922222222', null, null, 's2', 'staff', null, null, null, null);
  perform pg_temp.ck('B4 two people book the same hour with two staff (auto-assigned to different staff)', r->>'resource' is not null and r2->>'resource' is not null and r->>'resource' <> r2->>'resource');
  begin perform public.book_service2(v_site, 'Haircut', '[]', d, 630, 60, 1, 50, 'LYD', 'Third', '0933333333', null, null, 's3', 'staff', null, null, null, null); perform pg_temp.ck('B5 third overlapping booking refused (no staff free)', false);
  exception when others then perform pg_temp.ck('B5 third overlapping booking refused (no staff free)', sqlerrm = 'slot_taken'); end;
  begin perform public.book_service2(v_site, 'Haircut', '[]', d, 600, 60, 1, 50, 'LYD', 'Fourth', '0944444444', null, null, 's4', 'staff', a, null, null, null); perform pg_temp.ck('B6 asking for a busy staff member is refused', false);
  exception when others then perform pg_temp.ck('B6 asking for a busy staff member is refused', sqlerrm = 'slot_taken'); end;
  r := public.book_service2(v_site, 'Haircut', '[]', d, 660, 60, 1, 50, 'LYD', 'Fifth', '0955555555', null, null, 's5', 'staff', b, null, null, null);
  perform pg_temp.ck('B7 a free staff member can be chosen by name', r->>'resource' = 'Omar');
  update public.site_resources set days = '{2}' where id = b;
  r := public.book_service2(v_site, 'Cut', '[]', d, 900, 30, 1, 20, 'LYD', 'Sixth', '0966666666', null, null, 's6', 'staff', null, null, null, null);
  perform pg_temp.ck('B8 a staff member is not given a day they do not work', r->>'resource' = 'Ali');
  begin perform public.book_service2(v_site, 'Cut', '[]', d, 900, 30, 1, 20, 'LYD', 'Seventh', '0977777777', null, null, 's7', 'staff', b, null, null, null); perform pg_temp.ck('B9 choosing a staff member on their day off is refused', false);
  exception when others then perform pg_temp.ck('B9 choosing a staff member on their day off is refused', sqlerrm = 'slot_taken'); end;
  update public.site_resources set days = '{0,1,2,3,4,5,6}', services = array['Color'] where id = a;
  select array_to_string(services, ',') into t from public.site_resources where id = a;
  perform pg_temp.ck('B10 staff service keys are normalised to lower case', t = 'color');
  r := public.book_service2(v_site, 'Haircut', '[]', d2, 600, 30, 1, 20, 'LYD', 'Eighth', '0988888888', null, null, 's8', 'staff', null, null, null, null);
  perform pg_temp.ck('B11 a staff member who does not offer the service is skipped', r->>'resource' = 'Omar');
  update public.site_resources set max_per_day = 1, services = '{}' where id = b;
  begin perform public.book_service2(v_site, 'Haircut', '[]', d2, 900, 30, 1, 20, 'LYD', 'Ninth', '0999999999', null, null, 's9', 'staff', b, null, null, null); perform pg_temp.ck('B12 per-staff daily cap enforced', false);
  exception when others then perform pg_temp.ck('B12 per-staff daily cap enforced', sqlerrm = 'slot_taken'); end;
  r := public.book_service2(v_site, 'Table', '[]', d, 1200, 90, 1, null, null, 'G1', '0911000001', null, null, 't1', 'table', null, 2, null, null);
  perform pg_temp.ck('B13 party of 2 gets the smallest table that fits', r->>'resource' = 'T-small');
  r := public.book_service2(v_site, 'Table', '[]', d, 1200, 90, 1, null, null, 'G2', '0911000002', null, null, 't2', 'table', null, 2, null, null);
  perform pg_temp.ck('B14 next party of 2 takes the big table (small is busy)', r->>'resource' = 'T-big');
  begin perform public.book_service2(v_site, 'Table', '[]', d, 1200, 90, 1, null, null, 'G3', '0911000003', null, null, 't3', 'table', null, 2, null, null); perform pg_temp.ck('B15 no table left => refused', false);
  exception when others then perform pg_temp.ck('B15 no table left => refused', sqlerrm = 'slot_taken'); end;
  begin perform public.book_service2(v_site, 'Table', '[]', d, 1320, 90, 1, null, null, 'G4', '0911000004', null, null, 't4', 'table', null, 9, null, null); perform pg_temp.ck('B16 party larger than every table refused', false);
  exception when others then perform pg_temp.ck('B16 party larger than every table refused', sqlerrm = 'slot_taken'); end;
  begin perform public.book_service2(v_site, 'Table', '[]', d, 1320, 90, 1, null, null, 'G5', '0911000005', null, null, 't5', 'table', null, 0, null, null); perform pg_temp.ck('B17 party of 0 refused', false);
  exception when others then perform pg_temp.ck('B17 party of 0 refused', sqlerrm = 'bad_party'); end;
  begin perform public.book_service2(v_site, 'Haircut', '[]', d3, 600, 30, 1, 20, 'LYD', 'Bad', '0912121212', null, null, 'sx', 'staff', t1, null, null, null); perform pg_temp.ck('B18 a table id cannot be used as a staff member', false);
  exception when others then perform pg_temp.ck('B18 a table id cannot be used as a staff member', sqlerrm = 'slot_taken'); end;
  delete from public.site_resources where website_id = v_site;
  select count(*) into n from public.site_bookings where website_id = v_site and resource_id is not null;
  perform pg_temp.ck('B19 deleting a resource keeps its bookings (resource_id -> null)', n = 0);
  begin perform public.book_service2(v_site, 'Haircut', '[]', d3, 600, 30, 1, 20, 'LYD', 'Legacy', '0912121212', null, null, 'sy', 'staff', gen_random_uuid(), null, null, null); perform pg_temp.ck('B20 with no staff configured a staff id is refused', false);
  exception when others then perform pg_temp.ck('B20 with no staff configured a staff id is refused', sqlerrm = 'bad_resource'); end;
  r := public.book_service2(v_site, 'Haircut', '[]', d3, 600, 30, 1, 20, 'LYD', 'Legacy', '0912121212', null, null, 'sy', 'staff', null, null, null, null);
  begin perform public.book_service2(v_site, 'Haircut', '[]', d3, 600, 30, 1, 20, 'LYD', 'Legacy2', '0912121213', null, null, 'sz', 'staff', null, null, null, null); perform pg_temp.ck('B21 legacy site-wide capacity (cap 1) still works without staff', false);
  exception when others then perform pg_temp.ck('B21 legacy site-wide capacity (cap 1) still works without staff', sqlerrm = 'slot_taken'); end;

  -- ===== C. coupons =====
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.site_coupons(website_id, code, kind, value, min_total, used, per_phone, scope) values (v_site, 'save10', 'pct', 10, 50, 5, true, 'all');
  select * into c from public.site_coupons where website_id = v_site and code = 'SAVE10';
  perform pg_temp.ck('C1 code upper-cased and "used" forced to 0 on insert', c.code = 'SAVE10' and c.used = 0);
  begin update public.site_coupons set used = 99 where id = c.id; perform pg_temp.ck('C2 owner cannot edit the use counter', false);
  exception when others then perform pg_temp.ck('C2 owner cannot edit the use counter', sqlerrm like '%coupon_fields_locked%'); end;
  insert into public.site_coupons(website_id, code, kind, value, per_phone, max_uses) values (v_site, 'FLAT5', 'fixed', 5, false, 2);
  insert into public.site_coupons(website_id, code, kind, value, valid_to) values (v_site, 'OLD', 'pct', 20, current_date - 1);
  insert into public.site_coupons(website_id, code, kind, value, scope, per_phone) values (v_site, 'BOOKONLY', 'pct', 20, 'bookings', false);
  begin insert into public.site_coupons(website_id, code, kind, value) values (v_site, 'BIG', 'pct', 150); perform pg_temp.ck('C3 percentage over 100 refused', false);
  exception when check_violation then perform pg_temp.ck('C3 percentage over 100 refused', true); end;
  begin insert into public.site_coupons(website_id, code, kind, value) values (v_site, 'bad code!', 'fixed', 1); perform pg_temp.ck('C4 malformed code refused', false);
  exception when check_violation then perform pg_temp.ck('C4 malformed code refused', true); end;
  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  select count(*) into n from public.site_coupons where website_id = v_site; perform pg_temp.ck('C5 a stranger sees none of my coupons (RLS)', n = 0);
  begin insert into public.site_coupons(website_id, code, kind, value) values (v_site, 'STEAL', 'fixed', 1); perform pg_temp.ck('C6 a stranger cannot create coupons on my site', false);
  exception when insufficient_privilege then perform pg_temp.ck('C6 a stranger cannot create coupons on my site', true); end;
  reset role;
  begin
    set local role anon; select count(*) into n from public.site_coupons; perform pg_temp.ck('C7 anonymous visitors cannot read coupons', false);
  exception when insufficient_privilege then reset role; perform pg_temp.ck('C7 anonymous visitors cannot read coupons', true); end;
  r := public.coupon_preview(v_site, 'save10', 100, '0911111111', 'bookings', '1.1.1.1'); perform pg_temp.ck('C8 preview: 10% of 100 = 10', (r->>'discount')::numeric = 10);
  r := public.coupon_preview(v_site, 'SAVE10', 20, '0911111111', 'bookings', '1.1.1.1'); perform pg_temp.ck('C9 preview: below the minimum total', r->>'error' = 'coupon_min');
  r := public.coupon_preview(v_site, 'NOPE', 100, '0911111111', 'bookings', '1.1.1.1'); perform pg_temp.ck('C10 preview: unknown code', r->>'error' = 'coupon_invalid');
  r := public.coupon_preview(v_site, 'OLD', 100, '0911111111', 'bookings', '1.1.1.1'); perform pg_temp.ck('C11 preview: expired code', r->>'error' = 'coupon_expired');
  r := public.coupon_preview(v_site, 'BOOKONLY', 100, null, 'orders', '1.1.1.1'); perform pg_temp.ck('C12 preview: booking-only code refused for orders', r->>'error' = 'coupon_invalid');
  r := public.coupon_preview(v_site, 'SAVE10', 100, null, 'bookings', '1.1.1.1'); perform pg_temp.ck('C13 preview: per-phone code needs a phone', r->>'error' = 'coupon_needs_phone');
  r := public.book_service2(v_site, 'Haircut', '[]', d3 + 7, 600, 30, 50, 100, 'LYD', 'Cpn', '0911111111', null, null, 'c1', 'staff', null, null, 'save10', null);
  perform pg_temp.ck('C14 booking redeems the coupon: price 100 -> 90, discount 10', (r->>'price')::numeric = 90 and (r->>'discount')::numeric = 10);
  select id into v_b from public.site_bookings where website_id = v_site and customer_name = 'Cpn';
  select * into c from public.site_coupons where website_id = v_site and code = 'SAVE10';
  perform pg_temp.ck('C15 use counter went to 1 and a use row exists', c.used = 1 and (select count(*) from public.site_coupon_uses where coupon_id = c.id) = 1);
  begin perform public.book_service2(v_site, 'Haircut', '[]', d3 + 7, 700, 30, 50, 100, 'LYD', 'Cpn2', '+218 91 1111111', null, null, 'c2', 'staff', null, null, 'SAVE10', null); perform pg_temp.ck('C16 same phone (any format) cannot reuse a per-phone coupon', false);
  exception when others then perform pg_temp.ck('C16 same phone (any format) cannot reuse a per-phone coupon', sqlerrm = 'coupon_used'); end;
  select used into n from public.site_coupons where website_id = v_site and code = 'SAVE10'; perform pg_temp.ck('C17 a refused redemption consumed nothing (counter still 1)', n = 1);
  r := public.place_order2(v_site, '[{"n":"Pizza","q":2,"p":"20"}]', 40, 'LYD', 'Ord1', null, null, 'R1', 's', 'FLAT5', null);
  perform pg_temp.ck('C18 order: FLAT5 takes 5 off 40 -> 35', (r->>'total')::numeric = 35 and (r->>'discount')::numeric = 5);
  r := public.place_order2(v_site, '[{"n":"Pizza","q":2,"p":"20"}]', 40, 'LYD', 'Ord2', null, null, 'R2', 's', 'FLAT5', null);
  begin perform public.place_order2(v_site, '[{"n":"Pizza","q":2,"p":"20"}]', 40, 'LYD', 'Ord3', null, null, 'R3', 's', 'FLAT5', null); perform pg_temp.ck('C19 max_uses = 2 stops the third use', false);
  exception when others then perform pg_temp.ck('C19 max_uses = 2 stops the third use', sqlerrm = 'coupon_exhausted'); end;
  begin perform public.place_order2(v_site, '[{"n":"Pizza","q":3,"p":"20"}]', 60, 'LYD', 'Ord4', null, null, 'R4', 's', 'SAVE10', null); perform pg_temp.ck('C20 order with per-phone code and no phone refused', false);
  exception when others then perform pg_temp.ck('C20 order with per-phone code and no phone refused', sqlerrm = 'coupon_needs_phone'); end;
  select total, subtotal, discount, coupon into c from public.site_orders where website_id = v_site and customer_name = 'Ord1';
  perform pg_temp.ck('C21 order row keeps subtotal, discount and code', c.total = 35 and c.subtotal = 40 and c.discount = 5 and c.coupon = 'FLAT5');
  begin perform public.place_order2(v_site, '[{"n":"Pizza","q":1,"p":"20"}]', 20, 'LYD', 'Ord5', null, null, 'R5', 's', null, gen_random_uuid()); perform pg_temp.ck('C22 unknown customer id refused', false);
  exception when others then perform pg_temp.ck('C22 unknown customer id refused', sqlerrm = 'bad_customer'); end;
  update public.site_coupons set active = false where website_id = v_site and code = 'BOOKONLY';
  r := public.coupon_preview(v_site, 'BOOKONLY', 100, null, 'bookings', '1.1.1.1'); perform pg_temp.ck('C23 a switched-off code stops working', r->>'error' = 'coupon_invalid');

  -- ===== D. customer accounts =====
  r := public.cust_signup(v_site, 'Mona', '0912345678', 'secret123', '9.9.9.9');
  perform pg_temp.ck('D1 signup returns a 48-char token and the customer', r->>'ok' = 'true' and length(r->>'token') = 48 and r#>>'{customer,name}' = 'Mona');
  v_tok := r->>'token';
  select id into v_cust from public.site_customers where website_id = v_site;
  select pw_hash into t from public.site_customers where id = v_cust;
  perform pg_temp.ck('D2 password stored as bcrypt, not plain text', t like '$2%' and t not like '%secret123%');
  select token_hash into t from public.site_customer_sessions where customer_id = v_cust;
  perform pg_temp.ck('D3 only a SHA-256 of the session token is stored', length(t) = 64 and t <> v_tok);
  r := public.cust_signup(v_site, 'Other', '+218912345678', 'secret123', '9.9.9.9'); perform pg_temp.ck('D4 same phone in another format is refused', r->>'error' = 'phone_taken');
  r := public.cust_signup(v_site, 'Xy', '0912345679', 'short', '9.9.9.9'); perform pg_temp.ck('D5 short password refused', r->>'error' = 'bad_password');
  r := public.cust_signup(v_site, 'Xy', '123', 'longenough1', '9.9.9.9'); perform pg_temp.ck('D6 bad phone refused', r->>'error' = 'bad_phone');
  perform pg_temp.ck('D7 token resolves to the customer', public.cust_from_token(v_site, v_tok) = v_cust);
  perform pg_temp.ck('D8 token does not work on another site', public.cust_from_token(gen_random_uuid(), v_tok) is null);
  perform pg_temp.ck('D9 garbage / empty tokens resolve to nothing', public.cust_from_token(v_site, 'abc') is null and public.cust_from_token(v_site, '') is null and public.cust_from_token(v_site, null) is null);
  r := public.cust_login(v_site, '0912345678', 'wrongpass1', '8.8.8.8'); perform pg_temp.ck('D10 wrong password => bad_credentials', r->>'error' = 'bad_credentials');
  r2 := public.cust_login(v_site, '0999999990', 'wrongpass1', '8.8.8.8'); perform pg_temp.ck('D11 unknown phone gives the SAME answer (no account enumeration at login)', r2->>'error' = 'bad_credentials');
  for n in 1..3 loop perform public.cust_login(v_site, '0912345678', 'wrongpass' || n, '8.8.8.8'); end loop;
  r := public.cust_login(v_site, '0912345678', 'wrongpass9', '8.8.8.8'); perform pg_temp.ck('D12 5th failure still says bad_credentials', r->>'error' = 'bad_credentials');
  r := public.cust_login(v_site, '0912345678', 'secret123', '8.8.8.8'); perform pg_temp.ck('D13 after 5 failures the account is locked even for the right password', r->>'error' = 'locked');
  update public.site_customers set locked_until = now() - interval '1 minute' where id = v_cust;
  r := public.cust_login(v_site, '+218 91 2345678', 'secret123', '8.8.8.8'); perform pg_temp.ck('D14 lock expires; login works with the phone in another format', r->>'ok' = 'true');
  v_tok2 := r->>'token';
  select failed into n from public.site_customers where id = v_cust; perform pg_temp.ck('D15 failure counter reset after success', n = 0);
  select count(*) into n from public.security_events where kind = 'auth.failed' and source = 'site-account' and website_id = v_site;
  perform pg_temp.ck('D16 failed site logins are recorded in the security console', n >= 1);
  begin
    set local role authenticated; perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
    select pw_hash into t from public.site_customers limit 1; perform pg_temp.ck('D17 even the site owner cannot read password hashes', false);
  exception when insufficient_privilege then reset role; perform pg_temp.ck('D17 even the site owner cannot read password hashes', true); end;
  set local role authenticated; perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  select count(*) into n from public.site_customers where website_id = v_site; perform pg_temp.ck('D18 the owner sees their own customers (name/phone)', n = 1);
  begin select count(*) into n from public.site_customer_sessions; perform pg_temp.ck('D19 session table is not readable by the owner', false);
  exception when insufficient_privilege then reset role; perform pg_temp.ck('D19 session table is not readable by the owner', true); end;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.site_customers where website_id = v_site; perform pg_temp.ck('D20 a stranger sees no customers (RLS)', n = 0);
  reset role;
  for n in 1..11 loop r := public.cust_signup(v_site, 'Flood', '1', 'longenough1', '7.7.7.7'); end loop;
  perform pg_temp.ck('D21 sign-ups per address are rate limited', r->>'error' = 'rate_limited');
  update public.site_features set accounts = false where website_id = v_site;
  r := public.cust_login(v_site, '0912345678', 'secret123', '6.6.6.6'); perform pg_temp.ck('D22 login is refused when the owner switched accounts off', r->>'error' = 'accounts_off');
  update public.site_features set accounts = true where website_id = v_site;
  r := public.book_service2(v_site, 'Haircut', '[]', d3 + 14, 600, 30, 50, 30, 'LYD', 'Mona', '0912345678', null, null, 'm1', 'staff', null, null, null, v_cust);
  r2 := public.cust_overview(v_site, v_tok);
  perform pg_temp.ck('D23 account overview lists the booking made while signed in', jsonb_array_length(r2->'bookings') = 1 and r2#>>'{customer,name}' = 'Mona');
  perform pg_temp.ck('D24 overview for a bad token is null', public.cust_overview(v_site, 'nope') is null);
  r := public.cust_signup(v_site, 'Second', '0955550000', 'another-pass1', '5.5.5.5'); v_cust2 := (select id from public.site_customers where phone_key = '55550000' and website_id = v_site);
  r2 := public.cust_overview(v_site, r->>'token'); perform pg_temp.ck('D25 another customer sees none of Mona''s records', jsonb_array_length(r2->'bookings') = 0);
  perform pg_temp.ck('D26 delete account needs the password', public.cust_delete(v_site, v_tok, 'wrong-password') = false and public.cust_from_token(v_site, v_tok) is not null);
  perform pg_temp.ck('D27a delete account works with the password', public.cust_delete(v_site, v_tok, 'secret123') = true);
  perform pg_temp.ck('D27b ...and ends all its sessions', public.cust_from_token(v_site, v_tok2) is null and public.cust_from_token(v_site, v_tok) is null);
  select count(*) into n from public.site_bookings where website_id = v_site and customer_name = 'Mona' and customer_id is null; perform pg_temp.ck('D28 their booking stays for the owner (customer link cleared)', n = 1);
  perform pg_temp.ck('D29a logout answers true', public.cust_logout(v_site, r->>'token') = true);
  perform pg_temp.ck('D29b ...and that session no longer works', public.cust_from_token(v_site, r->>'token') is null);

  -- ===== E. quote -> order =====
  r := public.request_quote2(v_site, null, 'need a big job done please', 'Karim', '0913131313', null, 'sq', null);
  select id into v_q from public.site_quotes where website_id = v_site and quote_no = (r->>'quote_no')::int;
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin perform public.quote_to_order(v_q); perform pg_temp.ck('E1 cannot convert a quote nobody accepted', false);
  exception when others then perform pg_temp.ck('E1 cannot convert a quote nobody accepted', sqlerrm = 'convert_needs_acceptance'); end;
  update public.site_quotes set price = 200, reply = 'ok', status = 'quoted' where id = v_q;
  begin update public.site_quotes set status = 'accepted' where id = v_q; perform pg_temp.ck('E2 the owner cannot accept for the customer', false);
  exception when others then perform pg_temp.ck('E2 the owner cannot accept for the customer', sqlerrm like '%only_customer_accepts%'); end;
  reset role;
  perform pg_temp.ck('E3 the customer accepts (phone matched by last digits)', public.respond_quote(v_site, (select quote_no from public.site_quotes where id = v_q), '+218 91 3131313', true) = 'accepted');
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin update public.site_quotes set status = 'converted' where id = v_q; perform pg_temp.ck('E4 status "converted" cannot be set by hand any more', false);
  exception when others then perform pg_temp.ck('E4 status "converted" cannot be set by hand any more', sqlerrm like '%convert_with_quote_to_order%'); end;
  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  begin perform public.quote_to_order(v_q); perform pg_temp.ck('E5 a stranger cannot convert my quote', false);
  exception when others then perform pg_temp.ck('E5 a stranger cannot convert my quote', sqlerrm = 'forbidden'); end;
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  r := public.quote_to_order(v_q);
  reset role;
  select * into c from public.site_orders where id = (r->>'order_id')::uuid;
  perform pg_temp.ck('E6 owner converts: a real order with the quoted price, source "quote", status new', c.total = 200 and c.source = 'quote' and c.status = 'new' and c.customer_phone = '0913131313');
  select status, converted_order_id into c from public.site_quotes where id = v_q;
  perform pg_temp.ck('E7 quote becomes "converted" and points to the order', c.status = 'converted' and c.converted_order_id = (r->>'order_id')::uuid);
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  set local role authenticated;
  r2 := public.quote_to_order(v_q); perform pg_temp.ck('E8 converting twice returns the same order (no duplicate)', r2->>'existing' = 'true' and r2->>'order_id' = r->>'order_id');
  reset role;
  select count(*) into n from public.site_orders where note like '#Q' || (select quote_no from public.site_quotes where id = v_q) || ' %' and website_id = v_site; perform pg_temp.ck('E9 exactly one order exists for the quote', n = 1);
  v_o := (r->>'order_id')::uuid;

  -- ===== F. invoices and payments (tax 10 %) =====
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  set local role authenticated;
  r := public.invoice_create(v_site, 'booking', v_b, d3 + 30, 'thanks');
  perform pg_temp.ck('F1 booking invoice: 100 - 10 discount + 10 % tax = 99', (r->>'total')::numeric = 99 and (r->>'invoice_no')::int >= 1);
  v_inv := (r->>'id')::uuid; v_no := (r->>'invoice_no')::int;
  r2 := public.invoice_create(v_site, 'booking', v_b, null, null); perform pg_temp.ck('F2 creating twice returns the existing invoice', r2->>'existing' = 'true' and r2->>'id' = v_inv::text);
  begin perform public.invoice_pay(v_inv, 100, 'cash', null, null); perform pg_temp.ck('F3 paying more than the total refused', false);
  exception when others then perform pg_temp.ck('F3 paying more than the total refused', sqlerrm = 'overpay'); end;
  r := public.invoice_pay(v_inv, 50, 'cash', 'R-1', null); perform pg_temp.ck('F4 partial payment => status partial', r->>'status' = 'partial' and (r->>'paid')::numeric = 50);
  begin perform public.invoice_pay(v_inv, 49.01, 'cash', null, null); perform pg_temp.ck('F5 paying more than the remaining 49 refused', false);
  exception when others then perform pg_temp.ck('F5 paying more than the remaining 49 refused', sqlerrm = 'overpay'); end;
  begin perform public.invoice_pay(v_inv, 0, 'cash', null, null); perform pg_temp.ck('F6 zero payment refused', false);
  exception when others then perform pg_temp.ck('F6 zero payment refused', sqlerrm = 'bad_amount'); end;
  begin perform public.invoice_pay(v_inv, 5, 'bitcoin', null, null); perform pg_temp.ck('F7 unknown payment method refused', false);
  exception when others then perform pg_temp.ck('F7 unknown payment method refused', sqlerrm = 'bad_method'); end;
  begin perform public.invoice_void(v_inv, 'oops'); perform pg_temp.ck('F8 an invoice with payments cannot be voided', false);
  exception when others then perform pg_temp.ck('F8 an invoice with payments cannot be voided', sqlerrm = 'has_payments'); end;
  r := public.invoice_pay(v_inv, 49, 'bank', 'TR-77', 'rest'); perform pg_temp.ck('F9 the rest => status paid', r->>'status' = 'paid');
  begin perform public.invoice_pay(v_inv, 1, 'cash', null, null); perform pg_temp.ck('F10 a paid invoice takes no more money', false);
  exception when others then perform pg_temp.ck('F10 a paid invoice takes no more money', sqlerrm = 'overpay'); end;
  r := public.invoice_create(v_site, 'order', v_o, null, null); perform pg_temp.ck('F11 order invoice: 200 + 10 % = 220', (r->>'total')::numeric = 220);
  v_q2 := (r->>'id')::uuid;
  r := public.invoice_create(v_site, 'quote', v_q, null, null); perform pg_temp.ck('F12 quote invoice (accepted/converted quote) = 220', (r->>'total')::numeric = 220);
  r := public.invoice_create_manual(v_site, 'Walk-in', '0915151515', '[{"n":"Repair","q":2,"p":"15.5"}]', 1, null, 'manual', 'LYD'); perform pg_temp.ck('F13 manual invoice: 31 - 1 = 30, + 10 % = 33', (r->>'total')::numeric = 33);
  begin perform public.invoice_create_manual(v_site, 'X', null, '[{"n":"","q":1,"p":"1"}]', 0, null, null, null); perform pg_temp.ck('F14 empty line name refused', false);
  exception when others then perform pg_temp.ck('F14 empty line name refused', sqlerrm = 'bad_lines'); end;
  begin perform public.invoice_create_manual(v_site, 'X', null, '[{"n":"a","q":0,"p":"1"}]', 0, null, null, null); perform pg_temp.ck('F15 quantity 0 refused', false);
  exception when others then perform pg_temp.ck('F15 quantity 0 refused', sqlerrm = 'bad_lines'); end;
  begin perform public.invoice_create_manual(v_site, 'X', null, '[{"n":"a","q":1,"p":"abc"}]', 0, null, null, null); perform pg_temp.ck('F16 non-numeric price refused (clean error, not a crash)', false);
  exception when others then perform pg_temp.ck('F16 non-numeric price refused (clean error, not a crash)', sqlerrm = 'bad_lines'); end;
  begin perform public.invoice_create_manual(v_site, 'X', null, '[{"n":"a","q":1,"p":"-5"}]', 0, null, null, null); perform pg_temp.ck('F17 negative price refused', false);
  exception when others then perform pg_temp.ck('F17 negative price refused', sqlerrm = 'bad_lines'); end;
  begin perform public.invoice_create(v_site, 'dream', gen_random_uuid(), null, null); perform pg_temp.ck('F18 unknown source refused', false);
  exception when others then perform pg_temp.ck('F18 unknown source refused', sqlerrm = 'bad_source'); end;
  r := public.invoice_void(v_q2, 'duplicate'); perform pg_temp.ck('F19 an unpaid invoice can be voided', r->>'ok' = 'true');
  r := public.invoice_create(v_site, 'order', v_o, null, null); perform pg_temp.ck('F20 after voiding, a fresh invoice can be made for the same order', (r->>'id')::uuid <> v_q2 and (r->>'total')::numeric = 220);
  begin insert into public.site_invoices(website_id, invoice_no, source, customer_name, total) values (v_site, 9999, 'manual', 'x', 1); perform pg_temp.ck('F21 owners cannot insert invoices directly', false);
  exception when insufficient_privilege then perform pg_temp.ck('F21 owners cannot insert invoices directly', true); end;
  begin update public.site_invoices set paid = 0 where id = v_inv; perform pg_temp.ck('F22 owners cannot edit invoices directly', false);
  exception when insufficient_privilege then perform pg_temp.ck('F22 owners cannot edit invoices directly', true); end;
  begin delete from public.site_invoice_payments where invoice_id = v_inv; perform pg_temp.ck('F23 owners cannot delete payments (ledger is append-only)', false);
  exception when insufficient_privilege then perform pg_temp.ck('F23 owners cannot delete payments (ledger is append-only)', true); end;
  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  begin perform public.invoice_pay(v_inv, 1, 'cash', null, null); perform pg_temp.ck('F24 a stranger cannot record payments', false);
  exception when others then perform pg_temp.ck('F24 a stranger cannot record payments', sqlerrm = 'forbidden'); end;
  begin perform public.invoice_create(v_site, 'booking', v_b, null, null); perform pg_temp.ck('F25 a stranger cannot create invoices', false);
  exception when others then perform pg_temp.ck('F25 a stranger cannot create invoices', sqlerrm = 'forbidden'); end;
  select count(*) into n from public.site_invoices where website_id = v_site; perform pg_temp.ck('F26 a stranger sees no invoices (RLS)', n = 0);
  reset role;
  perform pg_temp.ck('F27 ledger adds up to the invoice (50 + 49 = paid 99)', (select paid from public.site_invoices where id = v_inv) = 99 and (select sum(amount) from public.site_invoice_payments where invoice_id = v_inv) = 99);
  begin update public.site_invoices set paid = total + 1 where id = v_inv; perform pg_temp.ck('F28 database refuses paid > total', false);
  exception when check_violation then perform pg_temp.ck('F28 database refuses paid > total', true); end;
  r := public.invoice_lookup(v_site, v_no, '0911111111'); perform pg_temp.ck('F29 customer looks up the invoice by number + phone; paid invoice hides the pay link', (r->>'total')::numeric = 99 and r->>'pay_link' is null and jsonb_array_length(r->'payments') = 2);
  perform pg_temp.ck('F30 wrong phone finds nothing', public.invoice_lookup(v_site, v_no, '0900000000') is null and public.invoice_lookup(v_site, v_no, '') is null);
  select invoice_no into n from public.site_invoices where website_id = v_site and source = 'manual'; r := public.invoice_lookup(v_site, n, '0915151515');
  perform pg_temp.ck('F31 an unpaid invoice shows the owner''s payment link and note', r->>'pay_link' like 'https://pay.example.com/%' and r->>'pay_note' = 'Bank 123');
  r := public.lookup_request(v_site, 'booking', (select booking_no from public.site_bookings where id = v_b), '0911111111');
  perform pg_temp.ck('F32 tracking a booking now also shows its invoice', r#>>'{invoice,status}' = 'paid' and (r->>'discount')::numeric = 10);
  select count(distinct invoice_no) = count(*) into t from public.site_invoices where website_id = v_site; perform pg_temp.ck('F33 invoice numbers are unique per site', t::boolean);

  -- ===== G. quote attachments =====
  r := public.request_quote2(v_site, null, 'please look at the photos', 'Layla', '0914141414', null, 'sg', null);
  select id into v_q2 from public.site_quotes where website_id = v_site and quote_no = (r->>'quote_no')::int;
  r := public.quote_file_slot(v_site, (select quote_no from public.site_quotes where id = v_q2), '0914141414', 'photo 1.jpg', 'image/jpeg', 1000);
  perform pg_temp.ck('G1 slot granted: path = site/quote/random.jpg', r->>'ok' = 'true' and (r->>'path') like v_site::text || '/' || v_q2::text || '/%.jpg');
  p1 := r->>'path';
  r := public.quote_file_slot(v_site, (select quote_no from public.site_quotes where id = v_q2), '0914141414', 'x.html', 'text/html', 1000); perform pg_temp.ck('G2 HTML refused', r->>'error' = 'bad_type');
  r := public.quote_file_slot(v_site, (select quote_no from public.site_quotes where id = v_q2), '0914141414', 'x.svg', 'image/svg+xml', 1000); perform pg_temp.ck('G3 SVG refused (can carry scripts)', r->>'error' = 'bad_type');
  r := public.quote_file_slot(v_site, (select quote_no from public.site_quotes where id = v_q2), '0914141414', 'big.pdf', 'application/pdf', 6000000); perform pg_temp.ck('G4 over 5 MB refused', r->>'error' = 'too_big');
  r := public.quote_file_slot(v_site, (select quote_no from public.site_quotes where id = v_q2), '0914141414', 'z.png', 'image/png', 0); perform pg_temp.ck('G5 empty file refused', r->>'error' = 'too_big');
  r := public.quote_file_slot(v_site, (select quote_no from public.site_quotes where id = v_q2), '0900000000', 'a.png', 'image/png', 100); perform pg_temp.ck('G6 wrong phone => not_found (cannot attach to someone else''s quote)', r->>'error' = 'not_found');
  r := public.quote_file_slot(v_site, 99999, '0914141414', 'a.png', 'image/png', 100); perform pg_temp.ck('G7 unknown quote => not_found', r->>'error' = 'not_found');
  r := public.quote_file_slot(v_site, (select quote_no from public.site_quotes where id = v_q2), '0914141414', 'b.png', 'image/png', 100); p2 := r->>'path';
  r := public.quote_file_slot(v_site, (select quote_no from public.site_quotes where id = v_q2), '0914141414', 'c.pdf', 'application/pdf', 100); p3 := r->>'path';
  r := public.quote_file_slot(v_site, (select quote_no from public.site_quotes where id = v_q2), '0914141414', 'd.png', 'image/png', 100); perform pg_temp.ck('G8 a 4th file is refused (3 max)', r->>'error' = 'too_many');
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.site_quote_files where website_id = v_site; perform pg_temp.ck('G9 owner does not see files that were never confirmed', n = 0);
  reset role;
  perform pg_temp.ck('G10 confirming a slot works once', public.quote_file_confirm(p1, 1234) = true and public.quote_file_confirm(p1, 1234) = false);
  perform pg_temp.ck('G11 discarding an unknown or confirmed path does nothing harmful', public.quote_file_discard(p1) = true and (select count(*) from public.site_quote_files where path = p1) = 1);
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.site_quote_files where website_id = v_site; perform pg_temp.ck('G12 owner sees the confirmed file', n = 1);
  perform set_config('request.jwt.claims', json_build_object('sub', other, 'role', 'authenticated')::text, true);
  select count(*) into n from public.site_quote_files where website_id = v_site; perform pg_temp.ck('G13 a stranger sees no files (RLS)', n = 0);
  reset role;
  update public.site_features set quote_files = false where website_id = v_site;
  r := public.quote_file_slot(v_site, (select quote_no from public.site_quotes where id = v_q2), '0914141414', 'e.png', 'image/png', 100); perform pg_temp.ck('G14 uploads stop when the owner switches them off', r->>'error' = 'files_off');
  update public.site_features set quote_files = true where website_id = v_site;
  perform public.quote_file_discard(p2);
  update public.site_quote_files set created_at = now() - interval '3 hours' where path = p3;
  perform public.suite_cleanup();
  perform pg_temp.ck('G15 an abandoned (unconfirmed) upload slot older than 2 h is cleaned up', (select count(*) from public.site_quote_files where path = p3) = 0);
  select count(*) into n from storage.buckets where id = 'quote-files' and public = false and file_size_limit = 5242880 and allowed_mime_types @> array['image/png'] and not allowed_mime_types && array['text/html', 'image/svg+xml'];
  perform pg_temp.ck('G16 bucket is private, 5 MB, images/PDF only', n = 1);
  select count(*) into n from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'quote files%';
  perform pg_temp.ck('G17 storage policies: owner read + owner delete, no public insert', n = 2 and not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'quote files%' and cmd = 'INSERT'));

  -- ===== H. no direct access for visitors / strangers; function privilege matrix =====
  declare tbl text; ok boolean;
  begin
    foreach tbl in array array['site_features','site_customers','site_customer_sessions','site_resources','site_coupons','site_coupon_uses','site_invoices','site_invoice_payments','site_quote_files'] loop
      ok := false;
      begin set local role anon; execute 'select count(*) from public.' || tbl; exception when insufficient_privilege then ok := true; end;
      reset role;
      perform pg_temp.ck('H1 anon has no access to ' || tbl, ok);
    end loop;
  end;
  perform pg_temp.ck('H2 service-only functions: not callable by anon/authenticated, callable by service_role',
    (select bool_and(not has_function_privilege('anon', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute') and has_function_privilege('service_role', p.oid, 'execute'))
       from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('pick_resource','coupon_calc','coupon_preview','book_service2','request_quote2','place_order2','cust_signup','cust_login','cust_from_token','cust_logout','cust_delete','cust_overview','quote_file_slot','quote_file_confirm','quote_file_discard','lookup_request','invoice_lookup','suite_cleanup','phone_key')));
  perform pg_temp.ck('H3 owner functions: anonymous cannot execute, signed-in can',
    (select bool_and(not has_function_privilege('anon', p.oid, 'execute') and has_function_privilege('authenticated', p.oid, 'execute'))
       from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('set_site_features','quote_to_order','invoice_create','invoice_create_manual','invoice_pay','invoice_void')));
  perform pg_temp.ck('H4 internal invoice_insert is not callable by anyone but its owner-role callers', (select not has_function_privilege('authenticated', 'public.invoice_insert(uuid,text,uuid,uuid,text,text,jsonb,numeric,numeric,text,date,text)'::regprocedure, 'execute') and not has_function_privilege('anon', 'public.invoice_insert(uuid,text,uuid,uuid,text,text,jsonb,numeric,numeric,text,date,text)'::regprocedure, 'execute')));
  perform pg_temp.ck('H5 every new SECURITY DEFINER function pins search_path',
    (select bool_and(coalesce(p.proconfig::text, '') like '%search_path%') from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef
       and p.proname in ('pick_resource','coupon_calc','coupon_preview','book_service2','request_quote2','place_order2','cust_signup','cust_login','cust_from_token','cust_logout','cust_delete','cust_overview','quote_file_slot','quote_file_confirm','quote_file_discard','lookup_request','invoice_lookup','suite_cleanup','set_site_features','quote_to_order','invoice_create','invoice_create_manual','invoice_pay','invoice_void','invoice_insert')));
  -- the old v1 functions still work for sites whose edge function has not been redeployed
  r := public.book_service(v_site, 'Old', '[]', d3 + 21, 600, 30, 50, 10, 'LYD', 'V1', '0916161616', null, null, 'v1');
  perform pg_temp.ck('H6 the previous book_service() still works', r->>'booking_no' is not null);
  perform pg_temp.ck('H7 cleanup job is scheduled', exists (select 1 from cron.job where jobname = 'ibtikar-suite-cleanup'));

  select string_agg((case when ok then 'PASS ' else 'FAIL ' end) || res.n, E'\n' order by i), count(*) filter (where not ok) into out, fails from res;
  raise exception E'RESULT fails=% of %\n%', fails, (select count(*) from res), out;
end $test$;
