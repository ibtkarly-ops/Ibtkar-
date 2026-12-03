# IBTIKAR — Security report (2026-12-03)

This is a measured report, not a certificate. Each line says **what was run, what it returned, and what it cannot tell you.**
The design is in [`SECURITY_CORE.md`](SECURITY_CORE.md); the service-site features added after it are in [`SERVICE_SUITE.md`](SERVICE_SUITE.md).

## 1. Result in one table

| Area | What was run | Result | Limit |
|---|---|---|---|
| Database privileges | `sec_db_audit()` (the scanner behind the console) | 0 open findings at the last run | It checks grants, RLS, definer functions, search_path, public buckets — not business logic |
| Supabase advisors (2026-12-03, after the service suite) | `get_advisors security` | 0 errors. Warnings: SECURITY DEFINER functions executable by `authenticated` (owner/admin RPCs — each checks `owns_website()`/`is_super()`/`sec_write()` inside), 8 old anon-executable ones (published-page reads, khatm, key-guarded `sec_*` intake), leaked-password protection off. INFO: `site_customer_sessions` has RLS and no policy **on purpose** (only `service_role` reads it) | **None of the 20+ functions added by the service suite is executable by `anon`**; the customer-account / booking / coupon / file functions are `service_role` only |
| Anonymous black-box API (`tests/security/api_attack.sh`, real REST API, public key only) | 11 privileged RPCs, 12 protected tables | every privileged RPC → `42501 permission denied`; every security/backup table → `42501`; wrong scanner key → `forbidden`; only the public intake (`sec_report`, low severity, server-assigned) works | Only what an anonymous visitor can do. Signed-in attacks are in the next row |
| Role matrix (live, each change rolled back) | super_admin / security_admin / auditor / admin / customer against console, block, backup, key export, role change | enforced in the database (`sec_read()`, `sec_write()`, `is_super()`); a bug in the backup-verify check was found by this test and fixed before release | Tested with real role switches, not with every future role |
| Edge WAF | `tests/waf.js` | 29 checks, 0 failures (traversal, sensitive-path probes, SQLi/XSS/SSRF/command patterns, oversized URL, TRACE refused, per-IP rate limit reported once a minute, 35 normal URLs pass) | Inspects the path and query of requests to published sites only; calls to the Supabase API do not pass through it |
| Console in a real browser | `tests/security-ui.js` | passes on `public/` and on `dist/` | Mocked backend; the live data path is the black-box and role tests above |
| Dependencies | `npm audit --omit=dev` | 0 vulnerabilities | Only the packages the project declares |
| Secrets in the tree / history | regex search of the tree and the 68-commit history | no keys found (the publishable Supabase key is public by design) | Not Gitleaks (see limits) |
| Static analysis | Semgrep, 125 rules on 34 tracked files | 3 findings, all WARNING level, all one rule (`react-unsanitized-method`, on the inline app script); no error-level findings | **Partial**: 2 scan errors — one rule timed out, and the parser could not read one regex in the 560 KB inline app script. The 3 warnings are HTML-sink calls; they were not re-triaged one by one for this report |
| Passwords (client) | `tests/password.js` (17 checks, mocked HIBP) | strength meter, common-password list, breach check on signup / reset / change; localized auth errors | HIBP gets only the first 5 hex chars of the SHA-1 (k-anonymity, padded) but it **is a third-party call**; it **fails open** if unreachable. This is a client-side check; the server-side switch (Supabase leaked-password protection) is still off |
| Response headers | `tests/edge.js` + build parity check | enforced `frame-ancestors 'self'; base-uri 'self'; object-src 'none'`, COOP `same-origin-allow-popups`; build fails if `_headers` and the worker disagree | **No strict `script-src`**: preview iframes (`srcdoc`) inherit the page CSP, so a strict one would break them. XSS defence relies on escaping + review, not CSP |
| Customer 2FA + sign-in hardening (client) | `tests/auth-ux.js` | TOTP enrol / disable from Settings, code challenge at sign-in (5 tries, cancel = sign out), cooldown after 3 failed sign-ins (5 s doubling to 5 min, per tab), sign out of other devices, idle warning with countdown for staff | **App-level only for customers**: the code prompt is enforced by the app, not by RLS — someone who has the password and calls the API directly gets an `aal1` session. The cooldown is per browser tab (sessionStorage); the real throttle is Supabase Auth's rate limit and `sec_detect`. Staff: `aal2` is enforced in the database for the Security Center |
| Abuse detection | `sec_detect` (5 min) + `sec_detect_abuse` (10 min) on pg_cron | brute-force, credential-stuffing, scan-probing and intake-flood rules fire on planted events and stay quiet on normal traffic | Thresholds are starting values, tune them once you see real traffic |
| Backups | verify = decrypt + checksum + row count + trial restore | passing | Same Supabase project as the data; download the encrypted export **and** the key and keep them apart |

## 2. The service suite (customer accounts, files, payments)

What it adds to the attack surface and how each piece is closed:

