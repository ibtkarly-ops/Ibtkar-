-- IBTIKAR SECURITY CORE — incident response (propose → approve → execute → rollback), IP blocks, site quarantine, detection rules, retention, cron.
-- Principles taken from the brief:
--   * graduated response: a temporary IP block is the only thing that can happen without a person, and only on VERIFIED evidence
--   * critical actions (suspend / quarantine a site, lock a user) need a Super Admin; everything is logged and reversible where it can be
--   * one site is isolated at a time — no action here can target "all customers"

create table public.site_quarantine (
  id             bigint generated always as identity primary key,
  website_id     uuid not null references public.websites(id) on delete cascade,
  action_id      bigint references public.security_actions(id) on delete set null,
  slug           text not null,
  html           text not null,
  hash           text,
  published_at   timestamptz,
  prev_status    text,
  quarantined_at timestamptz not null default now(),
  restored_at    timestamptz
);
alter table public.site_quarantine enable row level security;
create policy sq_read on public.site_quarantine for select to authenticated using (public.sec_read());
revoke all on public.site_quarantine from anon, authenticated;
grant select on public.site_quarantine to authenticated;

-- ---------- IP blocks ----------
create or replace function public.sec_is_blocked(p_ip text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.security_blocks b where b.ip = p_ip and b.lifted_at is null and b.expires_at > now());
$$;
revoke all on function public.sec_is_blocked(text) from public;
grant execute on function public.sec_is_blocked(text) to anon, authenticated, service_role;

-- internal: validation + insert (never blocks a private/loopback address, an allow-listed one, or more than 20 automatic blocks an hour)
create or replace function public.sec_block_insert(p_ip text, p_minutes integer, p_reason text, p_event bigint, p_action bigint, p_auto boolean)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_id bigint; v_allow text; v_min integer := least(greatest(coalesce(p_minutes, 15), 1), 10080);
begin
  if p_ip is null or p_ip !~ '^[0-9a-fA-F:.]{3,45}$' then raise exception 'bad_ip'; end if;
  if p_ip ~ '^(127\.|10\.|192\.168\.|169\.254\.|0\.)' or p_ip ~ '^172\.(1[6-9]|2[0-9]|3[01])\.' or p_ip in ('::1', '::') then raise exception 'private_ip'; end if;
  select ps.value into v_allow from public.platform_settings ps where ps.key = 'security.ip_allow';
  if v_allow is not null and p_ip = any (string_to_array(replace(v_allow, ' ', ''), ',')) then raise exception 'allow_listed'; end if;
  if p_auto and (select count(*) from public.security_blocks b where b.automatic and b.created_at > now() - interval '1 hour') >= 20 then raise exception 'auto_block_cap'; end if;
  update public.security_blocks set expires_at = greatest(expires_at, now() + make_interval(mins => v_min))
   where ip = p_ip and lifted_at is null and expires_at > now() returning id into v_id;
  if v_id is not null then return v_id; end if;
  insert into public.security_blocks (ip, reason, event_id, action_id, expires_at, created_by, automatic)
  values (p_ip, left(p_reason, 300), p_event, p_action, now() + make_interval(mins => v_min), auth.uid(), p_auto) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.sec_block_insert(text, integer, text, bigint, bigint, boolean) from public, anon, authenticated;

-- immediate block (a person with security rights, or the detection job on verified evidence); always recorded as an executed action
create or replace function public.sec_block_ip(p_ip text, p_minutes integer, p_reason text, p_event bigint default null, p_auto boolean default false)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_act bigint; v_blk bigint;
begin
  if auth.uid() is not null and not public.sec_write() then raise exception 'forbidden'; end if;
  insert into public.security_actions (event_id, action, target_type, target_id, severity, status, automatic, needs_approval, reason, evidence, proposed_by, decided_by, decided_at, executed_at)
  values (p_event, 'block_ip', 'ip', p_ip, 'medium', 'executed', p_auto, false, left(p_reason, 300), jsonb_build_object('minutes', p_minutes), auth.uid(), auth.uid(), now(), now())
  returning id into v_act;
  begin
    v_blk := public.sec_block_insert(p_ip, p_minutes, p_reason, p_event, v_act, p_auto);
  exception when others then
    update public.security_actions set status = 'failed', result = sqlerrm where id = v_act;
    raise;
  end;
  update public.security_actions set undo = jsonb_build_object('block_id', v_blk) where id = v_act;
  perform public.sec_log('incident.block_ip', 'medium', 'ids', jsonb_build_object('summary', 'IP ' || p_ip || ' blocked ' || p_minutes || ' min: ' || left(coalesce(p_reason, ''), 120), 'block', v_blk, 'automatic', p_auto), null, auth.uid(), p_ip);
  return v_blk;
