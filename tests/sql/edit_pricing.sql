-- Phase A flow test (run with execute_sql; everything is rolled back by the final RAISE).
-- Replace the three ids with a real customer, the customer's site and a super admin.
do $$
declare
  c uuid := '62d97708-baae-4ca6-9a24-fdcefa05157b';      -- customer
  s uuid := '0a668e15-ed1d-4250-96db-2f98fc2a0377';      -- customer's site
  a uuid := 'b7789496-689c-4b7b-a812-b5d19ea47985';      -- super admin
  m1 uuid; m2 uuid; m3 uuid; m4 uuid; p1 uuid; v int; r text; e text; out text := '';
  cleared_before boolean; cleared_after boolean; n int;
begin
  -- helper: act as a user
  -- (set_config is local to the transaction; role switches are done with EXECUTE)
  cleared_before := public.site_payment_cleared(s);

  -- the gateway (service role) writes the proposals
  insert into public.modification_requests(website_id, user_id, description, kind, status, level, estimated_price, final_price, price_breakdown, scope, proposal)
  values (s, c, 'make the hero green', 'ai', 'proposed', 'simple', 25, 25, '[{"kind":"design","units":1,"unit":25,"amount":25}]', '{"design":1}', '{"patch":{"brief":{"color":"#16a34a"}}}') returning id into m1;
  insert into public.modification_requests(website_id, user_id, description, kind, status, level, estimated_price, final_price, needs_admin, proposal)
  values (s, c, 'redesign everything', 'ai', 'analyzing', 'advanced', 340, null, true, '{"patch":{"redesign":true}}') returning id into m2;
  insert into public.modification_requests(website_id, user_id, description, kind, status, level, estimated_price, final_price, proposal)
  values (s, c, 'explain only', 'ai', 'proposed', 'simple', 0, 0, '{"patch":{}}') returning id into m3;
  insert into public.modification_requests(website_id, user_id, description, kind, status, level, estimated_price, final_price, proposal, created_at)
  values (s, c, 'old one', 'ai', 'proposed', 'simple', 10, 10, '{"patch":{}}', now() - interval '8 days') returning id into m4;
  select coalesce(max(version), 0) into v from public.website_versions where website_id = s;
  if v = 0 then insert into public.website_versions(website_id, version, snapshot, note) values (s, 1, '{}'::jsonb, 'test') ; v := 1; end if;

  -- ===== customer =====
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin insert into public.modification_requests(website_id, user_id, description, kind, status) values (s, c, 'forged', 'ai', 'proposed'); out := out || 'FORGE_OK! '; exception when others then out := out || 'forge_blocked '; end;
  begin insert into public.modification_requests(website_id, user_id, description, estimated_price) values (s, c, 'forged price', 1); out := out || 'PRICE_FORGE_OK! '; exception when others then out := out || 'price_forge_blocked '; end;
  insert into public.modification_requests(website_id, user_id, description) values (s, c, 'manual request still allowed'); out := out || 'manual_ok ';
  update public.modification_requests set status = 'paid' where id = m1; get diagnostics n = row_count; out := out || 'direct_update_rows=' || n || ' ';
  begin perform public.edit_mark_applied(m1, v); out := out || 'APPLY_EARLY! '; exception when others then out := out || 'early:' || sqlerrm || ' '; end;
  r := public.edit_accept(m1); out := out || 'accept1=' || r || ' ';
  begin perform public.edit_mark_applied(m1, v); out := out || 'APPLY_UNPAID! '; exception when others then out := out || 'unpaid:' || sqlerrm || ' '; end;
  begin perform public.edit_accept(m2); out := out || 'ACCEPT_NO_PRICE! '; exception when others then out := out || 'm2:' || sqlerrm || ' '; end;
  begin perform public.edit_accept(m4); out := out || 'ACCEPT_EXPIRED! '; exception when others then out := out || 'm4:' || sqlerrm || ' '; end;
  r := public.edit_accept(m3); out := out || 'accept_free=' || r || ' applicable_free=' || public.edit_applicable(m3) || ' ';
  begin perform public.edit_admin_price(m2, 1); out := out || 'CUSTOMER_PRICED! '; exception when others then out := out || 'cust_price:' || sqlerrm || ' '; end;
  begin perform public.admin_set_edit_price('text', 0); out := out || 'CUSTOMER_RULE! '; exception when others then out := out || 'cust_rule:' || sqlerrm || ' '; end;
  begin perform public.admin_record_edit_payment(m1, 25); out := out || 'CUSTOMER_PAID_SELF! '; exception when others then out := out || 'cust_pay:' || sqlerrm || ' '; end;

  -- ===== super admin =====
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin perform public.edit_accept(m1); out := out || 'STAFF_CONSENT! '; exception when others then out := out || 'staff_accept:' || sqlerrm || ' '; end;
  p1 := public.admin_record_edit_payment(m1, 25, 'cash', 'R-1', null); out := out || 'payment_recorded ';
  perform public.admin_review_payment(p1, 'approve', 25);
  select status into r from public.modification_requests where id = m1; out := out || 'after_pay=' || r || ' ';
  perform public.edit_admin_price(m2, 150, 'confirmed'); select status || '/' || final_price into r from public.modification_requests where id = m2; out := out || 'm2_priced=' || r || ' ';
  perform public.admin_set_edit_price('banner', 12.5, 3); select unit || '/' || cap into r from public.edit_price_rules where kind = 'banner'; out := out || 'rule=' || r || ' ';
  select count(*) into n from public.edit_price_history where kind = 'banner'; out := out || 'history=' || n || ' ';

  -- ===== customer again =====
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  out := out || 'applicable_paid=' || public.edit_applicable(m1) || ' ';
  begin perform public.edit_mark_applied(m1, 999999); out := out || 'BAD_VERSION_OK! '; exception when others then out := out || 'badv:' || sqlerrm || ' '; end;
  perform public.edit_mark_applied(m1, v); select status || '/' || applied_version into r from public.modification_requests where id = m1; out := out || 'applied=' || r || ' ';
  begin perform public.edit_cancel(m1); out := out || 'CANCEL_DONE! '; exception when others then out := out || 'cancel_done:' || sqlerrm || ' '; end;
  r := public.edit_accept(m2); out := out || 'accept2=' || r || ' ';
  perform public.edit_cancel(m2); select status into r from public.modification_requests where id = m2; out := out || 'm2=' || r || ' ';
  execute 'reset role';

  cleared_after := public.site_payment_cleared(s);
  out := out || 'site_gate_unchanged=' || (cleared_before is not distinct from cleared_after);
  select count(*) into n from public.notifications where user_id = c and type in ('edit_paid','edit_quoted') and created_at > now() - interval '1 minute';
  out := out || ' customer_notes=' || n;
  raise exception 'RESULT %', out;
end $$;
