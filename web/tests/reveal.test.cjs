// First open draws the page once: the splash holds until the real page (chrome + content) is in place, then one reveal.
// Scripts are delayed like on a phone network; after the reveal nothing in the chrome or the hero may be re-created.
const { start, context, reporter } = require('./support/run.cjs');

async function open(env, R, label, o) {
  const ctx = await context(env, { signedIn: o.signedIn, touch: true });
  await ctx.route(/\/assets\/.*\.js$/, async (r) => { await new Promise((s) => setTimeout(s, 700)); r.continue(); });
  await ctx.addInitScript(() => {
    window.__rv = { at: 0, late: [] };
    const t0 = performance.now();
    new MutationObserver((ms) => {
      const d = document.documentElement;
      for (const m of ms) {
        if (m.type === 'attributes' && m.target === d && !d.classList.contains('k-wait') && !window.__rv.at && document.readyState !== 'loading') window.__rv.at = performance.now() - t0;
        if (m.type !== 'childList' || !window.__rv.at) continue;
        const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
        if (!el || el.closest('#splash,#toast,#prog,.ghost,#planslot,[data-count],.rpl')) continue;
        if (el.closest('#tabs,#plinks,#pauth,#tb,#drawer,#foot') || el.id === 'v' || el.closest('.hero,.hello')) window.__rv.late.push(el.id || el.className);
      }
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  });
  const p = await ctx.newPage();
  const t = Date.now();
  await p.goto(env.base + '/' + o.hash, { waitUntil: 'commit' });
  const waited = await p.evaluate(() => document.documentElement.classList.contains('k-wait'));
  await p.waitForFunction(() => !document.documentElement.classList.contains('k-wait'), null, { timeout: 8000 });
  const shown = await p.evaluate(() => ({
    tabs: document.querySelectorAll('#tabs .bn-i').length,
    v: document.getElementById('v').children.length,
    vis: getComputedStyle(document.getElementById('app')).visibility,
  }));
  await p.waitForTimeout(2200);
  const after = await p.evaluate(() => ({ late: window.__rv.late.filter((x) => !/bn-pill|tpill/.test(x)), splash: !!document.getElementById('splash'), h: location.hash }));
  R.ok(`${label}: page waits behind the splash`, waited);
  R.ok(`${label}: revealed with the chrome and the page already drawn`, shown.tabs >= 4 && shown.v > 0 && shown.vis === 'visible', JSON.stringify(shown));
  R.ok(`${label}: nothing in the chrome or the page is redrawn after the reveal`, after.late.length === 0, after.late.slice(0, 6).join(' | '));
  R.ok(`${label}: splash removed`, !after.splash);
  R.ok(`${label}: revealed in reasonable time`, Date.now() - t < 6000, Date.now() - t + 'ms');
  R.ok(`${label}: no errors`, ctx.errors.length === 0, ctx.errors.slice(0, 2).join(' | '));
  await ctx.close();
  return after;
}

(async () => {
  const env = await start(); const R = reporter('reveal');
  await open(env, R, 'landing (visitor)', { hash: '', signedIn: false });
  await open(env, R, 'landing (signed in)', { hash: '', signedIn: true });
  await open(env, R, 'login', { hash: '#/login', signedIn: false });
  const d = await open(env, R, 'dashboard', { hash: '#/app', signedIn: true });
  R.ok('dashboard: stays on the dashboard', d.h === '#/app', d.h);
  await env.stop(); R.done();
})();
