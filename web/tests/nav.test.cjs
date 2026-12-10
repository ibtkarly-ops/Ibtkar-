// Navigation behaviour: every inner page has a Back button, Back goes where the user came from, overlays close on Back,
// deep links fall back to the parent page, returning to a visited page repaints from cache.
const { start, context, reporter } = require('./support/run.cjs');
(async () => {
  const env = await start(); const R = reporter('nav');
  const ctx = await context(env, { touch: true });
  const page = await ctx.newPage();
  const st = () => page.evaluate(() => ({ h: location.hash, back: !!document.querySelector('#tb .back') && !document.querySelector('#tb .back').hidden, pg: document.getElementById('v').className, dr: document.body.classList.contains('dr-open') }));
  const wait = (ms = 500) => page.waitForTimeout(ms);
  await page.goto(env.base + '/#/app', { waitUntil: 'load' }); await wait(1500);
  let s = await st(); R.ok('app root: no back button', !s.back, JSON.stringify(s));
  await page.click('#tabs a[href="#/app/sites"]'); await wait(700); s = await st();
  R.ok('tab -> my sites', s.h === '#/app/sites'); R.ok('inner page shows Back', s.back);
  R.ok('direction-aware transition class is applied', /pg-/.test(s.pg), s.pg);
  await page.click('.scard >> nth=0'); await wait(900); s = await st();
  R.ok('open a site', /^#\/app\/site\/s1/.test(s.h), s.h); R.ok('Back visible on site page', s.back);
  const tabs = await page.$$eval('#v .tabs a', (a) => a.map((x) => x.getAttribute('href')));
  R.ok('site tabs rendered', tabs.length > 5, String(tabs.length));
  await page.click('#v .tabs a[href$="/items"]'); await wait(900); s = await st(); R.ok('tab inside site', /items$/.test(s.h), s.h);
  await page.click('#tb .back'); await wait(700); s = await st(); R.ok('Back -> previous page', /overview$|s1$/.test(s.h), s.h);
  await page.click('#tb .back'); await wait(700); s = await st(); R.ok('Back -> sites', s.h === '#/app/sites', s.h);
  await page.click('#tb .back'); await wait(700); s = await st(); R.ok('Back -> dashboard (root, no Back button)', s.h === '#/app' && !s.back, JSON.stringify(s));
  await page.click('#tabs [data-act="menu"]'); await wait(500); s = await st(); R.ok('drawer opens', s.dr);
  await page.goBack(); await wait(500); s = await st(); R.ok('browser Back closes the drawer and stays on the page', !s.dr && s.h === '#/app', JSON.stringify(s));
  await page.click('#tabs [data-act="menu"]'); await wait(450);
  await page.click('#drawer a[href="#/app/billing"]'); await wait(900); s = await st(); R.ok('drawer link navigates and closes', s.h === '#/app/billing' && !s.dr, JSON.stringify(s));
  await page.click('#tb .back'); await wait(700); s = await st(); R.ok('Back from a drawer-opened page -> dashboard', s.h === '#/app', JSON.stringify(s));
  const p2 = await ctx.newPage();
  await p2.goto(env.base + '/#/app/site/s1/items', { waitUntil: 'load' }); await p2.waitForTimeout(1500);
  R.ok('deep link shows Back', await p2.evaluate(() => !document.querySelector('#tb .back').hidden));
  await p2.click('#tb .back'); await p2.waitForTimeout(800);
  const h2 = await p2.evaluate(() => location.hash); R.ok('deep-link Back -> parent', h2 === '#/app/sites', h2);
  const hl = await p2.evaluate(() => history.length); R.ok('deep-link Back replaces instead of growing history', hl <= 2, String(hl));
  await page.click('#tabs a[href="#/app/sites"]'); await wait(900);
  await page.click('.scard >> nth=1'); await wait(1000);
  const t = await page.evaluate(() => new Promise((res) => { const V = document.getElementById('v'); const t0 = performance.now(); const mo = new MutationObserver(() => { if (V.querySelector('.sgrid')) { res(Math.round(performance.now() - t0)); mo.disconnect(); } }); mo.observe(V, { childList: true, subtree: true }); history.back(); }));
  R.ok('Back repaints a visited list from cache (<80ms)', t < 80, t + 'ms');
  // edge swipe: drag from the start edge (right in Arabic) past the threshold = Back, a short drag = stay
  const sw = await ctx.newPage(); await sw.goto(env.base + '/#/app', { waitUntil: 'load' }); await sw.waitForTimeout(1200);
  await sw.click('#tabs a[href="#/app/sites"]'); await sw.waitForTimeout(800);
  const cdp = await ctx.newCDPSession(sw);
  const drag = async (x0, x1) => {
    const pt = (x) => [{ x, y: 400, id: 1 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x0) });
    for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x0 + ((x1 - x0) * i) / 8) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sw.waitForTimeout(700);
  };
  await drag(385, 340); R.ok('short edge drag does not navigate', (await sw.evaluate(() => location.hash)) === '#/app/sites');
  await drag(385, 200); R.ok('long edge drag goes Back', (await sw.evaluate(() => location.hash)) === '#/app', await sw.evaluate(() => location.hash));
  await drag(385, 200); R.ok('edge drag on a root page does nothing', (await sw.evaluate(() => location.hash)) === '#/app');
  // public pages
  const pub = await context(env, { signedIn: false }); const p3 = await pub.newPage();
  await p3.goto(env.base + '/#/', { waitUntil: 'load' }); await p3.waitForTimeout(1200);
  R.ok('public home: no Back', await p3.evaluate(() => { const b = document.getElementById('pback'); return !b || b.hidden || getComputedStyle(b).display === 'none'; }));
  await p3.click('a[href="#/pricing"]:visible >> nth=0'); await p3.waitForTimeout(900);
  R.ok('public inner page shows Back', await p3.evaluate(() => { const b = document.getElementById('pback'); return !!b && !b.hidden && getComputedStyle(b).display !== 'none'; }));
  await p3.click('#pback'); await p3.waitForTimeout(700);
  R.ok('public Back -> home', (await p3.evaluate(() => location.hash)).replace(/^#\/?/, '') === '');
  // plan cards must be on every visit of the landing and pricing pages, whichever page came before. The page being left
  // also has a plan slot; plans used to be written into that stale slot and the new page stayed on grey placeholders.
  const pl = await context(env, { signedIn: false }); const p4 = await pl.newPage();
  const plansIn = (pg) => pg.evaluate(() => { const sl = document.querySelector('#v .planslot'); return !!sl && sl.querySelectorAll('.plan:not(.sk-card)').length >= 1 && !sl.querySelector('.sk-card'); });
  const plansSoon = async (pg, n = 25) => { for (let i = 0; i < n; i++) { if (await plansIn(pg)) return true; await pg.waitForTimeout(120); } return false; };
  const bar = async (pg, h) => { await pg.click('#tabs a[href="' + h + '"]'); await pg.waitForTimeout(250); };
  await p4.goto(env.base + '/#/', { waitUntil: 'load' }); await p4.waitForTimeout(1200);
  R.ok('plans: landing shows plan cards (first visit)', await plansSoon(p4));
  await bar(p4, '#/pricing'); R.ok('plans: landing -> pricing shows plan cards', await plansSoon(p4));
  await bar(p4, '#/'); R.ok('plans: pricing -> landing shows plan cards', await plansSoon(p4));
  await bar(p4, '#/pricing'); R.ok('plans: landing -> pricing again', await plansSoon(p4));
  await bar(p4, '#/apps'); await bar(p4, '#/pricing'); R.ok('plans: apps -> pricing', await plansSoon(p4));
  R.ok('plans: warm visit prints the cards in the first paint (no placeholder step)', await (async () => {
    await bar(p4, '#/apps'); await p4.waitForTimeout(500);
    await p4.evaluate(() => { window.__skSeen = false; new MutationObserver(() => { if (document.querySelector('#v .planslot .sk-card')) window.__skSeen = true; }).observe(document.getElementById('v'), { childList: true, subtree: true }); });
    await bar(p4, '#/pricing'); await p4.waitForTimeout(900);
    return !(await p4.evaluate(() => window.__skSeen)) && (await plansIn(p4));
  })());
  // slow plans request: leave the landing page before the plans arrive, the pricing page must still get them
  const sl = await context(env, { signedIn: false }); const p5 = await sl.newPage();
  await sl.route('**/rest/v1/plans*', async (r) => { await new Promise((res) => setTimeout(res, 1800)); r.fallback(); });
  await p5.goto(env.base + '/#/', { waitUntil: 'load' }); await p5.waitForTimeout(700);
  R.ok('plans: slow request shows placeholders first', !(await plansIn(p5)) && (await p5.evaluate(() => !!document.querySelector('#v .planslot .sk-card'))));
  await bar(p5, '#/pricing'); R.ok('plans: slow request, left the landing page early, pricing still gets its plans', await plansSoon(p5, 40));
  R.ok('plans: no console errors', pl.errors.length + sl.errors.length === 0, [...pl.errors, ...sl.errors].slice(0, 3).join(' | '));
  R.ok('no console errors', ctx.errors.length + pub.errors.length === 0, [...ctx.errors, ...pub.errors].slice(0, 3).join(' | '));
  await env.stop(); R.done();
})().catch((e) => { console.error(e); process.exit(1); });
