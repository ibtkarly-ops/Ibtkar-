"use strict";
// Service-site suite as the visitor sees it (platform mocked): staff choice, restaurant table reservations, coupons (booking + cart),
// quote attachments, the site's own customer accounts, invoice view with payment link. The server side is tested in tests/bookings.test.ts
// and tests/sql/service_suite.sql; here we check the page asks for the right things and shows the right answers.
const { launch } = require('./mock');
let fails = 0; const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n); if (!c) fails++; };
const SVC = {
  name: 'نظافة الملكي', type: 'services', lang: 'ar', phone: '0912345678', wa: '0912345678', desc: 'خدمات تنظيف للمنازل', cur: 'د.ل', color: '#0f766e', style: 'modern',
  items: 'تنظيف شامل|120|تنظيف المنزل بالكامل|120|نوافذ:30\nزيارة سريعة|50|فحص|30',
  bk_from: '09:00', bk_to: '17:00', bk_step: '30', bk_cap: '1', bk_lead: '1', bk_ahead: '30', bk_tz: 'Africa/Tripoli', bk_d0: '1', bk_d1: '1', bk_d2: '1', bk_d3: '1', bk_d4: '1', bk_quote: '1',
};
const REST = {
  name: 'مطعم النخيل', type: 'restaurant', lang: 'ar', phone: '0912345678', wa: '0912345678', desc: 'مأكولات شرقية', cur: 'د.ل', color: '#b45309', style: 'modern',
  items: 'كبسة|35|لحم\nشاورما|18|دجاج',
  bk_from: '12:00', bk_to: '23:00', bk_step: '30', bk_cap: '2', bk_lead: '1', bk_ahead: '14', bk_tz: 'Africa/Tripoli', bk_d0: '1', bk_d1: '1', bk_d2: '1', bk_d3: '1', bk_d4: '1', bk_d5: '1', bk_d6: '1', bk_tbl: '90',
};
const TOK = 'a'.repeat(48);
// the page script a served site gets (here a recording stand-in): info + answers per op, everything recorded in window.__sent
const HOOK = `
  window.__sent = []; window.__slotReq = null; window.__acctSet = [];
  window.__info = { ok: true, book: true, table: false, quote: true, staff: [], max_party: 0, accounts: false, quote_files: false, coupons: false };
  window.__ibkAcct = { tok: '', name: '', phone: '' };
  window.__ibkAcctSet = function (z) { window.__acctSet.push(z); window.__ibkAcct = z && z.tok ? z : { tok: '', name: '', phone: '' }; };
  window.__ibkSlots = function (date, svc, staff, party) { window.__slotReq = { date: date, svc: svc, staff: staff || '', party: party || 0 }; return new Promise(function (r) { setTimeout(function () { r({ slots: [{ t: 720, ok: true }, { t: 750, ok: true }], dur: 90 }); }, 80); }); };
  window.__ibkOrder = function (o) { window.__order = JSON.parse(JSON.stringify(o)); return Promise.resolve({ ok: true }); };
  window.__ibkStock = function () { return Promise.resolve({}); };
  window.__ibkBook = function (b) {
    if (b.op === 'info') return Promise.resolve(window.__info);
    window.__sent.push(JSON.parse(JSON.stringify(b)));
    return new Promise(function (r) { setTimeout(function () {
      if (b.op === 'coupon') return r(b.code === 'SAVE10' ? { ok: true, discount: 15, subtotal: 150, total: 135 } : { error: 'coupon_expired' });
      if (b.op === 'book') return r({ ok: true, booking_no: 42, status: 'pending', resource: window.__resName || null, discount: b.coupon ? 15 : 0, price: 135 });
      if (b.op === 'quote') return r({ ok: true, quote_no: 7, status: 'new' });
      if (b.op === 'attach') return r(b.mime === 'image/png' ? { ok: true, url: 'https://files.test/up/' + b.name, path: 'site/q/' + b.name } : { error: 'bad_type' });
      if (b.op === 'attach_done') return r({ ok: true });
      if (b.op === 'signup' || b.op === 'login') return r(b.password === 'wrongpass1' ? { error: 'bad_credentials' } : { ok: true, token: '${TOK}', customer: { name: b.name || 'سارة', phone: b.phone } });
      if (b.op === 'overview') return r({ ok: true, customer: { name: 'سارة', phone: '0911111111' }, bookings: [{ no: 5, service: 'تنظيف شامل', date: '2030-01-08', start: 570, dur: 120, status: 'confirmed', price: 150, currency: 'د.ل' }], quotes: [], orders: [{ no: 3, items: [{ n: 'كبسة', q: 2 }], total: 70, currency: 'د.ل', status: 'new' }], invoices: [{ no: 9, prefix: 'INV', total: 150, paid: 50, status: 'partial', currency: 'د.ل', due: null }] });
      if (b.op === 'lookup') return r({ ok: true, request: { kind: 'booking', no: b.no, service: 'تنظيف شامل', date: '2030-01-08', start: 570, dur: 120, status: 'confirmed', price: 135, currency: 'د.ل', discount: 15, resource: 'سارة', invoice: { no: 9, prefix: 'INV', total: 150, paid: 50, status: 'partial' } } });
      if (b.op === 'invoice') return r({ ok: true, invoice: { no: 9, prefix: 'INV', name: 'سارة', lines: [{ n: 'تنظيف شامل + نوافذ', q: 1, p: '150' }], subtotal: 150, discount: 0, tax_pct: 5, tax: 7.5, total: 157.5, paid: 50, status: 'partial', currency: 'د.ل', due: '2030-02-01', issued: '2030-01-08T10:00:00Z', note: null, payments: [{ amount: 50, method: 'cash', at: '2030-01-09T10:00:00Z' }], pay_note: 'حوّل على الحساب 123', pay_url: window.__payUrl } });
      if (b.op === 'logout' || b.op === 'delete_account') return r({ ok: true });
      r({ error: 'bad_op' }); }, 60); }); };`;