* **Customer accounts (per site).** Phone + password ≥ 8 chars, bcrypt in the database, opaque 48-hex token (only its SHA-256 is stored), 30-day sessions, lock after repeated failures, per-IP and per-phone rate limits in the database. A token from site A is useless on site B. Accounts are off until the owner turns them on. Only `service_role` can run the functions; the public edge function is the only caller and it validates the site against the **published** page first.
* **Quote attachments.** Private bucket (`quote-files`, 5 MB, jpeg/png/webp/pdf). The browser gets a one-time signed upload URL; the server then downloads the object and checks the **first bytes** match the declared type — a mismatch is deleted. At most 3 files per quote; the owner downloads with a signed URL. Unconfirmed slots are removed hourly.
* **Coupons.** Server-side only: a visitor sends a code, the server recomputes the price from the published page and the database applies the discount under a per-site lock. Per-phone and total use limits, dates, minimum total. A refused coupon never loses the order. Coupon checks are rate limited so codes cannot be guessed.
* **Staff / tables.** `pick_resource` runs under an advisory lock, so two visitors cannot take the same member or table for the same time.
* **Invoices / payments.** Numbering under lock; payments are append-only; overpaying and voiding a paid invoice are refused; the customer sees an invoice only with its number **and** the phone on it. The owner's payment link must be `https` (also a database constraint). **No card data ever touches the platform.**
* **Guards.** Customer-supplied columns are locked by triggers; only the definer functions (via the `ibk.system_write` setting) can change status/price/ownership.

## 3. Findings from this work (and what happened to them)

| Finding | Severity | State |
|---|---|---|
| Foreign-key `ON DELETE SET NULL` collided with the column guards (deleting a customer would have failed) | functional | fixed — `20261203012000_service_suite_guard_fix.sql` |
| Service-suite table name `site_payments` already existed (the platform's own payments) | functional | renamed to `site_invoice_payments` before applying |
| `admin_*`/owner RPCs show in the advisor as "executable by authenticated" | by design | each checks the caller inside; covered by the role matrix |
| Public endpoints open to visitors on purpose (`get_published_*`, `khatm_*`, `sec_report`, `sec_ingest_findings`, `sec_blocklist`) flagged by the advisor / scanner as "SECURITY DEFINER callable without signing in" | medium for `khatm_*`, low for the rest | reviewed one by one: the three published-page readers return only content that is public anyway; the three `sec_*` ones are key-guarded (wrong key → empty/`forbidden`). **`khatm_card` / `khatm_join` had no rate limit** (a visitor who knows a shop link could try phone numbers and read the customer's name and stamps, or flood a shop with fake customers) → per-address limits added (40 lookups / 10 min, 15 joins / hour; `rate_limited` error), `sec_blocklist` now traces a wrong key — migration `20261203014000_public_endpoint_limits.sql`, live test `tests/sql/public_endpoints.sql` (all true, rolled back). **Limit:** the limit is per address (a distributed attacker with many addresses is slowed, not stopped); a failed call does not count (its transaction rolls back), which is fine because failures leak nothing; the khatm app that calls these functions lives outside this repository, so it should show a friendly message for `rate_limited` |
| Leaked-password protection off | medium | **needs you** — Supabase Auth setting (no tool in this session can change it; the sign-up form now also checks Have I Been Pwned in the browser) |
| **Owner pay link could never be saved**: the table constraint used a regex repeat `{4,300}`, and PostgreSQL allows at most 255 (`invalid repetition count(s)`) — found by the live test | functional (high: online-payment link unusable) | fixed live and in the migration files — `20261203013000_pay_link_check_fix.sql` (same rule: https, no spaces/angle brackets/quotes, 12–308 chars) |
| Seven failures in the first full run of the live test were mistakes in the test (names under 2 chars, times past midnight, same-statement visibility of a STABLE function, a coupon minimum hit first) | test only | test corrected; no database change |

## 4. What is NOT covered (read this)

1. **The live database test of the service suite was run on 2026-12-03:** `tests/sql/service_suite.sql` → **155 checks, 0 failures** (one transaction that ends in `RAISE EXCEPTION`, so nothing is kept; afterwards no test customers, resources, coupons, invoices or bookings remained). It exercises the real functions, RLS and grants with role switching: features, staff/tables, coupons, customer accounts, quote→order, invoices/payments, quote files, anon/stranger denial, function privileges. The first run found **a real bug** (see section 3) that mocks could not. Still **not** covered: the upload of a real file to Storage through a signed URL, and the HTTP layer of the edge functions with a real browser against production.
2. **ZAP/DAST** was not run (needs a target environment). **Gitleaks** was not run locally (the sandbox blocked the binary); the CI job runs it.
3. **No e-mail/SMS alerts** — they need a provider and keys; today the owner sees alerts in the console.
4. **No card gateway, no phone OTP.** Online payment is "owner's https payment link + manual payment ledger"; accounts use phone + password, so a customer who forgets the password cannot reset it by SMS (the owner can reset it).
5. **Sessions on sandboxed published sites are in memory** (the page cannot use storage), so a reload signs the visitor out; on normal pages the token is kept in `localStorage`.
6. **Refunds are not modelled** (an invoice can be voided only while unpaid).
7. **Backups live in the same project** as the data.
8. The black-box test event (`path = '/blackbox-test'`) was deleted on 2026-12-03.

## 5. What you must do

Enable *Leaked password protection* (Supabase → Authentication → Passwords) · set `SEC_REPORT_KEY` on the Cloudflare worker and the same value in Security Center → Settings · set the scanner upload key and the GitHub secret `SECURITY_INGEST_KEY` · enrol your own authenticator **before** switching on the two-factor requirement · download the encrypted backup and its key separately · give me a provider key if you want e-mail/SMS alerts or a card gateway.