end $$;
revoke all on function public.sec_block_ip(text, integer, text, bigint, boolean) from public, anon;
grant execute on function public.sec_block_ip(text, integer, text, bigint, boolean) to authenticated, service_role;

create or replace function public.sec_unblock(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare b public.security_blocks;
begin
  if not public.sec_write() then raise exception 'forbidden'; end if;
  update public.security_blocks set lifted_at = now(), lifted_by = auth.uid() where id = p_id and lifted_at is null returning * into b;
  if not found then raise exception 'not_found'; end if;
  if b.action_id is not null then update public.security_actions set status = 'rolled_back', rolled_back_by = auth.uid(), rolled_back_at = now() where id = b.action_id; end if;
  perform public.sec_log('incident.unblock_ip', 'info', 'admin', jsonb_build_object('summary', 'IP ' || b.ip || ' unblocked', 'block', p_id), null, auth.uid(), b.ip);
end $$;
revoke all on function public.sec_unblock(bigint) from public, anon;
grant execute on function public.sec_unblock(bigint) to authenticated;

-- ---------- response workflow ----------
create or replace function public.sec_action_propose(p_action text, p_target text, p_reason text, p_event bigint default null, p_evidence jsonb default '{}'::jsonb, p_auto boolean default false)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v_id bigint; v_type text; v_site uuid; v_sev text;
begin
  if auth.uid() is not null and not public.sec_write() then raise exception 'forbidden'; end if;
  if p_action not in ('block_ip', 'suspend_site', 'quarantine_site', 'lock_user', 'revoke_sessions') then raise exception 'bad_action'; end if;
  v_type := case p_action when 'block_ip' then 'ip' when 'suspend_site' then 'site' when 'quarantine_site' then 'site' else 'user' end;
  if v_type = 'ip' then
    if p_target !~ '^[0-9a-fA-F:.]{3,45}$' then raise exception 'bad_ip'; end if;
  elsif v_type = 'site' then
    select w.id into v_site from public.websites w where w.id = p_target::uuid;
    if v_site is null then raise exception 'site_not_found'; end if;
  else
    if not exists (select 1 from public.profiles pr where pr.id = p_target::uuid) then raise exception 'user_not_found'; end if;
    if exists (select 1 from public.profiles pr where pr.id = p_target::uuid and pr.role = 'super_admin') then raise exception 'protected_account'; end if;
  end if;
  if exists (select 1 from public.security_actions a where a.action = p_action and a.target_id = p_target and a.status = 'proposed') then
    select a.id into v_id from public.security_actions a where a.action = p_action and a.target_id = p_target and a.status = 'proposed' limit 1;
    return v_id;                                                                    -- one open proposal per target
  end if;
  v_sev := case when p_action in ('block_ip', 'revoke_sessions') then 'medium' else 'high' end;
  insert into public.security_actions (event_id, action, target_type, target_id, website_id, severity, status, automatic, needs_approval, reason, evidence, proposed_by)
  values (p_event, p_action, v_type, p_target, v_site, v_sev, 'proposed', p_auto, true, left(p_reason, 300), coalesce(p_evidence, '{}'::jsonb), auth.uid())
  returning id into v_id;
  perform public.sec_log('incident.proposed', v_sev, 'ids', jsonb_build_object('summary', p_action || ' proposed for ' || left(p_target, 60) || ': ' || left(coalesce(p_reason, ''), 150), 'action', v_id), v_site, auth.uid());
  return v_id;
end $$;
revoke all on function public.sec_action_propose(text, text, text, bigint, jsonb, boolean) from public, anon;
grant execute on function public.sec_action_propose(text, text, text, bigint, jsonb, boolean) to authenticated, service_role;

create or replace function public.sec_action_exec(p_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare a public.security_actions; v_undo jsonb; v_prev text; v_pub public.published_sites; v_blk bigint; v_n integer; v_res text; v_owner uuid; v_qid bigint;
begin
  select * into a from public.security_actions where id = p_id;
  begin
    if a.action = 'block_ip' then
      v_blk := public.sec_block_insert(a.target_id, coalesce((a.evidence ->> 'minutes')::integer, 60), a.reason, a.event_id, a.id, false);
      v_undo := jsonb_build_object('block_id', v_blk); v_res := 'blocked';

    elsif a.action = 'suspend_site' then
      select w.status, w.owner_id into v_prev, v_owner from public.websites w where w.id = a.website_id;
      update public.websites set status = 'stopped' where id = a.website_id;
      v_undo := jsonb_build_object('prev_status', v_prev); v_res := 'site suspended';

    elsif a.action = 'quarantine_site' then
      select w.status, w.owner_id into v_prev, v_owner from public.websites w where w.id = a.website_id;
      select * into v_pub from public.published_sites ps where ps.website_id = a.website_id;
      if found then
        insert into public.site_quarantine (website_id, action_id, slug, html, hash, published_at, prev_status)
        values (v_pub.website_id, a.id, v_pub.slug, v_pub.html, v_pub.hash, v_pub.published_at, v_prev) returning id into v_qid;
        delete from public.published_sites where website_id = a.website_id;
      end if;
      update public.websites set status = 'stopped' where id = a.website_id;
      v_undo := jsonb_build_object('prev_status', v_prev, 'quarantine_id', v_qid); v_res := 'published version isolated';

    elsif a.action = 'lock_user' then
      select pr.status into v_prev from public.profiles pr where pr.id = a.target_id::uuid;
      update public.profiles set status = 'suspended' where id = a.target_id::uuid;
      delete from auth.sessions where user_id = a.target_id::uuid;
      v_undo := jsonb_build_object('prev_status', v_prev); v_res := 'user locked, sessions revoked'; v_owner := a.target_id::uuid;

    elsif a.action = 'revoke_sessions' then
      delete from auth.sessions where user_id = a.target_id::uuid;
      get diagnostics v_n = row_count;
      v_res := v_n || ' session(s) revoked (access tokens already issued stay valid until they expire)'; v_owner := a.target_id::uuid;
    else
      raise exception 'bad_action';
    end if;

    update public.security_actions set status = 'executed', executed_at = now(), undo = v_undo, result = v_res where id = p_id;
    if v_owner is not null and a.action in ('suspend_site', 'quarantine_site', 'lock_user') then
      insert into public.notifications (user_id, type, title, body)
      values (v_owner, 'security', 'إجراء أمني على حسابك', 'تم اتخاذ إجراء احترازي (' || a.action || ') وسيتواصل معك فريق الدعم.');
    end if;
    perform public.sec_log('incident.executed', 'medium', 'admin', jsonb_build_object('summary', a.action || ' executed on ' || left(a.target_id, 60) || ' — ' || v_res, 'action', a.id), a.website_id, auth.uid());
    return v_res;
  exception when others then
    update public.security_actions set status = 'failed', result = left(sqlerrm, 300) where id = p_id;
    perform public.sec_log('incident.failed', 'high', 'admin', jsonb_build_object('summary', a.action || ' failed: ' || left(sqlerrm, 200), 'action', a.id), a.website_id, auth.uid());
    return 'failed: ' || sqlerrm;
  end;
end $$;
revoke all on function public.sec_action_exec(bigint) from public, anon, authenticated;

create or replace function public.sec_action_decide(p_id bigint, p_approve boolean, p_note text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare a public.security_actions;
begin
  if not public.sec_write() then raise exception 'forbidden'; end if;
  select * into a from public.security_actions where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if a.status <> 'proposed' then raise exception 'already_decided'; end if;
  if a.action in ('suspend_site', 'quarantine_site', 'lock_user') and not public.is_super() then raise exception 'super_admin_required'; end if;
  if not p_approve then
    update public.security_actions set status = 'rejected', decided_by = auth.uid(), decided_at = now(), result = left(p_note, 300) where id = p_id;
    perform public.sec_log('incident.rejected', 'info', 'admin', jsonb_build_object('summary', a.action || ' rejected', 'action', p_id), a.website_id, auth.uid());
    return 'rejected';
  end if;
  update public.security_actions set status = 'approved', decided_by = auth.uid(), decided_at = now() where id = p_id;
  return public.sec_action_exec(p_id);
end $$;
revoke all on function public.sec_action_decide(bigint, boolean, text) from public, anon;
grant execute on function public.sec_action_decide(bigint, boolean, text) to authenticated;

create or replace function public.sec_action_rollback(p_id bigint, p_note text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare a public.security_actions; q public.site_quarantine; v_res text;
begin
  if not public.sec_write() then raise exception 'forbidden'; end if;
  select * into a from public.security_actions where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if a.status <> 'executed' then raise exception 'not_executed'; end if;
  if a.action in ('suspend_site', 'quarantine_site', 'lock_user') and not public.is_super() then raise exception 'super_admin_required'; end if;
  if a.undo is null then raise exception 'not_reversible'; end if;

  if a.action = 'block_ip' then
    update public.security_blocks set lifted_at = now(), lifted_by = auth.uid() where id = (a.undo ->> 'block_id')::bigint and lifted_at is null;
    v_res := 'unblocked';
  elsif a.action = 'suspend_site' then
    update public.websites set status = coalesce(a.undo ->> 'prev_status', 'draft') where id = a.website_id and status = 'stopped';
    v_res := 'site restored';
  elsif a.action = 'quarantine_site' then
    select * into q from public.site_quarantine where id = (a.undo ->> 'quarantine_id')::bigint and restored_at is null;
    if found then
      insert into public.published_sites (website_id, slug, html, hash, published_at) values (q.website_id, q.slug, q.html, q.hash, coalesce(q.published_at, now()))
        on conflict (website_id) do update set slug = excluded.slug, html = excluded.html, hash = excluded.hash;
      update public.site_quarantine set restored_at = now() where id = q.id;
    end if;
    update public.websites set status = coalesce(a.undo ->> 'prev_status', 'draft') where id = a.website_id and status = 'stopped';
    v_res := 'published version restored';
  elsif a.action = 'lock_user' then
    update public.profiles set status = coalesce(a.undo ->> 'prev_status', 'active') where id = a.target_id::uuid;
    v_res := 'user unlocked (they must sign in again)';
  else
    raise exception 'not_reversible';
  end if;
  update public.security_actions set status = 'rolled_back', rolled_back_by = auth.uid(), rolled_back_at = now(), result = coalesce(left(p_note, 300), v_res) where id = p_id;
  perform public.sec_log('incident.rolled_back', 'info', 'admin', jsonb_build_object('summary', a.action || ' rolled back: ' || v_res, 'action', p_id), a.website_id, auth.uid());
  return v_res;
end $$;
revoke all on function public.sec_action_rollback(bigint, text) from public, anon;
grant execute on function public.sec_action_rollback(bigint, text) to authenticated;

-- ---------- detection ----------
create or replace function public._sec_react_ip(p_ip text, p_reason text, p_event bigint, p_auto boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_auto then perform public.sec_block_ip(p_ip, 60, p_reason, p_event, true); return true; end if;
  perform public.sec_action_propose('block_ip', p_ip, p_reason, p_event, jsonb_build_object('minutes', 60), true);
  return false;
exception when others then
  return false;                                    -- private / allow-listed / capped: the alert stays, nothing is blocked
end $$;
revoke all on function public._sec_react_ip(text, text, bigint, boolean) from public, anon, authenticated;

create or replace function public.sec_detect() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r record; v_ev bigint; v_alerts integer := 0; v_blocks integer := 0; v_stale timestamptz; v_any timestamptz;
begin
  if auth.uid() is not null and not public.sec_write() then raise exception 'forbidden'; end if;

  -- 1) brute force / credential stuffing per IP (failures reported by the sign-in form: alert + proposal; auto-block only when verified)
  for r in select e.ip, sum(e.hits)::integer n, count(distinct e.detail ->> 'email_hash')::integer emails, bool_or(e.verified) ver
           from public.security_events e where e.kind = 'auth.failed' and e.last_at > now() - interval '10 minutes' and e.ip is not null
           group by e.ip having sum(e.hits) >= 8 loop
    v_ev := public.sec_log('ids.bruteforce', 'high', 'ids', jsonb_build_object('summary', r.n || ' failed sign-ins from ' || r.ip || ' in ~10 min', 'failures', r.n, 'emails', r.emails),
                           null, null, r.ip, null, null, null, true, 'ids.bruteforce:' || r.ip);
    v_alerts := v_alerts + 1;
    if r.emails >= 5 then
      perform public.sec_log('ids.credential_stuffing', 'high', 'ids', jsonb_build_object('summary', r.emails || ' different accounts tried from ' || r.ip), null, null, r.ip, null, null, null, true, 'ids.cs:' || r.ip);
    end if;
    if public._sec_react_ip(r.ip, 'brute force / credential stuffing', v_ev, coalesce(r.ver, false) and r.emails >= 5) then v_blocks := v_blocks + 1; end if;
  end loop;

  -- 2) scanners / probes from the firewall layer
  for r in select e.ip, sum(e.hits)::integer n, bool_or(e.verified) ver from public.security_events e
           where e.kind like 'waf.%' and e.last_at > now() - interval '10 minutes' and e.ip is not null group by e.ip having sum(e.hits) >= 20 loop
    v_ev := public.sec_log('ids.scanner_probe', 'medium', 'ids', jsonb_build_object('summary', r.n || ' blocked requests from ' || r.ip || ' in ~10 min'), null, null, r.ip, null, null, null, true, 'ids.probe:' || r.ip);
    v_alerts := v_alerts + 1;
    if public._sec_react_ip(r.ip, 'repeated attack patterns at the firewall', v_ev, coalesce(r.ver, false) and r.n >= 30) then v_blocks := v_blocks + 1; end if;
  end loop;

  -- 3) traffic spike on one site (≥100 hits in 5 min and 8× its own hourly average)
  for r in with cur as (select se.website_id, count(*) c from public.site_events se where se.created_at > now() - interval '5 minutes' group by 1 having count(*) >= 100),
                base as (select se.website_id, count(*)::numeric / (23 * 12) b from public.site_events se
                         where se.created_at between now() - interval '24 hours' and now() - interval '1 hour' group by 1)
           select cur.website_id, cur.c, coalesce(base.b, 0) b from cur left join base using (website_id) where cur.c > 8 * greatest(coalesce(base.b, 0), 1) loop
    perform public.sec_log('ids.traffic_spike', 'medium', 'ids', jsonb_build_object('summary', r.c || ' events in 5 min (normal ≈ ' || round(r.b, 1) || ')'), r.website_id, null, null, null, null, null, true, 'ids.spike:' || r.website_id);
    v_alerts := v_alerts + 1;
  end loop;

  -- 4) repeated permission failures by one signed-in user (client-reported)
  for r in select e.actor_id, sum(e.hits)::integer n from public.security_events e
           where e.kind = 'client.denied' and e.last_at > now() - interval '10 minutes' and e.actor_id is not null group by e.actor_id having sum(e.hits) >= 6 loop
    perform public.sec_log('ids.priv_escalation', 'high', 'ids', jsonb_build_object('summary', r.n || ' refused privileged operations by user ' || r.actor_id), null, r.actor_id, null, null, null, null, true, 'ids.priv:' || r.actor_id);
    v_alerts := v_alerts + 1;
  end loop;

  -- 5) a customer site that stopped answering (3 failed checks in a row)
  for r in select x.website_id from (select u.website_id, u.ok, row_number() over (partition by u.website_id order by u.checked_at desc) rn
                                     from public.uptime_checks u where u.checked_at > now() - interval '30 minutes') x
           where x.rn <= 3 group by x.website_id having count(*) = 3 and bool_and(not x.ok) loop
    perform public.sec_log('monitor.site_down', 'high', 'monitor', jsonb_build_object('summary', 'site is not answering (3 failed checks in a row)'), r.website_id, null, null, null, null, null, true, 'down:' || r.website_id);
    v_alerts := v_alerts + 1;
  end loop;

  -- 6) mass account creation
  if (select count(*) from public.profiles pr where pr.created_at > now() - interval '10 minutes') >= 10 then
    perform public.sec_log('abuse.mass_signup', 'high', 'ids', jsonb_build_object('summary', 'at least 10 accounts created in 10 minutes'), null, null, null, null, null, null, true, 'abuse.signup');
    v_alerts := v_alerts + 1;
  end if;

  -- 7) abnormal AI usage by one account
  for r in select u.user_id, count(*) c from public.ai_usage u where u.created_at > now() - interval '1 hour' and u.user_id is not null group by u.user_id having count(*) >= 150 loop
    perform public.sec_log('abuse.ai_usage', 'medium', 'ids', jsonb_build_object('summary', r.c || ' AI calls in one hour by user ' || r.user_id), null, r.user_id, null, null, null, null, true, 'abuse.ai:' || r.user_id);
    v_alerts := v_alerts + 1;
  end loop;

  -- 8) backups: nothing verified for 26 hours (only once the backup engine exists)
  if to_regclass('public.backup_runs') is not null then
    execute 'select max(verified_at) filter (where status = ''ok''), max(finished_at) from public.backup_runs' into v_stale, v_any;
    if v_stale is null or v_stale < now() - interval '26 hours' then
      perform public.sec_log('backup.stale', 'high', 'backup', jsonb_build_object('summary', case when v_stale is null then 'no verified backup exists yet' else 'last verified backup is older than 26 hours' end), null, null, null, null, null, null, true, 'backup.stale');
      v_alerts := v_alerts + 1;
    end if;
  end if;

  return jsonb_build_object('alerts', v_alerts, 'auto_blocks', v_blocks, 'at', now());
