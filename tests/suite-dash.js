"use strict";
// The owner's side of the service suite (platform mocked): the "Business" tab (settings, team / tables, coupons, invoices, customers),
// invoice buttons in bookings / orders / quotes, quote attachments, quote → order, restaurants with tables. The database rules themselves are
// tested in tests/sql/service_suite.sql; here we check the dashboard sends exactly the right calls and refuses bad input before it leaves the page.
const { launch } = require('./mock');
let fails = 0; const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n); if (!c) fails++; };
const SITE = '11111111-1111-4111-8111-111111111111', REST = '22222222-2222-4222-8222-222222222222', OWNER = '00000000-0000-4000-8000-000000000001';
const today = new Date().toISOString().slice(0, 10);

(async () => {
  const h = await launch({ role: 'customer', viewport: { width: 1280, height: 900 } });
  await h.open('#/'); await h.page.waitForTimeout(400);
  const gen = (b) => h.page.evaluate((b) => genSite(b), b);
  const svcBrief = { name: 'نظافة الملكي', type: 'services', lang: 'ar', phone: '0912345678', desc: 'تنظيف', cur: 'د.ل', items: 'تنظيف شامل|120|x|120\nزيارة سريعة|50|y|30', bk_from: '09:00', bk_to: '17:00', bk_d0: '1', bk_d1: '1', bk_d2: '1', bk_d3: '1', bk_d4: '1', bk_quote: '1' };
  const restBrief = { name: 'مطعم النخيل', type: 'restaurant', lang: 'ar', phone: '0912345678', wa: '0912345678', desc: 'x', cur: 'د.ل', items: 'كبسة|35|لحم', bk_from: '12:00', bk_to: '23:00', bk_d0: '1', bk_d1: '1', bk_d2: '1', bk_d3: '1', bk_d4: '1', bk_tbl: '90' };
  const svcHtml = await gen(svcBrief), restHtml = await gen(restBrief);
  await h.close();

  const INV = (o) => ({ id: 'i' + o.invoice_no, website_id: SITE, source: 'manual', source_id: null, customer_name: 'سالم', customer_phone: '0931234567', lines: [{ n: 'تنظيف', q: 1, p: '100' }], subtotal: 100, discount: 0, tax_pct: 5, tax: 5, total: 105, paid: 0, currency: 'د.ل', status: 'issued', due_date: null, note: null, prefix: 'INV', created_at: today, ...o });
  const rpcLog = [];
  const o = await launch({
    role: 'customer', viewport: { width: 1280, height: 1000 },
    tables: {
      websites: [
        { id: SITE, name: 'نظافة الملكي', slug: 'royal', site_type: 'services', status: 'published', url: 'https://royal.test/', owner_id: OWNER, created_at: today, config: { brief: svcBrief, html: svcHtml } },
        { id: REST, name: 'مطعم النخيل', slug: 'nakheel', site_type: 'restaurant', status: 'published', url: 'https://nakheel.test/', owner_id: OWNER, created_at: today, config: { brief: restBrief, html: restHtml } },
      ],
      site_features: [{ website_id: SITE, accounts: true, quote_files: false, pay_link: 'https://pay.example/?a={amount}', pay_note: 'حوّل على 123', tax_pct: 5, inv_prefix: 'INV' }],
      site_resources: [{ id: 'r1', website_id: SITE, kind: 'staff', name: 'سارة', seats: null, services: ['تنظيف شامل'], days: [0, 1, 2, 3, 4], from_min: 540, to_min: 1020, max_per_day: 4, active: true, created_at: today }],
      site_coupons: [{ id: 'c1', website_id: SITE, code: 'WELCOME', kind: 'pct', value: 10, min_total: 50, max_uses: 20, used: 3, per_phone: true, scope: 'all', valid_from: null, valid_to: '2030-12-31', active: true, created_at: today }],
      site_invoices: [
        INV({ invoice_no: 1 }),
        INV({ invoice_no: 2, source: 'booking', source_id: 'b1', customer_name: '<img src=x onerror=alert(1)>', paid: 50, status: 'partial' }),
        INV({ invoice_no: 3, paid: 105, status: 'paid' }),
      ],
      site_customers: [{ id: 'u1', website_id: SITE, name: 'سارة', phone: '0911111111', created_at: today, last_login: today }, { id: 'u2', website_id: SITE, name: 'علي', phone: '0922222222', created_at: today, last_login: null }],
      site_bookings: [
        { id: 'b1', website_id: SITE, booking_no: 1, service: 'تنظيف شامل', options: [], slot_date: today, start_min: 570, dur_min: 120, customer_name: 'أحمد', customer_phone: '0912345678', address: null, note: null, price: 135, currency: 'د.ل', status: 'confirmed', created_at: today, resource_id: 'r1', discount: 15, coupon: 'WELCOME', party: null },
        { id: 'b2', website_id: SITE, booking_no: 2, service: 'زيارة سريعة', options: [], slot_date: today, start_min: 720, dur_min: 30, customer_name: 'منى', customer_phone: '0921234567', address: null, note: null, price: 50, currency: 'د.ل', status: 'pending', created_at: today, resource_id: null, discount: 0, coupon: null, party: null },
        { id: 'b3', website_id: REST, booking_no: 1, service: '__table', options: [], slot_date: today, start_min: 1200, dur_min: 90, customer_name: 'خالد', customer_phone: '0933333333', address: null, note: null, price: null, currency: null, status: 'pending', created_at: today, resource_id: null, discount: 0, coupon: null, party: 4 },
      ],
      site_quotes: [{ id: 'q2', website_id: SITE, quote_no: 2, service: null, details: 'واجهات زجاجية', customer_name: 'هدى', customer_phone: '0941234567', address: null, status: 'accepted', price: 500, currency: 'د.ل', eta: 'أسبوع', reply: 'تمام', created_at: today }],
      site_quote_files: [{ id: 'f1', website_id: SITE, quote_id: 'q2', path: SITE + '/q2/abc.png', file_name: 'facade.png', mime: 'image/png', size: 204800, confirmed: true }],
      site_orders: [{ id: 'o1', website_id: REST, order_no: 1, customer_name: 'نورة', customer_phone: '0944444444', note: null, items: [{ n: 'كبسة', q: 2, p: '35' }], total: 63, subtotal: 70, discount: 7, coupon: 'WELCOME', currency: 'د.ل', status: 'new', created_at: today, source: 'site' }],
      site_resources_dummy: [],
    },
    rpc: {
      set_site_features: (b) => { rpcLog.push(['set_site_features', b]); return { website_id: SITE, ...b.p_patch }; },
      invoice_create: (b) => { rpcLog.push(['invoice_create', b]); return { ok: true, id: 'iX', invoice_no: 9, total: 100 }; },
      invoice_pay: (b) => { rpcLog.push(['invoice_pay', b]); return b.p_amount > 55 ? { __status: 400, __body: { message: 'overpay' } } : { ok: true }; },
      invoice_void: (b) => { rpcLog.push(['invoice_void', b]); return { ok: true }; },
      invoice_create_manual: (b) => { rpcLog.push(['invoice_create_manual', b]); return { ok: true, id: 'iM', invoice_no: 4, total: 190 }; },
      quote_to_order: (b) => { rpcLog.push(['quote_to_order', b]); return { ok: true, order_id: 'oq', order_no: 7 }; },
    },
  });
  const pe = []; o.page.on('pageerror', (e) => pe.push(e.message));
  const p = o.page, rp = (n) => rpcLog.filter((x) => x[0] === n);
  const dlg = (ok, text) => p.once('dialog', (d) => (ok ? d.accept(text || '') : d.dismiss()));
  await o.open('#/app/site/' + SITE + '/biz'); await p.waitForTimeout(1500);

  // ---- tabs ----
  const tabs = await p.locator('.tabs a').allInnerTexts();
  check('a service site has Bookings + Business tabs and no shop Orders tab', tabs.includes('الحجوزات') && tabs.includes('الأعمال') && !tabs.includes('الطلبات والمخزون'));
  const body0 = await p.locator('#v').innerText();
  check('no untranslated keys leak into the Business tab', !/\bbiz_[a-z_]+\b/.test(body0) && !/\bbk_table_name\b/.test(body0));
  check('stats: 2 customers, 1 active member, 1 active coupon, billed/paid/due add up', /2/.test(await p.locator('.stats .stat').nth(0).innerText()) && /315 د\.ل/.test(await p.locator('.stats').innerText()) && /155 د\.ل/.test(await p.locator('.stats').innerText()) && /160 د\.ل/.test(await p.locator('.stats').innerText()));

  // ---- settings ----
  check('settings load from the database', (await p.locator('form[data-form="biz_feat"] [name="accounts"]').isChecked()) && (await p.locator('form[data-form="biz_feat"] [name="tax_pct"]').inputValue()) === '5' && (await p.locator('form[data-form="biz_feat"] [name="pay_link"]').inputValue()).startsWith('https://pay.example'));
  check('quote-file switch is shown because quote requests are on', (await p.locator('form[data-form="biz_feat"] [name="quote_files"]').count()) === 1);
  await p.fill('form[data-form="biz_feat"] [name="pay_link"]', 'http://insecure.example/pay'); await p.click('form[data-form="biz_feat"] button'); await p.waitForTimeout(400);
  check('an http:// payment link is refused before anything is sent', rp('set_site_features').length === 0 && /https/.test(await p.locator('#toast').innerText()));
  await p.fill('form[data-form="biz_feat"] [name="pay_link"]', 'https://pay.example/c?amt={amount}&ref={ref}'); await p.fill('form[data-form="biz_feat"] [name="tax_pct"]', '15'); await p.fill('form[data-form="biz_feat"] [name="inv_prefix"]', 'ab1');
  await p.check('form[data-form="biz_feat"] [name="quote_files"]'); await p.click('form[data-form="biz_feat"] button'); await p.waitForTimeout(500);
  const sf = rp('set_site_features')[0];
  check('settings are saved through the checked function with exact values', !!sf && sf[1].p_site === SITE && sf[1].p_patch.accounts === true && sf[1].p_patch.quote_files === true && sf[1].p_patch.tax_pct === 15 && sf[1].p_patch.inv_prefix === 'AB1' && sf[1].p_patch.pay_link === 'https://pay.example/c?amt={amount}&ref={ref}');
  await p.waitForTimeout(500);
  await p.fill('form[data-form="biz_feat"] [name="tax_pct"]', '120'); await p.click('form[data-form="biz_feat"] button'); await p.waitForTimeout(300);
  check('a tax above 100% never leaves the page', rp('set_site_features').length === 1);

  // ---- team ----
  check('the team list shows the member, days, hours and limit', /سارة/.test(await p.locator('table').first().innerText()) && /09:00–17:00/.test(await p.locator('table').first().innerText()));
  const rf = 'form[data-form="biz_res"]';
  await p.fill(rf + ' [name="name"]', 'علي'); await p.fill(rf + ' [name="services"]', 'زيارة سريعة، تنظيف شامل'); await p.fill(rf + ' [name="from"]', '10:00'); await p.fill(rf + ' [name="to"]', '14:00'); await p.fill(rf + ' [name="maxd"]', '3'); await p.uncheck(rf + ' [name="d5"]'); await p.uncheck(rf + ' [name="d6"]');
  await p.click(rf + ' button'); await p.waitForTimeout(500);
  const pr = o.calls.filter((c) => c.method === 'POST' && /site_resources/.test(c.url)).pop();
  check('adding a member inserts kind=staff with services, days, hours in minutes and a daily limit', !!pr && pr.body.kind === 'staff' && pr.body.name === 'علي' && JSON.stringify(pr.body.services) === '["زيارة سريعة","تنظيف شامل"]' && JSON.stringify(pr.body.days) === '[0,1,2,3,4]' && pr.body.from_min === 600 && pr.body.to_min === 840 && pr.body.max_per_day === 3 && pr.body.seats === undefined && pr.body.website_id === SITE);
  await p.fill(rf + ' [name="name"]', 'ليلى'); await p.fill(rf + ' [name="from"]', '15:00'); await p.fill(rf + ' [name="to"]', '14:00'); const n0 = o.calls.filter((c) => c.method === 'POST' && /site_resources/.test(c.url)).length;
  await p.click(rf + ' button'); await p.waitForTimeout(300);
  check('hours that end before they start are refused on the page', o.calls.filter((c) => c.method === 'POST' && /site_resources/.test(c.url)).length === n0);
  await p.click('[data-act="restog"]'); await p.waitForTimeout(400);
  const tg = o.calls.find((c) => c.method === 'PATCH' && /site_resources/.test(c.url));
  check('pausing a member only flips active on that row', !!tg && /id=eq\.r1/.test(tg.url) && tg.body.active === false);
  dlg(true); await p.click('[data-act="resdel"]'); await p.waitForTimeout(400);
  check('deleting a member asks first, then deletes that row', o.calls.some((c) => c.method === 'DELETE' && /site_resources/.test(c.url) && /id=eq\.r1/.test(c.url)));

  // ---- coupons ----
  check('the coupon list shows the code, value, minimum, usage and validity', /WELCOME/.test(await p.locator('table').nth(1).innerText()) && /10%/.test(await p.locator('table').nth(1).innerText()) && /3 \/ 20/.test(await p.locator('table').nth(1).innerText()) && /2030-12-31/.test(await p.locator('table').nth(1).innerText()));
  const cf = 'form[data-form="biz_cp"]';
  await p.fill(cf + ' [name="code"]', 'ramadan10'); await p.selectOption(cf + ' [name="kind"]', 'pct'); await p.fill(cf + ' [name="value"]', '120');
  const c0 = o.calls.filter((c) => c.method === 'POST' && /site_coupons/.test(c.url)).length;
  await p.click(cf + ' button'); await p.waitForTimeout(300);
  check('a percentage over 100 never leaves the page', o.calls.filter((c) => c.method === 'POST' && /site_coupons/.test(c.url)).length === c0);
  await p.fill(cf + ' [name="value"]', '10'); await p.fill(cf + ' [name="min_total"]', '80'); await p.fill(cf + ' [name="max_uses"]', '50'); await p.selectOption(cf + ' [name="scope"]', 'bookings'); await p.fill(cf + ' [name="valid_to"]', '2030-06-30');
  await p.click(cf + ' button'); await p.waitForTimeout(500);
  const cp = o.calls.filter((c) => c.method === 'POST' && /site_coupons/.test(c.url)).pop();
  check('a coupon is stored upper-case with kind, value, minimum, cap, scope and end date', !!cp && cp.body.code === 'RAMADAN10' && cp.body.kind === 'pct' && cp.body.value === 10 && cp.body.min_total === 80 && cp.body.max_uses === 50 && cp.body.scope === 'bookings' && cp.body.valid_to === '2030-06-30' && cp.body.per_phone === true && cp.body.website_id === SITE && cp.body.used === undefined);
  await p.fill(cf + ' [name="code"]', 'x!'); await p.fill(cf + ' [name="value"]', '5'); const c1 = o.calls.filter((c) => c.method === 'POST' && /site_coupons/.test(c.url)).length;
  await p.click(cf + ' button'); await p.waitForTimeout(300);
  check('a malformed code is refused on the page', o.calls.filter((c) => c.method === 'POST' && /site_coupons/.test(c.url)).length === c1);
  await p.click('[data-act="cptog"]'); await p.waitForTimeout(400);
  check('pausing a coupon flips active only', o.calls.some((c) => c.method === 'PATCH' && /site_coupons/.test(c.url) && /id=eq\.c1/.test(c.url) && c.body.active === false));

  // ---- invoices ----
  const it = await p.locator('table').nth(2).innerText();
  check('invoices are listed with number, status, paid and balance', /INV-0001/.test(it) && /INV-0002/.test(it) && /مدفوعة جزئياً/.test(it) && /مدفوعة(?! جزئياً)/.test(it));
  check('a hostile customer name is shown as text, not markup', (await p.locator('table').nth(2).locator('img').count()) === 0 && /<img src=x/.test(it));
  check('only an untouched invoice can be voided; payment forms exist for due and part-paid, not for paid', (await p.locator('[data-act="invvoid"]').count()) === 1 && (await p.locator('details summary').count()) === 2);
  await p.locator('details summary').first().click();
  await p.fill('form[data-form="biz_pay"] [name="amount"]', '60'); await p.selectOption('form[data-form="biz_pay"] [name="method"]', 'bank'); await p.fill('form[data-form="biz_pay"] [name="ref"]', 'TX-9');
  await p.evaluate(() => { const i = document.querySelector('form[data-form="biz_pay"] [name="amount"]'); i.removeAttribute('max'); });
  await p.click('form[data-form="biz_pay"] button'); await p.waitForTimeout(500);
  check('recording a payment calls the checked function; an overpayment comes back as a clear message', rp('invoice_pay').length === 1 && rp('invoice_pay')[0][1].p_amount === 60 && rp('invoice_pay')[0][1].p_method === 'bank' && rp('invoice_pay')[0][1].p_ref === 'TX-9' && /أكبر من المتبقي/.test(await p.locator('#toast').innerText()));
  dlg(true, 'خطأ في الإدخال'); await p.click('[data-act="invvoid"]'); await p.waitForTimeout(400);
  check('voiding asks for a reason and calls invoice_void', rp('invoice_void').length === 1 && rp('invoice_void')[0][1].p_invoice === 'i1' && rp('invoice_void')[0][1].p_reason === 'خطأ في الإدخال');
  const mf = 'form[data-form="biz_inv"]';
  await p.fill(mf + ' [name="name"]', 'شركة النور'); await p.fill(mf + ' [name="phone"]', '0955555555'); await p.fill(mf + ' [name="discount"]', '10'); await p.fill(mf + ' [name="lines"]', 'تنظيف مكتب | 1 | 150\nمواد | 2 | 25,5');
  await p.click(mf + ' button'); await p.waitForTimeout(500);
  const mi = rp('invoice_create_manual')[0];
  check('a manual invoice sends parsed lines (name, quantity, unit price) and the site currency', !!mi && mi[1].p_site === SITE && mi[1].p_name === 'شركة النور' && mi[1].p_discount === 10 && mi[1].p_currency === 'د.ل' && JSON.stringify(mi[1].p_lines) === '[{"n":"تنظيف مكتب","q":1,"p":"150"},{"n":"مواد","q":2,"p":"25.5"}]');
  await p.fill(mf + ' [name="name"]', 'x'); await p.fill(mf + ' [name="lines"]', 'بند بلا سعر | 1 | abc'); await p.click(mf + ' button'); await p.waitForTimeout(300);
  check('a line without a valid price never leaves the page', rp('invoice_create_manual').length === 1);
  const popP = o.context.waitForEvent('page');
  await p.click('[data-act="invprint"] >> nth=1'); const pw = await popP; await pw.waitForLoadState(); await p.waitForTimeout(300);
  const pHtml = await pw.content();
  check('the printable invoice is escaped and carries number, lines, tax and balance', /INV-0002/.test(pHtml) && !/<img src=x/.test(pHtml) && /&lt;img src=x/.test(pHtml) && /100 د\.ل/.test(pHtml) && /55 د\.ل/.test(pHtml));
  await pw.close();
  check('customers: listed with their basic details only', /سارة/.test(await p.locator('table').nth(3).innerText()) && /0911111111/.test(await p.locator('table').nth(3).innerText()) && !/password|hash/i.test(await p.locator('table').nth(3).innerText()));

  // ---- bookings / quotes ----
  await o.open('#/app/site/' + SITE + '/bookings'); await p.waitForTimeout(1300);
  const bt = await p.locator('table').first().innerText();
  check('bookings show the member, the discount with its code and an invoice button', /سارة/.test(bt) && /−15/.test(bt) && /WELCOME/.test(bt) && (await p.locator('[data-act="mkinv"][data-src="booking"]').count()) === 1 && /INV-0002/.test(bt));
  await p.click('[data-act="mkinv"][data-src="booking"]'); await p.waitForTimeout(500);
  const mk = rp('invoice_create')[0];
  check('"create invoice" on a booking asks the server by id (never sends amounts)', !!mk && mk[1].p_source === 'booking' && mk[1].p_source_id === 'b2' && mk[1].p_site === SITE && Object.keys(mk[1]).sort().join() === 'p_due,p_note,p_site,p_source,p_source_id');
  check('quote shows the customer attachment', /facade\.png/.test(await p.locator('[data-act="qfile"]').innerText()) && /200 KB/.test(await p.locator('[data-act="qfile"]').innerText()));
  await p.click('[data-act="qfile"]'); await p.waitForTimeout(500);
  check('opening an attachment asks storage for a short-lived signed link (download)', o.calls.some((c) => /\/storage\/v1\/object\/sign\/quote-files\//.test(c.url) && /abc\.png/.test(c.url)));
  check('an accepted, priced quote can be invoiced and converted', (await p.locator('[data-act="mkinv"][data-src="quote"]').count()) === 1 && (await p.locator('[data-act="qconvert"]').count()) === 1);
  await p.click('[data-act="qconvert"]'); await p.waitForTimeout(500);
  check('converting uses quote_to_order and tells the owner the new order number', rp('quote_to_order')[0][1].p_quote === 'q2' && /#7/.test(await p.locator('#toast').innerText()));

  // ---- a restaurant with tables ----
  await o.open('#/app/site/' + REST + '/biz'); await p.waitForTimeout(1400);
  const rtabs = await p.locator('.tabs a').allInnerTexts();
  check('a restaurant with table booking has Orders AND Bookings AND Business', rtabs.includes('الطلبات والمخزون') && rtabs.includes('الحجوزات') && rtabs.includes('الأعمال'));
  check('the restaurant sees "tables" with seats, not staff with services', (await p.locator('form[data-form="biz_res"] [name="seats"]').count()) === 1 && (await p.locator('form[data-form="biz_res"] [name="services"]').count()) === 0 && (await p.locator('form[data-form="biz_res"]').getAttribute('data-kind')) === 'table');
  await p.fill('form[data-form="biz_res"] [name="name"]', 'طاولة 1'); await p.fill('form[data-form="biz_res"] [name="seats"]', '6'); await p.click('form[data-form="biz_res"] button'); await p.waitForTimeout(500);
  const tp = o.calls.filter((c) => c.method === 'POST' && /site_resources/.test(c.url)).pop();
  check('a table is inserted with kind=table and seats, without services', tp.body.kind === 'table' && tp.body.seats === 6 && tp.body.name === 'طاولة 1' && tp.body.services === undefined && tp.body.website_id === REST);
  check('no quote-file switch on a restaurant', (await p.locator('form[data-form="biz_feat"] [name="quote_files"]').count()) === 0);
  await o.open('#/app/site/' + REST + '/bookings'); await p.waitForTimeout(1200);
  const rb = await p.locator('table').first().innerText();
  check('a table booking shows "table booking" and the party size, not a service name', /حجز طاولة/.test(rb) && /4/.test(rb) && !/__table/.test(rb));
  await o.open('#/app/site/' + REST + '/orders'); await p.waitForTimeout(1200);
  const ot = await p.locator('table').first().innerText();
  check('orders show the discount and code and offer an invoice', /−7/.test(ot) && /WELCOME/.test(ot) && (await p.locator('[data-act="mkinv"][data-src="order"]').count()) === 1);
  await o.open('#/app/site/' + REST + '/items'); await p.waitForTimeout(1200);
  check('restaurant items do not get service duration/options fields', (await p.locator('.irow [data-k="m"]').count()) === 0);
  check('no page errors anywhere in the dashboard', pe.length === 0);
  await o.browser.close();
  console.log(fails ? '\n' + fails + ' FAILED' : '\nall passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('Error', e); process.exit(1); });
