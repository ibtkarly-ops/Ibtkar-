#!/usr/bin/env bash
# Runs the migration + db-test.sql against a throw-away Postgres. Usage: PGHOST=… PGPORT=… tests/db.sh
set -euo pipefail
cd "$(dirname "$0")"
export PGHOST="${PGHOST:-/var/tmp/mtpg}" PGPORT="${PGPORT:-54329}" PGUSER="${PGUSER:-postgres}"
psql -qc "drop database if exists mtajer_test" -c "create database mtajer_test" >/dev/null
export PGDATABASE=mtajer_test
psql -q -v ON_ERROR_STOP=1 -f db-stub.sql >/dev/null
for f in ../supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null; done
# idempotency: the migrations must be re-runnable (and re-running one must not strip another's grants)
for f in ../supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -f "$f" >/dev/null; done
psql -q -v ON_ERROR_STOP=1 -f db-test.sql 2>&1 | sed -e 's/^psql:[^ ]* //' | grep -E "ok  -|FAIL|ERROR|PASSED|DETAIL|CONTEXT" || true
