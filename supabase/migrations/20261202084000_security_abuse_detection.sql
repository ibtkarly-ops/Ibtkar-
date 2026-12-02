-- Flood / spam detection on the public intake tables (bookings, quotes, orders). The edge functions already refuse bursts (30 per site per
-- minute, 5 per tab session per 10 minutes); this looks at what was actually SAVED and reports a site that is being hammered, so the owner
-- of the platform sees it in the Security Center without redeploying those functions.
-- Evidence is the database's own rows (verified); one event per site/table/hour. It reports only — it never blocks anything by itself.
create or replace function public.sec_detect_abuse(p_threshold integer default 20, p_window interval default interval '10 minutes') returns integer
language plpgsql security definer set search_path = '' as $$
declare r record; v_n integer := 0; v_tbl text;
begin
  if auth.uid() is not null then raise exception 'forbidden'; end if;       -- cron / service only
  foreach v_tbl in array array['site_bookings', 'site_quotes', 'site_orders'] loop
    for r in execute format($q$
        select website_id, count(*)::integer n, count(distinct customer_phone)::integer phones, count(distinct session)::integer sessions
          from public.%I where created_at > now() - $1 group by website_id having count(*) >= $2$q$, v_tbl) using p_window, p_threshold loop
      perform public.sec_log('abuse.intake_flood', case when r.n >= p_threshold * 2 then 'medium' else 'low' end, 'monitor',
        jsonb_build_object('summary', r.n || ' ' || v_tbl || ' rows in ' || p_window::text || ' (' || r.phones || ' phone numbers, ' || r.sessions || ' sessions)', 'table', v_tbl, 'count', r.n, 'phones', r.phones, 'sessions', r.sessions),
        r.website_id, null, null, null, null, null, true, 'abuse.intake_flood:' || r.website_id || ':' || v_tbl || ':' || to_char(now(), 'YYYYMMDDHH24'));
      v_n := v_n + 1;
    end loop;
  end loop;
  return v_n;
end $$;
revoke all on function public.sec_detect_abuse(integer, interval) from public, anon, authenticated;
grant execute on function public.sec_detect_abuse(integer, interval) to service_role;

select cron.unschedule('ibtikar-sec-abuse') where exists (select 1 from cron.job where jobname = 'ibtikar-sec-abuse');
select cron.schedule('ibtikar-sec-abuse', '*/10 * * * *', $$select public.sec_detect_abuse()$$);
