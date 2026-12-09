// Route sweep against the mock backend: every route renders, no console errors, no horizontal overflow, no leaked
// "undefined"/"[object Object]"/"NaN" text, no grey placeholder blocks left on screen once the page settled, and the
// Back button appears exactly on non-root routes.
const { start, context, reporter } = require('./support/run.cjs');
const PUBLIC = ['#/', '#/pricing', '#/apps', '#/login', '#/signup', '#/forgot', '#/help'];
const APP = ['#/app', '#/app/sites', '#/app/new', '#/app/site/s1', '#/app/site/s1/items', '#/app/billing', '#/app/settings', '#/app/support', '#/app/notes', '#/app/link', '#/app/apps', '#/app/bot', '#/app/contracts', '#/app/analytics', '#/app/requests', '#/app/services', '#/app/site/s1/qr'];
const ADMIN = ['#/admin', '#/admin/inbox', '#/admin/users', '#/admin/sites', '#/admin/plans', '#/admin/subs', '#/admin/tickets', '#/admin/requests', '#/admin/ops', '#/admin/apps', '#/admin/settings', '#/admin/prompts', '#/admin/chat', '#/admin/wa', '#/admin/monitor', '#/admin/invoices', '#/admin/engine', '#/admin/analytics', '#/admin/payments', '#/admin/banners', '#/admin/audit', '#/admin/security', '#/admin/contracts', '#/admin/services'];
const ROOTS = new Set(['#/', '#/app', '#/admin']);
const MATRIX = [
  { name: 'mobile/ar/light', vp: { width: 390, height: 844 }, lang: 'ar', dark: false, sets: ['pub', 'app', 'admin'] },
  { name: 'desktop/ar/dark', vp: { width: 1280, height: 800 }, lang: 'ar', dark: true, sets: ['pub', 'app', 'admin'] },
  { name: 'mobile/en/dark', vp: { width: 390, height: 844 }, lang: 'en', dark: true, sets: ['pub', 'app'] },
  { name: 'desktop/en/light', vp: { width: 1280, height: 800 }, lang: 'en', dark: false, sets: ['pub', 'app', 'admin'] },
];
(async () => {
  const env = await start(); const R = reporter('routes');
  for (const m of MATRIX) {
    for (const set of m.sets) {
      const list = set === 'pub' ? PUBLIC : set === 'app' ? APP : ADMIN;
      const ctx = await context(env, { viewport: m.vp, lang: m.lang, dark: m.dark, role: set === 'admin' ? 'admin' : 'customer', signedIn: set !== 'pub' });
      const page = await ctx.newPage();
      await page.goto(env.base + '/#/_boot', { waitUntil: 'load' }); await page.waitForTimeout(600);
      for (const h of list) {
        ctx.errors.length = 0;
        await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(900);
        const r = await page.evaluate(() => {
          const V = document.getElementById('v'); const txt = (V.innerText || '').trim();
          const vis = (e) => !!e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0;
          const back = [...document.querySelectorAll('#tb .back, #pback')].find(vis);
          return { sk: V.querySelectorAll('.sk, .skp, .sk-card').length, hash: location.hash, len: txt.length + (V.querySelector('iframe.emb, table') ? 100 : 0), text: txt.slice(0, 4000), bad: (txt.match(/\bundefined\b|\[object Object\]|\bNaN\b/g) || []).slice(0, 3), over: document.documentElement.scrollWidth - document.documentElement.clientWidth, back: vis(back), dark: document.documentElement.classList.contains('dark') || document.body.classList.contains('dark'), dir: document.documentElement.dir };
        });
        const label = `${m.name} ${h}`;
        const problems = [];
        if (r.hash !== h && !(h === '#/' && r.hash === '#/')) problems.push('redirected to ' + r.hash);
        if (r.len < 20) problems.push('empty (' + r.len + ' chars)');
        if (r.bad.length) problems.push('leaked ' + r.bad.join(',') + ' in: ' + (r.text.match(/.{0,30}(undefined|\[object Object\]|NaN).{0,30}/) || [''])[0].replace(/\s+/g, ' '));
        if (r.over > 1) problems.push('h-overflow ' + r.over + 'px');
        if (r.sk) problems.push(r.sk + ' grey placeholder blocks still on screen after the page settled');
        if (ctx.errors.length) problems.push('errors: ' + ctx.errors.slice(0, 2).join(' | ').slice(0, 160));
                if (!ROOTS.has(h) && !r.back) problems.push('missing Back button');
        if (ROOTS.has(h) && r.back) problems.push('Back button on root');
        if (m.dark && !r.dark) problems.push('dark theme not applied');
        if (m.lang === 'en' && r.dir !== 'ltr') problems.push('en not ltr');
        R.ok(label, !problems.length, problems.join('; '));
      }
      await ctx.close();
    }
  }
  await env.stop(); R.done();
})().catch((e) => { console.error(e); process.exit(1); });
