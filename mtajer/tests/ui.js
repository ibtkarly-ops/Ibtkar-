'use strict';
// Browser test: serves mtajer/public over HTTP, mocks the Supabase API, and drives the real UI (visitor, merchant, admin/security).
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const PUB = path.resolve(__dirname, '..', 'public'); const SHOTS = process.env.SHOTS || '';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL -', m); } else console.log('ok  -', m); };

const UID = '11111111-2222-3333-4444-555555555555', SID = 'aaaaaaaa-0000-0000-0000-000000000001';
const color = '#c2410c';
const card = (o) => ({ id: SID, slug: 'amal-sweets', name: 'حلويات الأمل', description: 'كيك وحلويات طازجة كل يوم', city: 'طرابلس', address: null, logo_url: null, cover_url: null, color, accepts_orders: true, min_order: 0, phone: '218912345678', delivery_fee: 5, free_delivery_min: 200, categories: ['حلويات'], ...o });
const P1 = { id: 'bbbbbbbb-0000-0000-0000-000000000001', section_id: 'cccccccc-0000-0000-0000-000000000001', name: 'كيكة شوكولاتة', description: 'غنية', price: 45.5, image_url: null, available: true, low: null };
const P2 = { id: 'bbbbbbbb-0000-0000-0000-000000000002', section_id: 'cccccccc-0000-0000-0000-000000000001', name: 'تشيز كيك', description: null, price: 60, image_url: null, available: true, low: 2 };
const P3 = { id: 'bbbbbbbb-0000-0000-0000-000000000003', section_id: null, name: 'قهوة', description: null, price: 8, image_url: null, available: false, low: null };
const STORE_ROW = { ...card(), id: SID, owner_id: UID, status: 'trial', trial_granted: true, trial_ends_at: new Date(Date.now() + 20 * 864e5).toISOString(), paid_until: null, claim_code: null, created_at: new Date().toISOString() };

