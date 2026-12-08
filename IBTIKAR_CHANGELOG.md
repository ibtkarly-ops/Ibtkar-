# Changelog
## 2026-12 (V2.1 pass)
- Edge: multi-file site releases (`getPtr`, `serveRelease`, `getReleaseFile`), real 404 for files, ETag/304, CORS for sandboxed pages, SVG sandbox CSP, legacy + missing-RPC fallback.
- Migration `20261205120000` (NOT applied): WA consent opt-in + statuses + super-admin guard + audit; immutable releases and RPCs.
- Frontend: optional phone, opt-in consent, "Not now" 30-day snooze, Settings card to change/remove the number, WhatsApp statuses pending/opened/confirmed, audit of CSV/copy, services-site contact line (0930219883).
- Tests: `tests/site-releases.mjs` (new), `tests/whatsapp.js` (extended), `tests/edge-security.mjs`/`vps-edge.test.mjs` (mocks updated).
- 2026-12-08: migration 20261205120000 applied to production by instruction; verified by catalog query.
