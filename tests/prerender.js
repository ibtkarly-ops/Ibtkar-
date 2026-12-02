"use strict";
// The home page drawn at build time (dist/ only; skipped for public/): visible before any JavaScript, then replaced by
// the live page in place — the same DOM nodes stay (no flash, no second LCP), scroll is kept, and it never shows when
// something else is about to be displayed (another route, English).
const fs = require('fs');
const path = require('path');
const { launch, serve, DIR } = require('./mock');
let fails = 0; const check = (n, c, extra) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n + (c || extra === undefined ? '' : '   → ' + extra)); if (!c) fails++; };
const PLAN = { id: 'p1', code: 'web', name: 'Web', name_ar: 'ويب', price: 19, websites_limit: 3, active: true, sort: 1, features: [] };

// hold core.js until `release()` so the page can be inspected exactly as it is before the app starts
async function held(base, opts, hash = '') {
  const h = await launch({ role: 'customer', signedIn: false, viewport: { width: 390, height: 844 }, ...opts });
  let release; const gate = new Promise((r) => { release = r; });
  await h.page.route(/\/assets\/core\.[0-9a-f]+\.js$/, async (r) => { await gate; r.continue(); });
  await h.page.goto(base + '/' + hash, { waitUntil: 'commit' });
  await h.page.waitForSelector('#v', { state: 'attached' });
  return { ...h, release };
}
const booted = (p) => p.waitForFunction(() => { const v = document.getElementById('v'); return v && !v.dataset.pre && !v.querySelector('.skel') && v.children.length > 0 && typeof window.__ibkNeed === 'function'; }, null, { timeout: 20000 });

(async () => {
  const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  if (!html.includes('data-pre="home"')) { console.log('SKIP  no prerendered home in ' + DIR + ' (only the built dist/ has one)'); process.exit(0); }
  const base = await serve(DIR);
  check('built page contains the home page (hero) and no undefined/null', /<main id="v" data-pre="home"><section class="lp-hero">/.test(html) && !/="(undefined|null|NaN)"|>(undefined|null|NaN)</.test(html));
  check('scripts announced in <head> (preload) so they download while the page is parsed', /<head>[\s\S]*rel="preload" href="\/assets\/core\.[0-9a-f]+\.js" as="script"[\s\S]*<\/head>/.test(html));

  // ---- before the app: hero is there; after: same nodes, live data in ----
  let h = await held(base, { tables: { plans: [PLAN] } });
  await h.page.waitForSelector('.lp-hero h1');
  check('before any JavaScript: the hero is visible', await h.page.locator('.lp-hero h1').isVisible() && (await h.page.locator('.lp-hero h1').textContent()).includes('حوّل فكرتك'));
  await h.page.evaluate(() => { window.__hero = document.querySelector('.lp-hero'); });
  await h.page.mouse.move(200, 400); await h.page.mouse.wheel(0, 700); await h.page.waitForTimeout(400);   // the visitor scrolls while the app is still loading
  const y0 = await h.page.evaluate(() => Math.round(scrollY));
  h.release();
  await booted(h.page);
  await h.page.waitForTimeout(300);
  const st = await h.page.evaluate(() => ({ same: document.querySelector('.lp-hero') === window.__hero, y: Math.round(scrollY), plan: !!document.querySelector('#v .plan'), pre: document.getElementById('v').hasAttribute('data-pre'), nos: document.querySelectorAll('#v noscript').length }));
  check('after the app starts: the hero is the same node (no re-paint, no second LCP)', st.same, JSON.stringify(st));
  check('live data swapped in (plans from the database)', st.plan && !st.pre && st.nos === 0, JSON.stringify(st));
  check('scroll position kept through the swap', y0 > 300 && Math.abs(st.y - y0) < 5, y0 + ' → ' + st.y);
  check('no script errors', h.errors.length === 0, h.errors.join(' | '));
  await h.close();

  // ---- the visitor keeps scrolling while the live data is still loading: never pulled back ----
  h = await held(base, { tables: { plans: [PLAN] } });
  let releasePlans; const plansGate = new Promise((r) => { releasePlans = r; });
  await h.page.route(/\/rest\/v1\/plans/, async (r) => { await plansGate; r.fallback(); });
  await h.page.waitForSelector('.lp-hero h1');
  h.release();
  await h.page.waitForFunction(() => !document.getElementById('v').dataset.pre);      // render() started, waiting for plans
  await h.page.mouse.move(200, 400); await h.page.mouse.wheel(0, 900); await h.page.waitForTimeout(400);
  const y1 = await h.page.evaluate(() => Math.round(scrollY));
  releasePlans(); await booted(h.page); await h.page.waitForSelector('#v .plan'); await h.page.waitForTimeout(300);
  const y2 = await h.page.evaluate(() => Math.round(scrollY));
  check('scrolling during the swap is not undone', y1 > 300 && Math.abs(y2 - y1) < 5, y1 + ' → ' + y2);
  await h.close();

  // ---- another route on first load: the home page must not flash ----
  h = await held(base, {}, '#/pricing');
  check('opening #/pricing: prerendered home hidden before the app runs', !(await h.page.locator('.lp-hero').isVisible()));
  h.release(); await booted(h.page);
  check('#/pricing then renders normally', !(await h.page.locator('.lp-hero').count()) && (await h.page.locator('#v h2').first().textContent()).length > 0);
  await h.close();

  // ---- English visitor: never sees the Arabic prerender ----
  h = await held(base, { lang: 'en' });
  check('English: Arabic prerender hidden before the app runs', !(await h.page.locator('.lp-hero').isVisible()));
  h.release(); await booted(h.page); await h.page.waitForSelector('.lp-hero h1');
  check('English home rendered by the app', (await h.page.locator('.lp-hero h1').textContent()).includes('Turn your idea'));
  await h.close();

  // ---- dark theme applied before the first paint ----
  h = await held(base, { dark: true });
  await h.page.waitForSelector('.lp-hero h1');
  check('dark theme set before the app runs (no light flash)', await h.page.evaluate(() => document.body.classList.contains('dark')));
  h.release(); await booted(h.page);
  await h.close();

  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 2 : 0);
})().catch((e) => { console.error('Error', e); process.exit(3); });
