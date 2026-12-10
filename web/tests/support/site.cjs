// Serves a generated customer site the way the edge worker does (hook injected right after <head>) on top of a mocked
// backend, so the cart, search, coupons and booking dialogs of a published site can be exercised in Chromium.
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { context } = require('./run.cjs');

const SB = 'https://sb.test';
const SITE = '11111111-2222-4333-8444-555555555555';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const SLOTS = [{ t: 540, ok: true }, { t: 570, ok: true }, { t: 600, ok: false }, { t: 630, ok: true }];

let edgeHooks = null;
async function edge() {
  if (!edgeHooks) edgeHooks = (await import(pathToFileURL(path.resolve(__dirname, '..', '..', 'dist', '_worker.js')).href)).default.__test;
  return edgeHooks;
}
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });

// One generated site document per spec, produced by the app's own generator.
const BASE = {
  ar: { name: 'اختبار', addr: 'طرابلس، ليبيا', hours: 'يومياً 9 ص - 9 م', desc: 'وصف قصير للنشاط التجاري يظهر في الصفحة الرئيسية.', cur: 'د.ل' },
  en: { name: 'Test', addr: 'Tripoli, Libya', hours: 'Daily 9am - 9pm', desc: 'A short description of the business shown on the home page.', cur: 'LYD' },
};
async function genDocs(env, specs) {
  const ctx = await context(env, { signedIn: false });
  const p = await ctx.newPage();
  await p.goto(env.base + '/', { waitUntil: 'load' });
  await p.waitForTimeout(900);
  const docs = await p.evaluate(async ({ specs, BASE }) => {
    await window.__ibkNeed('gen');
    const out = {};
    for (const s of specs) {
      const lang = s.lang || 'ar';
      const b = Object.assign({
        type: s.type, lang, phone: '0912345678', wa: '0912345678', email: 'hello@example.com', color: '#2433ff',
        bk_from: '09:00', bk_to: '17:00', bk_step: 30, bk_cap: 1, bk_ahead: 30, bk_lead: 1, bk_tz: 'Africa/Tripoli',
        bk_d0: true, bk_d1: true, bk_d2: true, bk_d3: true, bk_d4: true, bk_d5: true, bk_d6: true,
      }, BASE[lang], s.over || {});
      if (!b.name || b.name === BASE[lang].name) b.name = BASE[lang].name + ' ' + s.type;
      try { b.dna = window.newDNA(s.type); } catch (e) {}
      try { out[s.key] = window.genSite(b); } catch (e) { out[s.key] = 'ERR ' + e.message; }
    }
    return out;
  }, { specs, BASE });
  await ctx.close();
  return docs;
}

// mount(browser, name, html, { lang, touch, viewport, stock, info, wait }) -> { ctx, page, log }
async function mount(browser, name, html, o = {}) {
  const w = await edge();
  const doc = w.withHook(html, w.siteHook(SB, SITE, true));
  const ctx = await browser.newContext({
    viewport: o.viewport || { width: 390, height: 844 }, serviceWorkers: 'block',
    hasTouch: !!o.touch, isMobile: !!o.touch, locale: o.lang === 'en' ? 'en-US' : 'ar',
  });
  const log = { errors: [], reqs: [], track: [], orders: [], bookings: [], popups: [] };
  const page = await ctx.newPage();
  page.setDefaultTimeout(o.timeout || 8000);
  page.on('pageerror', (e) => log.errors.push('pageerror: ' + String(e.message || e).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') log.errors.push('console: ' + m.text().slice(0, 200)); });
  ctx.on('page', (p) => { if (p !== page) log.popups.push(p); });
  await ctx.route('**/*', async (route) => {
    const req = route.request(), url = req.url();
    if (url.startsWith('https://site.test/')) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: doc });
    if (url.startsWith(SB)) {
      const pth = url.slice(SB.length);
      log.reqs.push(req.method() + ' ' + pth.slice(0, 90));
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
      if (pth.startsWith('/functions/v1/track')) { try { log.track.push(JSON.parse(req.postData() || '{}')); } catch (e) {} return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } }); }
      if (pth.startsWith('/functions/v1/orders')) {
        if (req.method() === 'GET') return json(route, { ok: true, stock: o.stock || {} });
        log.orders.push(JSON.parse(req.postData() || '{}'));
        return json(route, { ok: true, order_no: 7 });
      }
      if (pth.startsWith('/functions/v1/bookings')) {
        if (req.method() === 'GET') return json(route, { slots: SLOTS, dur: 30 });
        const b = JSON.parse(req.postData() || '{}'); log.bookings.push(b);
        if (b.op === 'info') return json(route, Object.assign({ ok: true, book: true, table: false, quote: true, staff: [], max_party: 0, accounts: false, quote_files: false, coupons: true }, o.info || {}));
        if (b.op === 'slots') return json(route, { slots: SLOTS, dur: 30 });
        if (b.op === 'coupon') return json(route, { ok: true, discount: 5, subtotal: 100, total: 95 });
        if (b.op === 'book') return json(route, { ok: true, booking_no: 12, status: 'pending', discount: 0, price: 30 });
        if (b.op === 'quote') return json(route, { ok: true, quote_no: 3, status: 'new' });
        return json(route, { error: 'bad_op' }, 400);
      }
      return json(route, {}, 404);
    }
    if (req.resourceType() === 'image') return route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
    if (/fonts\.(googleapis|gstatic)\.com/.test(url)) return route.fulfill({ status: 200, contentType: /gstatic/.test(url) ? 'font/woff2' : 'text/css', body: '' });
    return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
  });
  await page.goto('https://site.test/' + name, { waitUntil: 'load' });
  await page.waitForTimeout(o.wait || 1000);
  return { ctx, page, log };
}

module.exports = { mount, genDocs, SB, SITE };
