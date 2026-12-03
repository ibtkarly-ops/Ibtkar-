-- Live test of plans v2 — migration 20261203040000. Rolls back everything (ends in RAISE EXCEPTION).
-- Run with a privileged session (SQL editor / MCP execute_sql). Expect every line to end in "true".
do $t$
declare uf uuid := gen_random_uuid(); up uuid := gen_random_uuid(); uc uuid := gen_random_uuid(); ad uuid := gen_random_uuid();
        p_free uuid; p_pro uuid; p_max uuid; p_cus uuid; r jsonb; out text := ''; ok boolean; n int; sid uuid; e1 timestamptz; oid uuid;
        w1 uuid; w2 uuid; w3 uuid; m jsonb; i int;
begin
  insert into auth.users (id, email, aud, role) values
    (uf, 'pv2-f-'||uf||'@example.test', 'authenticated', 'authenticated'), (up, 'pv2-p-'||up||'@example.test', 'authenticated', 'authenticated'),
    (uc, 'pv2-c-'||uc||'@example.test', 'authenticated', 'authenticated'), (ad, 'pv2-a-'||ad||'@example.test', 'authenticated', 'authenticated');
  update public.profiles set role = 'super_admin' where id = ad;
  select id into p_free from public.plans where code = 'free';
  select id into p_pro from public.plans where code = 'pro';
  select id into p_max from public.plans where code = 'max';
  select id into p_cus from public.plans where code = 'custom';
  update public.platform_settings set value = 'true' where key = 'publish.require_contract';

  -- the lineup
  out := out || 'L1 free = 1 site, 1 GB, no AI, 0 edits: ' || exists (select 1 from public.plans where id = p_free and websites_limit = 1 and storage_mb = 1024 and not ai_enabled and edits_per_month = 0 and price = 0) || E'\n';
  out := out || 'L2 pro = 2 sites, 10 GB, AI, 3 edits, 150: ' || exists (select 1 from public.plans where id = p_pro and websites_limit = 2 and storage_mb = 10240 and ai_enabled and edits_per_month = 3 and price = 150) || E'\n';
  out := out || 'L3 max = 5 sites, 50 GB, AI, 20 edits, 500: ' || exists (select 1 from public.plans where id = p_max and websites_limit = 5 and storage_mb = 51200 and ai_enabled and edits_per_month = 20 and price = 500) || E'\n';
  out := out || 'L4 custom = 100 per site, 50 per GB, 30 per edit: ' || exists (select 1 from public.plans where id = p_cus and is_custom and unit_site = 100 and unit_gb = 50 and unit_edit = 30 and ai_enabled) || E'\n';
  out := out || 'L5 old plans gone from sale: ' || (not exists (select 1 from public.plans where active and code not in ('free','pro','max','custom'))) || E'\n';
  out := out || 'L6 1-month terms for pro and max: ' || ((select price from public.plan_terms where plan_id = p_pro and months = 1) = 150 and (select price from public.plan_terms where plan_id = p_max and months = 1) = 500) || E'\n';

  -- grants
  out := out || 'G1 my_plan only for signed-in users: ' || (has_function_privilege('authenticated','public.my_plan()','execute') and not has_function_privilege('anon','public.my_plan()','execute')) || E'\n';
  out := out || 'G2 gateway-only functions closed to API roles: ' || (not has_function_privilege('authenticated','public.plan_limits_for(uuid)','execute') and not has_function_privilege('authenticated','public.edit_proposal_create(uuid,uuid,text,text,text,jsonb,jsonb)','execute') and has_function_privilege('service_role','public.edit_proposal_create(uuid,uuid,text,text,text,jsonb,jsonb)','execute')) || E'\n';
  out := out || 'G3 internals closed: ' || (not has_function_privilege('authenticated','public._plan_limits(uuid)','execute') and not has_function_privilege('authenticated','public._switch_calc(uuid,uuid,int,int,int)','execute') and not has_function_privilege('authenticated','public.site_in_plan(uuid)','execute')) || E'\n';

  -- free user: 1 site, templates only
  perform set_config('request.jwt.claims', json_build_object('sub', uf, 'role', 'authenticated')::text, true);
  m := public.my_plan();
  out := out || 'F1 no subscription = free limits: ' || (m->>'code' = 'free' and (m->>'sites')::int = 1 and (m->>'storage_mb')::int = 1024 and not (m->>'ai')::boolean and (m->>'edits')::int = 0) || E'\n';
  insert into public.websites (owner_id, name, site_type) values (uf, 'free site', 'company') returning id into w1;
  begin insert into public.websites (owner_id, name, site_type) values (uf, 'second', 'company'); ok := false; exception when others then ok := sqlerrm = 'site_limit_reached'; end;
  out := out || 'F2 a second site is refused on free: ' || ok || E'\n';
  out := out || 'F3 the one site is covered by the plan (publish needs only the contract): ' || (public.site_payment_cleared(w1) and public.site_publish_block(w1) = 'contract_pending') || E'\n';
  update public.platform_settings set value = 'false' where key = 'publish.require_contract';
  out := out || 'F4 owner can switch contracts off: nothing blocks publishing: ' || (public.site_publish_block(w1) is null) || E'\n';
  update public.platform_settings set value = 'true' where key = 'publish.require_contract';
  -- storage: account level against the plan (the old cap was 20 MB per site)
  insert into storage.objects (bucket_id, name, metadata) values ('site-assets', w1::text || '/a.webp', jsonb_build_object('size', 300 * 1048576));
  out := out || 'S1 300 MB on free (over the old 20 MB) is accepted: true' || E'\n';
  begin insert into storage.objects (bucket_id, name, metadata) values ('site-assets', w1::text || '/b.webp', jsonb_build_object('size', 800 * 1048576)); ok := false;
  exception when others then ok := sqlerrm = 'site_storage_quota_exceeded'; end;
  out := out || 'S2 going past 1 GB is refused: ' || ok || E'\n';
  out := out || 'S3 my_plan reports the account bytes: ' || ((public.my_plan()->>'used_bytes')::bigint = 300 * 1048576) || E'\n';
  out := out || 'F5 custom quote: 2 sites + 3 GB + 4 edits = 470 a month: ' || ((public.sub_quote(p_cus, 1, null, 2, 3, 4)->>'total')::numeric = 470 and (public.sub_quote(p_cus, 3, null, 2, 3, 4)->>'total')::numeric = 1410) || E'\n';
  out := out || 'F6 custom needs valid amounts: ' || (public.sub_quote(p_cus, 1, null, 0, 3, 4)->>'error' = 'bad_custom' and public.sub_quote(p_cus, 1)->>'error' = 'bad_custom' and public.sub_quote(p_cus, 13, null, 1, 1, 0)->>'error' = 'bad_term') || E'\n';
  out := out || 'F7 no subscription: switching is not offered (buy instead): ' || (public.sub_switch_quote(p_max)->>'error' = 'no_subscription') || E'\n';

  -- pro customer: buys, admin confirms
  perform set_config('request.jwt.claims', json_build_object('sub', up, 'role', 'authenticated')::text, true);
  r := public.sub_checkout(p_pro, 1);
  oid := (r->>'order_id')::uuid;
  out := out || 'P1 pro order pending at 150: ' || ((r->>'total')::numeric = 150 and r->>'status' = 'pending' and (select monthly_price from public.subscription_orders where id = oid) = 150) || E'\n';
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true);
  perform public.sub_order_confirm(oid);
  perform set_config('request.jwt.claims', json_build_object('sub', up, 'role', 'authenticated')::text, true);
  m := public.my_plan();
  select id, ends_at into sid, e1 from public.subscriptions where user_id = up and status = 'active';
  out := out || 'P2 confirmed: pro limits apply: ' || (m->>'code' = 'pro' and (m->>'sites')::int = 2 and (m->>'storage_mb')::int = 10240 and (m->>'ai')::boolean and (m->>'edits')::int = 3 and (m->>'monthly')::numeric = 150) || E'\n';
  insert into public.websites (owner_id, name, site_type, created_at) values (up, 'p1', 'company', now() - interval '2 minutes') returning id into w2;   -- one transaction = one now(): order them explicitly
  insert into public.websites (owner_id, name, site_type, created_at) values (up, 'p2', 'company', now() - interval '1 minute') returning id into w3;
  begin insert into public.websites (owner_id, name, site_type) values (up, 'p3', 'company'); ok := false; exception when others then ok := sqlerrm = 'site_limit_reached'; end;
  out := out || 'P3 pro: 2 sites, the third refused: ' || ok || E'\n';
  out := out || 'P4 buying max while on pro = use the switch: ' || (public.sub_checkout(p_max, 1)->>'error' = 'use_switch') || E'\n';

  -- edits: 3 included, then the per-edit price
  for i in 1..3 loop
    r := public.edit_proposal_create(w2, up, 'edit '||i, 'm', 'ok', '{}'::jsonb, '{"patch":{}}'::jsonb);
  end loop;
  out := out || 'E1 three included edits at 0: ' || ((r->>'included')::boolean and (r->>'price')::numeric = 0 and (r->>'left')::int = 0 and (select count(*) from public.modification_requests where website_id = w2 and included and final_price = 0) = 3) || E'\n';
  r := public.edit_proposal_create(w3, up, 'edit 4', 'm', 'ok', '{}'::jsonb, '{"patch":{}}'::jsonb);
  out := out || 'E2 the fourth (any of the sites) costs 30: ' || (not (r->>'included')::boolean and (r->>'price')::numeric = 30 and (select final_price from public.modification_requests where id = (r->>'id')::uuid) = 30) || E'\n';
  update public.modification_requests set status = 'cancelled' where website_id = w2 and description = 'edit 1';
  r := public.edit_proposal_create(w2, up, 'edit 5', 'm', 'ok', '{}'::jsonb, '{"patch":{}}'::jsonb);
  out := out || 'E3 a cancelled included edit gives its slot back: ' || ((r->>'included')::boolean and (r->>'price')::numeric = 0) || E'\n';
  update public.modification_requests set created_at = now() - interval '8 days', status = 'proposed' where website_id = w2 and description = 'edit 2';
  out := out || 'E4 an expired open proposal stops holding a slot: ' || (public._edits_used(up) = 2) || E'\n';
  out := out || 'E5 my_plan shows edits used and the edit price: ' || ((public.my_plan()->>'used_edits')::int = 2 and (public.my_plan()->>'edit_price')::numeric = 30) || E'\n';
  begin
    set local role authenticated;
    update public.modification_requests set included = true where website_id = w3;
    get diagnostics n = row_count; ok := n = 0;
  exception when others then ok := true; end;
  reset role;
  out := out || 'E6 a customer cannot mark an edit as included: ' || ok || E'\n';

  -- switch pro -> max: difference only, waits for the admin
  r := public.sub_switch_quote(p_max);
  out := out || 'W1 switch quote = (500-150) x 1 month = 350: ' || ((r->>'total')::numeric = 350 and (r->>'months_left')::int = 1) || E'\n';
  r := public.sub_switch(p_max);
  oid := (r->>'order_id')::uuid;
  out := out || 'W2 switch order pending at 350 with invoice: ' || ((r->>'total')::numeric = 350 and r->>'status' = 'pending' and exists (select 1 from public.subscription_orders o join public.invoices i on i.id = o.invoice_id where o.id = oid and o.kind = 'switch' and i.amount = 350 and i.currency = 'LYD')) || E'\n';
  out := out || 'W3 nothing changes before the admin: ' || (public.my_plan()->>'code' = 'pro') || E'\n';
  out := out || 'W4 admins told: ' || exists (select 1 from public.notifications where user_id = ad and type = 'sub_switch_new') || E'\n';
  begin perform public.sub_order_confirm(oid); ok := false; exception when others then ok := sqlerrm = 'forbidden'; end;
  out := out || 'W5 the customer cannot approve it: ' || ok || E'\n';
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true);
  r := public.sub_order_confirm(oid);
  perform set_config('request.jwt.claims', json_build_object('sub', up, 'role', 'authenticated')::text, true);
  m := public.my_plan();
  out := out || 'W6 approved: now max, same end date, same subscription: ' || (r->>'kind' = 'switch' and m->>'code' = 'max' and (m->>'sites')::int = 5 and (m->>'edits')::int = 20 and (select ends_at from public.subscriptions where id = sid) = e1 and (m->>'sub_id')::uuid = sid) || E'\n';
  out := out || 'W7 customer told: ' || exists (select 1 from public.notifications where user_id = up and type = 'sub_switched') || E'\n';
  -- longer subscription: the difference is charged for every month left
  update public.subscriptions set ends_at = now() + interval '75 days' where id = sid;
  r := public.sub_switch_quote(p_cus, 10, 100, 20);   -- 1000 + 5000 + 600 = 6600 a month
  out := out || 'W8 to custom: (6600-500) x 3 months = 18300: ' || ((r->>'new_monthly')::numeric = 6600 and (r->>'months_left')::int = 3 and (r->>'total')::numeric = 18300) || E'\n';
  r := public.sub_switch(p_pro);
  oid := (r->>'order_id')::uuid;
  out := out || 'W9 downgrade costs 0 but still waits for the admin: ' || ((r->>'total')::numeric = 0 and r->>'status' = 'pending' and (select invoice_id from public.subscription_orders where id = oid) is null and public.my_plan()->>'code' = 'max') || E'\n';
  out := out || 'W10 same plan is not a switch: ' || (public.sub_switch_quote(p_max)->>'error' = 'same_plan') || E'\n';
  out := out || 'W11 the free plan is not a switch target: ' || (public.sub_switch_quote(p_free)->>'error' = 'bad_plan') || E'\n';
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true);
  perform public.sub_order_cancel(oid);
  out := out || 'W12 admin refuses: order cancelled and the customer told: ' || ((select status from public.subscription_orders where id = oid) = 'cancelled' and exists (select 1 from public.notifications where user_id = up and type = 'sub_order_rejected')) || E'\n';

  -- custom subscription by the owner, then limits from the chosen amounts
  r := public.sub_admin_grant(uc, p_cus, 1, 3, 2, 5);
  out := out || 'C1 owner grants a custom plan: ' || ((r->>'ok')::boolean) || E'\n';
  out := out || 'C2 custom grant needs amounts: ' || (public.sub_admin_grant(uc, p_cus, 1)->>'error' = 'bad_custom') || E'\n';
  perform set_config('request.jwt.claims', json_build_object('sub', uc, 'role', 'authenticated')::text, true);
  m := public.my_plan();
  out := out || 'C3 custom limits = chosen amounts: ' || ((m->>'sites')::int = 3 and (m->>'storage_mb')::int = 2048 and (m->>'edits')::int = 5 and (m->>'ai')::boolean and (m->>'monthly')::numeric = 550 and (m->>'ai_requests')::int = 600) || E'\n';
  out := out || 'C4 renewing custom with other amounts = a switch: ' || (public.sub_checkout(p_cus, 1, null, 4, 2, 5)->>'error' = 'use_switch') || E'\n';
  r := public.sub_checkout(p_cus, 2, null, 3, 2, 5);
  out := out || 'C5 renewing the same custom amounts = 2 x 550: ' || ((r->>'total')::numeric = 1100 and r->>'status' = 'pending') || E'\n';

  -- plan coverage after a downgrade (site beyond the plan cannot be published)
  update public.subscriptions set status = 'expired' where id = sid;
  out := out || 'X1 pro sub ended: first site still covered, second is not: ' || (public.site_in_plan(w2) and not public.site_in_plan(w3) and public.site_publish_block(w3) = 'plan_limit') || E'\n';
  -- price follows: the 1-month term tracks the plan price
  update public.plans set price = 175 where id = p_pro;
  out := out || 'X2 plan price change updates the 1-month term: ' || ((select price from public.plan_terms where plan_id = p_pro and months = 1) = 175) || E'\n';

  raise exception E'PLANS V2 TEST RESULT\n%', out;
end $t$;
