-- Found by a real rollback test: undoing "suspend / quarantine a published site" failed with `contract_pending`, because the publish gate
-- (contract + payment cleared) also fires when a site goes back from `stopped` to `published`. Restoring what was live is not a new publish,
-- so the gate steps aside ONLY while sec_action_rollback sets a transaction-local flag (it cannot be set from the API).
create or replace function public.ws_publish_gate() returns trigger
language plpgsql security definer set search_path = 'public' as $$
declare v_block text;
begin
  if current_setting('ibtikar.sec_restore', true) = 'on' then return new; end if;
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    v_block := public.site_publish_block(new.id);
    if v_block is not null then raise exception '%', v_block; end if;
  end if;
  return new;
end $$;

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
  perform set_config('ibtikar.sec_restore', 'on', true);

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
  perform set_config('ibtikar.sec_restore', 'off', true);
  update public.security_actions set status = 'rolled_back', rolled_back_by = auth.uid(), rolled_back_at = now(), result = coalesce(left(p_note, 300), v_res) where id = p_id;
  perform public.sec_log('incident.rolled_back', 'info', 'admin', jsonb_build_object('summary', a.action || ' rolled back: ' || v_res, 'action', p_id), a.website_id, auth.uid());
  return v_res;
end $$;
revoke all on function public.sec_action_rollback(bigint, text) from public, anon;
grant execute on function public.sec_action_rollback(bigint, text) to authenticated;
