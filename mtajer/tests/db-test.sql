\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = notice;
-- people
insert into auth.users(id,email) values ('00000000-0000-0000-0000-00000000000a','owner@x.ly'),('00000000-0000-0000-0000-00000000000b','staff@x.ly'),
  ('00000000-0000-0000-0000-0000000000a1','m1@x.ly'),('00000000-0000-0000-0000-0000000000b2','m2@x.ly');
insert into public.mt_staff(user_id,role) values ('00000000-0000-0000-0000-00000000000a','owner'),('00000000-0000-0000-0000-00000000000b','staff');

update public.mt_settings set value='false' where key='orders_require_login';   -- sections 1-12 test the guest path; section 13 the login-required path
-- 1. visitors have no direct table access, no admin functions
select set_config('request.jwt.claims','{}',false); set role anon;
do $$ begin
  begin perform 1 from public.mt_stores limit 1; raise exception 'FAIL anon read stores'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.mt_orders limit 1; raise exception 'FAIL anon read orders'; exception when insufficient_privilege then null; end;
  begin perform public.mt_security_scan(); raise exception 'FAIL anon scan'; exception when insufficient_privilege then null; end;
  begin perform public.mt_record_payment(gen_random_uuid(),1,1,'cash',''); raise exception 'FAIL anon pay'; exception when insufficient_privilege then null; end;
  perform public.t_ok((public.mt_home()->'config'->>'free_left')::int = 20, '1. anon: no table access, admin RPCs closed, public config works');
end $$;
reset role;

-- 2. merchant A creates a store (free slot), nothing visible until the first product
select public.t_login('00000000-0000-0000-0000-0000000000a1'); set role authenticated;
do $$ declare r jsonb; sid uuid; sec uuid; p1 uuid; page jsonb; begin
  r := public.mt_create_store('حلويات الأمل','amal-sweets','0912345678','طرابلس',(select array_agg(id) from public.mt_categories where slug in ('sweets','gifts')));
  perform public.t_ok((r->>'ok')::bool and (r->>'trial')::bool, '2a. store created with a free slot');
  sid := (r->>'id')::uuid;
  perform public.t_ok((select phone from public.mt_stores where id=sid)='218912345678', '2b. phone normalised to 218…');
  perform public.t_ok((select status from public.mt_stores where id=sid)='pending', '2c. pending until the first product');
  perform public.t_ok((public.mt_store_page('amal-sweets')->>'preview')::bool, '2d. owner can preview his hidden store');
  insert into public.mt_sections(store_id,name,sort) values (sid,'كيك',1) returning id into sec;
  insert into public.mt_products(store_id,section_id,name,description,price,stock) values (sid,sec,'كيكة شوكولاتة','غنية',45.5,3) returning id into p1;
  perform public.t_ok((select status from public.mt_stores where id=sid)='trial' and (select trial_ends_at from public.mt_stores where id=sid) > now()+interval '29 days', '2e. first product starts the 30-day trial');
  insert into public.mt_products(store_id,section_id,name,price) values (sid,sec,'تشيز كيك',60);
  insert into public.mt_products(store_id,name,price,active) values (sid,'مخفي',10,false);
  perform set_config('t.sid', sid::text, false); perform set_config('t.p1', p1::text, false); perform set_config('t.sec', sec::text, false);
end $$;
-- A cannot touch commercial fields
do $$ begin
  begin update public.mt_stores set status='active', paid_until=now()+interval '1 year' where slug='amal-sweets'; raise exception 'FAIL merchant set own status'; exception when insufficient_privilege then null; end;
  begin update public.mt_stores set slug='hacked' where slug='amal-sweets'; raise exception 'FAIL merchant change slug'; exception when insufficient_privilege then null; end;
  update public.mt_stores set name='حلويات الأمل 2', color='#ff0066', accepts_orders=true where slug='amal-sweets';
  perform public.t_ok((select color from public.mt_stores where slug='amal-sweets')='#ff0066', '3. merchant edits storefront but not status/slug/dates');
  begin update public.mt_stores set logo_url='http://insecure' where slug='amal-sweets'; raise exception 'FAIL http image'; exception when check_violation then null; end;
end $$;
reset role;

