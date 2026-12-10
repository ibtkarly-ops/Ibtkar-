// Customer sites inside the platform: a sub-domain visit never paints the platform first, the sites-list previews fill their
// boxes, and the site "Business" tab (settings, team, discount codes, invoices).
const fs = require('node:fs'), path = require('node:path');
const { start, context, reporter } = require('./support/run.cjs');
const DIST = path.resolve(__dirname, '..', 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.txt': 'text/plain', '.xml': 'text/xml' };
// serve the built app on a made-up host name (http, so no certificates): location.hostname is then what a visitor really has
async function onHost(ctx, host) {
  await ctx.route(`http://${host}/**`, (r) => {
    const u = new URL(r.request().url()); let f = path.join(DIST, decodeURIComponent(u.pathname));
    if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIST, 'index.html');
    r.fulfill({ status: 200, headers: { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }, body: fs.readFileSync(f) });
  });
}
const SITE = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>متجر عبير</title></head><body style="margin:0;background:#101010;color:#fff"><h1 id="the-site">متجر عبير للعطور</h1></body></html>';
// every animation frame: is any part of the platform painted? (the platform's #app has a real height; the site document has no #app)
const watch = () => {
  window.__seen = { platform: 0, frames: 0, site: 0 };
  const tick = () => {
    const a = document.getElementById('app');
    if (a && a.getBoundingClientRect().height > 0 && getComputedStyle(a).display !== 'none') window.__seen.platform++;
    if (document.getElementById('the-site') || document.getElementById('sf')) window.__seen.site++;   // the /<slug> form shows the site inside an iframe
    window.__seen.frames++;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

(async () => {
  const env = await start(); const R = reporter('sitepages');

  // ---- a customer's site on its own sub-domain: the platform is never painted while the site is fetched ----
  for (const [name, vp, touch] of [['phone', { width: 390, height: 844 }, true], ['desktop', { width: 1280, height: 800 }, false]]) {
    const c = await context(env, { role: 'customer', signedIn: false, touch, viewport: vp, rpc: { get_published_site: [{ website_id: 'w-abeir', html: SITE }] }, tables: { platform_settings: [{ key: 'public.sites_root_domain', value: 'ibtkar.ly' }] } });
    await onHost(c, 'abeir.ibtkar.ly'); await c.addInitScript(watch);
    const p = await c.newPage(); await p.goto('http://abeir.ibtkar.ly/', { waitUntil: 'commit' });
    await p.waitForSelector('#the-site', { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(500);
    const s = await p.evaluate(() => ({ seen: window.__seen, h: (document.getElementById('the-site') || {}).textContent, title: document.title }));
    const calls = c.mock.calls.filter((x) => /rpc\/get_published_site/.test(x.url));
    R.ok(`sub-domain (${name}): the page is replaced by the customer's site`, /عبير/.test(s.h || '') && s.title === 'متجر عبير', JSON.stringify(s));
    R.ok(`sub-domain (${name}): the IBTIKAR page is never painted before the site (0 frames)`, s.seen && s.seen.platform === 0, JSON.stringify(s.seen));
    R.ok(`sub-domain (${name}): the site is fetched once (started before the scripts, reused by the app)`, calls.length === 1, String(calls.length));
    R.ok(`sub-domain (${name}): no console errors`, c.errors.length === 0, c.errors.slice(0, 2).join(' | '));
    await c.close();
  }
  { // a platform host that has a prefix (www) is not a customer site: the app opens normally behind its splash
    const c = await context(env, { role: 'customer', signedIn: false, touch: true });
    await onHost(c, 'www.ibtkar.ly'); await c.addInitScript(watch);
    const p = await c.newPage(); await p.goto('http://www.ibtkar.ly/', { waitUntil: 'load' }); await p.waitForTimeout(2800);
    const s = await p.evaluate(() => ({ cls: document.documentElement.className, h: (document.getElementById('app') || { getBoundingClientRect: () => ({ height: 0 }) }).getBoundingClientRect().height, text: document.body.innerText.length }));
    R.ok('www host: the platform opens as usual (not treated as a customer site)', !/ibk-site/.test(s.cls) && s.h > 200 && s.text > 100, JSON.stringify(s));
    await c.close();
  }
  { // the path form (/<slug>) behaves the same
    const c = await context(env, { role: 'customer', signedIn: false, touch: true, rpc: { get_published_site: [{ website_id: 'w-abeir', html: SITE }] } });
    await onHost(c, 'ibtkar.ly'); await c.addInitScript(watch);
    const p = await c.newPage(); await p.goto('http://ibtkar.ly/abeir', { waitUntil: 'commit' });
    await p.waitForSelector('#sf', { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(400);
    const s = await p.evaluate(() => window.__seen);
    R.ok('/<slug> form: the IBTIKAR page is never painted before the site either', s && s.site > 0 && s.platform === 0, JSON.stringify(s));
    await c.close();
  }

  // ---- sites list: each preview fills its box exactly ----
  const page = '<!doctype html><html><body style="margin:0;background:#123"><header style="padding:20px;background:#0a5cff;color:#fff">h</header><section style="min-height:100vh;background:linear-gradient(#123,#f80)"><h1 style="color:#fff">x</h1></section></body></html>';
  for (const [name, o] of [['phone', { touch: true, viewport: { width: 390, height: 844 } }], ['desktop', { touch: false, viewport: { width: 1200, height: 760 } }], ['phone dark', { touch: true, dark: true, viewport: { width: 390, height: 844 } }]]) {
    const c = await context(env, { role: 'customer', ...o });
    await c.route('**/rest/v1/websites?*select=config*', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ config: { html: page } }) }));
    const p = await c.newPage(); await p.goto(env.base + '/#/app/sites', { waitUntil: 'load' });
    await p.waitForSelector('.sthumb .fr iframe', { timeout: 10000 }).catch(() => {}); await p.waitForTimeout(400);
    const fill = () => p.evaluate(() => [...document.querySelectorAll('.sthumb')].filter((b) => b.querySelector('iframe')).map((b) => { const q = b.querySelector('iframe').getBoundingClientRect(), r = b.getBoundingClientRect(); return [Math.round(q.width / r.width * 100), Math.round(q.height / r.height * 100), Math.round(r.width), Math.round(r.height)]; }));
    const a = await fill();
    R.ok(`previews (${name}): the preview covers its whole box`, a.length >= 1 && a.every((x) => x[0] >= 99 && x[0] <= 101 && x[1] >= 99 && x[1] <= 101), JSON.stringify(a));
    if (name === 'desktop') {
      await p.setViewportSize({ width: 760, height: 760 }); await p.waitForTimeout(500);
      const b = await fill();
      R.ok('previews: still cover the box after the window is resized', b.length >= 1 && b.every((x) => x[0] >= 99 && x[0] <= 101 && x[1] >= 99 && x[1] <= 101) && b[0][2] !== a[0][2], JSON.stringify([a[0], b[0]]));
    }
    R.ok(`previews (${name}): no console errors`, c.errors.length === 0, c.errors.slice(0, 2).join(' | '));
    await c.close();
  }

  // ---- the site "Business" tab: five sections behind a sliding switch, cards instead of tables ----
  const iso = (m = 0) => new Date(Date.now() - m * 60000).toISOString();
  const SDJ = (o) => '<!doctype html><html><body><h1>موقع</h1><script id="site-data" type="application/json">' + JSON.stringify({ items: [{ n: 'وردة', p: '12' }], cur: 'LYD', ...o }) + '</script></body></html>';
  const HB = SDJ({ book: { svc: ['قص'] } }), HN = SDJ({});
  const UID = '11111111-2222-3333-4444-555555555555';
  const mkSite = (html) => ({ id: 's1', owner_id: UID, name: 'صالون ليلى', slug: 'layla', site_type: 'booking', status: 'published', url: 'https://layla.ibtkar.ly', created_at: iso(), config: { html } });
  const FULL = (html) => ({
    websites: [mkSite(html)],
    site_features: [{ website_id: 's1', accounts: true, quote_files: false, tax_pct: 5, inv_prefix: 'LYL', pay_link: 'https://pay.example.com/?amount={amount}', pay_note: 'حوّل على الحساب' }],
    site_resources: [
      { id: 'r1', website_id: 's1', name: 'ليلى', kind: 'staff', services: ['قص', 'صبغة'], days: [0, 1, 2, 3, 4], from_min: 600, to_min: 1080, max_per_day: 8, active: true },
      { id: 'r2', website_id: 's1', name: 'عبد الرحمن بن محمد الفيتوري الكبير جداً جداً', kind: 'staff', services: [], days: [0, 1, 2, 3, 4, 5, 6], from_min: null, to_min: null, max_per_day: null, active: false },
    ],
    site_coupons: [
      { id: 'c1', website_id: 's1', code: 'FIRST', kind: 'pct', value: 100, min_total: 0, max_uses: null, used: 12, per_phone: true, scope: 'all', valid_from: null, valid_to: null, active: true },
      { id: 'c2', website_id: 's1', code: 'RAMADAN10', kind: 'pct', value: 10, min_total: 50, max_uses: 50, used: 31, per_phone: true, scope: 'bookings', valid_from: '2026-12-05', valid_to: '2026-12-30', active: true },
    ],
    site_invoices: [
      { id: 'i1', website_id: 's1', invoice_no: 12, prefix: 'LYL', customer_name: 'منى الحداد', customer_phone: '0925551234', source: 'booking', total: 250, paid: 100, tax: 11.9, currency: 'LYD', status: 'partial', due_date: null, created_at: iso(300) },
      { id: 'i2', website_id: 's1', invoice_no: 11, prefix: 'LYL', customer_name: 'هدى', customer_phone: null, source: 'manual', total: 120, paid: 120, tax: 0, currency: 'LYD', status: 'paid', due_date: null, created_at: iso(3000) },
      { id: 'i3', website_id: 's1', invoice_no: 10, prefix: 'LYL', customer_name: 'خالد', customer_phone: null, source: 'order', total: 80, paid: 0, tax: 0, currency: 'LYD', status: 'issued', due_date: null, created_at: iso(5000) },
      { id: 'i4', website_id: 's1', invoice_no: 9, prefix: 'LYL', customer_name: 'نجلاء', customer_phone: null, source: 'quote', total: 60, paid: 0, tax: 0, currency: 'LYD', status: 'void', due_date: null, created_at: iso(9000) },
    ],
    site_customers: ['منى الحداد', 'سالم', 'هدى', 'خالد', 'نجلاء', 'منى السنوسي', 'عادل', 'ريم', 'يوسف'].map((n, i) => ({ id: 'cu' + i, website_id: 's1', name: n, phone: '09' + (25550000 + i * 111), created_at: iso(i * 1500), last_login: i % 2 ? iso(i * 200) : null })),
    site_orders: [], site_bookings: [],
  });
  const openBiz = async (c) => { const p = await c.newPage(); await p.goto(env.base + '/#/app/site/s1/biz', { waitUntil: 'load' }); await p.waitForSelector('.bz', { timeout: 10000 }); await p.waitForTimeout(700); return p; };
  const secs = ['set', 'team', 'cp', 'inv', 'cu'];
  const shown = (p) => p.evaluate(() => [...document.querySelectorAll('.bz-p')].map((x) => !!x.offsetParent));
  const pillGap = (p, k) => p.evaluate((k) => { const a = document.querySelector('.bz-pill').getBoundingClientRect(), b = document.querySelector('label[for=bzs-' + k + ']').getBoundingClientRect(); return Math.abs(a.left + a.width / 2 - (b.left + b.width / 2)); }, k);
  const rpcs = (c, fn) => c.mock.calls.filter((x) => x.method === 'POST' && x.url.includes('/rpc/' + fn));
  const dbc = (c, tb, m) => c.mock.calls.filter((x) => x.method === m && new RegExp('/rest/v1/' + tb + '(\\?|$)').test(x.url));
  const live = [{ website_id: 's1', html: HB, hash: 'x' }];

  for (const [name, o] of [['phone', { touch: true, viewport: { width: 390, height: 844 } }], ['desktop', { touch: false, viewport: { width: 1280, height: 860 } }], ['phone english dark', { touch: true, lang: 'en', dark: true, viewport: { width: 390, height: 844 } }]]) {
    const c = await context(env, { role: 'customer', persist: true, ...o, rpc: { get_published_site: live }, tables: FULL(HB) });
    const p = await openBiz(c);
    const cnt = await p.evaluate(() => ({ radios: document.querySelectorAll('input.bz-r').length, labels: document.querySelectorAll('.bz-nav label').length, panels: document.querySelectorAll('.bz-p').length }));
    R.ok(`business (${name}): five sections behind one switch`, cnt.radios === 5 && cnt.labels === 5 && cnt.panels === 5, JSON.stringify(cnt));
    R.ok(`business (${name}): only the first section is open, and nothing animates on the first draw`, JSON.stringify(await shown(p)) === '[true,false,false,false,false]' && await p.evaluate(() => !document.querySelector('.bz').classList.contains('bz-go') && getComputedStyle(document.querySelector('.bz-p')).animationName === 'none'));
    const hero = await p.evaluate(() => document.querySelector('.bz-h').textContent.replace(/\s+/g, ' '));
    R.ok(`business (${name}): the summary band shows billed, paid and due`, /450/.test(hero) && /220/.test(hero) && /230/.test(hero) && /49%/.test(hero), hero);
    let ok = true, why = [];
    for (const k of secs) {
      await p.click('label[for=bzs-' + k + ']'); await p.waitForTimeout(800);
      const sh = await shown(p), gap = await pillGap(p, k), ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (sh.filter(Boolean).length !== 1 || !sh[secs.indexOf(k)] || gap > 3 || ov > 1) { ok = false; why.push(k + ':' + JSON.stringify(sh) + ' gap=' + Math.round(gap) + ' ov=' + ov); }
    }
    R.ok(`business (${name}): every section opens alone, the highlight lands on it, nothing spills sideways`, ok, why.join(' | '));
    if (name === 'phone') {
      await p.click('label[for=bzs-set]'); await p.waitForTimeout(800);
      await p.click('label[for=bzs-inv]');
      const xs = []; for (let i = 0; i < 8; i++) { await p.waitForTimeout(35); xs.push(await p.evaluate(() => { const r = document.querySelector('.bz-pill').getBoundingClientRect(); return Math.round(r.left + r.width / 2); })); }
      R.ok('business (phone): the highlight glides between sections instead of jumping', new Set(xs).size >= 3, xs.join(','));
      // tapping a section while the page is scrolled must not throw it back to the top (the hidden radio used to take focus and the browser centred it)
      await p.click('label[for=bzs-cp]'); await p.waitForTimeout(500);
      await p.evaluate(() => scrollTo(0, 320)); await p.waitForTimeout(300);
      const y0 = await p.evaluate(() => scrollY);
      await p.click('label[for=bzs-inv]'); await p.waitForTimeout(500);
      const y1 = await p.evaluate(() => scrollY), on1 = await p.evaluate(() => document.querySelector('input.bz-r:checked').value);
      R.ok('business (phone): tapping a section while scrolled keeps the scroll position', y0 >= 300 && Math.abs(y1 - y0) <= 2 && on1 === 'inv', y0 + ' -> ' + y1 + ' (' + on1 + ')');
    }
    R.ok(`business (${name}): no console errors`, c.errors.length === 0, c.errors.slice(0, 2).join(' | '));
    await c.close();
  }

  // every control still reaches the same handler as before: settings, team, codes, invoices, payments
  {
    const c = await context(env, { role: 'customer', persist: true, touch: true, viewport: { width: 390, height: 844 }, rpc: { get_published_site: live }, tables: FULL(HB) });
    const p = await openBiz(c);
    const on = () => p.evaluate(() => document.querySelector('input.bz-r:checked').value);
    // settings
    await p.fill('input[name=tax_pct]', '7'); await p.fill('input[name=inv_prefix]', 'abc');
    R.ok('settings: the invoice prefix preview follows what is typed', await p.evaluate(() => document.querySelector('[data-bz=pfx]').textContent) === 'ABC-0001');
    await p.fill('input[name=pay_link]', 'https://pay.example.com/?x=1'); await p.click('[data-bz=ins][data-v="{ref}"]');
    R.ok('settings: a variable chip is inserted into the payment link', /\{ref\}/.test(await p.inputValue('input[name=pay_link]')));
    await p.uncheck('input[name=accounts]');
    await p.click('form[data-form=biz_feat] button.btn.p'); await p.waitForTimeout(800);
    const f = rpcs(c, 'set_site_features')[0];
    R.ok('settings: saving sends the same patch as before', !!f && f.body.p_site === 's1' && f.body.p_patch.tax_pct === 7 && f.body.p_patch.inv_prefix === 'ABC' && f.body.p_patch.accounts === false && /\{ref\}/.test(f.body.p_patch.pay_link) && f.body.p_patch.pay_note === 'حوّل على الحساب', JSON.stringify(f && f.body));
    R.ok('settings: after a save the owner is still on the same section', (await on()) === 'set');
    // team
    await p.click('label[for=bzs-team]'); await p.waitForTimeout(500);
    const longCard = await p.evaluate(() => { const a = [...document.querySelectorAll('.bz-res')].pop(); return a && a.scrollWidth <= a.clientWidth + 1; });
    R.ok('team: a very long name wraps inside its card', longCard === true);
    await p.click('.bz-res >> nth=0 >> button.bz-tg'); await p.waitForTimeout(700);
    const tg = dbc(c, 'site_resources', 'PATCH')[0];
    R.ok('team: the switch pauses the member (same update as before) and the section stays', !!tg && tg.body.active === false && (await on()) === 'team', JSON.stringify(tg && tg.body));
    await p.click('.bz-p:nth-child(2) .bz-add > summary'); await p.waitForTimeout(400);
    await p.fill('form[data-form=biz_res] input[name=name]', 'نور'); await p.fill('form[data-form=biz_res] input[name=services]', 'قص، صبغة'); await p.fill('form[data-form=biz_res] input[name=from]', '09:00'); await p.fill('form[data-form=biz_res] input[name=to]', '17:00');
    await p.uncheck('form[data-form=biz_res] input[name=d5]'); await p.uncheck('form[data-form=biz_res] input[name=d6]');
    await p.click('form[data-form=biz_res] button.btn.p'); await p.waitForTimeout(700);
    const rs = dbc(c, 'site_resources', 'POST')[0];
    R.ok('team: adding a member sends name, services, hours and the chosen days', !!rs && rs.body.name === 'نور' && rs.body.kind === 'staff' && rs.body.from_min === 540 && rs.body.to_min === 1020 && JSON.stringify(rs.body.days) === '[0,1,2,3,4]' && JSON.stringify(rs.body.services) === '["قص","صبغة"]', JSON.stringify(rs && rs.body));
    // discount codes
    await p.click('label[for=bzs-cp]'); await p.waitForTimeout(500);
    const cpOk = await p.evaluate(() => { const t = [...document.querySelectorAll('.bz-tk')]; return { n: t.length, stub: t[0].querySelector('.bz-tkv b').textContent, code: t[0].querySelector('code').textContent, uses: t[1].querySelector('.bz-use i') && t[1].querySelector('.bz-use i').style.getPropertyValue('--p') }; });
    R.ok('codes: each code is a ticket with its value, the code and a usage meter', cpOk.n === 2 && cpOk.stub === '100%' && cpOk.code === 'FIRST' && cpOk.uses === '62%', JSON.stringify(cpOk));
    await p.click('.bz-tk >> nth=1 >> button.bz-tg'); await p.waitForTimeout(700);
    const ct = dbc(c, 'site_coupons', 'PATCH')[0];
    R.ok('codes: the switch pauses a code and the section stays', !!ct && ct.body.active === false && (await on()) === 'cp', JSON.stringify(ct && ct.body));
    await p.click('.bz-p:nth-child(3) .bz-add > summary'); await p.waitForTimeout(400);
    await p.click('.ctl-chip[data-k=welcome]'); await p.click('form[data-form=biz_cp] button.btn.p'); await p.waitForTimeout(700);
    const cp = dbc(c, 'site_coupons', 'POST')[0];
    R.ok('codes: a ready-made start fills the same form and adds the code', !!cp && cp.body.kind === 'pct' && cp.body.value === 10 && cp.body.per_phone === true, JSON.stringify(cp && cp.body));
    // invoices
    await p.click('label[for=bzs-inv]'); await p.waitForTimeout(500);
    const inv = await p.evaluate(() => [...document.querySelectorAll('.bz-iv')].map((a) => ({ st: a.dataset.st, pay: !!a.querySelector('.bz-pay'), voidBtn: !!a.querySelector('[data-act=invvoid]') })));
    R.ok('invoices: payment only on open ones, cancel only on issued ones', inv.length === 4 && inv[0].pay && !inv[1].pay && inv[2].pay && inv[2].voidBtn && !inv[0].voidBtn && !inv[3].pay, JSON.stringify(inv));
    await p.click('.bz-iv >> nth=0 >> .bz-pay > summary'); await p.waitForTimeout(300);
    await p.click('.bz-iv >> nth=0 >> form[data-form=biz_pay] button'); await p.waitForTimeout(700);
    const pay = rpcs(c, 'invoice_pay')[0];
    R.ok('invoices: recording a payment sends the remaining amount by default', !!pay && pay.body.p_invoice === 'i1' && pay.body.p_amount === 150 && pay.body.p_method === 'cash', JSON.stringify(pay && pay.body));
    R.ok('invoices: the section stays after the payment', (await on()) === 'inv');
    await p.click('.bz-p:nth-child(4) .bz-add > summary'); await p.waitForTimeout(400);
    const F = 'form[data-form=biz_inv] ';
    await p.fill(F + 'input[name=name]', 'سالم'); await p.fill(F + 'input[name=phone]', '0911111111'); await p.fill(F + 'input[name=discount]', '5');
    const row = (i) => F + '.bz-li-r >> nth=' + i + ' >> ';
    await p.fill(row(0) + '[data-li=n]', 'تنظيف'); await p.fill(row(0) + '[data-li=q]', '2'); await p.fill(row(0) + '[data-li=p]', '10');
    await p.click(F + '[data-bz=liadd]');
    await p.fill(row(1) + '[data-li=n]', 'صيانة'); await p.fill(row(1) + '[data-li=p]', '5');
    const lines = () => p.evaluate(() => ({ v: document.querySelector('form[data-form=biz_inv] textarea[name=lines]').value, sub: document.querySelector('[data-bz=sub]').textContent, rows: document.querySelectorAll('form[data-form=biz_inv] .bz-li-r').length }));
    let L = await lines();
    R.ok('invoices: item rows become the "name | qty | price" lines the handler reads, with a live subtotal', L.v === 'تنظيف | 2 | 10\nصيانة | 1 | 5' && L.sub === '25' && L.rows === 2, JSON.stringify(L));
    await p.click(row(0) + '[data-bz=lirm]'); L = await lines();
    R.ok('invoices: removing a row updates the lines and the subtotal', L.v === 'صيانة | 1 | 5' && L.sub === '5' && L.rows === 1, JSON.stringify(L));
    await p.click(F + 'button.btn.p'); await p.waitForTimeout(800);
    const mi = rpcs(c, 'invoice_create_manual')[0];
    R.ok('invoices: the manual invoice goes through the same call', !!mi && mi.body.p_name === 'سالم' && mi.body.p_phone === '0911111111' && mi.body.p_discount === 5 && mi.body.p_currency === 'LYD' && JSON.stringify(mi.body.p_lines) === '[{"n":"صيانة","q":1,"p":"5"}]', JSON.stringify(mi && mi.body));
    // customers
    await p.click('label[for=bzs-cu]'); await p.waitForTimeout(500);
    const all = await p.evaluate(() => document.querySelectorAll('#bz-cl li').length);
    await p.fill('input[data-for=bz-cl]', 'منى'); await p.waitForTimeout(200);
    const left = await p.evaluate(() => [...document.querySelectorAll('#bz-cl li')].filter((x) => x.offsetParent).length);
    R.ok('customers: the search box filters the list as you type', all === 9 && left === 2, all + ' -> ' + left);
    R.ok('business: no console errors while using every control', c.errors.length === 0, c.errors.slice(0, 2).join(' | '));
    await c.close();
  }

  // deep links: the site search and invoice links open the Business tab on the right section
  {
    const c = await context(env, { role: 'customer', persist: true, touch: false, viewport: { width: 1280, height: 860 }, rpc: { get_published_site: live }, tables: FULL(HB) });
    const p = await c.newPage(); await p.goto(env.base + '/#/app/site/s1/overview', { waitUntil: 'load' }); await p.waitForSelector('#ctlq', { timeout: 10000 }); await p.waitForTimeout(500);
    const pick = async (q, row) => { await p.fill('#ctlq', q); await p.waitForTimeout(600); await p.click('#ctlr .ctl-ri >> text=' + row); await p.waitForSelector('.bz', { timeout: 8000 }); await p.waitForTimeout(500); return p.evaluate(() => ({ s: document.querySelector('input.bz-r:checked').value, h: location.hash })); };
    let r = await pick('فواتير', 'الفواتير');
    R.ok('search "invoices" opens the Business tab on the invoices section', r.s === 'inv' && /\/biz$/.test(r.h), JSON.stringify(r));
    await p.goto(env.base + '/#/app/site/s1/overview'); await p.waitForSelector('#ctlq', { timeout: 10000 }); await p.waitForTimeout(500);
    r = await pick('خصم', 'أكواد الخصم');
    R.ok('search "discount" opens it on the discount codes section', r.s === 'cp', JSON.stringify(r));
    await p.goto(env.base + '/#/app/site/s1/overview'); await p.waitForSelector('#ctlq', { timeout: 10000 }); await p.waitForTimeout(500);
    await p.fill('#ctlq', 'منى'); await p.waitForSelector('#ctlr .ctl-rg', { timeout: 4000 }); await p.waitForTimeout(600);
    await p.click('#ctlr .ctl-ri:has(.ctl-ric) >> text=منى السنوسي'); await p.waitForSelector('.bz', { timeout: 8000 }); await p.waitForTimeout(600);
    const cu = await p.evaluate(() => ({ s: document.querySelector('input.bz-r:checked').value, q: document.querySelector('input[data-for=bz-cl]').value, n: [...document.querySelectorAll('#bz-cl li')].filter((x) => x.offsetParent).length }));
    R.ok('picking a customer in the search opens the customers section with that word already typed', cu.s === 'cu' && cu.q === 'منى' && cu.n === 2, JSON.stringify(cu));
    // an invoice number elsewhere in the site opens the invoices section; another site starts from the first one again
    await p.goto(env.base + '/#/app/site/s1/qr'); await p.waitForTimeout(700);
    await p.evaluate(() => { const a = document.createElement('a'); a.id = 'bzlink'; a.href = '#/app/site/s1/biz'; a.dataset.bzs = 'inv'; a.textContent = 'INV'; a.style.cssText = 'position:fixed;top:10px;left:10px;z-index:9999;background:#fff;padding:8px'; document.body.append(a); });
    await p.click('#bzlink'); await p.waitForSelector('.bz', { timeout: 8000 }); await p.waitForTimeout(500);
    R.ok('an invoice link opens the invoices section', await p.evaluate(() => document.querySelector('input.bz-r:checked').value) === 'inv');
    await p.goto(env.base + '/#/app/site/s1/qr'); await p.waitForTimeout(500); await p.goto(env.base + '/#/app/site/s1/biz'); await p.waitForSelector('.bz', { timeout: 8000 }); await p.waitForTimeout(400);
    R.ok('coming back later, the tab keeps the section the owner was on', await p.evaluate(() => document.querySelector('input.bz-r:checked').value) === 'inv');
    R.ok('deep links: no console errors', c.errors.length === 0, c.errors.slice(0, 2).join(' | '));
    await c.close();
  }

  // a new site: every section explains itself, and the forms are already open
  {
    const c = await context(env, { role: 'customer', persist: true, touch: true, viewport: { width: 390, height: 844 }, rpc: { get_published_site: live }, tables: { websites: [mkSite(HB)], site_features: [], site_resources: [], site_coupons: [], site_invoices: [], site_customers: [], site_orders: [], site_bookings: [] } });
    const p = await openBiz(c); const out = [];
    for (const k of secs) { await p.click('label[for=bzs-' + k + ']'); await p.waitForTimeout(350); out.push(await p.evaluate(() => { const a = document.querySelector('input.bz-r:checked').value, s = [...document.querySelectorAll('.bz-p')][['set', 'team', 'cp', 'inv', 'cu'].indexOf(a)]; return [!!s.querySelector('.bz-em'), !!s.querySelector('details.bz-add[open]')]; })); }
    R.ok('empty site: team, codes, invoices and customers show a hint; the add forms are open', JSON.stringify(out) === '[[false,false],[true,true],[true,true],[true,true],[true,false]]', JSON.stringify(out));
    const hero = await p.evaluate(() => document.querySelector('.bz-h').textContent.replace(/\s+/g, ' '));
    R.ok('empty site: the summary band shows zeros, not NaN', !/NaN|undefined/.test(hero) && /0%/.test(hero), hero);
    await c.close();
    // a site without bookings: the team section says why it is empty and offers no form
    const c2 = await context(env, { role: 'customer', persist: true, touch: true, viewport: { width: 390, height: 844 }, rpc: { get_published_site: [{ website_id: 's1', html: HN, hash: 'x' }] }, tables: { ...FULL(HN) } });
    const p2 = await openBiz(c2); await p2.click('label[for=bzs-team]'); await p2.waitForTimeout(400);
    const nb = await p2.evaluate(() => ({ em: !!document.querySelectorAll('.bz-p')[1].querySelector('.bz-em'), form: !!document.querySelector('form[data-form=biz_res]') }));
    R.ok('a site without bookings: the team section explains it and has no add form', nb.em && !nb.form, JSON.stringify(nb));
    await c2.close();
  }

  await env.stop(); R.done();
})();
