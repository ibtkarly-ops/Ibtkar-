-- Live test of the limits on the public (anon-executable) endpoints — migration 20261203014000. Rolls back everything (ends in RAISE EXCEPTION).
-- Run with a privileged session (SQL editor / MCP execute_sql). Expect every line to end in "true".
do $t$
declare s record; r json; n int; ok boolean; out text := ''; ph text; before int; cnt int;
begin
  select slug into s from public.khatm_shops order by created_at limit 1;
  if s.slug is null then raise exception 'NO_SHOP: create a khatm shop first'; end if;
  select count(*) into before from public.khatm_customers;
  out := out || 'G1 anon can still run khatm_card/khatm_join: ' || (has_function_privilege('anon','public.khatm_card(text,text)','execute') and has_function_privilege('anon','public.khatm_join(text,text,text)','execute')) || E'\n';
  out := out || 'G2 anon/authenticated cannot run the sec_req_ip helper: ' || (not has_function_privilege('anon','public.sec_req_ip()','execute') and not has_function_privilege('authenticated','public.sec_req_ip()','execute')) || E'\n';
  perform set_config('request.headers','{}',true);
  for n in 1..45 loop perform public.khatm_card(s.slug,'0911111111'); end loop;
  out := out || 'N1 no address header => no per-address limit (45 lookups answered): true' || E'\n';
  perform set_config('request.headers','{"x-forwarded-for":"203.0.113.9, 10.0.0.1"}',true);
  ok := true; for n in 1..40 loop begin perform public.khatm_card(s.slug,'0911111111'); exception when others then ok := false; end; end loop;
  out := out || 'C1 first 40 lookups from one address answered: ' || ok || E'\n';
  begin perform public.khatm_card(s.slug,'0911111111'); ok := false; exception when others then ok := sqlerrm = 'rate_limited'; end;
  out := out || 'C2 41st lookup refused (rate_limited): ' || ok || E'\n';
  perform set_config('request.headers','{"cf-connecting-ip":"198.51.100.7"}',true);
  begin perform public.khatm_card(s.slug,'0911111111'); ok := true; exception when others then ok := false; end;
  out := out || 'C3 a different address is unaffected: ' || ok || E'\n';
  r := public.khatm_card('no-such-shop-xyz','0911111111');
  out := out || 'C4 unknown shop still returns null: ' || (r is null) || E'\n';
  perform set_config('request.headers','{"cf-connecting-ip":"198.51.100.30"}',true);
  ok := true;
  for n in 1..15 loop
    ph := '09' || lpad((10000000 + n * 7919)::text, 8, '0');
    begin r := public.khatm_join(s.slug,'Rollback '||n,ph); ok := ok and (r->>'name') = 'Rollback '||n; exception when others then ok := false; end;
  end loop;
  out := out || 'J1 first 15 joins from one address work: ' || ok || E'\n';
  begin perform public.khatm_join(s.slug,'Flood','0922222222'); ok := false; exception when others then ok := sqlerrm = 'rate_limited'; end;
  out := out || 'J2 16th join refused (rate_limited): ' || ok || E'\n';
  out := out || 'J3 exactly 15 customers created, none by the refused call: ' || ((select count(*) from public.khatm_customers) = before + 15) || E'\n';
  perform set_config('request.headers','{"cf-connecting-ip":"198.51.100.31"}',true);
  begin r := public.khatm_join(s.slug,'Other address','0933333333'); ok := (r->>'name') is not null; exception when others then ok := false; end;
  out := out || 'J4 another address can still join: ' || ok || E'\n';
  select count(*) into cnt from public.security_events where kind = 'scan.bad_key';
  out := out || 'B1 wrong key returns an empty list: ' || (public.sec_blocklist('definitely-wrong-key-123456') = '{}'::text[]) || E'\n';
  out := out || 'B2 null key returns an empty list: ' || (public.sec_blocklist(null) = '{}'::text[]) || E'\n';
  perform public.sec_blocklist('');
  out := out || 'B3 only the non-empty wrong key was traced (+1 event): ' || ((select count(*) from public.security_events where kind = 'scan.bad_key') = cnt + 1) || E'\n';
  raise exception E'RESULT\n%', out;
end $t$;
