#!/usr/bin/env bash
# Backs up the CURRENT Supabase Cloud project (read-only on the source). Run from any machine with postgresql-client 15+.
#   CLOUD_DB_URL='postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres' bash vps/scripts/dump-cloud.sh backup/
set -euo pipefail
: "${CLOUD_DB_URL:?set CLOUD_DB_URL (Project Settings > Database > Connection string, session mode)}"
out="${1:?usage: dump-cloud.sh OUTDIR}"; mkdir -p "$out"; chmod 700 "$out"
echo "1/4 public schema (structure + data)"
pg_dump "$CLOUD_DB_URL" --no-owner --no-privileges --schema=public -Fc -f "$out/public.dump"
echo "2/4 auth users + identities (data only: password hashes included, keep this file secret)"
pg_dump "$CLOUD_DB_URL" --no-owner --data-only --table=auth.users --table=auth.identities -Fc -f "$out/auth.dump"
echo "3/4 storage metadata (buckets + objects rows; the FILES are copied by copy-storage.mjs)"
pg_dump "$CLOUD_DB_URL" --no-owner --data-only --table=storage.buckets --table=storage.objects -Fc -f "$out/storage-meta.dump"
echo "4/4 pg_cron jobs (to re-create by hand)"
psql "$CLOUD_DB_URL" -At -c "select jobname, schedule, command from cron.job order by 1" > "$out/cron-jobs.txt" || true
( cd "$out" && sha256sum *.dump > SHA256SUMS ) ; ls -la "$out"
echo "NOTE: vault.secrets are NOT portable (encrypted with the old project's key). Provider API keys must be re-entered in the new admin panel."
