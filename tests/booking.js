"use strict";
// Service sites: the brief's booking rules become site-data, the generated page offers a real booking / quote / tracking
// flow (checked against a mocked platform), falls back honestly without the platform, and the dashboard has a bookings tab.
const { launch } = require('./mock');
let fails = 0; const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n); if (!c) fails++; };
const SVC = {
  name: 'نظافة الملكي', type: 'services', lang: 'ar', phone: '0912345678', wa: '0912345678', desc: 'خدمات تنظيف للمنازل', cur: 'د.ل', color: '#0f766e', style: 'modern',
  items: 'تنظيف شامل|120|تنظيف المنزل بالكامل|120|نوافذ:30؛ سجاد:40\nزيارة سريعة||فحص|30',
  bk_from: '09:00', bk_to: '17:00', bk_step: '30', bk_cap: '1', bk_lead: '1', bk_ahead: '30', bk_tz: 'Africa/Tripoli', bk_off: '2030-01-10, junk', bk_d0: '1', bk_d1: '1', bk_d2: '1', bk_d3: '1', bk_d4: '1', bk_quote: '1',
};
// What a platform-served page has: the two functions siteHook injects. Here they only record and answer.
const HOOK = `
  window.__sent = []; window.__fail = null;
  window.__ibkSlots = function (date, svc) { window.__slotReq = [date, svc]; return new Promise(function (r) { setTimeout(function () { r({ slots: [{ t: 540, ok: false }, { t: 570, ok: true }, { t: 600, ok: true }], dur: 120 }); }, 350); }); };
  window.__ibkBook = function (b) { if (b.op === 'info') return Promise.resolve({ ok: true, book: true, table: false, quote: true, staff: [], max_party: 0, accounts: false, quote_files: false, coupons: false });
    window.__sent.push(JSON.parse(JSON.stringify(b))); return new Promise(function (r) { setTimeout(function () {
    if (window.__fail) return r({ error: window.__fail });
    if (b.op === 'book') return r({ ok: true, booking_no: 42, status: 'pending' });
    if (b.op === 'quote') return r({ ok: true, quote_no: 7, status: 'new' });
    if (b.op === 'respond') { window.__q.status = b.accept ? 'accepted' : 'rejected'; return r({ ok: true, status: window.__q.status }); }
    if (b.op === 'lookup') return r(b.kind === 'quote' ? { ok: true, request: window.__q } : { ok: true, request: { kind: 'booking', no: b.no, service: 'تنظيف شامل', date: '2030-01-08', start: 570, dur: 120, status: 'confirmed', price: 150, currency: 'د.ل' } });
    r({ error: 'bad_op' }); }, 120); }); };
  window.__q = { kind: 'quote', no: 7, service: 'تنظيف شامل', status: 'quoted', price: 200, currency: 'د.ل', eta: '3 أيام', reply: 'يشمل المواد' };`;

