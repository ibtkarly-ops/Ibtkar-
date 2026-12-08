// Responsiveness budgets under 4x CPU throttling against the mock backend (relative guard rails, not real-device numbers):
// time from route change to new content, and main-thread long tasks while navigating.
const { start, context, reporter } = require('./support/run.cjs');
const BUDGET = { navMs: 700, maxLongTask: 250, totalLongTasks: 1200 };
const FLOWS = [
  { label: 'public', role: 'customer', signedIn: false, steps: ['#/pricing', '#/apps', '#/login', '#/'] },
  { label: 'customer', role: 'customer', signedIn: true, steps: ['#/app/sites', '#/app/new', '#/app/site/s1', '#/app/site/s1/items', '#/app/billing', '#/app/settings'] },
  { label: 'admin', role: 'admin', signedIn: true, steps: ['#/admin', '#/admin/users', '#/admin/sites', '#/admin/plans'] },
];
(async () => {
  const env = await start(); const R = reporter('perf'); const rows = [];
  for (const f of FLOWS) {
    const ctx = await context(env, { role: f.role, signedIn: f.signedIn });
    const page = await ctx.newPage();
    await page.addInitScript(() => { window.__lt = []; try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__lt.push(Math.round(e.duration)))).observe({ type: 'longtask', buffered: true }); } catch (e) {} });
    const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.goto(env.base + '/#/_boot', { waitUntil: 'load' }); await page.waitForTimeout(1500);
    await page.evaluate(() => { window.__lt.length = 0; });
    const times = [];
    for (const h of f.steps) {
      const ms = await page.evaluate((hash) => new Promise((res) => {
        const V = document.getElementById('v'); const t0 = performance.now(); let first = null;
        const done = () => res(Math.round(performance.now() - t0));
        const mo = new MutationObserver(() => { if (V.innerText.trim().length > 20 && !V.querySelector('.sk, .sk3, .sk4')) { mo.disconnect(); done(); } });
        mo.observe(V, { childList: true, subtree: true, characterData: true });
        setTimeout(() => { mo.disconnect(); done(); }, 4000);
        location.hash = hash;
      }), h);
      times.push(ms); R.ok(`${f.label}: ${h} content in ${ms}ms (<=${BUDGET.navMs})`, ms <= BUDGET.navMs);
      await page.waitForTimeout(500);
    }
    const lt = await page.evaluate(() => window.__lt); const total = lt.reduce((a, b) => a + b, 0); const max = Math.max(0, ...lt);
    R.ok(`${f.label}: longest task ${max}ms (<=${BUDGET.maxLongTask})`, max <= BUDGET.maxLongTask);
    R.ok(`${f.label}: long tasks total ${total}ms (<=${BUDGET.totalLongTasks})`, total <= BUDGET.totalLongTasks);
    R.ok(`${f.label}: no console errors`, !ctx.errors.length, ctx.errors.slice(0, 2).join(' | '));
    await ctx.close();
  }
  await env.stop(); R.done();
})().catch((e) => { console.error(e); process.exit(1); });