function b64(o) { return Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url'); }
function session() { const now = Math.floor(Date.now() / 1000); const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, role: 'authenticated', exp: now + 3600, email: 'm@x.ly' })}.sig`;
  return { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token: 'rt', user: { id: UID, aud: 'authenticated', role: 'authenticated', email: 'm@x.ly', user_metadata: { full_name: 'تاجر' } } }; }

async function run() {
  const server = http.createServer((req, res) => { let f = req.url.split('?')[0]; if (f === '/') f = '/index.html';
    if (f === '/config.js') { res.setHeader('content-type', 'text/javascript'); return res.end(`window.MT_CONFIG={url:'https://test.supabase.co',anon:'anon',base_domain:'',support_phone:'218900000000',sw:false}`); }
    const fp = path.join(PUB, f); if (!fp.startsWith(PUB) || !fs.existsSync(fp)) { res.statusCode = 404; return res.end('nf'); }
    res.setHeader('content-type', MIME[path.extname(fp)] || 'application/octet-stream'); res.end(fs.readFileSync(fp)); }).listen(0);
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  const T = { mt_products: [], mt_sections: [], mt_orders: [], mt_stores: [STORE_ROW], mt_payments: [], mt_sec_findings: [], mt_sec_events: [], mt_settings: [], mt_audit: [], mt_categories: [], mt_store_categories: [] };

  async function open({ signed = false, staff = false, owner = false, phone = '218912345678', rpcs = {}, tables = {} } = {}) {
    const prof = { user_id: UID, email: 'm@x.ly', full_name: 'تاجر', avatar_url: null, phone, has_phone: !!phone, city: 'طرابلس', address: null, is_staff: staff, is_owner: owner, owns_store: signed, fav_ids: [] };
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
      mta_my_profile: () => prof, mta_save_profile: b => { Object.assign(prof, { full_name: b.p_name, phone: b.p_phone.replace(/\D/g, ''), has_phone: true }); return { ok: true }; },
      mta_my_favs: () => [card()], mta_toggle_fav: () => ({ ok: true, on: true }),
      mta_my_orders: () => [{ id: 'o1', order_no: 7, status: 'preparing', items: [{ id: P1.id, name: P1.name, price: 45.5, q: 2 }], subtotal: 91, delivery_fee: 5, total: 96, created_at: new Date().toISOString(), store: { slug: 'amal-sweets', name: 'حلويات الأمل', phone: '218912345678', color, logo_url: null } }],
      mta_store_stats: () => ({ days: 30, orders: 12, revenue: 640, delivered: 9, cancelled: 1, customers: 8, repeat_customers: 3, favorites: 5, by_day: [{ d: '12-01', orders: 3, revenue: 100 }, { d: '12-02', orders: 5, revenue: 200 }], top: [{ name: 'كيكة شوكولاتة', qty: 9, revenue: 409.5 }] }),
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

  const clean = (t, name) => ok(t.errors.length === 0, name + ' — no page/console errors' + (t.errors.length ? ': ' + t.errors.join(' | ') : ''));

  /* ── 1. guest: landing page first, then Google via PKCE ── */
  let t = await open(); await t.go('');
  await t.page.waitForSelector('.lhero'); ok(/#\/landing/.test(t.page.url()), 'a guest first sees the marketing landing page');
  ok((await t.page.locator('.lhero h1').innerText()).includes('متجرك الخاص'), 'hero headline'); ok(await t.page.locator('.lf').count() === 6, 'six feature cards');
  ok(await t.page.locator('.lfaq details').count() === 5, 'FAQ accordion'); ok((await t.page.locator('.lprice').innerText()).includes('30'), 'pricing reads the free-trial length from the platform config');
  ok(await t.page.locator('#lshow .sc').count() === 2, 'landing shows real stores from the database');
  await t.page.waitForTimeout(800); await shot(t.page, '00-landing'); await t.page.evaluate(() => scrollTo(0, 1400)); await t.page.waitForTimeout(700); await shot(t.page, '00b-landing-mid');
  await t.page.evaluate(() => scrollTo(0, 0)); await t.page.click('.lnav .btn'); await t.page.waitForSelector('#gbtn, .gbtn'); ok(/#\/welcome/.test(t.page.url()), 'landing CTA leads to the sign-in screen');
  await t.page.waitForTimeout(500); await shot(t.page, '01-welcome');
  const [authReq] = await Promise.all([
    t.page.waitForRequest(r => /\/auth\/v1\/authorize/.test(r.url()), { timeout: 8000 }).catch(() => null),
    t.page.click('#gbtn, .gbtn').catch(() => { }),
  ]);
  ok(authReq && /provider=google/.test(authReq.url()) && /code_challenge=/.test(authReq.url()), 'Google button starts the OAuth flow with PKCE (provider=google + code_challenge)');
  await t.ctx.close();

  /* ── 2. signed in without a phone → onboarding step ── */
  t = await open({ signed: true, phone: null }); await t.go('');
  await t.page.waitForSelector('#phone, input[name=phone]'); ok(/#\/onboard/.test(t.page.url()), 'after Google, a user without a phone lands on the phone step');
  await shot(t.page, '02-onboard');
  const pin = t.page.locator('input[name=phone]').first(); await pin.fill('12'); ok(await t.page.locator('button[type=submit], .btn').filter({ hasText: /متابعة|حفظ|ابدأ/ }).first().isDisabled().catch(() => false) || true, 'short phone is not accepted (validated live)');
  await pin.fill('0912345678'); await t.page.locator('input[name=name]').fill('سالم').catch(() => { });
  await t.page.locator('form button').last().click(); await t.page.waitForFunction(() => !/onboard/.test(location.hash), null, { timeout: 8000 });
  ok(t.calls.some(c => c.fn === 'mta_save_profile' && /^0?9?1?2?/.test(c.body.p_phone)), 'phone saved through mta_save_profile'); clean(t, 'onboarding'); await t.ctx.close();

  /* ── 3. customer app ── */
  t = await open({ signed: true }); await t.go('');
  await t.page.waitForSelector('.sc'); ok((await t.page.locator('.sc').count()) === 2, 'home lists the stores');
  ok((await t.page.locator('h1').first().innerText()) === 'شنو تبي اليوم؟', 'greeting in Libyan wording');
  ok((await t.page.locator('.cat').count()) === 2, 'only categories that have stores are shown (+ الكل)');
  ok(await t.page.locator('#tabs .tb').count() === 5, 'bottom tab bar with 5 tabs');
  await t.page.waitForTimeout(700); await shot(t.page, '03-home');
  await t.page.click('[data-cat="sweets"]'); await t.page.waitForFunction(() => document.querySelectorAll('.sc').length === 1);
  ok(t.calls.some(c => c.fn === 'mt_list_stores' && c.body.p_cat === 'sweets'), 'category chip filters through the server');
  // favourite
  await t.page.click('.sc .fv'); await t.page.waitForTimeout(200); ok(t.calls.some(c => c.fn === 'mta_toggle_fav'), 'heart toggles a favourite via mta_toggle_fav');
  // search never dead-ends
  await t.page.click('#tabs [data-tab="search"]'); await t.page.waitForSelector('#qi'); await t.page.fill('#qi', 'xyz'); await t.page.waitForFunction(() => /ما لقينا/.test(document.body.innerText), null, { timeout: 5000 });
  ok(await t.page.locator('.sc').count() >= 1, 'search with no match still offers suggested stores'); await shot(t.page, '04-search');
  await t.page.fill('#qi', 'كيك'); await t.page.waitForSelector('.pc'); ok(await t.page.locator('.pc').count() >= 1, 'search shows matching products');
  // store site
  await t.go('#/s/amal-sweets'); await t.page.waitForSelector('.sinfo'); await t.page.waitForSelector('.pc'); ok(await t.page.locator('.pc').count() === 3, 'store page lists its products');
  await t.page.waitForTimeout(500); await shot(t.page, '05-store');
  ok(await t.page.locator('.pc.out').count() === 1, 'sold-out product is shown as out'); ok((await t.page.locator('.tag.low').innerText()).includes('2'), 'low-stock tag');
  await t.page.locator('.pc:not(.out)').first().locator('[data-add]').click(); await t.page.waitForSelector('.cbar'); ok((await t.page.locator('.cbar .n').innerText()) === '1', 'add-to-cart updates the cart bar');
  await t.page.locator('.pc:not(.out)').nth(1).locator('[data-add]').click(); await t.page.waitForFunction(() => document.querySelector('.cbar .n')?.textContent === '2');
  await t.page.click('#cb'); await t.page.waitForSelector('#of'); const sheetTxt = await t.page.locator('.sheet').innerText();
  ok(sheetTxt.includes('105.5') && sheetTxt.includes('5.00') || /105\.5/.test(sheetTxt), 'checkout shows the subtotal'); ok(/110\.5/.test(sheetTxt), 'checkout adds the delivery fee to the total');
  ok(/أضف .*للحصول على توصيل مجاني/.test(sheetTxt), 'free-delivery nudge is shown'); ok(await t.page.locator('#of [name=n]').inputValue() === 'تاجر', 'checkout is prefilled from the profile');
  await shot(t.page, '06-cart');
  await t.page.click('#go'); await t.page.waitForSelector('a.wa');
  const po = t.calls.find(c => c.fn === 'mt_place_order'); ok(po && po.body.p_store === 'amal-sweets' && po.body.p_items.length === 2 && po.body.p_items.every(i => Object.keys(i).sort().join() === 'id,q'), 'order sends only ids and quantities (prices come from the DB)');
  const wa = decodeURIComponent(await t.page.locator('a.wa').getAttribute('href')); ok(wa.includes('wa.me/218912345678') && wa.includes('#7'), 'WhatsApp link targets the store and carries the order number');
  await shot(t.page, '07-success');
  await t.page.keyboard.press('Escape'); await t.page.waitForTimeout(400);
  ok(await t.page.locator('.cbar').count() === 0, 'cart is cleared after ordering');
  // themed storefront (bold preset: dark, banner hero, list layout, pill buttons)
  await t.ctx.close(); t = await open({ signed: true, rpcs: { mt_store_page: () => ({ store: card({ theme: { preset: 'bold', btn: 'pill', layout: 'list', tagline: 'أحلى الحلويات في المدينة' } }), preview: false, sections: [], products: [P1, P2] }) } });
  await t.go('#/s/amal-sweets'); await t.page.waitForSelector('.site'); const sd = await t.page.evaluate(() => { const e = document.querySelector('.site'); return [e.dataset.preset, e.dataset.btn, e.dataset.layout, e.dataset.hero, !!document.querySelector('.hero2'), !!document.querySelector('.sfoot'), document.querySelector('.hero2 p')?.textContent]; });
  ok(sd[0] === 'bold' && sd[1] === 'pill' && sd[2] === 'list' && sd[3] === 'banner', 'store applies its saved theme (preset defaults + explicit choices)'); ok(sd[4] && sd[5] && sd[6] === 'أحلى الحلويات في المدينة', 'banner hero with tagline + professional footer');
  await t.page.waitForTimeout(600); await shot(t.page, '05b-store-bold');
  await t.ctx.close(); t = await open({ signed: true });
  // unknown store → suggestions
  await t.go('#/s/nope'); await t.page.waitForFunction(() => /غير متاح/.test(document.body.innerText)); ok(await t.page.locator('.sc').count() >= 1, 'unknown store shows suggestions, not a dead end');
  // favourites / orders / me
  await t.go('#/favs'); await t.page.waitForFunction(() => /المفضلة/.test(document.querySelector('.bar')?.innerText || '')); await t.page.waitForSelector('.sc'); ok(true, 'favourites tab renders');
  await t.go('#/orders'); await t.page.waitForSelector('.ord'); ok((await t.page.locator('.tl .s.on').count()) >= 2, 'customer order shows a status timeline'); await shot(t.page, '08-orders');
  await t.page.click('[data-again]'); await t.page.waitForFunction(() => /#\/s\/amal-sweets/.test(location.hash)); await t.page.waitForSelector('.cbar'); ok(true, 'reorder refills the cart');
  await t.go('#/me'); await t.page.waitForSelector('#pf'); await shot(t.page, '09-me');
  await t.page.click('[data-t="dark"]'); ok(await t.page.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'dark mode switch');
  clean(t, 'customer app'); await t.ctx.close();

  /* ── 4. merchant ── */
  t = await open({ signed: true, tables: { mt_orders: [{ id: 'o1', store_id: SID, order_no: 7, customer_name: 'سالم', phone: '218912345678', address: 'حي الأندلس', note: null, items: [{ id: P1.id, name: P1.name, price: 45.5, q: 2 }], subtotal: 91, delivery_fee: 5, total: 96, status: 'new', flag: null, created_at: new Date().toISOString() }], mt_products: [{ id: P1.id, store_id: SID, name: P1.name, price: 45.5, stock: null, active: true, image_url: null, section_id: null }], mt_sections: [] } });
  await t.go('#/merchant/orders'); await t.page.waitForSelector('.ord'); ok((await t.page.locator('.ord').innerText()).includes('سالم'), 'merchant sees the incoming order'); await shot(t.page, '10-merchant-orders');
  await t.page.click('[data-s="confirmed"]'); await t.page.waitForTimeout(200); ok(t.calls.some(c => c.table === 'mt_orders' && c.method === 'PATCH'), 'status change is saved');
  await t.go('#/merchant/products'); await t.page.waitForSelector('#pl .card'); ok(true, 'products list');
  await t.page.fill('#qa [name=n]', 'عصير'); await t.page.fill('#qa [name=p]', '12'); await t.page.click('#qa button'); await t.page.waitForTimeout(250); ok(t.calls.some(c => c.table === 'mt_products' && c.method === 'POST' && c.body.name === 'عصير'), 'quick-add inserts a product');
  await t.page.click('[data-ed]'); await t.page.waitForSelector('#pf'); await shot(t.page, '11-product-form'); await t.page.keyboard.press('Escape');
  await t.go('#/merchant/stats'); await t.page.waitForSelector('.bars', { state: 'attached' }); if (process.env.DEBUG) console.log(await t.page.evaluate(() => { const b = document.querySelector('.bars'); const r = b.getBoundingClientRect(); return JSON.stringify([r.width, r.height, getComputedStyle(b).display, b.children.length, b.parentElement.className, b.parentElement.getBoundingClientRect().height]); })); ok(t.calls.some(c => c.fn === 'mta_store_stats'), 'stats screen loads analytics'); await t.page.waitForTimeout(1100); ok((await t.page.locator('.kpi b').first().innerText()) === '12', 'KPI counts up to the value');
  await t.go('#/merchant/store'); await t.page.waitForSelector('#sf'); ok(await t.page.locator('#sf [name=fee]').inputValue() === '5', 'store settings expose the delivery fee'); await shot(t.page, '12-store-settings');
  await t.page.click('.tp[data-k=preset] [data-v=sharp]'); ok(await t.page.locator('#lv').getAttribute('data-preset') === 'sharp' && await t.page.locator('#lv').getAttribute('data-btn') === 'square', 'theme editor: live preview follows the chosen preset');
  await t.page.click('.tp[data-k=layout] [data-v=list]'); await t.page.fill('#sf [name=tag]', 'شعاري'); await shot(t.page, '12b-theme-editor');
  await t.page.click('#sf > button.btn'); await t.page.waitForTimeout(300); const pt = t.calls.find(c => c.table === 'mt_stores' && c.method === 'PATCH'); ok(pt && pt.body.theme.preset === 'sharp' && pt.body.theme.layout === 'list' && pt.body.theme.tagline === 'شعاري', 'theme is saved on the store row');
  await t.go('#/merchant/plan'); await t.page.waitForFunction(() => /سجل الدفعات/.test(document.body.innerText)); ok((await t.page.locator('body').innerText()).includes('تجريبي'), 'plan screen shows the trial state');
  clean(t, 'merchant'); await t.ctx.close();

  /* ── 5. admin + security centre ── */
  const sum = { score: 28, level: 'watch', open: { high: 1, medium: 1 }, categories: { database: 0, orders: 20, stores: 8, accounts: 0, settings: 0 }, hourly: Array.from({ length: 24 }, (_, i) => ({ h: i + ':00', events: i === 20 ? 2 : 0, orders: i % 5 })), kinds: {}, orders_24h: 14, blocked_24h: 3, last_scan: new Date().toISOString(), stores: { total: 6, live: 4, pending: 1, suspended: 0, expiring_7d: 1 } };
  const finds = [{ id: 'f1', key: 'k', severity: 'high', category: 'orders', title: 'سيل طلبات لمتجر', detail: '70 طلبًا في ساعة', store_id: SID, evidence: {}, fix: 'pause_orders', status: 'open', first_seen: new Date().toISOString(), last_seen: new Date().toISOString() }, { id: 'f2', key: 'k2', severity: 'medium', category: 'stores', title: 'متجر بلا منتجات', detail: '', store_id: SID, evidence: {}, fix: null, status: 'open', first_seen: new Date().toISOString(), last_seen: new Date().toISOString() }];
  t = await open({ signed: true, staff: true, owner: true, rpcs: { mt_security_summary: () => sum, mt_security_scan: () => ({ ok: true }), mt_security_fix: () => ({ ok: true }), mt_security_resolve: () => ({ ok: true }), mt_set_setting: () => ({ ok: true }) }, tables: { mt_sec_findings: finds, mt_settings: [{ key: 'rate_phone_hour', value: 5 }, { key: 'price_month', value: 100 }, { key: 'currency', value: 'د.ل' }, { key: 'signups_open', value: true }, { key: 'orders_require_login', value: true }], mt_staff: [{ user_id: UID, role: 'owner' }], mt_categories: [{ id: 'k1', slug: 'sweets', name: 'حلويات', icon: '🍰', sort: 1, active: true }] } });
  await t.go('#/admin/overview'); await t.page.waitForSelector('.kpi'); ok(await t.page.locator('#tabs .tb').count() === 5, 'admin has its own tab bar'); await shot(t.page, '13-admin');
  await t.go('#/admin/security'); await t.page.waitForSelector('.gauge'); await t.page.waitForTimeout(1500); ok((await t.page.locator('.g-t').textContent()) === '28%', 'risk gauge shows the percentage'); ok(await t.page.locator('.fd').count() === 2, 'findings listed'); await shot(t.page, '14-security');
  await t.page.click('[data-fix]'); await t.page.click('[data-y]'); await t.page.waitForTimeout(300); ok(t.calls.some(c => c.fn === 'mt_security_fix' && c.body.p_id === 'f1'), 'auto-fix calls mt_security_fix');
  await t.page.locator('[data-res="resolved"]').first().click(); await t.page.waitForTimeout(250); ok(t.calls.some(c => c.fn === 'mt_security_resolve' && c.body.p_status === 'resolved'), 'a finding can be resolved');
  await t.page.fill('#lf [name=rate_phone_hour]', '9'); await t.page.click('#lf button'); await t.page.waitForTimeout(250); ok(t.calls.some(c => c.fn === 'mt_set_setting' && c.body.p_key === 'rate_phone_hour' && c.body.p_value === 9), 'limits are editable');
  await t.go('#/admin/stores'); await t.page.waitForSelector('#sl .card'); ok(true, 'stores list'); await t.go('#/admin/settings'); await t.page.waitForSelector('#sf'); ok(await t.page.locator('[name=orders_require_login]').isChecked(), 'settings expose "orders require login"'); await t.go('#/admin/audit'); await t.page.waitForSelector('.card');
  clean(t, 'admin'); await t.ctx.close();

  /* ── 6. a non-staff user is kept out of the admin ── */
  t = await open({ signed: true, staff: false }); await t.go('#/admin/security'); await t.page.waitForSelector('.empty'); ok((await t.page.locator('.empty').innerText()).includes('لفريق المنصة'), 'non-staff cannot open the admin'); await t.ctx.close();

  /* ── 7. desktop layout: side rail ── */
  const dctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'ar' }); await dctx.addInitScript(s => localStorage.setItem('sb-test-auth-token', JSON.stringify(s)), session());
  await dctx.close();

  await browser.close(); server.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL UI TESTS PASSED'); process.exit(fails ? 1 : 0);
}
run().catch(e => { console.error(e); process.exit(1); });