(async () => {
  const h = await launch({ role: 'customer', viewport: { width: 390, height: 844 } });
  await h.open('#/'); await h.page.waitForTimeout(400);
  const gen = (b) => h.page.evaluate((b) => genSite(b), b);
  const sdOf = (html) => h.page.evaluate((x) => readSD(x), html);

  // ---- 1. the brief becomes site-data the server can trust ----
  const html = await gen(SVC); const sd = await sdOf(html);
  check('site-data carries the owner\'s hours, days, notice, window, zone and days off', sd.book && sd.book.from === '09:00' && sd.book.to === '17:00' && JSON.stringify(sd.book.days) === '[0,1,2,3,4]' && sd.book.step === 30 && sd.book.cap === 1 && sd.book.lead === 1 && sd.book.ahead === 30 && sd.book.tz === 'Africa/Tripoli' && JSON.stringify(sd.book.off) === '["2030-01-10"]');
  check('quote requests are on only because the owner ticked them', sd.quote === true);
  check('service line keeps duration and priced options', sd.items[0].m === 120 && sd.items[0].o.length === 2 && sd.items[0].o[1].n === 'سجاد' && sd.items[0].o[1].p === '40' && sd.items[1].m === 30 && sd.items[1].p === '');
  check('page offers booking from the hero, the nav, every service and its own section', /data-bk="book"/.test(html) && /href="#book"/.test(html) && /id="book"/.test(html) && !/id="cart"/.test(html));
  const noq = await sdOf(await gen({ ...SVC, bk_quote: '' }));
  check('quote requests off when not ticked', !noq.quote && !!noq.book);
  const nob = await gen({ ...SVC, bk_from: '', bk_to: '', bk_quote: '' }); const nobS = await sdOf(nob);
  check('no hours typed => no booking at all (only call / WhatsApp), nothing invented', !nobS.book && !nobS.quote && !/data-bk=/.test(nob.replace(/<script[\s\S]*?<\/script>/g, '')) && !/id="book"/.test(nob));
  const qonly = await sdOf(await gen({ ...SVC, bk_from: '', bk_to: '' }));
  check('quote requests can be offered without booking hours', !qonly.book && qonly.quote === true);
  const bad = await sdOf(await gen({ ...SVC, bk_from: '17:00', bk_to: '09:00' }));
  check('reversed hours are refused', !bad.book);
  const samp = await sdOf(await gen({ ...SVC, items: '' }));
  check('placeholder (sample) services can never be booked', samp.sample === true && !samp.book && !samp.quote);

  // ---- 2. the flow on a phone, platform present ----
  const p = await h.context.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(HOOK);
  await p.route('https://shop.test/**', (r) => r.fulfill({ body: html, contentType: 'text/html; charset=utf-8' }));
  await p.goto('https://shop.test/royal'); await p.waitForTimeout(500);
  check('every service has a booking and a quote button; no cart', (await p.locator('#items-list .add.bkb').count()) === 2 && (await p.locator('#items-list .add.bkq').count()) === 2 && (await p.locator('#cart-btn').count()) === 0);
  check('duration is shown from the owner\'s data', /120 دقيقة/.test(await p.locator('#items-list .du').first().innerText()));
  await p.locator('#items-list .add.bkb').first().click(); await p.waitForTimeout(600);
  check('the dialog opens with the clicked service already chosen', (await p.locator('#bk.on').count()) === 1 && (await p.locator('.bk-opt.on').innerText()).includes('تنظيف شامل') && (await p.locator('#bk').getAttribute('aria-hidden')) === 'false');
  check('page scroll is locked while open', (await p.evaluate(() => document.body.style.overflow)) === 'hidden');
  check('options show with their prices; footer button enabled', (await p.locator('[data-opt]').count()) === 2 && !(await p.locator('#bk-f [data-a="next"]').isDisabled()));
  await p.locator('[data-opt="نوافذ"]').click();
  check('total = service + chosen option (120 + 30)', (await p.locator('.bk-tot b').innerText()) === '150 د.ل');
  await p.locator('[data-opt="سجاد"]').click();
  check('total follows the options (120 + 30 + 40)', (await p.locator('.bk-tot b').innerText()) === '190 د.ل');
  await p.locator('[data-opt="سجاد"]').click();
  await p.click('#bk-f [data-a="next"]'); await p.waitForTimeout(450);
  const days = await p.locator('.bk-c[data-date]').count();
  check('only working days inside the window are offered (' + days + ')', days > 5 && days <= 42);
  const wd = await p.evaluate(() => [...document.querySelectorAll('.bk-c[data-date]')].every((b) => { const [y, m, d] = b.dataset.date.split('-').map(Number); return [0, 1, 2, 3, 4].includes(new Date(Date.UTC(y, m - 1, d)).getUTCDay()); }));
  check('Friday and Saturday never appear', wd);
  check('next is disabled until a day is picked', await p.locator('#bk-f [data-a="next"]').isDisabled());
  const day = await p.locator('.bk-c[data-date]').nth(1).getAttribute('data-date');
  await p.locator('.bk-c[data-date]').nth(1).click(); await p.click('#bk-f [data-a="next"]');
  await p.waitForTimeout(120);
  check('a loading skeleton shows while the times are fetched', (await p.locator('.bk-sk').count()) >= 6);
  await p.waitForTimeout(500);
  check('times of that day were requested for that service', JSON.stringify(await p.evaluate(() => window.__slotReq)) === JSON.stringify([day, 'تنظيف شامل']));
  check('a taken time is shown but cannot be chosen', (await p.locator('.bk-t.x').count()) === 1 && await p.locator('.bk-t.x').isDisabled());
  await p.locator('.bk-t[data-t="570"]').click(); await p.click('#bk-f [data-a="next"]'); await p.waitForTimeout(400);
  await p.fill('#bk-name', 'أحمد'); await p.fill('#bk-phone', '123');
  await p.click('#bk-f [data-a="next"]'); await p.waitForTimeout(150);
  check('a short phone number stops here with a message', (await p.locator('.bk-e').count()) === 1 && (await p.locator('#bk-name').inputValue()) === 'أحمد' || (await p.locator('.bk-e').count()) === 1);
  await p.fill('#bk-name', 'أحمد'); await p.fill('#bk-phone', '0912345678'); await p.fill('#bk-addr', 'طرابلس'); await p.fill('#bk-note', 'الطابق الثاني');
  await p.click('#bk-f [data-a="next"]'); await p.waitForTimeout(400);
  const sum = await p.locator('.bk-sum').innerText();
  check('the review shows service, option, day, time, contact and total', /تنظيف شامل/.test(sum) && /نوافذ/.test(sum) && /09:30 – 11:30/.test(sum) && /أحمد/.test(sum) && /0912345678/.test(sum) && /150 د.ل/.test(sum));
  await p.click('#bk-f [data-a="send"]'); await p.waitForTimeout(600);
  const sent = await p.evaluate(() => window.__sent);
  check('exactly the picked data is sent: service, options, day, start, contact', sent.length === 1 && sent[0].op === 'book' && sent[0].service === 'تنظيف شامل' && JSON.stringify(sent[0].options) === '["نوافذ"]' && sent[0].date === day && sent[0].start === 570 && sent[0].name === 'أحمد' && sent[0].phone === '0912345678' && sent[0].address === 'طرابلس' && sent[0].note === 'الطابق الثاني');
  check('the price is NOT sent (the server takes it from the page)', !('price' in sent[0]) && !('dur' in sent[0]));
  check('success shows the booking number', (await p.locator('.bk-no b').innerText()) === '#42' && (await p.locator('.bk-ck').count()) === 1);
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  check('Escape closes it and the page scrolls again', (await p.locator('#bk.on').count()) === 0 && (await p.evaluate(() => document.body.style.overflow)) === '');

  // slot taken meanwhile => back to the times with a message, nothing booked
  await p.evaluate(() => { window.__sent = []; window.__fail = 'slot_taken'; });
  await p.locator('#items-list .add.bkb').nth(1).click(); await p.waitForTimeout(500);
  await p.click('#bk-f [data-a="next"]'); await p.waitForTimeout(300); await p.locator('.bk-c[data-date]').first().click(); await p.click('#bk-f [data-a="next"]'); await p.waitForTimeout(700);
  await p.locator('.bk-t[data-t="600"]').click(); await p.click('#bk-f [data-a="next"]'); await p.waitForTimeout(300);
  await p.fill('#bk-name', 'سالم'); await p.fill('#bk-phone', '+218 91 234 5678'); await p.click('#bk-f [data-a="next"]'); await p.waitForTimeout(300);
  await p.click('#bk-f [data-a="send"]'); await p.waitForTimeout(900);
  check('a taken slot sends the visitor back to pick another time', (await p.locator('.bk-t').count()) >= 2 && /لم يعد متاحاً/.test(await p.locator('.bk-e').innerText()));
  await p.keyboard.press('Escape'); await p.waitForTimeout(450);
  await p.evaluate(() => { window.__fail = null; window.__sent = []; });

  // quote
  await p.locator('#items-list .add.bkq').first().click(); await p.waitForTimeout(500);
  check('quote form opens on the chosen service', (await p.locator('#bk-svc').inputValue()) === 'تنظيف شامل');
  await p.fill('#bk-details', 'ab'); await p.fill('#bk-name', 'منى'); await p.fill('#bk-phone', '0921234567');
  await p.click('#bk-f [data-a="sendq"]'); await p.waitForTimeout(150);
  check('too-short details are refused', /5 أحرف/.test(await p.locator('.bk-e').innerText()) && (await p.evaluate(() => window.__sent.length)) === 0);
  await p.fill('#bk-details', 'تنظيف فيلا من طابقين بعد الترميم');
  await p.click('#bk-f [data-a="sendq"]'); await p.waitForTimeout(500);
  const sq = await p.evaluate(() => window.__sent);
  check('quote sent with the service and details; number shown', sq.length === 1 && sq[0].op === 'quote' && sq[0].service === 'تنظيف شامل' && /فيلا/.test(sq[0].details) && (await p.locator('.bk-no b').innerText()) === '#7');
  await p.keyboard.press('Escape'); await p.waitForTimeout(450);

  // track + accept a quote
  await p.locator('[data-bk="track"]').first().click(); await p.waitForTimeout(500);
  await p.selectOption('#bk-kind', 'quote'); await p.fill('#bk-no', '7'); await p.fill('#bk-phone', '0921234567');
  await p.click('#bk-f [data-a="find"]'); await p.waitForTimeout(500);
  const res = await p.locator('.bk-res').innerText();
  check('tracking shows the answered quote: price, time, message', /200 د.ل/.test(res) && /3 أيام/.test(res) && /يشمل المواد/.test(res) && (await p.locator('[data-a="accept"]').count()) === 1);
  await p.click('[data-a="accept"]'); await p.waitForTimeout(700);
  check('accepting sends the customer\'s answer and shows the new status', (await p.evaluate(() => window.__sent.filter((x) => x.op === 'respond' && x.accept === true).length)) === 1 && /قبلتَ العرض/.test(await p.locator('.bk-st').innerText()) && (await p.locator('[data-a="accept"]').count()) === 0);
  await p.selectOption('#bk-kind', 'booking'); await p.fill('#bk-no', '42'); await p.click('#bk-f [data-a="find"]'); await p.waitForTimeout(500);
  check('a booking is tracked with its day, time and status', /مؤكد/.test(await p.locator('.bk-st').innerText()) && /09:30 – 11:30/.test(await p.locator('.bk-res').innerText()));
  check('no page errors in the whole flow', errs.length === 0);

  // ---- 3. the dashboard preview (no platform): honest fallback, nothing saved ----
  const pv = await h.context.newPage(); await pv.setContent(html); await pv.waitForTimeout(400);
  await pv.locator('#items-list .add.bkb').first().click(); await pv.waitForTimeout(500);
  await pv.click('#bk-f [data-a="next"]'); await pv.waitForTimeout(300); await pv.locator('.bk-c[data-date]').first().click(); await pv.click('#bk-f [data-a="next"]'); await pv.waitForTimeout(500);
  await pv.locator('.bk-t:not(.x)').first().click(); await pv.click('#bk-f [data-a="next"]'); await pv.waitForTimeout(300);
  await pv.fill('#bk-name', 'علي'); await pv.fill('#bk-phone', '0912345678'); await pv.click('#bk-f [data-a="next"]'); await pv.waitForTimeout(300);
  check('without the platform the review says it is a preview and offers WhatsApp, not a fake "confirm"', /معاينة/.test(await pv.locator('.bk-n').innerText()) && (await pv.locator('#bk-f [data-a="wa"]').count()) === 1 && (await pv.locator('#bk-f [data-a="send"]').count()) === 0);

  // ---- 4. English + desktop: centred dialog, labels follow the language ----
  const en = await gen({ ...SVC, lang: 'en', name: 'Royal Cleaning', desc: 'Home cleaning' });
  const d = await h.context.newPage(); await d.setViewportSize({ width: 1280, height: 800 }); await d.addInitScript(HOOK); await d.setContent(en); await d.waitForTimeout(400);
  await d.locator('.hero [data-bk="book"]').first().click(); await d.waitForTimeout(600);
  const bx = await d.locator('#bk').boundingBox();
  check('English: labels and a dialog centred on desktop', (await d.locator('#bk-t').innerText()) === 'Book an appointment' && Math.abs(bx.y + bx.height / 2 - 400) < 60 && Math.abs(bx.x + bx.width / 2 - 640) < 5);
  await d.keyboard.press('Escape');

  // ---- 5. reduced motion: still fully usable, no animation left running ----
  const rm = await h.context.newPage(); await rm.emulateMedia({ reducedMotion: 'reduce' }); await rm.addInitScript(HOOK); await rm.setContent(html); await rm.waitForTimeout(300);
  await rm.locator('#items-list .add.bkb').first().click(); await rm.waitForTimeout(100);
  check('reduced motion: dialog is usable at once and nothing animates', (await rm.locator('#bk.on').count()) === 1 && (await rm.evaluate(() => getComputedStyle(document.getElementById('bk')).transitionDuration)) === '0s');

  // ---- 6. a service site with no booking rules is a plain catalogue ----
  const plain = await gen({ ...SVC, bk_from: '', bk_quote: '' });
  const pl = await h.context.newPage(); await pl.setContent(plain); await pl.waitForTimeout(300);
  check('no rules and no quote => no booking UI, services link to WhatsApp', (await pl.locator('[data-bk]').count()) === 0 && (await pl.locator('#items-list .go a').first().getAttribute('href')).startsWith('https://wa.me/'));
  await pl.close();

  // ---- 7. dashboard: bookings tab (instead of orders), stats, status change, quote answer ----
  const SITE = '11111111-1111-4111-8111-111111111111';
  const today = new Date().toISOString().slice(0, 10);
  const owner = await launch({
    role: 'customer', viewport: { width: 1280, height: 900 },
    tables: {
      websites: [{ id: SITE, name: 'نظافة الملكي', slug: 'royal', site_type: 'services', status: 'published', url: 'https://royal.test/', owner_id: '00000000-0000-4000-8000-000000000001', created_at: today, config: { brief: SVC, html } }],
      site_bookings: [
        { id: 'b1', website_id: SITE, booking_no: 1, service: 'تنظيف شامل', options: ['نوافذ'], slot_date: today, start_min: 570, dur_min: 120, customer_name: 'أحمد', customer_phone: '0912345678', address: 'طرابلس', note: null, price: 150, currency: 'د.ل', status: 'pending', created_at: today },
        { id: 'b2', website_id: SITE, booking_no: 2, service: 'تنظيف شامل', options: [], slot_date: today, start_min: 720, dur_min: 120, customer_name: 'منى', customer_phone: '0921234567', address: null, note: null, price: 120, currency: 'د.ل', status: 'completed', created_at: today },
      ],
      site_quotes: [
        { id: 'q1', website_id: SITE, quote_no: 1, service: 'تنظيف شامل', details: 'فيلا من طابقين', customer_name: 'سالم', customer_phone: '0931234567', address: null, status: 'new', price: null, currency: null, eta: null, reply: null, created_at: today },
        { id: 'q2', website_id: SITE, quote_no: 2, service: null, details: 'واجهات زجاجية', customer_name: 'هدى', customer_phone: '0941234567', address: null, status: 'accepted', price: 500, currency: 'د.ل', eta: 'أسبوع', reply: 'تمام', created_at: today },
      ],
    },
  });
  const oe = []; owner.page.on('pageerror', (e) => oe.push(e.message));
  await owner.open('#/app/site/' + SITE + '/bookings'); await owner.page.waitForTimeout(1200);
  const tabs = await owner.page.locator('.tabs a').allInnerTexts();
  check('a service site shows a Bookings tab and not the shop Orders tab', tabs.includes('الحجوزات') && !tabs.includes('الطلبات والمخزون'));
  check('stats: total, pending, confirmed, completed, revenue of completed only', /2\b/.test(await owner.page.locator('.stats .stat').nth(0).innerText()) && /120 د.ل/.test(await owner.page.locator('.stats').innerText()));
  check('every booking is listed with its day, time, options and customer', (await owner.page.locator('select[data-bst]').count()) === 2 && /09:30–11:30/.test(await owner.page.locator('table').first().innerText()) && /نوافذ/.test(await owner.page.locator('table').first().innerText()));
  await owner.page.selectOption('select[data-bst="b1"]', 'confirmed'); await owner.page.waitForTimeout(400);
  const upd = owner.calls.find((c) => c.method === 'PATCH' && /site_bookings/.test(c.url));
  check('changing the status saves it on that booking', !!upd && /id=eq\.b1/.test(upd.url) && upd.body && upd.body.status === 'confirmed');
  check('a new quote request has an answer form; an accepted one can be converted', (await owner.page.locator('form[data-form="quote"]').count()) === 1 && (await owner.page.locator('[data-act="qconvert"]').count()) === 1);
  await owner.page.fill('form[data-form="quote"] [name="price"]', '350'); await owner.page.fill('form[data-form="quote"] [name="eta"]', 'يومان'); await owner.page.fill('form[data-form="quote"] [name="reply"]', 'يشمل المواد');
  await owner.page.click('form[data-form="quote"] button'); await owner.page.waitForTimeout(500);
  const qa = owner.calls.find((c) => c.method === 'PATCH' && /site_quotes/.test(c.url));
  check('answering sends price, time and message as a quote', !!qa && /id=eq\.q1/.test(qa.url) && qa.body.price === 350 && qa.body.eta === 'يومان' && qa.body.reply === 'يشمل المواد' && qa.body.status === 'quoted' && qa.body.currency === 'د.ل');
  await owner.page.click('[data-act="qconvert"]'); await owner.page.waitForTimeout(400);
  const qc = owner.calls.find((c) => /rpc\/quote_to_order/.test(c.url));
  check('convert goes through the checked function (quote_to_order), never a direct status write', !!qc && qc.body.p_quote === 'q2' && !owner.calls.some((c) => c.method === 'PATCH' && /site_quotes/.test(c.url) && c.body && c.body.status === 'converted'));
  // service lines are editable with duration and options
  await owner.open('#/app/site/' + SITE + '/items'); await owner.page.waitForTimeout(900);
  check('the items tab edits duration and options for service sites', (await owner.page.locator('.irow [data-k="m"]').count()) === 2 && (await owner.page.locator('.irow [data-k="o"]').first().inputValue()) === 'نوافذ:30؛ سجاد:40');
  // the details form has the booking settings and shows them only for the services type
  await owner.open('#/app/site/' + SITE + '/details'); await owner.page.waitForTimeout(900);
  check('details form: booking settings visible for services, with the saved values', (await owner.page.locator('.bkcfg').first().isVisible()) && (await owner.page.locator('[name="bk_from"]').inputValue()) === '09:00' && (await owner.page.locator('[name="bk_d5"]').isChecked()) === false && (await owner.page.locator('[name="bk_d0"]').isChecked()) === true);
  await owner.page.locator('label.tc:has(input[value="company"])').click();
  check('...and hidden when another type is chosen', !(await owner.page.locator('.bkcfg').first().isVisible()));
  check('dashboard: no page errors', oe.length === 0);
  await owner.browser.close();
  await h.browser.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 2 : 0);
})();
