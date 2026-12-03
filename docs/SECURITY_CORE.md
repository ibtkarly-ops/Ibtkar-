# IBTIKAR Security Core

Everything here is real code in this repository and (for the database part) live on the project. Nothing in this file claims the
platform is unbreakable: it describes what exists, what it was tested against, and what it cannot do.
The measured results and the current risk level are in [`SECURITY_REPORT.md`](SECURITY_REPORT.md).

## 1. What the audit found first (before anything was built)

| # | Finding | Severity | State |
|---|---|---|---|
| 1 | A plain customer could `TRUNCATE public.audit_logs` (RLS does not apply to TRUNCATE; Supabase default grants hand TRUNCATE/TRIGGER/REFERENCES to `anon` and `authenticated` on every table). Found by a real test, rolled back. | high | fixed — `…071000_security_least_privilege.sql`, old grants kept in `security_grants_backup_20261202` |
| 2 | The admin panel changed role / status / apps access with a direct `profiles` UPDATE that the live column grants refuse, so those three actions failed even for the Super Admin. Opening the columns would have let any customer promote themselves. | functional + design | fixed — one checked function `admin_set_user`; UI switched to it |
| 3 | The backup-verify function swallowed its own authorization check inside an `exception when others` block (any signed-in user could have marked a backup failed). Found by the permission-matrix test, not by review. | high | fixed before release — `…077000` |
| 4 | Undoing "suspend a site" failed with `contract_pending` because the publish gate also fires on `stopped → published`. | functional | fixed — `…075000` (gate steps aside only while `sec_action_rollback` runs) |
| 5 | `guard_last_super()` and `sec_is_blocked()` were callable by anonymous visitors without being needed. | low | fixed — `…085000` |
| 6 | `audit_logs` accepts inserts from any signed-in user (with their own `actor_id`). A customer can write noise into the platform log. It cannot forge another person. | low | accepted, documented; the tamper-evident trail for privileged changes is `security_events` (written only by triggers/functions) |
| 7 | Leaked-password protection is off (Supabase Auth setting). | medium | **needs you** — dashboard setting, not controllable from code |

## 2. Architecture — ten modules

