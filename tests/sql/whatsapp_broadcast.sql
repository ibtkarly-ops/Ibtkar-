-- Runs inside one DO block and ALWAYS rolls back (raises at the end). Apply the migration first.
-- Result is the exception message: 'OK ...' on success, 'FAIL ...' otherwise.
do $t$
declare adm uuid; u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); bid uuid; r jsonb; n int; res text := ''; ok boolean;
begin
  select id into adm from public.profiles where role = 'super_admin' and status = 'active' limit 1;
  assert adm is not null, 'no super admin to test with';
  assert public.norm_phone('0912345678') = '+218912345678', 'norm 09..';
  assert public.norm_phone('+218 91 234 5678') = '+218912345678', 'norm +218 spaces';
  assert public.norm_phone('00218912345678') = '+218912345678', 'norm 00';
  assert public.norm_phone('912345678') = '+218912345678', 'norm 9..';
  assert public.norm_phone('123') is null and public.norm_phone('abc') is null and public.norm_phone('') is null and public.norm_phone('+0123456789') is null, 'norm rejects junk';
  insert into auth.users (id, email, aud, role, raw_user_meta_data) values
    (u1, 't1-' || u1 || '@test.invalid', 'authenticated', 'authenticated', '{"full_name":"Ali","phone":"0922222222"}'),
    (u2, 't2-' || u2 || '@test.invalid', 'authenticated', 'authenticated', '{"full_name":"Omar","phone":"0933333333","wa_ok":false}');
  assert (select phone from public.profiles where id = u1) = '+218922222222', 'trigger stores normalised phone';
  assert (select wa_ok from public.profiles where id = u2) = false, 'trigger stores wa_ok=false';
  begin update public.profiles set phone = '12345' where id = u1; assert false, 'bad phone accepted'; exception when check_violation then null; end;

  -- as admin
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;
  r := public.admin_wa_counts();
  assert (r->'all'->>'ready')::int >= 1, 'counts ready';
  assert (r->'all'->>'opted_out')::int >= 1, 'counts opted_out';
  bid := public.admin_wa_create('اختبار', 'مرحبا {name}', 'all');
  assert exists (select 1 from public.wa_recipients where broadcast_id = bid and user_id = u1), 'opted-in customer is a recipient';
  assert not exists (select 1 from public.wa_recipients where broadcast_id = bid and user_id = u2), 'opted-out customer is NOT a recipient';
  perform public.admin_wa_mark(bid, u1, true);
  assert (select sent_at from public.wa_recipients where broadcast_id = bid and user_id = u1) is not null, 'mark sent';
  assert not exists (select 1 from public.wa_recipients where broadcast_id = bid and user_id = adm), 'admins are never in a customer audience';
  begin perform public.admin_wa_create('x', repeat('a', 1501), 'all'); assert false, 'oversize body accepted'; exception when check_violation then null; end;
  begin perform public.admin_wa_create('x', 'y', 'everyone'); assert false, 'bad audience accepted'; exception when check_violation then null; end;

  -- as a plain customer
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u1, 'role', 'authenticated')::text, true);
  set local role authenticated;
  ok := false; begin perform public.admin_wa_create('x', 'y', 'all'); exception when others then ok := sqlerrm = 'forbidden'; end; assert ok, 'customer cannot create broadcast';
  ok := false; begin perform public.admin_wa_counts(); exception when others then ok := sqlerrm = 'forbidden'; end; assert ok, 'customer cannot read counts';
  ok := false; begin perform public.admin_wa_mark(bid, u1, false); exception when others then ok := sqlerrm = 'forbidden'; end; assert ok, 'customer cannot mark';
  select count(*) into n from public.wa_recipients; assert n = 0, 'customer sees no recipients (RLS)';
  select count(*) into n from public.wa_broadcasts; assert n = 0, 'customer sees no broadcasts (RLS)';
  assert public.set_my_phone('0944444444') = '+218944444444', 'customer can set own phone';
  ok := false; begin perform public.set_my_phone('nope'); exception when others then ok := sqlerrm = 'invalid_phone'; end; assert ok, 'invalid phone rejected';
  ok := false; begin perform public.wa_aud(u1, 'all'); exception when insufficient_privilege then ok := true; end; assert ok, 'internal helper not callable by users';
  reset role;
  raise exception 'OK all whatsapp checks passed';
end $t$;
