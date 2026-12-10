#!/usr/bin/env bash
# Smart-assistants SQL tests. They run on a THROWAWAY local Postgres 13+ (never on a real project): a fresh database gets a small replica of the
# Supabase pieces the migration touches (shim.sql), a few accounts (assistants.seed.sql), the migration itself, and then the checks.
#   PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres tests/sql/local/run-assistants.sh
# Prints only the failures and the total; exits 1 when anything fails.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../../.." && pwd)"
DB="${DB:-ibk_assistants_test}"
MIG="${MIG:-$ROOT/supabase/migrations/20261211000000_assistant_links.sql}"
MIG2="${MIG2:-$ROOT/supabase/migrations/20261212000000_assistant_oauth.sql}"
MIG3="${MIG3:-$ROOT/supabase/migrations/20261213000000_user_service_access.sql}"
P="psql -X -q"
$P -d postgres -v ON_ERROR_STOP=1 -c "drop database if exists $DB" -c "create database $DB" >/dev/null || { echo "cannot create the scratch database"; exit 1; }
for f in "$HERE/shim.sql" "$HERE/assistants.seed.sql" "$MIG" "$MIG2" "$MIG3"; do
  out=$($P -d "$DB" -v ON_ERROR_STOP=1 -f "$f" 2>&1) || { echo "LOAD FAILED: $f"; echo "$out" | grep -v '^NOTICE' | head -15; exit 1; }
done
out=$($P -d "$DB" -v ON_ERROR_STOP=1 -f "$HERE/assistants.test.sql" 2>&1); rc=$?
echo "$out" | grep -v '^NOTICE\|^CONTEXT: *PL/pgSQL function chk\|^$' | head -30
# the OAuth migration's checks run in the same database, after the link tests (they reuse its helpers and its accounts)
out2=$($P -d "$DB" -v ON_ERROR_STOP=1 -f "$HERE/oauth.test.sql" 2>&1); rc2=$?
echo "$out2" | grep -v '^NOTICE\|^CONTEXT: *PL/pgSQL function chk\|^$' | head -30
[ "$rc2" = 0 ] || rc=$rc2
# opening a service for one user (20261213000000): same database, after the two files above
out3=$($P -d "$DB" -v ON_ERROR_STOP=1 -f "$HERE/access.test.sql" 2>&1); rc3=$?
echo "$out3" | grep -v '^NOTICE\|^CONTEXT: *PL/pgSQL function chk\|^$' | head -30
[ "$rc3" = 0 ] || rc=$rc3
$P -d "$DB" -v ON_ERROR_STOP=1 -f "$MIG3" >/dev/null 2>&1 && ok4=true || ok4=false
$P -d "$DB" -q -c "insert into res(name, ok) values ('the service-access migration can run a second time', $ok4)"
# the OAuth file must be safe to run twice, and must stop (changing nothing) when a site already holds a name it reserves
$P -d "$DB" -v ON_ERROR_STOP=1 -f "$MIG2" >/dev/null 2>&1 && ok2=true || ok2=false
$P -d "$DB" -q -c "insert into res(name, ok) values ('the OAuth migration can run a second time', $ok2)"
$P -d "$DB" -q -c "insert into public.websites (name, slug) values ('clash', 'oauth')"
$P -d "$DB" -v ON_ERROR_STOP=1 -f "$MIG2" >/dev/null 2>&1 && ok3=false || ok3=true
$P -d "$DB" -q -c "insert into res(name, ok) values ('the OAuth migration refuses to run while a site holds the name oauth', $ok3)" -c "delete from public.websites where slug = 'oauth'"
$P -d "$DB" -q -c "insert into res(name, ok) values ('and the reserved list is unchanged after the refusal and the re-run', public.reserved_slugs() @> array['mcp','oauth','khatm'] and cardinality(public.reserved_slugs()) = 36)"
$P -d "$DB" -At -c "select 'passed ' || count(*) filter (where ok) || ' / ' || count(*) from res" \
  -c "select 'FAIL: ' || name || coalesce('  -> ' || left(detail, 300), '') from res where not ok order by n"
bad=$($P -d "$DB" -At -c "select count(*) from res where not ok")
$P -d postgres -c "drop database if exists $DB" >/dev/null
[ "$rc" = 0 ] && [ "$bad" = 0 ]
