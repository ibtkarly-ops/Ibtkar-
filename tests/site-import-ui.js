// Playwright: the "import from URL" card on a site page.  node tests/site-import-ui.js
const { launch, UID } = require('./mock');
const http = require('http'), fs = require('fs'), path = require('path');
const DIST = path.resolve(__dirname, '..', 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(DIST, path.normalize(p)); if (!f.startsWith(DIST) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('FAIL  ' + m); } };
const WID = '11111111-2222-4333-8444-555555555555';
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const B = 'http://127.0.0.1:' + srv.address().port + '/';
  const run = async (fn, label) => {
    const h = await launch({ role: 'customer', viewport: { width: 400, height: 900 }, tables: { websites: [{ id: WID, user_id: UID, name: 'موقعي', status: 'published', slug: 'mine', created_at: new Date().toISOString() }], website_versions: [] }, functions: { 'site-import': fn } });
    await h.page.goto(B + '#/app/site/' + WID); await h.page.waitForSelector('#ibkImp', { timeout: 8000 });
    return h;
  };
  let h = await run((b) => ({ ok: true, pages: 3, assets: 12, skippedCount: 2, skipped: [], warnings: ['js_rendered:/'] }));
  ok(await h.page.$$eval('#ibkImp', (e) => e.length) === 1, 'import card shown once on the site page');
  ok(await h.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal scroll at 400px');
  await h.page.fill('#ibkImp input', 'javascript:alert(1)'); await h.page.click('#ibkImp button');
  ok(!h.calls.some((c) => c.url.includes('site-import')), 'non-http(s) URL is rejected client-side, no request');
  await h.page.fill('#ibkImp input', 'https://shop.example/'); await h.page.click('#ibkImp button'); await h.page.waitForTimeout(800);
  const call = h.calls.find((c) => c.url.includes('/functions/v1/site-import'));
  ok(call && call.body.website_id === WID && call.body.url === 'https://shop.example/', 'sends website_id + url');
  const txt = await h.page.textContent('#ibkImp [role=status]');
  ok(/3/.test(txt) && /12/.test(txt) && /2/.test(txt), 'shows counts: ' + txt.replace(/\s+/g, ' '));
  ok(/جافاسكربت/.test(txt), 'JS-rendered warning shown');
  const own = h.errors.filter((e) => !/<path> attribute d/.test(e)); ok(own.length === 0, 'no page errors from the import card (a pre-existing SVG-path console error on the site page is ignored) ' + own.join('|')); await h.close();
  h = await run(() => ({ status: 422, body: { error: 'blocked' } }));
  await h.page.fill('#ibkImp input', 'http://127.0.0.1/');  await h.page.click('#ibkImp button'); await h.page.waitForTimeout(800);
  const e2 = await h.page.textContent('#ibkImp [role=status]'); ok(/غير مسموح/.test(e2), 'blocked error shown in Arabic: ' + e2);
  ok(!(await h.page.isDisabled('#ibkImp button')), 'button re-enabled after error'); await h.close();
  srv.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
