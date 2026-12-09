// Entrance animations run ONCE. A page that "draws twice" is usually not a second render: it is the same cards rising again
// about a second after they arrived, because the rule that animated them changed when a transient class (pg-f, pg-t,
// pg-in, pg-fill) came off #v and a different rule took over. This test records every animationstart inside the page and
// fails when one element (or one pseudo-element) starts an animation twice while a page settles.
//   - every route, arrived at from the previous one (phone), and a few on desktop
//   - the first screen after signing in, Back/forward to a visited page (painted from cache), tab swaps inside a site
//   - a slow network (content arrives over a skeleton)
const { start, context, reporter } = require('./support/run.cjs');
const { PUBLIC, APP, ADMIN } = require('./support/routelists.cjs');

const probe = () => {
  window.__cnt = new WeakMap(); window.__rows = []; window.__rec = true;
  const d = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + '.' + String(e.className && e.className.baseVal === undefined ? e.className : '').trim().split(/\s+/).slice(0, 3).join('.');
  document.addEventListener('animationstart', (e) => {
    if (!window.__rec || e.target.closest('.ghost, #splash')) return;
    const all = window.__cnt.get(e.target) || {}; const k = e.pseudoElement || ''; const c = (all[k] = all[k] || []);
    c.push(e.animationName); window.__cnt.set(e.target, all);
    if (c.length === 2) window.__rows.push(c.join('->') + ' on ' + d(e.target) + k);
  }, true);
};
const take = (p) => p.evaluate(() => { const r = window.__rows.slice(); window.__rows = []; window.__cnt = new WeakMap(); return r; });
const brief = (r) => r.length + ' twice: ' + [...new Set(r.map((x) => x.replace(/\.[^ ]*$/, '')))].slice(0, 4).join(' | ');

(async () => {
  const env = await start(); const R = reporter('once');
  const open = async (o) => { const ctx = await context(env, { touch: o.vp ? o.vp.width < 500 : true, ...o }); const p = await ctx.newPage(); await p.addInitScript(probe); return { ctx, p }; };
  const go = async (p, h, ms = 2000) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(ms); return take(p); };

  // every route, arrived at from the previous one; the settle time covers the longest transient class (1.4 s)
  for (const [set, list, role, signedIn] of [['pub', PUBLIC, 'customer', false], ['app', APP, 'customer', true], ['admin', ADMIN, 'admin', true]]) {
    const { ctx, p } = await open({ role, signedIn, viewport: { width: 390, height: 844 } });
    await p.goto(env.base + '/#/_boot', { waitUntil: 'load' }); await p.waitForTimeout(700); await take(p);
    for (const h of list) { const r = await go(p, h); R.ok(`phone ${set} ${h}`, !r.length, r.length ? brief(r) : ''); }
    await ctx.close();
  }
  // desktop (sidebar layout): the main pages
  for (const [set, list, role, signedIn] of [['pub', ['#/', '#/pricing', '#/apps'], 'customer', false], ['app', ['#/app', '#/app/sites', '#/app/site/s1', '#/app/billing', '#/app/services'], 'customer', true], ['admin', ['#/admin', '#/admin/inbox', '#/admin/analytics'], 'admin', true]]) {
    const { ctx, p } = await open({ role, signedIn, viewport: { width: 1280, height: 800 } });
    await p.goto(env.base + '/#/_boot', { waitUntil: 'load' }); await p.waitForTimeout(700); await take(p);
    for (const h of list) { const r = await go(p, h); R.ok(`desktop ${set} ${h}`, !r.length, r.length ? brief(r) : ''); }
    await ctx.close();
  }

  // first screen after signing in
  { const { ctx, p } = await open({ signedIn: false });
    await p.goto(env.base + '/#/login', { waitUntil: 'load' }); await p.waitForTimeout(1800); await take(p);
    await p.fill('input[name=email]', 'a@b.ly'); await p.fill('input[name=pass]', 'secret123');
    await p.tap('form[data-form=login] button:not([type=button])'); await p.waitForTimeout(4200);
    const r = await take(p); R.ok('first screen after signing in', !r.length && (await p.evaluate(() => location.hash)) === '#/app', r.length ? brief(r) : '');
    await ctx.close(); }

  // visited pages (cache), tab swaps inside a site
  { const { ctx, p } = await open({});
    await p.goto(env.base + '/#/app', { waitUntil: 'load' }); await p.waitForTimeout(2600); await take(p);
    await go(p, '#/app/sites');
    await p.evaluate(() => history.back()); await p.waitForTimeout(2600); let r = await take(p); R.ok('Back to a visited page', !r.length, r.length ? brief(r) : '');
    r = await go(p, '#/app/sites', 2400); R.ok('forward again to a visited page', !r.length, r.length ? brief(r) : '');
    await go(p, '#/app/site/s1');
    for (const t of ['items', 'orders', 'qr', 'overview']) { r = await go(p, '#/app/site/s1/' + t, 1800); R.ok('site tab -> ' + t, !r.length, r.length ? brief(r) : ''); }
    await ctx.close(); }

  // slow network: content arrives over a skeleton
  const keep = process.env.MOCK_DELAY; process.env.MOCK_DELAY = '700';
  for (const h of ['#/app', '#/app/sites']) { const { ctx, p } = await open({}); await p.goto(env.base + '/' + h, { waitUntil: 'commit' }); await p.waitForTimeout(5200); const r = await take(p); R.ok('slow network, direct ' + h, !r.length, r.length ? brief(r) : ''); await ctx.close(); }
  { const { ctx, p } = await open({}); await p.goto(env.base + '/#/app', { waitUntil: 'load' }); await p.waitForTimeout(4500); await take(p);
    for (const h of ['#/app/billing', '#/app/sites']) { const r = await go(p, h, 4200); R.ok('slow network, in-app nav -> ' + h, !r.length, r.length ? brief(r) : ''); }
    await ctx.close(); }
  if (keep === undefined) delete process.env.MOCK_DELAY; else process.env.MOCK_DELAY = keep;

  await env.stop(); R.done();
})().catch((e) => { console.error(e); process.exit(1); });
