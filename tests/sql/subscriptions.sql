-- Live test of subscriptions + promo codes — migrations 20261203020000 + 20261203040000 (one plan at a time). Rolls back everything (ends in RAISE EXCEPTION).
-- Run with a privileged session (SQL editor / MCP execute_sql). Expect every line to end in "true".
do $t$
declare ua uuid := gen_random_uuid(); ub uuid := gen_random_uuid(); ad uuid := gen_random_uuid();
        pl uuid; pl2 uuid; r jsonb; out text := ''; ok boolean; n int; sid uuid; e1 timestamptz; e2 timestamptz; oid uuid; oid2 uuid; cnt int;
begin
  insert into auth.users (id, email, aud, role) values (ua, 'sub-a-'||ua||'@example.test', 'authenticated', 'authenticated'), (ub, 'sub-b-'||ub||'@example.test', 'authenticated', 'authenticated'), (ad, 'sub-ad-'||ad||'@example.test', 'authenticated', 'authenticated');
  update public.profiles set role = 'super_admin' where id = ad;
  insert into public.plans (code, name_ar, name_en, price, websites_limit, storage_mb, ai_requests_limit, active, sort) values ('t_pro_'||ua, 'اختبار', 'Test', 100, 5, 100, 100, true, 99) returning id into pl;
  insert into public.plans (code, name_ar, name_en, price, websites_limit, storage_mb, ai_requests_limit, active, sort) values ('t_biz_'||ua, 'اختبار2', 'Test2', 300, 9, 100, 100, true, 98) returning id into pl2;
  insert into public.plan_terms (plan_id, months, price) values (pl, 1, 100), (pl, 6, 500), (pl2, 1, 300) on conflict (plan_id, months) do update set price = excluded.price;   -- the 1-month term already follows the plan price
  insert into public.promo_codes (code, kind, value, plan_id) values ('FREE1', 'free_months', 1, pl), ('FREE2', 'free_months', 2, pl), ('FREE3', 'free_months', 3, pl), ('HALF', 'percent', 50, null), ('MINUS30', 'amount', 30, null),
         ('ALL100', 'percent', 100, null), ('BIGOFF', 'amount', 9999, null), ('ONLYBIZ', 'percent', 10, pl2);
  insert into public.promo_codes (code, kind, value, plan_id, max_uses) values ('ONCE', 'percent', 10, null, 1);
  insert into public.promo_codes (code, kind, value, plan_id, expires_at) values ('OLD', 'percent', 10, null, now() - interval '1 day');
  insert into public.promo_codes (code, kind, value, plan_id, active) values ('OFF', 'percent', 10, null, false);

  -- grants
  out := out || 'G1 anon cannot run any subscription RPC: ' || (not has_function_privilege('anon','public.sub_quote(uuid,int,text,int,int,int)','execute') and not has_function_privilege('anon','public.sub_redeem(text)','execute') and not has_function_privilege('anon','public.sub_checkout(uuid,int,text,int,int,int)','execute')) || E'\n';
  out := out || 'G2 internals not callable by API roles: ' || (not has_function_privilege('authenticated','public._sub_grant(uuid,uuid,int,int,int,int,numeric)','execute') and not has_function_privilege('authenticated','public._promo_check(text,uuid,uuid)','execute') and not has_function_privilege('authenticated','public.sub_expire()','execute')) || E'\n';
  out := out || 'G3 authenticated can run the customer RPCs: ' || (has_function_privilege('authenticated','public.sub_redeem(text)','execute') and has_function_privilege('authenticated','public.sub_order_confirm(uuid)','execute')) || E'\n';

  -- customer A
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  r := public.sub_quote(pl, 1);
  out := out || 'Q1 plain quote = list price: ' || ((r->>'total')::numeric = 100 and (r->>'discount')::numeric = 0) || E'\n';
  r := public.sub_quote(pl, 6);
  out := out || 'Q2 6-month term price: ' || ((r->>'total')::numeric = 500) || E'\n';
  r := public.sub_quote(pl, 12);
  out := out || 'Q3 unknown term refused: ' || (r->>'error' = 'bad_term') || E'\n';
  r := public.sub_quote(pl, 1, 'half');
  out := out || 'Q4 percent code (lower-case input) -> 50: ' || ((r->>'discount')::numeric = 50 and (r->>'total')::numeric = 50) || E'\n';
  r := public.sub_quote(pl, 1, 'MINUS30');
  out := out || 'Q5 amount code -> 70: ' || ((r->>'total')::numeric = 70) || E'\n';
  r := public.sub_quote(pl, 1, 'BIGOFF');
  out := out || 'Q6 discount never exceeds price (total 0): ' || ((r->>'total')::numeric = 0) || E'\n';
  r := public.sub_quote(pl, 1, 'NOPE');
  out := out || 'Q7 unknown code: ' || (r->>'error' = 'code_invalid') || E'\n';
  out := out || 'Q8 expired code: ' || (public.sub_quote(pl, 1, 'OLD')->>'error' = 'code_expired') || E'\n';
  out := out || 'Q9 disabled code looks unknown: ' || (public.sub_quote(pl, 1, 'OFF')->>'error' = 'code_invalid') || E'\n';
  out := out || 'Q10 plan-bound code on wrong plan: ' || (public.sub_quote(pl, 1, 'ONLYBIZ')->>'error' = 'code_wrong_plan') || E'\n';
  out := out || 'Q11 quote does not use up a code: ' || ((select uses from public.promo_codes where code = 'HALF') = 0) || E'\n';

  -- free-month code
  r := public.sub_redeem('free3');
  out := out || 'R1 free-month code grants 3 months: ' || ((r->>'ok')::boolean and (r->>'months')::int = 3) || E'\n';
  select id, ends_at into sid, e1 from public.subscriptions where user_id = ua and plan_id = pl and status = 'active';
  out := out || 'R2 subscription active ~3 months out: ' || (e1 between now() + interval '89 days' and now() + interval '93 days') || E'\n';
  out := out || 'R3 same code cannot be used twice: ' || (public.sub_redeem('FREE3')->>'error' = 'code_used') || E'\n';
  r := public.sub_redeem('FREE1');
  select ends_at into e2 from public.subscriptions where id = sid;
  out := out || 'R4 second code extends the SAME subscription: ' || ((r->>'ok')::boolean and e2 > e1 + interval '27 days' and (select count(*) from public.subscriptions where user_id = ua and plan_id = pl) = 1) || E'\n';
  out := out || 'R5 percent code refused by redeem: ' || (public.sub_redeem('HALF')->>'error' = 'code_use_checkout') || E'\n';
  out := out || 'R6 uses counted: ' || ((select uses from public.promo_codes where code = 'FREE3') = 1) || E'\n';
  out := out || 'R7 audit row written: ' || exists (select 1 from public.audit_logs where actor_id = ua and action = 'sub.redeem') || E'\n';
  out := out || 'R8 unused free code refused by checkout (use redeem): ' || (public.sub_checkout(pl, 1, 'FREE2')->>'error' = 'code_use_redeem') || E'\n';

  -- paid order
  out := out || 'C0 another plan while one is active = a switch, not a checkout: ' || (public.sub_checkout(pl2, 1, 'HALF')->>'error' = 'use_switch') || E'\n';
  r := public.sub_checkout(pl, 1, 'HALF');
  oid := (r->>'order_id')::uuid;
  out := out || 'C1 renewal order created pending at 50: ' || ((r->>'ok')::boolean and r->>'status' = 'pending' and (r->>'total')::numeric = 50) || E'\n';
  out := out || 'C2 pending invoice created in LYD: ' || exists (select 1 from public.invoices i join public.subscription_orders o on o.invoice_id = i.id where o.id = oid and i.status = 'pending' and i.amount = 50 and i.currency = 'LYD') || E'\n';
  out := out || 'C3 code counted: ' || ((select uses from public.promo_codes where code = 'HALF') = 1) || E'\n';
  out := out || 'C4 admin notified: ' || exists (select 1 from public.notifications where user_id = ad and type = 'sub_order_new') || E'\n';
  out := out || 'C5 nothing extended before payment: ' || ((select ends_at from public.subscriptions where id = sid) = e2) || E'\n';
  r := public.sub_checkout(pl, 1, 'MINUS30');
  oid2 := (r->>'order_id')::uuid;
  out := out || 'C6 new order replaces old one (one pending): ' || ((select count(*) from public.subscription_orders where user_id = ua and status = 'pending') = 1 and (select status from public.subscription_orders where id = oid) = 'cancelled') || E'\n';
  out := out || 'C7 old order code given back, old invoice failed: ' || ((select uses from public.promo_codes where code = 'HALF') = 0 and not exists (select 1 from public.promo_redemptions where code = 'HALF' and user_id = ua) and (select status from public.invoices where id = (select invoice_id from public.subscription_orders where id = oid)) = 'failed') || E'\n';
  r := public.sub_checkout(pl, 1, 'MINUS30');
  out := out || 'C8 re-ordering with the SAME code works: ' || ((r->>'ok')::boolean and (select uses from public.promo_codes where code = 'MINUS30') = 1) || E'\n';
  oid2 := (r->>'order_id')::uuid;
  begin perform public.sub_order_confirm(oid2); ok := false; exception when others then ok := sqlerrm = 'forbidden'; end;
  out := out || 'C10 customer cannot confirm own order (forbidden): ' || ok || E'\n';
  begin perform public.sub_admin_grant(ua, pl, 12); ok := false; exception when others then ok := sqlerrm = 'forbidden'; end;
  out := out || 'C11 customer cannot grant themselves (forbidden): ' || ok || E'\n';

  -- customer B can neither see nor touch A's order
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  out := out || 'C12 other customer cannot cancel it: ' || (public.sub_order_cancel(oid2)->>'error' = 'not_found') || E'\n';
  set local role authenticated;
  select count(*) into cnt from public.subscription_orders; out := out || 'RLS1 B sees no orders of A: ' || (cnt = 0) || E'\n';
  select count(*) into cnt from public.promo_codes; out := out || 'RLS2 customer sees no promo codes: ' || (cnt = 0) || E'\n';
  select count(*) into cnt from public.plan_terms where plan_id = pl; out := out || 'RLS3 customer sees plan terms: ' || (cnt = 2) || E'\n';
  begin insert into public.subscriptions (user_id, plan_id, status, ends_at) values (ub, pl, 'active', now() + interval '1 year'); ok := false; exception when others then ok := true; end;
  out := out || 'RLS4 customer cannot insert a subscription: ' || ok || E'\n';
  begin insert into public.plan_terms (plan_id, months, price) values (pl, 3, 0); ok := false; exception when others then ok := true; end;
  out := out || 'RLS5 customer cannot add a price term: ' || ok || E'\n';
  begin update public.promo_codes set value = 1; get diagnostics n = row_count; ok := n = 0; exception when others then ok := true; end;
  out := out || 'RLS6 customer cannot edit codes: ' || ok || E'\n';
  reset role;
  set local role anon;
  select count(*) into cnt from public.plan_terms; out := out || 'RLS7 visitors can read prices (pricing page): ' || (cnt >= 3) || E'\n';
  begin perform count(*) from public.promo_codes; ok := false; exception when others then ok := true; end;
  out := out || 'RLS8 visitors cannot read codes: ' || ok || E'\n';
  reset role;

  -- single-use code
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  perform public.sub_checkout(pl, 1, 'ONCE');
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  out := out || 'U1 max_uses=1 code is spent after first use: ' || (public.sub_quote(pl2, 1, 'ONCE')->>'error' = 'code_exhausted') || E'\n';

  -- admin confirms A's pending order
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  select id into oid2 from public.subscription_orders where user_id = ua and status = 'pending';
  perform set_config('request.jwt.claims', json_build_object('sub', ad, 'role', 'authenticated')::text, true);
  r := public.sub_order_confirm(oid2);
  out := out || 'A1 admin confirm extends the plan by a month: ' || ((r->>'ok')::boolean and (select ends_at from public.subscriptions where id = sid) > e2 + interval '27 days' and (select count(*) from public.subscriptions where user_id = ua and status = 'active') = 1) || E'\n';
  out := out || 'A2 order paid + invoice paid + linked: ' || ((select status from public.subscription_orders where id = oid2) = 'paid' and (select i.status from public.invoices i join public.subscription_orders o on o.invoice_id = i.id where o.id = oid2) = 'paid') || E'\n';
  out := out || 'A3 customer notified: ' || exists (select 1 from public.notifications where user_id = ua and type = 'sub_activated') || E'\n';
  out := out || 'A4 confirming twice is refused: ' || (public.sub_order_confirm(oid2)->>'error' = 'not_pending') || E'\n';
  r := public.sub_admin_grant(ub, pl, 2);
  out := out || 'A5 owner grant gives 2 months: ' || ((r->>'ok')::boolean and exists (select 1 from public.subscriptions where user_id = ub and plan_id = pl and ends_at between now() + interval '58 days' and now() + interval '62 days')) || E'\n';
  out := out || 'A6 owner grant rejects 0 months: ' || (public.sub_admin_grant(ub, pl, 0)->>'error' = 'bad_term') || E'\n';

  -- 100% off = instant free
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  r := public.sub_checkout(pl, 1, 'ALL100');
  out := out || 'F1 100% code renews at once, no invoice: ' || ((r->>'status') = 'paid' and exists (select 1 from public.subscriptions where user_id = ub and plan_id = pl and ends_at > now() + interval '85 days') and (select invoice_id from public.subscription_orders where id = (r->>'order_id')::uuid) is null) || E'\n';

  -- cancel gives code back
  perform set_config('request.jwt.claims', json_build_object('sub', ua, 'role', 'authenticated')::text, true);
  r := public.sub_checkout(pl, 6, 'HALF');
  oid := (r->>'order_id')::uuid;
  out := out || 'X1 order with percent code at 6 months = 250: ' || ((r->>'total')::numeric = 250) || E'\n';
  r := public.sub_order_cancel(oid);
  out := out || 'X2 customer cancel works, code returns: ' || ((r->>'ok')::boolean and (select uses from public.promo_codes where code = 'HALF') = 0) || E'\n';
  out := out || 'X3 cancelling again refused: ' || (public.sub_order_cancel(oid)->>'error' = 'not_pending') || E'\n';

  -- expiry cron
  update public.subscriptions set ends_at = now() - interval '1 hour' where user_id = ub and plan_id = pl;
  update public.subscriptions set ends_at = now() + interval '3 days' where user_id = ua and plan_id = pl;
  perform public.sub_expire();
  out := out || 'E1 ended subscription closed + user told: ' || ((select status from public.subscriptions where user_id = ub and plan_id = pl) = 'expired' and exists (select 1 from public.notifications where user_id = ub and type = 'sub_expired')) || E'\n';
  out := out || 'E2 expiring-soon warning sent once: ' || (public.sub_expire() is null and (select count(*) from public.notifications where user_id = ua and type = 'sub_expiring') = 1) || E'\n';
  out := out || 'E3 cron job scheduled: ' || exists (select 1 from cron.job where jobname = 'ibtikar-sub-expire') || E'\n';

  -- throttle on guessing
  perform set_config('request.jwt.claims', json_build_object('sub', ub, 'role', 'authenticated')::text, true);
  delete from public.security_rate where k = 'promo:' || ub::text;
  ok := true; for n in 1..20 loop ok := ok and (public.sub_quote(pl, 1, 'GUESS'||n)->>'error' = 'code_invalid'); end loop;
  out := out || 'T1 20 wrong guesses answered: ' || ok || E'\n';
  out := out || 'T2 21st guess throttled (and counter survives): ' || (public.sub_quote(pl, 1, 'GUESS99')->>'error' = 'rate_limited' and public.sub_quote(pl, 1, 'GUESS100')->>'error' = 'rate_limited') || E'\n';

  raise exception E'SUBSCRIPTIONS TEST RESULT\n%', out;
end $t$;