```
                         ┌────────────── Security Command Center (14 sections, public/index.html, admin chunk) ───────────────┐
 browser ─ sec_report ─▶ │ overview · threats · scanner · code · firewall · access · api · database · backup · incident ·     │
 edge WAF ─ sec_report ─▶│ isolation · audit · reports · settings          + per-customer panel (Users / Sites → "الأمان")    │
 cron ─────────────────▶ └───────────────▲──────────────────────────────────────────────────────────────────────────────────┘
                                         │ every number comes from a database function that checks the caller itself
 ┌───────────────────────────────────────┴──────────────────────────────────────────────────────────────────────────────────┐
 │ 1 Events      security_events   (sec_log: service-only; sec_report: public, throttled, severity assigned by the SERVER)    │
 │ 2 Detection   sec_detect (every 5 min) · sec_detect_abuse (every 10 min)                                                    │
 │ 3 Response    security_actions: propose → approve → execute → roll back; security_blocks (IP)                               │
 │ 4 Scanner     sec_run_scan (database audit) · sec_audit_sites (published pages) · sec_ingest_findings (CI scanners)         │
 │ 5 Backup      backup_runs/backup_data: AES-256 per table, SHA-256, verify = decrypt + checksum + row count + trial restore   │
 │ 6 Access      roles super_admin / security_admin / auditor + admin_set_user + optional MFA gate (aal2)                       │
 │ 7 Isolation   suspend_site / quarantine_site (copy kept, restorable) — one site at a time                                    │
 │ 8 Edge WAF    worker/edge.js (published sites): traversal, probes, SQLi/XSS/SSRF/command patterns, URL size, per-IP rate    │
 │ 9 Audit       triggers write admin.* events for role/status/permission/setting/secret/payment changes                       │
 │10 Reports     sec_report_pack → on-screen report, print/PDF, CSV (formula-safe)                                              │
 └────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

Design rules that hold across all modules:

* **Server decides severity.** A browser can report only whitelisted kinds (`auth.failed`, `waf.*`, `client.*`, `csp.violation`) and always gets a low/info severity.
* **No automatic block on unverified evidence.** Reports from browsers are `verified = false`; only server-written events or WAF events carrying the shared key can trigger an automatic IP block, so an attacker cannot get an innocent IP banned by reporting fake events about it. Automatic blocks are capped and never touch allow-listed or private addresses.
* **Critical actions need the Super Admin.** Suspend/quarantine a site and lock a user are proposed by Security Admin (or the IDS) and executed only on the Super Admin's approval. Every action stores evidence and an undo record; rollback restores the previous state.
* **One site never takes the platform down.** Isolation targets a single website id. The Super Admin's own account is protected from lock (`protected_account`), and the last active Super Admin can never be demoted or suspended (trigger).
* **Refusals leave a trace.** (`RAISE` rolls back the log row, so refusals that must be logged return normally.)
* **The code auditor never edits anything.** It reads published pages and writes findings. Fixing is a human action.

## 3. Roles

| Role | Console | Acts (block, scan, backup, propose) | Approves critical actions | Exports backup / key | Changes roles |
|---|---|---|---|---|---|
| Super Admin | ✓ | ✓ | ✓ | ✓ (needs MFA session if the gate is on) | ✓ |
| Security Admin (`security_admin`) | ✓ | ✓ | – | – | – |
| Auditor (`auditor`) | ✓ read-only | – | – | – | – |
| Admin | per-customer panel only (read) | – | – | – | – |
| Support / Billing / Content / Marketing / Developer … / Customer | none | – | – | – | – |

The matrix is enforced by the database (`sec_read()`, `sec_write()`, `is_super()`), never by the UI. Tested live with rolled-back role changes.

## 4. Where things are

| Part | Files |
|---|---|
| Database | `supabase/migrations/20261202070000 … 085000_*.sql` (16 files) |
| Console UI | `public/index.html` — block "مركز قيادة الأمان" (admin chunk, lazy-loaded: 10.6 → 30.5 KB brotli; the core every visitor downloads grew by 0.9 KB brotli) |
| Edge WAF | `worker/edge.js` (`waf()`), tests `tests/waf.js` |
| CI scanners | `.github/workflows/security.yml`, `scripts/security-ingest.mjs` |
| Tests | `tests/security-ui.js` (browser), `tests/waf.js`, `tests/security/api_attack.sh` + `ingest_attack.sh` (black-box over the real REST API) |

## 5. What you must do yourself (cannot be done from code)

1. **Supabase → Authentication → Passwords:** turn on *Leaked password protection*; shorten JWT expiry if you want shorter sessions; add CAPTCHA/rate limits for sign-in if you expect bots.
2. **Cloudflare worker variable `SEC_REPORT_KEY`** and the *same* value in Security Center → Settings → "WAF link key". Without it WAF reports are marked unverified and the block list is not enforced at the edge. (Optional `WAF=log` makes the WAF report without blocking.)
3. **CI scanners:** Settings → "Scanner upload key" (24+ random characters) and the same value as GitHub secret `SECURITY_INGEST_KEY`.
4. **Two-factor:** enrol your own authenticator (Security Center → Access control) and only then switch on "require two-factor". Passkeys are not supported by the current auth system; TOTP is.
5. **Backups:** they live in the same Supabase project. Download the encrypted export **and** the key (both actions are logged) and keep them in two different places. Storage files (uploaded images) and login accounts are not included.
6. **Alerts by e-mail/SMS** need a provider and its keys from you. Today the owner sees alerts inside the console.
7. **Cloudflare dashboard WAF / bot rules** (managed rulesets, rate-limiting rules) are configured in Cloudflare, not here; the worker's own WAF is an additional layer.

## 6. Honest limits

* The edge WAF inspects the **path and query** of requests to published sites only. Calls to the Supabase API do not pass through it; those are protected by RLS, function checks and per-function rate limits.
* The scanners found what they can see: Semgrep could not fully parse the 560 KB inline app script (one syntax-recognition error), so its coverage of that file is partial. Gitleaks was not run locally (the binary I downloaded was blocked by the sandbox policy); CI runs it from its official image, and a regex search of the tree and the 68-commit history found no keys.
* ZAP/DAST against the running site is not set up (needs a target environment).
* There is no account lock-out after failed sign-ins on purpose (it would let anyone lock a victim out); instead failures are counted, detected (`ids.bruteforce`, `ids.credential_stuffing`) and the attacking IP can be blocked at the edge.
* "Risk level" in the console is an estimate from measured items (open events/findings, last verified backup). It is not a certification.
