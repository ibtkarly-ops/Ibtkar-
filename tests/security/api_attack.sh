#!/bin/bash
# Black-box checks against the real REST API using only the public (publishable) key, i.e. what any visitor can do.
U=https://ppegbmqkcdwopakewetl.supabase.co
K=sb_publishable_5Ch9XW29qSLTxPuqvVVBnA_jjHsHtu0
rpc(){ curl -s -m 20 -o /tmp/o.txt -w "%{http_code}" -X POST "$U/rest/v1/rpc/$1" -H "apikey: $K" -H "Authorization: Bearer $K" -H "Content-Type: application/json" -d "$2"; echo " $(head -c 160 /tmp/o.txt | tr '\n' ' ')"; }
tbl(){ curl -s -m 20 -o /tmp/o.txt -w "%{http_code}" "$U/rest/v1/$1" -H "apikey: $K" -H "Authorization: Bearer $K"; echo " $(head -c 120 /tmp/o.txt | tr '\n' ' ')"; }
echo "--- RPCs (anon)"
for f in sec_overview sec_settings_get sec_backup_run sec_backup_key_export sec_run_scan sec_detect; do printf "%-26s" $f; rpc $f '{}'; done
printf "%-26s" sec_customer_overview; rpc sec_customer_overview '{"p_user":"00000000-0000-0000-0000-000000000000"}'
printf "%-26s" sec_setting_set; rpc sec_setting_set '{"p_key":"security.require_mfa","p_value":"off"}'
printf "%-26s" sec_rate_hit; rpc sec_rate_hit '{"p_key":"x","p_window_s":60,"p_max":1}'
printf "%-26s" sec_log; rpc sec_log '{"p_kind":"x","p_sev":"low","p_source":"app"}'
printf "%-26s" admin_set_user; rpc admin_set_user '{"p_user":"00000000-0000-0000-0000-000000000000","p_role":"super_admin"}'
printf "%-26s" "ingest wrong key"; rpc sec_ingest_findings '{"p_key":"guess","p_tool":"gitleaks","p_findings":[]}'
echo "--- tables (anon)"
for t in security_events security_findings security_actions security_blocks backup_runs backup_data platform_settings profiles audit_logs integration_secrets site_quarantine security_grants_backup_20261202; do printf "%-34s" $t; tbl "$t?select=*&limit=1"; done
echo "--- public intake (should work)"
printf "%-26s" sec_report; rpc sec_report '{"p_kind":"client.error","p_path":"/blackbox-test","p_detail":{"summary":"api_attack.sh"}}'
printf "%-26s" "sec_report bad kind"; rpc sec_report '{"p_kind":"admin.role_change","p_detail":{}}'