(async () => {
  const h = await launch({ role: 'customer', viewport: { width: 390, height: 844 } });
  await h.open('#/'); await h.page.waitForTimeout(400);
  const gen = (b) => h.page.evaluate((b) => genSite(b), b);
  const sdOf = (html) => h.page.evaluate((x) => readSD(x), html);
  const svcHtml = await gen(SVC), restHtml = await gen(REST);
  const open = async (html, init) => {
    const p = await h.context.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.errs = errs;
    await p.addInitScript(HOOK); if (init) await p.addInitScript(init);
    await p.route('https://shop.test/**', (r) => r.fulfill({ body: html, contentType: 'text/html; charset=utf-8' }));
    await p.goto('https://shop.test/royal'); await p.waitForTimeout(450); return p;
  };
  const next = async (p) => { await p.click('#bk-f [data-a="next"]'); await p.waitForTimeout(250); };

  // ---- 1. generator: restaurants get table reservations only when the owner set a stay length ----
  const rsd = await sdOf(restHtml);
  check('restaurant + table stay length => booking config carries tbl=90', rsd.book && rsd.book.tbl === 90 && !rsd.quote);
  const rno = await sdOf(await gen({ ...REST, bk_tbl: '' }));
  check('restaurant without a stay length => no booking invented', !rno.book);
  check('services never carry tbl', !(await sdOf(svcHtml)).book.tbl);
  const rhtml = restHtml.replace(/<script[\s\S]*?<\/script>/g, '');
  check('restaurant page says "book a table", not "book an appointment"', /احجز طاولة/.test(rhtml) && !/احجز موعدك/.test(rhtml) && /id="cart-btn"/.test(rhtml));

  // ---- 2. staff choice + coupon on a service site ----
  let p = await open(svcHtml, `window.__info.staff=[{id:'11111111-1111-4111-8111-111111111111',name:'سارة',services:['تنظيف شامل']},{id:'22222222-2222-4222-8222-222222222222',name:'علي',services:['زيارة سريعة']}];window.__info.coupons=true;window.__resName='سارة'`);
  await p.locator('#items-list .add.bkb').first().click(); await p.waitForTimeout(500);
  await next(p);
  check('a staff step appears and lists only staff who do this service (+ "anyone")', (await p.locator('.bk-opt[data-staff]').count()) === 2 && /سارة/.test(await p.locator('.bk-opt[data-staff]').nth(1).innerText()) && !/علي/.test(await p.locator('#bk-b').innerText()));
  await p.locator('.bk-opt[data-staff="11111111-1111-4111-8111-111111111111"]').click(); await next(p);
  await p.locator('.bk-c[data-date]').nth(1).click(); await next(p); await p.waitForTimeout(250);
  const sr = await p.evaluate(() => window.__slotReq);
  check('the times request carries the chosen staff member', sr && sr.staff === '11111111-1111-4111-8111-111111111111' && sr.svc === 'تنظيف شامل');
  await p.locator('.bk-t[data-t="720"]').click(); await next(p);
  await p.fill('#bk-name', 'أحمد'); await p.fill('#bk-phone', '0912345678'); await next(p);
  check('review shows the staff member and a coupon box', /سارة/.test(await p.locator('.bk-sum').innerText()) && (await p.locator('#bk-coupon').count()) === 1);
  await p.fill('#bk-coupon', 'bad'); await p.click('[data-a="cp"]'); await p.waitForTimeout(300);
  check('an expired code shows its own message and changes nothing', /انتهت صلاحية/.test(await p.locator('.bk-e').innerText()) && !(await p.locator('.bk-ok').count()));
  await p.fill('#bk-coupon', 'save10'); await p.click('[data-a="cp"]'); await p.waitForTimeout(300);
  const sum = await p.locator('.bk-sum').innerText();
  check('a good code shows the discount and the new total', /الخصم/.test(sum) && /15 د\.ل/.test(sum) && /135 د\.ل/.test(sum) && (await p.locator('.bk-ok').count()) === 1);
  await p.click('#bk-f [data-a="send"]'); await p.waitForTimeout(400);
  const bk = (await p.evaluate(() => window.__sent)).filter((x) => x.op === 'book')[0];
  check('the booking carries staff + coupon, no party', bk && bk.staff === '11111111-1111-4111-8111-111111111111' && bk.coupon === 'SAVE10' && bk.party === undefined);
  check('the confirmation names the staff member and the discount', /سارة/.test(await p.locator('.bk-done').innerText()) && /15 د\.ل/.test(await p.locator('.bk-done').innerText()));
  await p.close();

  // a service nobody is assigned to => no staff step
  p = await open(svcHtml); await p.evaluate(() => { window.__info.staff = [{ id: '22222222-2222-4222-8222-222222222222', name: 'علي', services: ['زيارة سريعة'] }]; });
  await p.locator('#items-list .add.bkb').first().click(); await p.waitForTimeout(500); await next(p);
  check('no eligible staff => straight to the day (no empty step)', (await p.locator('.bk-c[data-date]').count()) > 3 && (await p.locator('[data-staff]').count()) === 0);
  await p.close();

  // ---- 3. restaurant table reservation ----
  p = await open(restHtml); await p.evaluate(() => { window.__info = { ok: true, book: true, table: true, quote: false, staff: [], max_party: 6, accounts: false, quote_files: false, coupons: false }; });
  await p.locator('[data-bk="book"]').first().click(); await p.waitForTimeout(500);
  check('table dialog starts with party size, titled "book a table"', /حجز طاولة/.test(await p.locator('#bk-t').innerText()) && (await p.locator('.bk-step b').innerText()) === '2');
  await p.click('[data-a="pp"]'); await p.click('[data-a="pp"]');
  check('party grows with +', (await p.locator('.bk-step b').innerText()) === '4');
  for (let i = 0; i < 6; i++) await p.click('[data-a="pp"]:not([disabled])').catch(() => {});
  check('party cannot exceed the biggest table (6)', (await p.locator('.bk-step b').innerText()) === '6' && (await p.locator('[data-a="pp"]').isDisabled()));
  await p.click('[data-a="pm"]'); await p.click('[data-a="pm"]'); await next(p);
  await p.locator('.bk-c[data-date]').nth(0).click(); await next(p); await p.waitForTimeout(250);
  const tr = await p.evaluate(() => window.__slotReq);
  check('times are requested for the table with the party size', tr && tr.svc === '__table' && tr.party === 4);
  await p.locator('.bk-t[data-t="720"]').click(); await next(p);
  await p.fill('#bk-name', 'منى'); await p.fill('#bk-phone', '0922222222'); await next(p);
  check('review shows party, no price/coupon', /4/.test(await p.locator('.bk-sum').innerText()) && !(await p.locator('#bk-coupon').count()) && !/الإجمالي/.test(await p.locator('.bk-sum').innerText()));
  await p.click('#bk-f [data-a="send"]'); await p.waitForTimeout(400);
  const tb = (await p.evaluate(() => window.__sent)).filter((x) => x.op === 'book')[0];
  check('table booking sends the table service, party and no staff', tb && tb.service === '__table' && tb.party === 4 && tb.staff === undefined && tb.start === 720);
  check('table confirmation wording', /حجز طاولتك/.test(await p.locator('.bk-done').innerText()));
  check('no script errors on the restaurant page', p.errs.length === 0);
  await p.close();

  // ---- 4. cart coupon on a store/restaurant ----
  p = await open(restHtml, 'window.__info.coupons = true');
  await p.locator('#items-list .add').nth(0).click(); await p.click('#cart-btn'); await p.waitForTimeout(500);
  check('cart total before any code', (await p.locator('#cart-total').innerText()) === '35 د.ل');
  await p.fill('#cart-phone', '0933333333'); await p.fill('#cart-cp', 'save10'); await p.click('#cart-cpb'); await p.waitForTimeout(300);
  const cp = (await p.evaluate(() => window.__sent)).filter((x) => x.op === 'coupon')[0];
  check('the cart asks the server about the code with items + phone', cp && cp.scope === 'orders' && cp.code === 'SAVE10' && cp.phone === '0933333333' && cp.items[0].n === 'كبسة' && cp.items[0].q === 1);
  check('the cart shows the discount and the new total', /15/.test(await p.locator('#cart-cpm').innerText()) && (await p.locator('#cart-total').innerText()) === '135 د.ل');
  check('the WhatsApp message mentions the code', /SAVE10/.test(decodeURIComponent((await p.locator('#cart-send').getAttribute('href')).split('?text=')[1] || '')));
  await p.locator('#cart-list .qt button[data-q="1"]').click();
  check('changing the cart drops the discount (it must be asked again)', (await p.locator('#cart-total').innerText()) === '70 د.ل' && (await p.locator('#cart-cpm').innerText()) === '');
  await p.click('#cart-send'); await p.waitForTimeout(200);
  const od = await p.evaluate(() => window.__order);
  check('the order carries coupon and phone for the server to re-check', od && od.coupon === 'SAVE10' && od.phone === '0933333333' && od.items[0].q === 2);
  await p.close();

  // ---- 5. quote attachments ----
  p = await open(svcHtml); await p.evaluate(() => { window.__info.quote_files = true; });
  const puts = []; await p.route('https://files.test/**', (r) => { puts.push({ m: r.request().method(), u: r.request().url(), ct: r.request().headers()['content-type'] || '' }); r.fulfill({ status: 200, body: '{}' }); });
  await p.locator('#items-list .add.bkq').first().click(); await p.waitForTimeout(500);
  check('quote form offers a file input when the owner turned attachments on', (await p.locator('#bk-file').count()) === 1);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  await p.setInputFiles('#bk-file', [{ name: 'room.png', mimeType: 'image/png', buffer: png }, { name: 'virus.exe', mimeType: 'application/x-msdownload', buffer: Buffer.from('MZ') }]);
  await p.waitForTimeout(200);
  check('a wrong type is refused with a message, the good file is listed once', (await p.locator('.bk-fl').count()) === 1 && /room\.png/.test(await p.locator('.bk-fl').innerText()) && /غير مدعوم/.test(await p.locator('.bk-e').innerText()));
  await p.setInputFiles('#bk-file', [{ name: 'huge.png', mimeType: 'image/png', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) }]); await p.waitForTimeout(150);
  check('a file over 5 MB is refused', (await p.locator('.bk-fl').count()) === 1 && /5 ميغابايت/.test(await p.locator('.bk-e').innerText()));
  await p.fill('#bk-details', 'أريد تنظيف شقة بعد البناء'); await p.fill('#bk-name', 'أحمد'); await p.fill('#bk-phone', '0912345678');
  await p.click('#bk-f [data-a="sendq"]'); await p.waitForTimeout(900);
  const ops = (await p.evaluate(() => window.__sent)).map((x) => x.op);
  check('quote first, then the upload address, then verification, in that order', JSON.stringify(ops) === '["quote","attach","attach_done"]');
  const at = (await p.evaluate(() => window.__sent)).filter((x) => x.op === 'attach')[0];
  check('the file goes to private storage with a PUT (not through the platform)', puts.length === 1 && puts[0].m === 'PUT' && /files\.test\/up\/room\.png/.test(puts[0].u) && at.no === 7 && at.mime === 'image/png' && at.size === png.length);
  check('the done screen reports the uploaded file', /تم رفع 1 مرفق/.test(await p.locator('.bk-done').innerText()));
  await p.close();

  // ---- 6. the site's own customer accounts ----
  p = await open(svcHtml); await p.evaluate(() => { window.__info.accounts = true; });
  await p.locator('#items-list .add.bkb').first().click(); await p.waitForTimeout(500);
  check('an account link shows only because the owner enabled accounts', (await p.locator('[data-a="acct"]').count()) === 1);
  await p.click('[data-a="acct"]'); await p.waitForTimeout(200);
  check('login form first', /تسجيل الدخول/.test(await p.locator('#bk-t').innerText().then(() => p.locator('.bk-b h4').first().innerText())) && (await p.locator('#bk-pw').getAttribute('type')) === 'password');
  await p.fill('#bk-phone', '0911111111'); await p.fill('#bk-pw', 'short'); await p.click('#bk-f [data-a="login"]'); await p.waitForTimeout(150);
  check('a short password is stopped on the page', /8 أحرف/.test(await p.locator('.bk-e').innerText()) && (await p.evaluate(() => window.__sent.length)) === 0);
  await p.fill('#bk-pw', 'wrongpass1'); await p.click('#bk-f [data-a="login"]'); await p.waitForTimeout(300);
  check('wrong password => generic message, still signed out', /غير صحيحة/.test(await p.locator('.bk-e').innerText()) && (await p.evaluate(() => window.__acctSet.length)) === 0);
  await p.click('[data-a="tosignup"]'); await p.fill('#bk-name', 'سارة'); await p.fill('#bk-phone', '0911111111'); await p.fill('#bk-pw', 'longenough1'); await p.click('#bk-f [data-a="signup"]'); await p.waitForTimeout(500);
  const set = await p.evaluate(() => window.__acctSet);
  check('signup stores the token + name + phone through the platform helper', set.length === 1 && set[0].tok === 'a'.repeat(48) && set[0].name === 'سارة' && set[0].phone === '0911111111');
  const ov = await p.locator('.bk-b').innerText();
  check('overview lists bookings, orders and invoices of the signed-in customer', /#5/.test(ov) && /#3/.test(ov) && /INV-0009/.test(ov) && /كبسة × 2/.test(ov));
  await p.locator('[data-open="booking:5"]').click(); await p.waitForTimeout(400);
  const lk = (await p.evaluate(() => window.__sent)).filter((x) => x.op === 'lookup')[0];
  check('tapping a booking opens its status with the account phone', lk && lk.no === 5 && lk.phone === '0911111111' && /سارة/.test(await p.locator('.bk-res').innerText()) && /15 د\.ل/.test(await p.locator('.bk-res').innerText()));
  check('the booking with an invoice links to it', (await p.locator('[data-a="inv"]').count()) === 1);
  await p.click('[data-a="inv"]'); await p.waitForTimeout(400);
  const inv = await p.locator('.bk-inv').innerText();
  check('invoice shows number, lines, tax, total, paid, balance, payment and the owner\'s note', /INV-0009/.test(inv) && /تنظيف شامل \+ نوافذ/.test(inv) && /الضريبة 5%/.test(inv) && /157\.5 د\.ل/.test(inv) && /107\.5 د\.ل/.test(inv) && /نقداً/.test(inv) && /حوّل على الحساب 123/.test(inv));
  check('no payment link without one from the owner', (await p.locator('.bk-inv a').count()) === 0);
  await p.close();
  p = await open(svcHtml, `window.__payUrl='https://pay.example/checkout?amt=107.5'`); await p.evaluate(() => { window.__info.accounts = true; });
  await p.locator('#items-list .add.bkb').first().click(); await p.waitForTimeout(400);
  await p.evaluate(() => {}); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await p.locator('[data-bk="track"]').first().click(); await p.waitForTimeout(400);
  await p.selectOption('#bk-kind', 'invoice'); await p.fill('#bk-no', '9'); await p.fill('#bk-phone', '0911111111'); await p.click('#bk-f [data-a="find"]'); await p.waitForTimeout(400);
  const pl = p.locator('.bk-inv a.btn');
  check('the owner\'s https payment link shows as a safe external button', (await pl.count()) === 1 && (await pl.getAttribute('href')) === 'https://pay.example/checkout?amt=107.5' && /noopener/.test(await pl.getAttribute('rel')) && (await pl.getAttribute('target')) === '_blank');
  await p.close();
  p = await open(svcHtml, `window.__payUrl='javascript:alert(1)'`);
  await p.locator('[data-bk="track"]').first().click(); await p.waitForTimeout(400);
  await p.selectOption('#bk-kind', 'invoice'); await p.fill('#bk-no', '9'); await p.fill('#bk-phone', '0911111111'); await p.click('#bk-f [data-a="find"]'); await p.waitForTimeout(400);
  check('a non-https payment link is never rendered', (await p.locator('.bk-inv a').count()) === 0 && (await p.locator('.bk-inv').count()) === 1);
  check('no script errors across the account/invoice flows', p.errs.length === 0);
  await p.close();

  // ---- 7. preview (no platform): nothing new appears, nothing breaks ----
  const pv = await h.context.newPage(); const pe = []; pv.on('pageerror', (e) => pe.push(e.message));
  await pv.route('https://shop.test/**', (r) => r.fulfill({ body: svcHtml, contentType: 'text/html; charset=utf-8' }));
  await pv.goto('https://shop.test/royal'); await pv.waitForTimeout(450);
  await pv.locator('#items-list .add.bkb').first().click(); await pv.waitForTimeout(500);
  check('without the platform: no account link, no staff, no coupon, still a working flow', (await pv.locator('[data-a="acct"]').count()) === 0 && (await pv.locator('.bk-opt[data-svc]').count()) === 2);
  check('no script errors in preview', pe.length === 0);
  await pv.close();

  await h.close();
  console.log(fails ? '\n' + fails + ' FAILED' : '\nall passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('Error', e); process.exit(1); });