-- 4. B is isolated from A
select public.t_login('00000000-0000-0000-0000-0000000000b2'); set role authenticated;
do $$ declare r jsonb; sidb uuid; n int; begin
  perform public.t_ok((select count(*) from public.mt_stores)=0 and (select count(*) from public.mt_products)=0, '4a. B sees none of A''s store data');
  update public.mt_products set price=1 where store_id=current_setting('t.sid')::uuid;
  get diagnostics n = row_count;
  perform public.t_ok(n = 0, '4b. B''s update of A''s products touches 0 rows');
  r := public.mt_create_store('متجر ب','b-store','0922222222','بنغازي','{}'); sidb := (r->>'id')::uuid;
  begin insert into public.mt_products(store_id,section_id,name,price) values (sidb,current_setting('t.sec')::uuid,'x',1); raise exception 'FAIL cross-store section'; exception when insufficient_privilege then null; end;
  begin insert into public.mt_products(store_id,name,price) values (current_setting('t.sid')::uuid,'x',1); raise exception 'FAIL insert into A'; exception when insufficient_privilege then null; end;
  perform public.t_ok(true, '4c. B cannot insert into A''s store nor use A''s section');
end $$;
reset role;
select public.t_ok((select price from public.mt_products where id=current_setting('t.p1')::uuid)=45.5, '4d. A''s price untouched by B');

-- 5. ordering as a visitor
select set_config('request.jwt.claims','{}',false); set role anon;
do $$ declare r jsonb; page jsonb; p1 text := current_setting('t.p1'); p2 uuid; begin
  page := public.mt_store_page('amal-sweets');
  perform public.t_ok(jsonb_array_length(page->'products')=2 and (page->>'preview') = 'false', '5a. page lists only active products');
  p2 := (select (e->>'id')::uuid from jsonb_array_elements(page->'products') e where e->>'name'='تشيز كيك');
  r := public.mt_place_order('amal-sweets', jsonb_build_array(jsonb_build_object('id',p1,'q',2,'price',0.01), jsonb_build_object('id',p2,'q',1)), 'سالم','0911111111','طرابلس','',  'sess1');
  perform public.t_ok((r->>'ok')::bool and (r->>'total')::numeric = 151, '5b. total priced from the DB (client price ignored): '||(r->>'total'));
  perform public.t_ok((r->>'order_no')::int = 1, '5c. order number 1');
  r := public.mt_place_order('amal-sweets', jsonb_build_array(jsonb_build_object('id',p1,'q',2)), 'سالم','0911111111','', '', 'sess1');
  perform public.t_ok(r->>'error'='unavailable', '5d. stock 1 left, asked 2 -> refused');
  r := public.mt_place_order('amal-sweets', jsonb_build_array(jsonb_build_object('id',p1,'q',1)), 'سالم','0911111111','', '', 'sess1');
  perform public.t_ok((r->>'ok')::bool, '5e. last unit sold');
  r := public.mt_place_order('amal-sweets', jsonb_build_array(jsonb_build_object('id',p1,'q',1)), 'سالم','0911111111','', '', 'sess1');
  perform public.t_ok(r->>'error'='unavailable', '5f. now sold out');
  perform public.t_ok((select (e->>'available')::bool from jsonb_array_elements(public.mt_store_page('amal-sweets')->'products') e where e->>'name'='كيكة شوكولاتة') = false, '5g. page shows it as unavailable');
  r := public.mt_place_order('amal-sweets', jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'q',1)), 'سالم','0911111111','', '', 's');
  perform public.t_ok(r->>'error'='bad_items', '5h. foreign product id refused');
  r := public.mt_place_order('amal-sweets', jsonb_build_array(jsonb_build_object('id',p2,'q',1)), 'سالم','12','', '', 's');
  perform public.t_ok(r->>'error'='bad_phone', '5i. bad phone refused');
  r := public.mt_place_order('amal-sweets', '[]', 'سالم','0911111111','', '', 's');
  perform public.t_ok(r->>'error'='no_items', '5j. empty cart refused');
  r := public.mt_place_order('nope', jsonb_build_array(jsonb_build_object('id',p2,'q',1)), 'سالم','0911111111','', '', 's');
  perform public.t_ok(r->>'error'='store_unavailable', '5k. unknown store refused');
  r := public.mt_place_order('amal-sweets', jsonb_build_array(jsonb_build_object('id',p2,'q',100)), 'سالم','0911111111','', '', 's');
  perform public.t_ok(r->>'error'='bad_items', '5l. absurd quantity refused');
