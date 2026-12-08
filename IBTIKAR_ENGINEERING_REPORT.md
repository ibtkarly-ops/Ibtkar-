# IBTIKAR — Engineering report (V2.1 pass)

Status vocabulary: **FIXED AND TESTED** · **FIXED BUT NOT VERIFIED** · **NOT FIXED** · **BLOCKED BY MISSING ACCESS** · **REQUIRES MANUAL CONFIGURATION**.
Nothing here is claimed beyond what a test run in this session showed. Nothing was deployed to Cloudflare. The live Supabase database was **only read** and used for **rolled-back** test transactions in this pass; the migration `20261205120000` was **applied to production on your instruction (2026-12-08)** and verified (7 functions, 3 tables, `wa_ok` default false, old `admin_wa_mark` gone, anon cannot publish, anon can call only the two read RPCs).

## 1. Architecture (verified from the code and the live schema)
- **Edge**: Cloudflare Pages advanced-mode `dist/_worker.js` (only copy). Platform = `env.ASSETS`; published sites = Supabase RPCs, cached (fresh 15 s, stale 7 d). A Node wrapper (`vps/edge/server.mjs`) runs the same handler for a future VPS.
- **Data**: Supabase `ppegbmqkcdwopakewetl`. Sites live in `published_sites` (one HTML document each) — **until the new migration**, which adds immutable multi-file releases.
- **Frontend**: hashed, minified bundles `dist/assets/core.*.js` (+ lazy `admin.*.js`), service worker `sw.js`.
- **Independence**: a visitor request touches only the Worker + `get_site_ptr/get_published_*` + `get_release_file`. It never calls the editor, AI gateway or admin code. DB outage → stale cache; no cache → platform page (legacy behaviour).

## 2. Issues found and what happened
| # | Component | Where | Finding | Status |
|---|---|---|---|---|
| 1 | Edge | `handle()` / `viaProxy` | `X-IBK-Host` trusted without proof → any visitor could impersonate a tenant host | FIXED AND TESTED (`tests/edge-security.mjs`, 36 tests; proven against the old Worker) |
| 2 | Edge | `isFilePath` on customer hosts | `/style.css`, `/favicon.ico`… returned **200 + platform HTML** | FIXED AND TESTED (real 404) |
| 3 | Edge | new `getPtr/serveRelease` | Customer sites could not have CSS/JS/images/fonts/pages at all (single document) | FIXED AND TESTED against a faked Supabase (`tests/site-releases.mjs`, 41 tests: MIME, bytes, ETag/304, HEAD, Arabic names, traversal, tenant isolation, rollback visibility, legacy fallback). **Needs the migration** (see §5) |
| 4 | DB | `20261205120000_*.sql` | Release tables + `publish_release/rollback_release/get_site_ptr/get_release_file` | FIXED BUT NOT VERIFIED on the real flow: validated inside a **rolled-back** live transaction (publish ×2, exe/traversal/no-index rejected, rollback restored v1, stranger/anon denied, stranger sees 0 files). A first run caught a real bug (immutability trigger blocked the counter update) — fixed. **Applied 2026-12-08** (post-apply check: functions/tables/grants as expected; end-to-end publish through the live Worker not yet exercised). |
| 5 | Edge | `waf()` | Per-isolate Map limiter only | FIXED BUT NOT VERIFIED: optional shared `RATE_LIMITER` binding added (fallback to local counter, errors reported). Whether a Pages `_worker.js` accepts that binding was **not verified**. |
| 6 | WhatsApp | signup / prompt | Phone was **required**, consent was pre-ticked, `wa_ok` default true, popup could not be skipped | FIXED AND TESTED in the UI (`tests/whatsapp.js`, 32 tests). DB side is in the unapplied migration |
| 7 | WhatsApp | admin | Opening the chat counted as "sent" | FIXED AND TESTED: pending → opened → confirmed (manual). No delivery receipts exist and none are claimed |
| 8 | WhatsApp | RPC guards | `is_admin()` → `is_super()`, per-phone dedupe, audit rows for create/CSV/copy/opt-out | FIXED BUT NOT VERIFIED on live (SQL in the unapplied migration; RPC permission denial for a stranger was verified in the rolled-back run) |
| 9 | Services sites | wizard + support bot | Services type now tells the customer to contact **0930219883** (wizard card, EN/AR; support-assistant prompt) | Wizard: FIXED BUT NOT VERIFIED (no dedicated test). Support prompt: needs the `ai-gateway` function redeployed |
| 10 | Domains | `domains` table | Ownership = manual admin flag; no DNS challenge | NOT FIXED (design only: TXT challenge + verify RPC) |

