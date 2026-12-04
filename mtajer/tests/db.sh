#!/usr/bin/env bash
# Runs the migration + db-test.sql against a throw-away Postgres. Usage: PGHOST=… PGPORT=… tests/db.sh
set -euo pipefail
cd "$(dirname "$0")"
export PGHOST="${PGHOST:-/var/tmp/mtpg}" PGPORT="${PGPORT:-54329}" PGUSER="${PGUSER:-postgres}"
psql -qc "drop database if exists mtajer_test" -c "create database mtajer_test" >/dev/null
export PGDATABASE=mtajer_test
psql -q -v ON_ERROR_STOP=1 -f db-stub.sql >/dev/null
psql -q -v ON_ERROR_STOP=1 -f ../supabase/migrations/20261204000000_mtajer_core.sql >/dev/null
# idempotency: the migration must be re-runnable
psql -q -v ON_ERROR_STOP=1 -f ../supabase/migrations/20261204000000_mtajer_core.sql >/dev/null
psql -q -v ON_ERROR_STOP=1 -f db-test.sql 2>&1 | sed -e 's/^psql:[^ ]* //' | grep -E "ok  -|FAIL|ERROR|PASSED|DETAIL|CONTEXT" || true
