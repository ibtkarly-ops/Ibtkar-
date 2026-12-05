#!/usr/bin/env bash
# Restores a dump-cloud.sh backup into a SELF-HOSTED Supabase. Run on the VPS. Target must be EMPTY (fresh install).
#   NEW_DB_URL='postgresql://postgres:<POSTGRES_PASSWORD>@127.0.0.1:5432/postgres' bash vps/scripts/restore-selfhosted.sh backup/
set -euo pipefail
: "${NEW_DB_URL:?set NEW_DB_URL}"; dir="${1:?usage: restore-selfhosted.sh BACKUPDIR}"
( cd "$dir" && sha256sum -c SHA256SUMS )
n=$(psql "$NEW_DB_URL" -At -c "select count(*) from information_schema.tables where table_schema='public'")
[ "$n" = "0" ] || { echo "REFUSING: target already has $n public tables (restore only into a fresh Supabase)"; exit 1; }
pg_restore -d "$NEW_DB_URL" --no-owner --no-privileges --exit-on-error "$dir/public.dump"
pg_restore -d "$NEW_DB_URL" --no-owner --data-only --disable-triggers "$dir/auth.dump"
pg_restore -d "$NEW_DB_URL" --no-owner --data-only --disable-triggers "$dir/storage-meta.dump"
echo "restored. Next: copy-storage.mjs, deploy Edge Functions, recreate cron jobs from cron-jobs.txt, then verify."