end $$;
revoke all on function public.sec_detect() from public, anon;
grant execute on function public.sec_detect() to authenticated, service_role;

-- ---------- retention ----------
create or replace function public.sec_purge() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a integer; b integer; c integer; d integer;
begin
  if auth.uid() is not null and not public.sec_write() then raise exception 'forbidden'; end if;
  delete from public.security_events where (severity in ('info', 'low') and last_at < now() - interval '90 days')
     or (severity = 'medium' and last_at < now() - interval '180 days') or (severity in ('high', 'critical') and last_at < now() - interval '730 days');
  get diagnostics a = row_count;
  delete from public.security_rate where win_start < now() - interval '1 day'; get diagnostics b = row_count;
  delete from public.security_blocks where expires_at < now() - interval '30 days'; get diagnostics c = row_count;
  delete from public.notifications where type = 'security' and created_at < now() - interval '90 days'; get diagnostics d = row_count;
  return jsonb_build_object('events', a, 'rate', b, 'blocks', c, 'notifications', d);
end $$;
revoke all on function public.sec_purge() from public, anon;
grant execute on function public.sec_purge() to authenticated, service_role;

-- ---------- schedule ----------
select cron.schedule('ibtikar-sec-detect', '*/5 * * * *', 'select public.sec_detect()');
select cron.schedule('ibtikar-sec-scan', '10 3 * * *', $$select public.sec_run_scan('db', 'cron')$$);
select cron.schedule('ibtikar-sec-purge', '40 3 * * *', 'select public.sec_purge()');
