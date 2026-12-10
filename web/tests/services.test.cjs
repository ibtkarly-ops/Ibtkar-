// QR tab, domain & email requests (pay first: customer + staff), and the Khatmat card switch.
const { start, context, reporter } = require('./support/run.cjs');
const US = (rows) => ({ platform_settings: rows });
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(900, 7)]);
(async () => {
  const env = await start(); const R = reporter('services');
  const posts = (c, re) => c.mock.calls.filter((x) => x.method === 'POST' && re.test(x.url));

  // ---- customer: request page ----
  const cu = await context(env, { touch: true }); const p = await cu.newPage();
  await p.goto(env.base + '/#/app/services', { waitUntil: 'load' }); await p.waitForSelector('form[data-sv=domain]', { timeout: 8000 });
  const txt = await p.evaluate(() => document.getElementById('v').innerText);
  R.ok('page shows the domain price (40) and the email price (10)', /40/.test(txt) && /10/.test(txt) && /د\.ل/.test(txt), txt.replace(/\s+/g, ' ').slice(0, 140));
  R.ok('the request buttons carry the price to be paid', await p.evaluate(() => /40/.test(document.querySelector('form[data-sv=domain] button').innerText) && /10/.test(document.querySelector('form[data-sv=email] button').innerText)));
  R.ok('lists my requests with the staff note', /flowers\.ly/.test(txt) && /نجهّز البريد/.test(txt) && /rose\.ly/.test(txt));
  R.ok('a back button is shown (inner page)', await p.evaluate(() => { const b = document.querySelector('#tb .back'); return !!b && !b.hidden; }));
  const before = posts(cu, /service_requests/).length;
  await p.fill('form[data-sv=domain] input[name=wanted]', 'not a domain');
  await p.click('form[data-sv=domain] button'); await p.waitForTimeout(500);
  R.ok('an invalid domain is refused on the page (nothing sent)', posts(cu, /service_requests/).length === before);
  await p.fill('form[data-sv=domain] input[name=wanted]', 'https://www.MyShop.ly/');
  await p.selectOption('form[data-sv=domain] select[name=site]', 's1');
  await p.click('form[data-sv=domain] button'); await p.waitForTimeout(900);
  const dc = posts(cu, /service_requests/).pop();
  R.ok('domain request is sent normalised (kind, domain, site)', !!dc && dc.body.kind === 'domain' && dc.body.wanted === 'myshop.ly' && dc.body.website_id === 's1', JSON.stringify(dc && dc.body));
  R.ok('the client never sends a price, a status or a receipt', !!dc && ['price', 'status', 'user_id', 'receipt_path', 'paid_at'].every((k) => !(k in dc.body)));
  await p.fill('form[data-sv=email] input[name=wanted]', 'Info@MyShop.ly');
  await p.click('form[data-sv=email] button'); await p.waitForTimeout(900);
  const ec = posts(cu, /service_requests/).pop();
  R.ok('email request is sent (kind email, lower-cased)', !!ec && ec.body.kind === 'email' && ec.body.wanted === 'info@myshop.ly', JSON.stringify(ec && ec.body));
  R.ok('customer navigation has the entry', await p.evaluate(() => !!document.querySelector('#drawer a[href="#/app/services"]')));

  // ---- customer: paying ----
  const unpaid = await p.evaluate(() => { const c = document.querySelector('.sv-q[data-st="awaiting_payment"]'); return c && { text: c.innerText, copy: c.querySelectorAll('[data-copy]').length, file: !!c.querySelector('input[type=file][data-sv-rcpt]'), id: c.dataset.svr }; });
  R.ok('an unpaid request shows the exact amount due', !!unpaid && /المبلغ المطلوب/.test(unpaid.text) && /40/.test(unpaid.text), unpaid && unpaid.text.replace(/\s+/g, ' ').slice(0, 120));
  R.ok('…with the bank details (copy buttons) and a receipt upload', !!unpaid && unpaid.copy >= 2 && unpaid.file && /014011726637013/.test(unpaid.text));
  R.ok('a request under review shows no payment form, just the wait note', await p.evaluate(() => { const c = document.querySelector('.sv-q[data-st="receipt_sent"]'); return !!c && !c.querySelector('input[type=file]') && /نراجعه/.test(c.innerText); }));
  R.ok('a paid request in progress shows no payment form and no cancel', await p.evaluate(() => { const c = document.querySelector('.sv-q[data-st="in_progress"]'); return !!c && !c.querySelector('input[type=file]') && !c.querySelector('[data-sv-cancel]'); }));
  const wrong = await p.evaluate(() => { const i = document.querySelector('input[data-sv-rcpt]'); const dt = new DataTransfer(); dt.items.add(new File(['x'.repeat(900)], 'a.exe', { type: 'application/x-msdownload' })); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true })); return true; });
  await p.waitForTimeout(500);
  R.ok('a non-image / non-pdf file is refused (nothing uploaded)', wrong && cu.mock.calls.filter((x) => /storage\/v1\/object\/payment-receipts/.test(x.url)).length === 0 && posts(cu, /rpc\/service_request_receipt/).length === 0);
  await p.fill('.sv-q[data-st="awaiting_payment"] .pay-ref', 'TX-123');
  await p.setInputFiles('input[data-sv-rcpt]', { name: 'receipt.png', mimeType: 'image/png', buffer: PNG });
  await p.waitForTimeout(1200);
  const up = cu.mock.calls.filter((x) => /storage\/v1\/object\/payment-receipts/.test(x.url)).pop();
  const rc = posts(cu, /rpc\/service_request_receipt/).pop();
  R.ok('the receipt goes to the private bucket under my own folder', !!up && /payment-receipts\/00000000|payment-receipts\/[0-9a-f-]{36}\/svc-/.test(up.url), up && up.url);
  R.ok('then the request is told about it (id, path, reference)', !!rc && rc.body.p_id === unpaid.id && /^[0-9a-f-]{36}\/svc-/.test(rc.body.p_path) && rc.body.p_ref === 'TX-123', JSON.stringify(rc && rc.body));
  const cn = await p.evaluate(() => { window.__c = 0; window.confirm = () => { window.__c++; return true; }; return true; });
  await p.click('.sv-q[data-st="receipt_sent"] [data-sv-cancel]'); await p.waitForTimeout(700);
  const cc = posts(cu, /rpc\/service_request_cancel/).pop();
  R.ok('cancelling asks first, then calls the cancel function', cn && !!cc && (await p.evaluate(() => window.__c)) === 1, JSON.stringify(cc && cc.body));

  // ---- QR tab ----
  await p.goto(env.base + '/#/app/site/s1/qr', { waitUntil: 'load' }); await p.waitForSelector('.qrx-box svg', { timeout: 8000 });
  const q = await p.evaluate(() => ({ rects: document.querySelectorAll('.qrx-box svg path, .qrx-box svg rect').length, url: document.querySelector('.qrx-u').textContent, tab: document.querySelector('.tabs a.on')?.textContent.trim() }));
  R.ok('published site shows a QR code of its address', q.rects > 0 && /flowers\.ibtkar\.ly/.test(q.url), JSON.stringify(q));
  const card = await p.evaluate(async () => { const c = await qrCard('https://flowers.ibtkar.ly', 'متجر الورد', 'store'); return { w: c.width, h: c.height, png: c.toDataURL('image/png').slice(0, 22) }; });
  R.ok('card is drawn at print size as a PNG', card.w === 1080 && card.h === 1500 && /image\/png/.test(card.png), JSON.stringify(card));
  const dl = p.waitForEvent('download', { timeout: 8000 });
  await p.click('[data-sv-qr=png]');
  const d = await dl.catch(() => null);
  R.ok('"download" saves a png file', !!d && /-qr\.png$/.test(d.suggestedFilename()), d && d.suggestedFilename());
  await p.goto(env.base + '/#/app/site/s2/qr', { waitUntil: 'load' }); await p.waitForTimeout(1200);
  await p.goto(env.base + '/#/app/site/s2/qr', { waitUntil: 'load' }); await p.waitForTimeout(1200);
  R.ok('unpublished site asks to publish first (no QR)', await p.evaluate(() => !document.querySelector('.qrx-box') && /انشر/.test(document.getElementById('v').innerText)));

  // ---- staff queue ----
  const ad = await context(env, { role: 'super_admin' }); const a = await ad.newPage();
  await a.goto(env.base + '/#/admin/services', { waitUntil: 'load' }); await a.waitForSelector('.sv-q', { timeout: 8000 });
  const at = await a.evaluate(() => document.getElementById('v').innerText);
  R.ok('staff see all three requests', /flowers\.ly/.test(at) && /info@flowers\.ly/.test(at) && /rose\.ly/.test(at));
  R.ok('the one with a receipt to review comes first', await a.evaluate(() => document.querySelector('.sv-q').dataset.st === 'receipt_sent'));
  R.ok('the header counts what needs staff (1 receipt, 1 in progress)', /1 واصل/.test(at) && /1 قيد التنفيذ/.test(at), at.replace(/\s+/g, ' ').slice(0, 160));
  R.ok('the receipt can be opened', await a.evaluate(() => !!document.querySelector('.sv-q[data-st="receipt_sent"] [data-rcview]')));
  const btns = await a.evaluate(() => Object.fromEntries([...document.querySelectorAll('.sv-q')].map((c) => [c.dataset.st, [...c.querySelectorAll('[data-sv-act]')].map((b) => b.dataset.svAct)])));
  R.ok('review: confirm / receipt unclear / decline', JSON.stringify(btns.receipt_sent) === JSON.stringify(['confirm', 'bad_receipt', 'reject']), JSON.stringify(btns));
  R.ok('in progress: done / decline; unpaid: decline only (nothing to confirm yet)', JSON.stringify(btns.in_progress) === JSON.stringify(['done', 'reject']) && JSON.stringify(btns.awaiting_payment) === JSON.stringify(['reject']));
  R.ok('the confirm button states the amount received', await a.evaluate(() => /40/.test(document.querySelector('[data-sv-act=confirm]').innerText)));
  await a.click('.sv-q[data-st="receipt_sent"] [data-sv-act=bad_receipt]'); await a.waitForTimeout(400);
  R.ok('"receipt unclear" needs a reason (nothing sent without it)', posts(ad, /rpc\/service_request_review/).length === 0);
  await a.fill('.sv-q[data-st="receipt_sent"] [data-sv-note]', 'الواصل غير واضح');
  await a.click('.sv-q[data-st="receipt_sent"] [data-sv-act=bad_receipt]'); await a.waitForTimeout(700);
  const br = posts(ad, /rpc\/service_request_review/).pop();
  R.ok('…then it is sent with the reason', !!br && br.body.p_action === 'bad_receipt' && br.body.p_note === 'الواصل غير واضح' && br.body.p_id === 'r3', JSON.stringify(br && br.body));
  await a.click('.sv-q[data-st="receipt_sent"] [data-sv-act=confirm]'); await a.waitForTimeout(700);
  const cf = posts(ad, /rpc\/service_request_review/).pop();
  R.ok('confirming sends only the action (the database sets the status)', !!cf && cf.body.p_action === 'confirm' && !('status' in cf.body), JSON.stringify(cf && cf.body));
  R.ok('staff never patch the table directly any more', ad.mock.calls.filter((x) => x.method === 'PATCH' && /service_requests/.test(x.url)).length === 0);
  await a.evaluate(() => { window.confirm = () => true; });
  await a.click('.sv-q[data-st="in_progress"] [data-sv-act=done]'); await a.waitForTimeout(700);
  R.ok('marking done calls the review function', posts(ad, /rpc\/service_request_review/).pop().body.p_action === 'done');
  await a.fill('input[name=domain]', '55'); await a.click('form[data-sv-price] button'); await a.waitForTimeout(700);
  const pu = ad.mock.calls.filter((c) => /platform_settings/.test(c.url) && ['POST', 'PATCH'].includes(c.method) && JSON.stringify(c.body).includes('price_domain')).pop();
  R.ok('super admin can change the price', !!pu && JSON.stringify(pu.body).includes('"55"'), JSON.stringify(pu && pu.body));
  await a.fill('input[name=email]', '0'); const n0 = ad.mock.calls.length; await a.click('form[data-sv-price] button'); await a.waitForTimeout(500);
  R.ok('a zero price is refused', !ad.mock.calls.slice(n0).some((c) => /platform_settings/.test(c.url) && ['POST', 'PATCH'].includes(c.method)));
  // the audit log insert is refused by the database: the staff member must be told (it used to be swallowed), and the change itself still stands
  await ad.route(/\/rest\/v1\/audit_logs/, (r) => r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ message: 'denied' }) }));
  await a.fill('input[name=domain]', '61'); await a.fill('input[name=email]', '12'); const n1 = ad.mock.calls.length;
  await a.click('form[data-sv-price] button'); await a.waitForTimeout(900);
  const saved61 = ad.mock.calls.slice(n1).some((c) => /platform_settings/.test(c.url) && ['POST', 'PATCH'].includes(c.method) && JSON.stringify(c.body).includes('"61"'));
  const warn = await a.evaluate(() => [...document.querySelectorAll('#toast .tst.e')].map((e) => e.innerText.trim()));
  R.ok('a refused audit-log write is shown to the staff member, not swallowed', saved61 && warn.some((m) => /سجل المراجعة/.test(m)), JSON.stringify(warn));
  const ae = ad.errors.findIndex((e) => /^audit failed: settings\.service_prices/.test(e));
  R.ok('...and it is logged as an error with the reason (this one is expected, so it is taken out of the list)', ae >= 0 && /denied/.test(ad.errors[ae]), ad.errors.join(' | ').slice(0, 160));
  if (ae >= 0) ad.errors.splice(ae, 1);
  await ad.unroute(/\/rest\/v1\/audit_logs/);
  R.ok('staff navigation has the entry', await a.evaluate(() => !!document.querySelector('#drawer a[href="#/admin/services"]')));
  R.ok('a customer is not shown the staff buttons', await p.goto(env.base + '/#/app/services', { waitUntil: 'load' }).then(() => p.waitForTimeout(900)).then(() => p.evaluate(() => !document.querySelector('[data-sv-act]'))));

  // ---- the bell: notification types for payments are known and link somewhere ----
  const nt = await a.evaluate(() => ['service_receipt_new', 'service_paid', 'service_receipt_bad', 'service_done', 'service_rejected'].map((k) => [k, t(k) !== k]));
  R.ok('payment notifications have readable titles (ar)', nt.every((x) => x[1]), JSON.stringify(nt));

  // ---- Khatmat card ----
  const hasCard = (page) => page.evaluate(() => { const c = document.querySelector('a.hub-c[href="https://khatm.ibtkar.ly"]'); return c ? { rel: c.rel, target: c.target } : null; });
  await p.goto(env.base + '/#/app', { waitUntil: 'load' }); await p.waitForTimeout(1500);
  R.ok('hidden from customers while the switch is off', (await hasCard(p)) === null);
  await a.goto(env.base + '/#/app', { waitUntil: 'load' }); await a.waitForTimeout(1500);
  const ac = await hasCard(a);
  R.ok('staff always see it, and it opens in a new tab safely', !!ac && ac.target === '_blank' && /noopener/.test(ac.rel), JSON.stringify(ac));
  const on = await context(env, { tables: US([{ key: 'public.svc_khatm', value: 'open' }, { key: 'public.svc_bot', value: 'soon' }, { key: 'public.maintenance', value: 'off' }]) }); const o = await on.newPage();
  await o.goto(env.base + '/#/app', { waitUntil: 'load' }); await o.waitForTimeout(1500);
  R.ok('customers see it once the switch is on', (await hasCard(o)) !== null);
  const pub = await context(env, { signedIn: false, tables: US([{ key: 'public.svc_khatm', value: 'open' }, { key: 'public.maintenance', value: 'off' }]) }); const v = await pub.newPage();
  await v.goto(env.base + '/', { waitUntil: 'load' }); await v.waitForTimeout(2200);
  R.ok('visitors see it on the landing page once the switch is on', (await hasCard(v)) !== null);

  // ---- "Link my site" is coming soon (admin switch svc_link) ----
  const linkState = (page) => page.evaluate(() => ({
    card: (() => { const c = [...document.querySelectorAll('.hub-c')].find((x) => /ربط موقعك/.test(x.textContent)); return c ? { soon: c.classList.contains('soon'), tag: c.tagName, href: c.getAttribute('href') } : null; })(),
    side: !!document.querySelector('#drawer a[href="#/app/link"]'), qk: !!document.querySelector('.qk a[href="#/app/link"]'),
  }));
  await p.goto(env.base + '/#/app', { waitUntil: 'load' }); await p.waitForTimeout(1500);
  const ls = await linkState(p);
  R.ok('customer: the landing/hub card says coming soon and is not a link', !!ls.card && ls.card.soon && ls.card.tag === 'DIV' && !ls.card.href, JSON.stringify(ls.card));
  R.ok('customer: no sidebar item and no quick action for it', !ls.side && !ls.qk, JSON.stringify(ls));
  await p.goto(env.base + '/#/app/link', { waitUntil: 'load' }); await p.waitForTimeout(1200);
  R.ok('customer: opening the page directly shows the coming-soon card, not the tool', await p.evaluate(() => !document.querySelector('iframe.emb') && /قريباً|قريبا/.test(document.getElementById('v').textContent)));
  await a.goto(env.base + '/#/app', { waitUntil: 'load' }); await a.waitForTimeout(1500);
  const las = await linkState(a);
  R.ok('staff: still see it everywhere (to test before opening)', las.side && las.card && !las.card.soon, JSON.stringify(las));
  const lon = await context(env, { tables: US([{ key: 'public.svc_link', value: 'open' }, { key: 'public.maintenance', value: 'off' }]) }); const lo = await lon.newPage();
  await lo.goto(env.base + '/#/app', { waitUntil: 'load' }); await lo.waitForTimeout(1500);
  const los = await linkState(lo);
  R.ok('switch on: customers get the card, sidebar item and quick action', los.card && !los.card.soon && los.side && los.qk, JSON.stringify(los));
  const lpub = await context(env, { signedIn: false }); const lv = await lpub.newPage();
  await lv.goto(env.base + '/', { waitUntil: 'load' }); await lv.waitForTimeout(2200);
  R.ok('visitor: card says coming soon too', (await linkState(lv)).card?.soon === true);
  await a.goto(env.base + '/#/admin/settings', { waitUntil: 'load' }); await a.waitForTimeout(1500);
  R.ok('admin settings has the switch', await a.evaluate(() => !!document.querySelector('select[data-svc="svc_link"]')));
  for (const [n, c] of [['link switch-on', lon], ['link visitor', lpub]]) R.ok(`${n}: no console errors`, c.errors.length === 0, c.errors.slice(0, 2).join(' | '));
  for (const [n, c] of [['customer', cu], ['staff', ad], ['switch-on', on], ['visitor', pub]]) R.ok(`${n}: no console errors`, c.errors.length === 0, c.errors.slice(0, 2).join(' | '));
  await env.stop(); R.done();
})();
