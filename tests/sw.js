"use strict";
// Service worker of the built app (dist/sw.js): pages come from the network first, /assets/ from the cache,
// an offline visit still opens the app shell, published sites (/<slug>) never register it. Skipped for public/ (no sw.js).
const fs = require('fs');
const path = require('path');
const { launch, serve, DIR } = require('./mock');
let fails = 0; const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n); if (!c) fails++; };
(async () => {
  if (!fs.existsSync(path.join(DIR, 'sw.js'))) { console.log('SKIP  no sw.js in ' + DIR + ' (only the built dist/ has one)'); process.exit(0); }
  const base = (await serve(DIR)).replace('127.0.0.1', 'localhost');   // localhost = secure context, like https
  const h = await launch({ role: 'customer', signedIn: false, viewport: { width: 1280, height: 800 } });
  const { page, context } = h;
  await page.goto(base + '/');
  const scope = await page.evaluate(() => navigator.serviceWorker.ready.then((r) => r.scope));
  check('service worker registered for the whole app', scope === base + '/');
  await page.reload(); await page.waitForTimeout(800);
  check('page is controlled after a reload', await page.evaluate(() => !!navigator.serviceWorker.controller));
  const cached = await page.evaluate(async () => { const ks = await caches.keys(); const c = await caches.open(ks.find((k) => k.startsWith('ibk-'))); return (await c.keys()).map((r) => new URL(r.url).pathname); });
  check('app shell + core files cached', cached.includes('/') && cached.some((p) => /^\/assets\/core\.[0-9a-f]{10}\.js$/.test(p)));
  check('Supabase requests are not touched (still mocked through the network)', (await page.locator('.lp-hero, nav .logo').count()) > 0 && h.errors.length === 0);
  await context.setOffline(true);
  await page.reload(); await page.waitForTimeout(1200);
  check('offline: the app shell still opens', (await page.locator('nav .logo').count()) === 1);
  await page.goto(base + '/some/deep/path').catch(() => {}); await page.waitForTimeout(800);
  check('offline: any page falls back to the cached shell', (await page.locator('nav .logo').count()) === 1);
  await context.setOffline(false);
  await h.close();
  // a published site must not install the platform worker
  const s = await launch({ role: 'customer', signedIn: false, rpc: { get_published_site: () => [{ website_id: 'w1', html: '<!doctype html><title>x</title><h1 id="x">hi</h1>', hash: 'h' }] } });
  await s.page.goto(base + '/royalskate'); await s.page.waitForTimeout(1500);
  check('published site: no service worker', (await s.page.evaluate(() => navigator.serviceWorker.getRegistrations().then((r) => r.length))) === 0);
  await s.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 2 : 0);
})();
