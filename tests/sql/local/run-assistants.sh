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
P="psql -X -q"
$P -d postgres -v ON_ERROR_STOP=1 -c "drop database if exists $DB" -c "create database $DB" >/dev/null || { echo "cannot create the scratch database"; exit 1; }
for f in "$HERE/shim.sql" "$HERE/assistants.seed.sql" "$MIG"; do
  out=$($P -d "$DB" -v ON_ERROR_STOP=1 -f "$f" 2>&1) || { echo "LOAD FAILED: $f"; echo "$out" | grep -v '^NOTICE' | head -15; exit 1; }
done
out=$($P -d "$DB" -v ON_ERROR_STOP=1 -f "$HERE/assistants.test.sql" 2>&1); rc=$?
echo "$out" | grep -v '^NOTICE\|^CONTEXT: *PL/pgSQL function chk\|^$' | head -30
$P -d "$DB" -At -c "select 'passed ' || count(*) filter (where ok) || ' / ' || count(*) from res" \
  -c "select 'FAIL: ' || name || coalesce('  -> ' || left(detail, 300), '') from res where not ok order by n"
bad=$($P -d "$DB" -At -c "select count(*) from res where not ok")
$P -d postgres -c "drop database if exists $DB" >/dev/null
[ "$rc" = 0 ] && [ "$bad" = 0 ]
