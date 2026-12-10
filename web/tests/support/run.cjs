// Shared bits for the browser tests: static server on dist/, Chromium, mock backend, assertions.
const path = require('node:path');
const { chromium } = require('./pw.cjs');
const { install } = require('./mockdb.cjs');
const DIST = path.resolve(__dirname, '..', '..', 'dist');
// The ONE browser message that is the test tool's doing, not the site's: Playwright runs with serviceWorkers:'block', so a sandboxed
// preview frame (no allow-same-origin) cannot read navigator.serviceWorker. Everything else is a real error and fails the test.
const SW_ARTIFACT = /Failed to read the 'serviceWorker' property from 'Navigator': Service worker is disabled because the context is sandboxed/;

async function start() {
  const { serve } = await import('./server.mjs');
  const srv = await serve(DIST);
  const browser = await chromium.launch();
  return { srv, browser, base: `http://127.0.0.1:${srv.port}`, async stop() { await browser.close(); srv.close(); } };
}
async function context(env, o = {}) {
  const ctx = await env.browser.newContext({
    viewport: o.viewport || { width: 390, height: 844 },
    serviceWorkers: 'block', hasTouch: !!o.touch, isMobile: !!o.touch, ...(o.dsf ? { deviceScaleFactor: o.dsf } : {}),
  });
  const mock = await install(ctx, { role: o.role || 'customer', signedIn: o.signedIn !== false, lang: o.lang || 'ar', dark: !!o.dark, rpc: o.rpc || {}, tables: o.tables || {}, persist: !!o.persist });
  ctx.errors = [];
  const origin = new URL(env.base).origin;
  ctx.allowFail = [];          // a test that breaks one of OUR files on purpose lists it here (regex on the URL)
  const hook = (p) => {
    p.on('pageerror', (e) => { if (!SW_ARTIFACT.test(e.message)) ctx.errors.push(e.message); });
    p.on('console', (m) => {
      if (m.type() !== 'error') return;
      const t = m.text();
      if (SW_ARTIFACT.test(t)) return;
      if (/^Failed to load resource/.test(t)) {
        // Answers from the mocked backend or from other sites are how the tests inject failures on purpose. A file of OUR OWN
        // (script, style, font, image) that fails to load is a real bug, unless the test says it broke it deliberately.
        const u = (m.location() || {}).url || '';
        if (!u.startsWith(origin) || ctx.allowFail.some((r) => r.test(u))) return;
      }
      ctx.errors.push(t);
    });
  };
  ctx.on('page', hook);
  return Object.assign(ctx, { mock });
}
function reporter(name) {
  const rows = []; let failed = 0;
  return {
    ok(label, cond, extra = '') { rows.push(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? '  [' + extra + ']' : ''}`); if (!cond) failed++; },
    done() { console.log(rows.join('\n')); console.log(`${name}: ${rows.length - failed}/${rows.length} passed`); process.exit(failed ? 1 : 0); },
  };
}
module.exports = { start, context, reporter };
