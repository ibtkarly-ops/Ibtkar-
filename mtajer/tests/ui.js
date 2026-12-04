'use strict';
// Browser test: serves mtajer/public over HTTP, mocks the Supabase API, and drives the real UI (visitor, merchant, admin/security).
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const PUB = path.resolve(__dirname, '..', 'public'); const SHOTS = process.env.SHOTS || '';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL -', m); } else console.log('ok  -', m); };

const UID = '11111111-2222-3333-4444-555555555555', SID = 'aaaaaaaa-0000-0000-0000-000000000001';
const color = '#c2410c';
const card = (o) => ({ id: SID, slug: 'amal-sweets', name: 'حلويات الأمل', description: 'كيك وحلويات طازجة كل يوم', city: 'طرابلس', address: null, logo_url: null, cover_url: null, color, accepts_orders: true, min_order: 0, phone: '218912345678', categories: ['حلويات'], ...o });
const P1 = { id: 'bbbbbbbb-0000-0000-0000-000000000001', section_id: 'cccccccc-0000-0000-0000-000000000001', name: 'كيكة شوكولاتة', description: 'غنية', price: 45.5, image_url: null, available: true, low: null };
const P2 = { id: 'bbbbbbbb-0000-0000-0000-000000000002', section_id: 'cccccccc-0000-0000-0000-000000000001', name: 'تشيز كيك', description: null, price: 60, image_url: null, available: true, low: 2 };
const P3 = { id: 'bbbbbbbb-0000-0000-0000-000000000003', section_id: null, name: 'قهوة', description: null, price: 8, image_url: null, available: false, low: null };
const STORE_ROW = { ...card(), id: SID, owner_id: UID, status: 'trial', trial_granted: true, trial_ends_at: new Date(Date.now() + 20 * 864e5).toISOString(), paid_until: null, claim_code: null, created_at: new Date().toISOString() };

