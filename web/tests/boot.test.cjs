// Start-up on a slow connection: the page must be shown ONCE.
// Measured problem: with slow API calls the splash used to step aside after a fixed 2.6 s, showing the app frame with grey blocks,
// which were then replaced by the real page (splash -> grey blocks -> page = "the platform draws twice").
// MOCK_DELAY (ms per API call) is read by the mock backend on every request, so it can be switched per scenario here.
const { start, context, reporter } = require('./support/run.cjs');

const SAMPLER = () => {
  window.__s = [];
  const t0 = performance.now();
  const f = () => {
    const sp = document.getElementById('splash');
    const sks = [...document.querySelectorAll('#v .sk-hello, #v .skp')];
    const skVis = sks.some((e) => +getComputedStyle(e).opacity > 0.05);
    const cont = !!document.querySelector('#v .hello:not(.sk-hello), #v .banner, #v .ph, #v .wrap');
    window.__s.push({ t: Math.round(performance.now() - t0), splash: !!sp, sp: sp ? sp.className : '', skVis, cont });
    if (window.__s.length < 400) setTimeout(f, 60);
  };
  f();
};

async function sample(env, o) {
  process.env.MOCK_DELAY = String(o.delay || 0);
  const c = await context(env, { role: o.role || 'customer', signedIn: o.signedIn !== false, viewport: { width: 390, height: 800 }, touch: true });
  if (o.expired) await c.addInitScript(() => { try { const k = Object.keys(localStorage).find((x) => /^sb-.*-auth-token$/.test(x)); if (k) { const s = JSON.parse(localStorage.getItem(k)); s.expires_at = Math.floor(Date.now() / 1000) - 600; localStorage.setItem(k, JSON.stringify(s)); } } catch (e) {} });
  await c.addInitScript(() => { window.__batches = []; const t0 = performance.now(); const go = () => { const v = document.getElementById('v'); if (!v) return requestAnimationFrame(go); new MutationObserver((ms) => { for (const m of ms) if (m.addedNodes.length) { const f = [...m.addedNodes].find((n) => n.nodeType === 1); const cls = f ? String(f.className || f.tagName) : ''; if (!/skp|sk-/.test(cls)) window.__batches.push(Math.round(performance.now() - t0)); } }).observe(v, { childList: true }); }; requestAnimationFrame(go); });
  const p = await c.newPage();
  await p.addInitScript(SAMPLER);
  await p.goto(env.base + o.route, { waitUntil: 'commit' });
  await p.waitForTimeout(o.wait || 6000);
  const out = await p.evaluate(() => ({ s: window.__s, b: window.__batches, html: document.documentElement.outerHTML.slice(0, 20000), cls: document.documentElement.className }));
  process.env.MOCK_DELAY = '0';
  return { c, p, ...out };
}
const batches = (ts) => { const o = []; for (const t of ts) if (!o.length || t - o[o.length - 1] > 120) o.push(t); return o; };

