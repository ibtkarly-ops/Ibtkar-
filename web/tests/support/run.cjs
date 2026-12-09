// Shared bits for the browser tests: static server on dist/, Chromium, mock backend, assertions.
const path = require('node:path');
const { chromium } = require('./pw.cjs');
const { install } = require('./mockdb.cjs');
const DIST = path.resolve(__dirname, '..', '..', 'dist');
const IGNORE = /Failed to load resource|sandboxed|ERR_(INTERNET|NAME|CONNECTION)|net::/;

async function start() {
  const { serve } = await import('./server.mjs');
  const srv = await serve(DIST);
  const browser = await chromium.launch();
  return { srv, browser, base: `http://127.0.0.1:${srv.port}`, async stop() { await browser.close(); srv.close(); } };
}
async function context(env, o = {}) {
  const ctx = await env.browser.newContext({
    viewport: o.viewport || { width: 390, height: 844 },
    serviceWorkers: 'block', hasTouch: !!o.touch, isMobile: !!o.touch,
  });
  const mock = await install(ctx, { role: o.role || 'customer', signedIn: o.signedIn !== false, lang: o.lang || 'ar', dark: !!o.dark, rpc: o.rpc || {}, tables: o.tables || {}, persist: !!o.persist });
  ctx.errors = [];
  const hook = (p) => {
    p.on('pageerror', (e) => { if (!IGNORE.test(e.message)) ctx.errors.push(e.message); });
    p.on('console', (m) => { if (m.type() === 'error' && !IGNORE.test(m.text())) ctx.errors.push(m.text()); });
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