end $$;
reset role;
-- the owner can read the orders but not rewrite them
select public.t_login('00000000-0000-0000-0000-0000000000a1'); set role authenticated;
do $$ begin
  perform public.t_ok((select count(*) from public.mt_orders)=2, '6a. owner sees his 2 orders');
  update public.mt_orders set status='confirmed' where order_no=1;
  begin update public.mt_orders set total=1 where order_no=1; raise exception 'FAIL owner edited total'; exception when insufficient_privilege then null; end;
  perform public.t_ok((select status from public.mt_orders where order_no=1)='confirmed', '6b. owner moves status only');
end $$;
reset role;

-- 7. throttling: 5 orders / phone / hour
select set_config('request.jwt.claims','{}',false); set role anon;
do $$ declare r jsonb; p2 uuid; i int; blocked int := 0; begin
  p2 := (select (e->>'id')::uuid from jsonb_array_elements(public.mt_store_page('amal-sweets')->'products') e where e->>'name'='تشيز كيك');
  for i in 1..8 loop
    r := public.mt_place_order('amal-sweets', jsonb_build_array(jsonb_build_object('id',p2,'q',1)), 'مزعج','0933333333','', '', 'flood'||i);
    if r->>'error'='rate_limited' then blocked := blocked + 1; end if;
  end loop;
  perform public.t_ok(blocked = 3, '7. 8 orders from one phone: 5 pass, 3 throttled ('||blocked||')');
end $$;
reset role;
select public.t_ok((select count(*) from public.mt_sec_events where kind='rate_limit_phone')=3, '7b. every refusal left a security event');