## 3. NOT done in this pass (honest list)
Requested in your prompts but **not built**; each is a separate multi-day piece, none was started beyond what is above:
Maintenance Center (modes, per-feature switches, per-site maintenance, server-enforced) · Security Operations Center, IP block/allow/watch lists, investigations, WAF admin UI, Cloudflare IP-list sync, auto-block · Organizations/members/roles multi-tenancy rebuild · e-commerce, booking and billing schema (stores today are single-HTML + WhatsApp cart; bookings exist for services sites) · AI-core provider panel / circuit breakers / budgets audit · MCP server / ChatGPT-Claude tools · multi-server load balancing and DB high availability (Cloudflare already load-balances the Worker; Supabase HA depends on your plan — **I have not checked your plan**) · backup/restore tests (**no restore was ever tested**) · MFA/session admin UI · full UI/UX redesign to dark enterprise look (conflicts with your earlier request to keep the white/blue v26 look — needs your decision) · AI platform self-editor · load tests (**no concurrency figure is claimed**).

## 4. Tests executed this session (all run, results seen)
`node tests/edge-security.mjs` 36/36 · `node tests/site-releases.mjs` 41/41 · `node tests/vps-edge.test.mjs` 33/33 · `node tests/whatsapp.js` 32/32 · rolled-back SQL run on the live DB (see #4). The older Playwright suite was re-run after the bundle change: see CHANGELOG for the result line.
Not tested: real Cloudflare deployment, the real `RATE_LIMITER` binding, real Supabase Storage, real DNS/SSL, any AI provider call, restore from backup.

## 5. Required before the new features work (in this order)
1. ~~Apply the migration~~ DONE (2026-12-08). IMPORTANT: the already-deployed old frontend calls the dropped `admin_wa_mark` — deploy the new zip so the WhatsApp admin page works.
2. Deploy the zip (Worker + bundles). The Worker falls back to the legacy RPC if `get_site_ptr` is missing, so order 1→2 is preferred but 2→1 cannot take a site offline.
3. Redeploy the `ai-gateway` edge function (support prompt).
4. Cloudflare: secret `PROXY_KEY` (≥16 random chars) on **both** the Pages project and the sites-proxy Worker; vars `SITES_ROOT_DOMAIN`, `APP_HOSTS`, `SB_URL`, `SB_KEY` (anon key), optional `SEC_REPORT_KEY`, `WAF=on|log|off`, optional Rate Limiting binding `RATE_LIMITER`.
5. Publishing multi-file sites needs a client/generator that calls `publish_release` (RPC exists; **no UI uses it yet** — single-document publishing keeps working unchanged).

## 6. Rollback
- Worker/bundles: redeploy the previous zip (Pages keeps previous deployments).
- Migration: `drop function public.publish_release(uuid,jsonb,text), public.rollback_release(uuid,int), public.get_site_ptr(text,text), public.get_release_file(uuid,text), public.ext_mime(text), public.site_immutable(), public.admin_wa_status(uuid,uuid,text), public.admin_wa_optout(uuid), public.admin_wa_log(text,uuid); drop table public.site_active_release, public.site_files, public.site_releases;` — the WhatsApp changes are additive columns/policies; legacy `published_sites` is never altered by the schema part (only its `html/hash` mirror the latest index page when a release is published/rolled back).

## 7. Remaining risks
Shared rate-limit binding unverified on Pages · domain ownership is manual · release files are stored in Postgres (≤2 MB/file, 20 MB/release; large media needs Storage) · WhatsApp is assisted manual only (no delivery truth) · restore never tested.