function b64(o) { return Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url'); }
function session() { const now = Math.floor(Date.now() / 1000); const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, role: 'authenticated', exp: now + 3600, email: 'm@x.ly' })}.sig`;
  return { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token: 'rt', user: { id: UID, aud: 'authenticated', role: 'authenticated', email: 'm@x.ly', user_metadata: { full_name: 'تاجر' } } }; }

async function run() {
  const server = http.createServer((req, res) => { let f = req.url.split('?')[0]; if (f === '/') f = '/index.html';
    if (f === '/config.js') { res.setHeader('content-type', 'text/javascript'); return res.end(`window.MT_CONFIG={url:'https://test.supabase.co',anon:'anon',base_domain:'',support_phone:'218900000000'}`); }
    const fp = path.join(PUB, f); if (!fp.startsWith(PUB) || !fs.existsSync(fp)) { res.statusCode = 404; return res.end('nf'); }
    res.setHeader('content-type', MIME[path.extname(fp)] || 'application/octet-stream'); res.end(fs.readFileSync(fp)); }).listen(0);
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  const T = { mt_products: [], mt_sections: [], mt_orders: [], mt_stores: [STORE_ROW], mt_payments: [], mt_sec_findings: [], mt_sec_events: [], mt_settings: [], mt_audit: [], mt_categories: [], mt_store_categories: [] };

  async function open({ signed = false, staff = false, owner = false, rpcs = {}, tables = {} } = {}) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ar' }); const page = await ctx.newPage();
    const calls = [], errors = [];
    page.on('pageerror', e => { errors.push('pageerror: ' + e.message); if (process.env.DEBUG) console.log('PAGEERR', e.message); }); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|fonts\.g/.test(m.text())) { errors.push('console: ' + m.text()); if (process.env.DEBUG) console.log('CONSOLE', m.text()); } });
    if (signed) await ctx.addInitScript(s => localStorage.setItem('sb-test-auth-token', JSON.stringify(s)), session());
    const R = {
      mt_home: () => ({ categories: [{ id: 'k1', slug: 'sweets', name: 'حلويات', icon: '🍰', count: 1 }, { id: 'k2', slug: 'fashion', name: 'ملابس', icon: '👗', count: 0 }], cities: ['طرابلس', 'بنغازي'], config: { price: 100, currency: 'د.ل', free_days: 30, free_slots: 20, free_left: 17, signups_open: true } }),
      mt_list_stores: b => ({ stores: b.p_cat === 'sweets' ? [card()] : [card(), card({ id: 'x2', slug: 'honey-bowls', name: 'هوني بولز', color: '#7c3aed', categories: ['مطاعم ومأكولات'], city: 'بنغازي' })], total: b.p_cat === 'sweets' ? 1 : 2 }),
      mt_search: b => /xyz/.test(b.p_q) ? { mode: 'popular', q: b.p_q, stores: [card()], products: [] } : { mode: 'exact', q: b.p_q, stores: [card()], products: [{ ...P1, store_slug: 'amal-sweets', store_name: 'حلويات الأمل', store_color: color }] },
      mt_store_page: b => b.p_slug === 'amal-sweets' ? { store: card(), preview: false, sections: [{ id: P1.section_id, name: 'كيك' }], products: [P1, P2, P3] } : { store: null, suggestions: [card()] },
      mt_place_order: b => ({ ok: true, order_no: 7, total: 106, lines: [{ id: P1.id, name: P1.name, price: 45.5, q: 1 }, { id: P2.id, name: P2.name, price: 60, q: 1 }], store: { name: 'حلويات الأمل', phone: '218912345678' } }),
      mt_is_staff: () => staff, mt_is_owner: () => owner,
      ...rpcs,
    };
    await ctx.route('**/test.supabase.co/**', async route => {
      const req = route.request(), url = new URL(req.url()), method = req.method(); let body = null; try { body = req.postDataJSON(); } catch { }
      const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      const json = (s, d) => route.fulfill({ status: s, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(d) });
      if (url.pathname.startsWith('/auth/v1/')) return json(200, url.pathname.includes('token') ? session() : session().user);
      if (url.pathname.startsWith('/rest/v1/rpc/')) { const fn = url.pathname.split('/')[4]; calls.push({ fn, body }); const h = R[fn]; if (!h) return json(404, { message: 'no ' + fn }); return json(200, typeof h === 'function' ? await h(body) : h); }
      if (url.pathname.startsWith('/rest/v1/')) {
        const t = url.pathname.split('/')[3]; calls.push({ table: t, method, body }); const all = { ...T, ...tables }; let rows = all[t] || [];
        if (method === 'GET') { for (const [k, v] of url.searchParams) { if (['select', 'order', 'limit'].includes(k)) continue; let m; if ((m = /^eq\.(.*)$/.exec(v))) rows = rows.filter(r => String(r[k]) === m[1]); else if ((m = /^in\.\((.*)\)$/.exec(v))) rows = rows.filter(r => m[1].split(',').includes(String(r[k]))); } return json(200, rows); }
        if (method === 'POST') return json(201, []); return route.fulfill({ status: 204, headers: CORS });
      }
      return json(200, {});
    });
    return { page, calls, errors, ctx, go: async h => { await page.goto(base + h); } };
  }
  const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + '.png') }); };

  /* ── visitor ── */
  let t = await open(); await t.go('');
  await t.page.waitForSelector('.sc'); ok((await t.page.locator('.sc').count()) === 2, 'home lists the stores');
  ok(await t.page.locator('h1').innerText() === 'شنو تبي اليوم؟', 'greeting in the Libyan wording');
  ok(await t.page.locator('.cat').count() === 2, 'only categories that have stores are shown (+ الكل)');
  await t.page.waitForTimeout(600); await shot(t.page, '01-home');
  await t.page.click('[data-cat="sweets"]'); await t.page.waitForFunction(() => document.querySelectorAll('.sc').length === 1);
  ok(t.calls.some(c => c.fn === 'mt_list_stores' && c.body.p_cat === 'sweets'), 'category chip filters through the server');
  await t.page.fill('#gs', 'xyz'); await t.page.waitForSelector('#gsug:not([hidden])'); ok((await t.page.locator('#gsug').innerText()).includes('ما لقينا'), 'live search never dead-ends: friendly message + suggestions');
  await t.page.press('#gs', 'Enter'); await t.page.waitForSelector('main h2:has-text("ما لقينا «xyz» بالضبط")'); ok(await t.page.locator('.sc').count() >= 1, 'search page shows suggested stores for a miss');
  await t.page.goto(base + '#/search/' + encodeURIComponent('كيكة')); await t.page.waitForSelector('.pc'); ok(true, 'search results with products');

  await t.go('#/s/amal-sweets'); await t.page.waitForSelector('.shead .pc, .shead ~ .wrap .pc');
  ok((await t.page.title()).includes('حلويات الأمل'), 'the store sets its own page title');
  ok((await t.page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ac').trim())) === color, 'store theme colour applied (own-site feel)');
  ok(await t.page.locator('.top').count() === 0, 'marketplace header hidden on a store site');
  ok(await t.page.locator('.pc.out .tag').innerText() === 'نفد', 'sold-out product is marked and has no add button');
  ok(await t.page.locator('.pc.out .add').count() === 0, 'cannot add a sold-out product');
  await t.page.waitForTimeout(500); await shot(t.page, '02-store');
  await t.page.locator('.pc').first().locator('.add').click(); await t.page.locator('.pc').first().locator('[data-act=inc]').last().click();
  ok((await t.page.locator('#cn').innerText()) === '2', 'cart counts 2 items');
  ok((await t.page.locator('#ct').innerText()).includes('91'), 'cart total 91');
  await t.page.fill('#ps', 'جبن كيك'); await t.page.waitForTimeout(300); ok(await t.page.locator('.pc:visible').count() >= 1, 'in-store search tolerates a spelling variant (جبن كيك ≈ تشيز كيك → shows items, never empty)');
  await t.page.fill('#ps', 'zzzz'); await t.page.waitForTimeout(300); ok(await t.page.locator('#pnote').innerText().then(x => x.includes('ما لقينا')) && await t.page.locator('.pc:visible').count() === 3, 'in-store miss shows all products with a friendly note');
  await t.page.fill('#ps', ''); await t.page.waitForTimeout(250);
  await t.page.click('#cbar'); await t.page.waitForSelector('#of');
  await t.page.fill('[name=name]', 'سالم'); await t.page.fill('[name=phone]', '0911111111'); await t.page.fill('[name=address]', 'طرابلس - الظهرة');
  await t.page.waitForTimeout(500); await shot(t.page, '03-cart');
  await t.page.click('#go'); await t.page.waitForSelector('#wal');
  const href = await t.page.getAttribute('#wal', 'href'); const txt = decodeURIComponent(href.split('text=')[1]);
  ok(href.startsWith('https://wa.me/218912345678?text='), 'WhatsApp link goes to the store number');
  ok(txt.includes('#7') && txt.includes('كيكة شوكولاتة') && txt.includes('الإجمالي: 106') && txt.includes('طرابلس - الظهرة'), 'WhatsApp message has order no, lines, total, address');
  const sent = t.calls.find(c => c.fn === 'mt_place_order').body; ok(!JSON.stringify(sent.p_items).includes('price'), 'client never sends prices (server prices the order)');
  ok(await t.page.evaluate(() => JSON.parse(localStorage.mt_cart || '{}').slug) === null, 'cart cleared after the order');
  await shot(t.page, '04-sent');
  await t.go('#/s/does-not-exist'); await t.page.waitForSelector('.sc'); ok((await t.page.locator('.empty').innerText()).includes('غير متاح') && await t.page.locator('.sc').count() >= 1, 'unknown store → suggestions instead of an error');
  ok(t.errors.length === 0, 'visitor flow: no JS errors ' + t.errors.join('|')); await t.ctx.close();

  /* ── order refusals are explained ── */
  t = await open({ rpcs: { mt_place_order: () => ({ ok: false, error: 'rate_limited' }) } }); await t.go('#/s/amal-sweets'); await t.page.waitForSelector('.shead ~ .wrap .pc');
  await t.page.locator('.pc').first().locator('.add').click(); await t.page.click('#cbar'); await t.page.fill('[name=name]', 'سالم'); await t.page.fill('[name=phone]', '0911111111'); await t.page.click('#go');
  await t.page.waitForSelector('.toast.er'); ok((await t.page.locator('.toast.er').innerText()).includes('حاول بعد قليل'), 'rate-limit refusal is shown in plain Arabic'); await t.ctx.close();

  /* ── merchant ── */
  t = await open({ signed: true, tables: { mt_stores: [STORE_ROW], mt_sections: [{ id: P1.section_id, store_id: SID, name: 'كيك' }], mt_orders: [{ id: 'o1', store_id: SID, order_no: 7, customer_name: 'سالم', phone: '218911111111', address: 'طرابلس', note: 'بدون سكر', items: [{ name: 'كيكة', q: 2, price: 45 }], total: 90, status: 'new', flag: 'high_value', created_at: new Date().toISOString() }], mt_products: [{ id: P1.id, store_id: SID, name: 'كيكة شوكولاتة', price: 45.5, stock: 0, active: true, image_url: null, section_id: P1.section_id }], mt_payments: [] } });
  await t.go('#/merchant'); await t.page.waitForSelector('.ord'); ok((await t.page.locator('.ord').innerText()).includes('بدون سكر'), 'merchant sees the order with its note');
  ok(await t.page.locator('#ob').isVisible(), 'new-orders badge on the tab');
  await shot(t.page, '05-merchant-orders');
  await t.page.click('[data-set=confirmed]'); await t.page.waitForTimeout(200); ok(t.calls.some(c => c.table === 'mt_orders' && c.method === 'PATCH' && c.body.status === 'confirmed'), 'confirming an order updates only the status');
  await t.page.goto(base + `#/merchant/${SID}/products`); await t.page.waitForSelector('[data-add]'); ok((await t.page.locator('[data-id].card').first().innerText()).includes('نفد ✓'), 'product shown as sold out');
  await t.page.click('[data-quick]'); await t.page.fill('.sh textarea', 'برغر - 15\nعصير: 7.5\nسطر غلط\nبيتزا – ٣٠'); await t.page.waitForTimeout(100);
  ok((await t.page.locator('#qp').innerText()).includes('3 منتج') && (await t.page.locator('#qp').innerText()).includes('1 سطر'), 'quick-add parses lines (Arabic digits, - : – separators) and flags the bad one');
  await t.page.click('#qf .btn'); await t.page.waitForTimeout(250); const ins = t.calls.find(c => c.table === 'mt_products' && c.method === 'POST'); ok(ins && ins.body.length === 3 && ins.body[2].price === 30 && ins.body[0].store_id === SID, 'quick-add inserts 3 products for this store');
  await shot(t.page, '06-merchant-products');
  await t.page.goto(base + `#/merchant/${SID}/plan`); await t.page.waitForSelector('text=تجريبي مجاني'); ok(true, 'subscription tab shows the free trial');
  ok(t.errors.length === 0, 'merchant flow: no JS errors ' + t.errors.join('|')); await t.ctx.close();

  /* ── admin + security centre ── */
  const find = (o) => ({ id: 'f' + Math.random().toString(36).slice(2, 6), status: 'open', last_seen: new Date().toISOString(), category: 'database', severity: 'high', title: 't', detail: 'd', fix: null, store_id: null, evidence: {}, note: null, ...o });
  let fixed = null;
  const summary = { score: 48, level: 'high', open: { critical: 1, high: 1, medium: 0, low: 0 }, categories: { database: 60, orders: 28, stores: 0, accounts: 0, settings: 0 }, orders_24h: 31, blocked_24h: 9, last_scan: new Date().toISOString(), kinds: {}, hourly: Array.from({ length: 24 }, (_, i) => ({ h: String(i).padStart(2, '0') + ':00', events: i % 5 === 0 ? 3 : 0, orders: i })), stores: { total: 12, live: 9, pending: 2, suspended: 1, expiring_7d: 3 } };
  t = await open({ signed: true, staff: true, owner: true, rpcs: { mt_security_summary: () => summary, mt_security_scan: () => ({ ok: true }), mt_security_fix: b => { fixed = b.p_id; return { ok: true }; }, mt_security_resolve: () => ({ ok: true }), mt_public_config: () => ({ free_left: 4 }) },
    tables: { mt_sec_findings: [find({ id: 'F1', severity: 'critical', title: 'جدول بدون حماية الصفوف: mt_payments', fix: 'enable_rls' }), find({ id: 'F2', severity: 'high', category: 'orders', title: 'سيل طلبات غير طبيعي', fix: 'pause_orders', store_id: SID })], mt_sec_events: [{ id: 1, kind: 'rate_limit_phone', severity: 'medium', ref: '2189', created_at: new Date().toISOString() }], mt_settings: [{ key: 'rate_phone_hour', value: 5 }, { key: 'signups_open', value: true }], mt_stores: [STORE_ROW] } });
  await t.go('#/admin/security'); await t.page.waitForSelector('.fd'); await t.page.waitForTimeout(1300);
  ok((await t.page.locator('.g-t').innerHTML()) === '48%', 'risk gauge shows the percentage'); ok((await t.page.locator('.fd').count()) === 2, 'two open findings listed, most severe first'); ok((await t.page.locator('.fd').first().innerText()).includes('حرج'), 'critical first');
  await shot(t.page, '07-security');
  await t.page.locator('.fd').first().locator('[data-fix]').click(); await t.page.click('.sh [data-y]'); await t.page.waitForTimeout(300); ok(fixed === 'F1', 'auto-fix button calls mt_security_fix for that finding');
  ok(t.calls.some(c => c.fn === 'mt_security_scan'), 'opening the page runs a fresh scan');
  await t.page.goto(base + '#/admin/overview'); await t.page.waitForSelector('a.card[href="#/admin/security"]'); ok((await t.page.locator('.kpi').innerText()).includes('48%'), 'overview links the risk %');
  await t.page.goto(base + '#/admin/stores'); await t.page.waitForSelector('[data-pay]'); await t.page.click('[data-pay]'); ok(await t.page.locator('#pf').count() === 1, 'payment form opens');
  ok(t.errors.length === 0, 'admin flow: no JS errors ' + t.errors.join('|')); await t.ctx.close();

  /* ── a merchant is kept out of the admin ── */
  t = await open({ signed: true, staff: false }); await t.go('#/admin/security'); await t.page.waitForSelector('.empty'); ok((await t.page.locator('.empty').innerText()).includes('للإدارة فقط'), 'non-staff cannot open the admin'); await t.ctx.close();

  await browser.close(); server.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL UI TESTS PASSED'); process.exit(fails ? 1 : 0);
}
run().catch(e => { console.error(e); process.exit(1); });