-- 8. search never comes back empty
select set_config('request.jwt.claims','{}',false); set role anon;
do $$ declare r jsonb; begin
  r := public.mt_search('حلويات الامل');
  perform public.t_ok(r->>'mode'='exact' and jsonb_array_length(r->'stores')>=1, '8a. finds the store ignoring alef/ha forms');
  r := public.mt_search('كيكه شوكولاته');
  perform public.t_ok(jsonb_array_length(r->'products')>=1, '8b. finds a product with ة/ه typed differently');
  r := public.mt_search('حلويات الأمل');
  perform public.t_ok(jsonb_array_length(r->'stores')>=1, '8c. exact spelling');
  r := public.mt_search('حلويآت الاامل');
  perform public.t_ok(jsonb_array_length(r->'stores')>=1, '8d. typo tolerant');
  r := public.mt_search('xyz لا شيء موجود');
  perform public.t_ok(r->>'mode'='popular' and jsonb_array_length(r->'stores')>=1, '8e. nothing matched -> suggestions, never empty');
  r := public.mt_search('   ');
  perform public.t_ok(r->>'mode'='popular', '8f. blank query -> popular');
  r := public.mt_search('100%_\');
  perform public.t_ok(r->>'mode'='popular', '8g. LIKE wildcards are escaped');
  r := public.mt_store_page('amal-sweet');
  perform public.t_ok(r->'store' = 'null'::jsonb and jsonb_array_length(r->'suggestions')>=1, '8h. unknown slug -> closest stores instead of an error');
  r := public.mt_list_stores('sweets');
  perform public.t_ok((r->>'total')::int=1, '8i. category filter');
end $$;
reset role;

-- 9. free slots run out; staff create + claim; payments
update public.mt_settings set value='1' where key='free_slots';
select public.t_login('00000000-0000-0000-0000-00000000000b'); set role authenticated;
do $$ declare r jsonb; sid uuid; begin
  r := public.mt_staff_create_store('مطعم السرايا','saraya','0944444444','مصراتة','{}');
  perform public.t_ok((r->>'ok')::bool and not (r->>'trial')::bool and r->>'claim_code' is not null, '9a. staff-created store, no free slot left, has claim code');
  sid := (r->>'id')::uuid; perform set_config('t.claim', r->>'claim_code', false); perform set_config('t.s2', sid::text, false);
  insert into public.mt_products(store_id,name,price) values (sid,'برغر',15);       -- staff add products on a merchant's behalf
  perform public.t_ok((select status from public.mt_stores where id=sid)='pending', '9b. staff added a product; no trial (not granted) -> still hidden');
  perform public.t_ok((public.mt_store_page('saraya')->>'preview')::bool, '9c. staff can preview');
  r := public.mt_record_payment(sid, 100, 1, 'cash', 'استلام نقدي');
  perform public.t_ok((r->>'ok')::bool and (select status from public.mt_stores where id=sid)='active', '9d. payment activates the store');
  perform public.t_ok((public.mt_store_page('saraya')->>'preview')::bool = false, '9e. now public');
  r := public.mt_record_payment(sid, 100, 2, 'transfer', null);
  perform public.t_ok((select paid_until from public.mt_stores where id=sid) > now()+interval '89 days', '9f. extra months stack on top');
  begin perform public.mt_set_setting('price_month', '150'); raise exception 'FAIL staff set setting'; exception when insufficient_privilege then null; end;
  perform public.t_ok(true, '9g. non-owner staff cannot change settings');
end $$;
reset role;
select public.t_login('00000000-0000-0000-0000-0000000000b2'); set role authenticated;
do $$ declare r jsonb; begin
  r := public.mt_claim_store('wrong');
  perform public.t_ok(r->>'error'='bad_code', '9h. wrong claim code refused');
  r := public.mt_claim_store(current_setting('t.claim'));
  perform public.t_ok((r->>'ok')::bool and (select owner_id from public.mt_stores where slug='saraya')='00000000-0000-0000-0000-0000000000b2', '9i. merchant claims the store');
  perform public.t_ok((public.mt_claim_store(current_setting('t.claim'))->>'error')='bad_code', '9j. code is single use');
end $$;
reset role;

-- 10. expiry hides a store, never deletes it
update public.mt_stores set paid_until = now() - interval '1 day' where slug='saraya';
select set_config('request.jwt.claims','{}',false); set role anon;
select public.t_ok((public.mt_store_page('saraya')->'store') = 'null'::jsonb, '10. expired subscription -> hidden from visitors');
reset role;
update public.mt_stores set paid_until = now() + interval '30 days' where slug='saraya';

-- 11. security centre
select public.t_login('00000000-0000-0000-0000-0000000000a1'); set role authenticated;
do $$ begin
  begin perform public.mt_security_summary(); raise exception 'FAIL merchant summary'; exception when insufficient_privilege then null; end;
  begin perform public.mt_security_scan(); raise exception 'FAIL merchant scan'; exception when insufficient_privilege then null; end;
  perform public.t_ok(true, '11a. merchants cannot see the security centre');
end $$;
reset role;
select public.t_login('00000000-0000-0000-0000-00000000000a'); set role authenticated;
do $$ declare s jsonb; f record; r jsonb; begin
  perform public.mt_security_scan();
  s := public.mt_security_summary();
  perform public.t_ok((s->>'score')::int < 10, '11b. clean platform -> low risk ('||(s->>'score')||'%) level='||(s->>'level'));
  perform public.t_ok(not exists (select 1 from public.mt_sec_findings where status='open' and severity in ('critical','high') and category='database'), '11c. no database findings on a fresh install');
end $$;
reset role;
-- sabotage as the database owner (what a mistake or an attacker with DB access would do)
insert into public.mt_products(store_id,name,price) values (current_setting('t.sid')::uuid,'خطأ سعر',0);
alter table public.mt_payments disable row level security;
grant execute on function public.mt_security_fix(uuid) to anon;
grant all on table public.mt_audit to anon;
select public.t_login('00000000-0000-0000-0000-00000000000a'); set role authenticated;
do $$ declare s jsonb; f record; r jsonb; begin
  perform public.mt_security_scan();
  s := public.mt_security_summary();
  perform public.t_ok((s->>'score')::int >= 60 and s->>'level'='critical', '11d. sabotage -> critical risk: '||(s->>'score')||'%');
  perform public.t_ok(exists (select 1 from public.mt_sec_findings where key='rls_off:mt_payments' and severity='critical'), '11e. RLS-off finding');
  perform public.t_ok(exists (select 1 from public.mt_sec_findings where key like 'anon_fn:%' and status='open'), '11f. anon-reachable function finding');
  perform public.t_ok(exists (select 1 from public.mt_sec_findings where key='anon_tbl:mt_audit'), '11g. anon table grant finding');
  perform public.t_ok(exists (select 1 from public.mt_sec_findings where key like 'zero_price:%'), '11h. zero-price product finding');
  for f in select id, key from public.mt_sec_findings where status='open' and fix is not null loop
    r := public.mt_security_fix(f.id);
    perform public.t_ok((r->>'ok')::bool, '11i. auto-fix '||f.key);
  end loop;
  perform public.mt_security_scan();
  s := public.mt_security_summary();
  perform public.t_ok((s->>'score')::int < 10, '11j. after the fixes the risk is back down: '||(s->>'score')||'%');
  perform public.t_ok((select relrowsecurity from pg_class where relname='mt_payments'), '11k. RLS really is back on');
  perform public.t_ok(not has_function_privilege('anon','public.mt_security_fix(uuid)','execute'), '11l. function really closed to anon');
  perform public.t_ok(not (select active from public.mt_products where name='خطأ سعر'), '11m. zero-price product deactivated');
end $$;
-- ignore / reopen / settings
do $$ begin
  begin update public.mt_settings set value='50' where key='rate_phone_hour'; raise exception 'FAIL direct settings write'; exception when insufficient_privilege then null; end;
  perform public.t_ok(true, '11n. settings cannot be written directly, even by the owner (only via mt_set_setting)');
end $$;
reset role;
update public.mt_settings set value='50' where key='rate_phone_hour';
select public.t_login('00000000-0000-0000-0000-00000000000a'); set role authenticated;
do $$ declare f uuid; r jsonb; begin
  perform public.mt_security_scan();
  select id into f from public.mt_sec_findings where key='weak_limits' and status='open';
  perform public.t_ok(f is not null, '12a. weak limits detected');
  r := public.mt_security_resolve(f,'ignored','قبلت الخطر');
  perform public.mt_security_scan();
  perform public.t_ok((select count(*) from public.mt_sec_findings where key='weak_limits' and status='open')=0, '12b. ignored finding stays ignored after a rescan');
  r := public.mt_security_resolve(f,'open','أعد الفتح');
  perform public.t_ok((r->>'ok')::bool, '12c. reopened');
  r := public.mt_security_fix(f);
  perform public.t_ok((r->>'ok')::bool and (select (value #>> '{}')::int from public.mt_settings where key='rate_phone_hour')=5, '12d. fix resets the rate limits');
  r := public.mt_set_setting('price_month','150'); perform public.t_ok((r->>'ok')::bool and (public.mt_public_config()->>'price')::int=150, '12e. owner edits the price');
  r := public.mt_set_setting('price_month','-5'); perform public.t_ok(r->>'error'='bad_value', '12f. invalid value rejected');
  r := public.mt_set_setting('evil','1');        perform public.t_ok(r->>'error'='unknown_key', '12g. unknown key rejected');
  perform public.t_ok((select count(*) from public.mt_audit)>5, '12h. audit log filled: '||(select count(*) from public.mt_audit));
end $$;
reset role;

-- 13. app layer: login-required ordering, delivery fee, profiles, favourites, history, stats
update public.mt_settings set value='true' where key='orders_require_login';
select set_config('request.jwt.claims','{}',false); set role anon;
do $$ declare r jsonb; begin
  r := public.mt_place_order('amal-sweets', jsonb_build_array(jsonb_build_object('id',current_setting('t.p1'),'q',1)), 'سالم','0911111111','', '', 'g');
  perform public.t_ok(r->>'error'='auth_required', '13a. guests cannot order when login is required');
  begin perform public.mta_my_profile(); raise exception 'FAIL anon profile'; exception when insufficient_privilege then null; end;
  begin perform public.mta_my_orders(); raise exception 'FAIL anon orders'; exception when insufficient_privilege then null; end;
  perform public.t_ok(true, '13b. profile / history RPCs closed to anon');
end $$;
reset role;
update public.mt_stores set delivery_fee = 5, free_delivery_min = 100 where slug='amal-sweets';
update public.mt_products set stock = null where store_id=current_setting('t.sid')::uuid;
select set_config('t.p2', (select id::text from public.mt_products where name='تشيز كيك' limit 1), false);
select public.t_login('00000000-0000-0000-0000-0000000000b2'); set role authenticated;
do $$ declare r jsonb; pr jsonb; p2 uuid; begin
  pr := public.mta_my_profile();
  perform public.t_ok(pr->>'email'='m2@x.ly' and (pr->>'has_phone')::bool = false and (pr->>'is_staff')::bool = false, '13c. profile created on first use, no phone yet');
  r := public.mta_save_profile('تاجر ب','12','',''); perform public.t_ok(r->>'error'='bad_phone', '13d. bad phone rejected');
  r := public.mta_save_profile('x','0922222222','',''); perform public.t_ok(r->>'error'='bad_name', '13e. bad name rejected');
  r := public.mta_save_profile('سالم الزوي','0922222222','طرابلس','الظهرة');
  perform public.t_ok((r->>'ok')::bool and r->>'phone'='218922222222' and (public.mta_my_profile()->>'has_phone')::bool, '13f. phone saved and normalised');
  p2 := current_setting('t.p2')::uuid;
  r := public.mt_place_order('amal-sweets', jsonb_build_array(jsonb_build_object('id',p2,'q',1)), 'سالم','0922222222','الظهرة','', 's13');
  perform public.t_ok((r->>'ok')::bool and (r->>'fee')::numeric = 5 and (r->>'total')::numeric = 65, '13g. below the free-delivery minimum: fee added -> total 65');
  r := public.mt_place_order('amal-sweets', jsonb_build_array(jsonb_build_object('id',p2,'q',2)), 'سالم','0922222222','الظهرة','', 's13b');
  perform public.t_ok((r->>'ok')::bool and (r->>'fee')::numeric = 0 and (r->>'total')::numeric = 120, '13h. at/above the minimum: free delivery -> total 120');
  perform public.t_ok(jsonb_array_length(public.mta_my_orders())=2 and (public.mta_my_orders()->0->'store'->>'slug')='amal-sweets', '13i. customer sees his own orders only, with the store');
  r := public.mta_toggle_fav(current_setting('t.sid')::uuid);
  perform public.t_ok((r->>'fav')::bool and jsonb_array_length(public.mta_my_favs())=1 and jsonb_array_length(public.mta_my_profile()->'fav_ids')=1, '13j. favourite added');
  r := public.mta_toggle_fav(current_setting('t.sid')::uuid);
  perform public.t_ok(not (r->>'fav')::bool and jsonb_array_length(public.mta_my_favs())=0, '13k. favourite toggled off');
  begin perform public.mta_store_stats((select id from public.mt_stores where slug='amal-sweets'), 30); raise exception 'FAIL customer stats'; exception when insufficient_privilege then null; end;
  perform public.t_ok(true, '13l. a customer cannot read a store''s stats');
end $$;
reset role;
select public.t_login('00000000-0000-0000-0000-0000000000a1'); set role authenticated;
do $$ declare s jsonb; begin
  s := public.mta_store_stats((select id from public.mt_stores where slug='amal-sweets'), 7);
  perform public.t_ok((s->>'orders')::int >= 2 and jsonb_array_length(s->'by_day')=7 and jsonb_array_length(s->'top')>=1 and (s->>'customers')::int >= 1, '13m. owner stats: orders, 7 daily points, top products');
  perform public.t_ok(jsonb_array_length(public.mta_my_orders())=0, '13n. the merchant''s own history does not leak other customers'' orders');
  begin update public.mt_orders set user_id = '00000000-0000-0000-0000-0000000000a1' where order_no=1; raise exception 'FAIL owner reassigned order'; exception when insufficient_privilege then null; end;
  perform public.t_ok(true, '13o. owner cannot reassign an order to another user');
  update public.mt_stores set theme = '{"preset":"bold","btn":"pill","card":"outline","font":"tajawal","layout":"list","hero":"banner","tagline":"أهلًا"}' where slug='amal-sweets';
  perform public.t_ok((public.mt_store_page('amal-sweets')->'store'->'theme'->>'preset') = 'bold', '13p. owner saves a storefront theme and the public page serves it');
  begin update public.mt_stores set theme = '{"preset":"x"}' where slug='amal-sweets'; raise exception 'FAIL bad theme'; exception when check_violation then null; end;
  begin update public.mt_stores set theme = '{"css":"body{display:none}"}' where slug='amal-sweets'; raise exception 'FAIL free css'; exception when check_violation then null; end;
  perform public.t_ok(true, '13q. unknown theme values / free-form CSS keys are rejected by the database');
end $$;
reset role;
\echo ALL DB TESTS PASSED
