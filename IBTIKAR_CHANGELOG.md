# Changelog
## 2026-12 (V2.1 pass)
- Edge: multi-file site releases (`getPtr`, `serveRelease`, `getReleaseFile`), real 404 for files, ETag/304, CORS for sandboxed pages, SVG sandbox CSP, legacy + missing-RPC fallback.
- Migration `20261205120000` (NOT applied): WA consent opt-in + statuses + super-admin guard + audit; immutable releases and RPCs.
- Frontend: optional phone, opt-in consent, "Not now" 30-day snooze, Settings card to change/remove the number, WhatsApp statuses pending/opened/confirmed, audit of CSV/copy, services-site contact line (0930219883).
- Tests: `tests/site-releases.mjs` (new), `tests/whatsapp.js` (extended), `tests/edge-security.mjs`/`vps-edge.test.mjs` (mocks updated).
- 2026-12-08: migration 20261205120000 applied to production by instruction; verified by catalog query.

## Site importer (backend only)
- `supabase/functions/site-import/` (core.js + index.ts): SSRF-guarded URL import (public http/https, ports 80/443, DNS re-checked at every redirect hop, size/page/time caps, third-party JS never copied) that publishes through `publish_release` with the owner's own session.
- `tests/site-import.mjs`: 9 tests with fake fetch/DNS (all pass locally). NOT deployed, NOT run against a real site, NO UI yet. Residual risk: DNS-rebinding between our lookup and fetch (Deno cannot pin the IP). It imports the rendered storefront only (design/pages/CSS/images/fonts), not products/orders/backend; JS-rendered stores may import blank (a warning is returned).
- UI: "Import a site from a URL" card on `#/app/site/<id>` (inline layer in `dist/index.html`; state survives the app's re-renders). `tests/site-import-ui.js`: 9 tests pass locally. A pre-existing console error (`<path> attribute d` with Arabic text) occurs on that page independent of this change; not fixed.
- The function must be deployed before the card works: `supabase functions deploy site-import` (needs your approval; nothing deployed yet).