(async () => {
  const env = await start(); const R = reporter('boot');

  // ---- 1. app page, slow connection: splash -> page (never splash -> grey blocks -> page) ----
  const a = await sample(env, { route: '/#/app', delay: 1200, wait: 9000 });
  const firstCont = a.s.find((x) => x.cont);
  const gap = a.s.filter((x) => !x.splash && x.skVis);
  R.ok('slow API (1.2 s/call): the page does appear', !!firstCont, firstCont ? firstCont.t + 'ms' : 'never');
  R.ok('slow API: the grey blocks are never shown without the splash (no "frame + blocks, then page")', gap.length === 0, gap.length + ' samples');
  R.ok('slow API: the splash is still covering the page when the content is first drawn', !!firstCont && firstCont.splash, JSON.stringify(firstCont));
  R.ok('slow API: the splash steps aside afterwards', a.s[a.s.length - 1].splash === false);
  R.ok('slow API: the page content is drawn once', batches(a.b).length === 1, JSON.stringify(batches(a.b)));
  R.ok('slow API: no console errors', a.c.errors.length === 0, a.c.errors.slice(0, 2).join(' | '));

  // ---- 2. a note appears on the splash if it takes long ----
  const b = await sample(env, { route: '/#/app', delay: 2600, wait: 7000 });
  const hint = b.s.find((x) => /slow/.test(x.sp));
  R.ok('very slow: after ~4.5 s the splash says the connection is slow (so it never looks frozen)', !!hint && hint.t >= 4000 && hint.t <= 6500, hint ? hint.t + 'ms' : 'never');
  const sl = await b.p.evaluate(() => { const s = document.getElementById('splash'); const m = s && s.querySelector('.sp-sl'); return m ? m.textContent : null; });
  R.ok('the note has text', sl === null || /بطيء|slow/i.test(sl), String(sl));

  // ---- 3. fast connection: nothing is slower than before ----
  const f = await sample(env, { route: '/#/app', delay: 0, wait: 3500 });
  const fc = f.s.find((x) => x.cont);
  R.ok('fast connection: the page is ready quickly', !!fc && fc.t < 1500, fc ? fc.t + 'ms' : 'never');
  R.ok('fast connection: no hint, and no grey blocks once the splash is gone', !f.s.some((x) => /slow/.test(x.sp)) && !f.s.some((x) => !x.splash && x.skVis));

  // ---- 4. the signed-in code starts downloading with the main script ----
  const pre = (html) => (html.match(/<link[^>]+rel="preload"[^>]+as="script"[^>]*>/g) || []).concat(html.match(/<link[^>]+as="script"[^>]+rel="preload"[^>]*>/g) || []);
  const ca = await context(env, { role: 'customer' }); const pa = await ca.newPage();
  await pa.goto(env.base + '/#/app', { waitUntil: 'load' });
  const la = await pa.evaluate(() => [...document.querySelectorAll('link[rel=preload][as=script]')].map((l) => ({ h: l.getAttribute('href'), p: l.getAttribute('fetchpriority') })));
  R.ok('customer route: dash + ux are preloaded (in addition to core/supabase) at low priority', ['/assets/dash.', '/assets/ux.'].every((k) => la.some((x) => x.h.startsWith(k) && x.p === 'low')), JSON.stringify(la.map((x) => x.h)));
  R.ok('customer route: the admin code is not downloaded', !la.some((x) => /\/assets\/admin\./.test(x.h)));
  const cb = await context(env, { role: 'super_admin' }); const pb = await cb.newPage();
  await pb.goto(env.base + '/#/admin', { waitUntil: 'load' });
  const lb = await pb.evaluate(() => [...document.querySelectorAll('link[rel=preload][as=script]')].map((l) => l.getAttribute('href')));
  R.ok('admin route: admin + dash + ux are preloaded', ['/assets/admin.', '/assets/dash.', '/assets/ux.'].every((k) => lb.some((h) => h.startsWith(k))), JSON.stringify(lb));
  const cg = await context(env, { signedIn: false }); const pg = await cg.newPage();
  await pg.goto(env.base + '/', { waitUntil: 'load' });
  const lg = await pg.evaluate(() => [...document.querySelectorAll('link[rel=preload][as=script]')].map((l) => l.getAttribute('href')));
  R.ok('visitor: no signed-in code is downloaded', !lg.some((h) => /\/assets\/(dash|admin|ux)\./.test(h)), JSON.stringify(lg));
  R.ok('the API host is connected early (preconnect)', await pg.evaluate(() => !!document.querySelector('link[rel=preconnect][href^="https://ppegbmqkcdwopakewetl.supabase.co"]')));

  // ---- 5. signed in, landing page, session needs refreshing on a slow line: drawn once, as the right person ----
  const l = await sample(env, { route: '/', delay: 2200, expired: true, wait: 9000 });
  R.ok('landing + slow session refresh: the page is drawn once (no guest version first)', batches(l.b).length === 1, JSON.stringify(batches(l.b)));
  R.ok('landing + slow session: no console errors', l.c.errors.length === 0, l.c.errors.slice(0, 2).join(' | '));

  // ---- 6. moving inside the app over a slow line: grey blocks, then the page fades into them (no second "build") ----
  process.env.MOCK_DELAY = '0';
  const cn = await context(env, { role: 'customer' }); const pn = await cn.newPage();
  await pn.goto(env.base + '/#/app', { waitUntil: 'load' }); await pn.waitForTimeout(1800);
  process.env.MOCK_DELAY = '900';
  await pn.evaluate(() => { window.__cls = []; new MutationObserver(() => { const v = document.getElementById('v'); window.__cls.push([v.className, !!v.querySelector('.skp')]); }).observe(document.getElementById('v'), { attributes: true, attributeFilter: ['class'], childList: true }); });
  await pn.evaluate(() => { location.hash = '#/app/requests'; });
  await pn.waitForTimeout(3500);
  const cls = await pn.evaluate(() => window.__cls);
  process.env.MOCK_DELAY = '0';
  R.ok('in-app: a skeleton was shown while waiting', cls.some((x) => x[1]), JSON.stringify(cls.slice(0, 4)));
  const iSk = cls.findIndex((x) => x[1]); const later = iSk >= 0 ? cls.slice(iSk + 1) : [];
  R.ok('in-app: the content then fades in (pg-fill) over the blocks', later.some((x) => /pg-fill/.test(x[0])), JSON.stringify(cls.map((x) => x[0].replace(/\s+/g, '.') + (x[1] ? '*' : '')).slice(-6)));
  R.ok('in-app: it does not replay the full build-in (pg-in) after the blocks were already shown', !later.some((x) => /pg-in/.test(x[0])), JSON.stringify(cls.map((x) => x[0].replace(/\s+/g, '.')).slice(-6)));
  R.ok('in-app: no console errors', cn.errors.length === 0, cn.errors.slice(0, 2).join(' | '));

  for (const [n, x] of [['fast', f.c], ['very slow', b.c], ['preload customer', ca], ['preload admin', cb], ['preload visitor', cg]]) R.ok(`${n}: no console errors`, x.errors.length === 0, x.errors.slice(0, 2).join(' | '));
  await env.stop(); R.done();
})();
