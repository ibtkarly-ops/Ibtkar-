-- Applied live via MCP: indexes for all uncovered public FKs (22) + 30-day retention for uptime_checks (cron 03:50 UTC).
-- Also adjusted sec_overview scoring (low events no longer add risk; medium capped at 3) — see live function.
do $$
declare r record;
begin
  for r in select c.conrelid::regclass as tbl, c.conname, c.conkey, c.conrelid from pg_constraint c
    join pg_namespace ns on ns.oid=c.connamespace where c.contype='f' and ns.nspname='public'
    and not exists (select 1 from pg_index i where i.indrelid=c.conrelid and (i.indkey::int2[])[0:array_length(c.conkey,1)-1]=c.conkey)
  loop
    execute format('create index if not exists %I on %s (%s)', left(r.conname,55)||'_ix', r.tbl,
      (select string_agg(quote_ident(a.attname), ',' order by k.ord) from unnest(r.conkey) with ordinality k(attnum,ord)
         join pg_attribute a on a.attrelid=r.conrelid and a.attnum=k.attnum));
  end loop;
end $$;
create or replace function public.uptime_purge() returns integer language plpgsql security definer set search_path='' as $$
declare n int; begin delete from public.uptime_checks where checked_at < now()-interval '30 days'; get diagnostics n=row_count; return n; end $$;
revoke all on function public.uptime_purge() from public, anon, authenticated;
select cron.schedule('ibtikar-uptime-purge','50 3 * * *','select public.uptime_purge()');
