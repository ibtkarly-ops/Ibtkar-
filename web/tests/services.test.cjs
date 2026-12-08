// QR tab, domain & email requests (customer + staff), and the Khatmat card switch.
const { start, context, reporter } = require('./support/run.cjs');
const US = (rows) => ({ platform_settings: rows });
(async () => {
  const env = await start(); const R = reporter('services');

  // ---- customer: request page ----
  const cu = await context(env, { touch: true }); const p = await cu.newPage();
  await p.goto(env.base + '/#/app/services', { waitUntil: 'load' }); await p.waitForSelector('form[data-sv=domain]', { timeout: 8000 });
  const txt = await p.evaluate(() => document.getElementById('v').innerText);
  R.ok('page shows the domain price (40) and the email price (10)', /40/.test(txt) && /10/.test(txt) && /د\.ل/.test(txt), txt.replace(/\s+/g, ' ').slice(0, 140));
  R.ok('lists my existing requests with the staff note', /flowers\.ly/.test(txt) && /نجهّز البريد/.test(txt));
  R.ok('a back button is shown (inner page)', await p.evaluate(() => { const b = document.querySelector('#tb .back'); return !!b && !b.hidden; }));
  const before = cu.mock.calls.filter((c) => c.method === 'POST' && /service_requests/.test(c.url)).length;
  await p.fill('form[data-sv=domain] input[name=wanted]', 'not a domain');
  await p.click('form[data-sv=domain] button'); await p.waitForTimeout(500);
  R.ok('an invalid domain is refused on the page (nothing sent)', cu.mock.calls.filter((c) => c.method === 'POST' && /service_requests/.test(c.url)).length === before);
  await p.fill('form[data-sv=domain] input[name=wanted]', 'https://www.MyShop.ly/');
  await p.selectOption('form[data-sv=domain] select[name=site]', 's1');
  await p.click('form[data-sv=domain] button'); await p.waitForTimeout(900);
  const dc = cu.mock.calls.filter((c) => c.method === 'POST' && /service_requests/.test(c.url)).pop();
  R.ok('domain request is sent normalised (kind, domain, site)', !!dc && dc.body.kind === 'domain' && dc.body.wanted === 'myshop.ly' && dc.body.website_id === 's1', JSON.stringify(dc && dc.body));
  R.ok('the client never sends a price or a status', !!dc && !('price' in dc.body) && !('status' in dc.body) && !('user_id' in dc.body));
  await p.fill('form[data-sv=email] input[name=wanted]', 'Info@MyShop.ly');
  await p.click('form[data-sv=email] button'); await p.waitForTimeout(900);
  const ec = cu.mock.calls.filter((c) => c.method === 'POST' && /service_requests/.test(c.url)).pop();
  R.ok('email request is sent (kind email, lower-cased)', !!ec && ec.body.kind === 'email' && ec.body.wanted === 'info@myshop.ly', JSON.stringify(ec && ec.body));
  R.ok('customer navigation has the entry', await p.evaluate(() => !!document.querySelector('#drawer a[href="#/app/services"]')));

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
  R.ok('unpublished site asks to publish first (no QR)', await p.evaluate(() => !document.querySelector('.qrx-box') && /انشر/.test(document.getElementById('v').innerText)));

  // ---- staff queue ----
  const ad = await context(env, { role: 'super_admin' }); const a = await ad.newPage();
  await a.goto(env.base + '/#/admin/services', { waitUntil: 'load' }); await a.waitForSelector('select[data-sv-st]', { timeout: 8000 });
  const at = await a.evaluate(() => document.getElementById('v').innerText);
  R.ok('staff see the queue with both requests', /flowers\.ly/.test(at) && /info@flowers\.ly/.test(at));
  await a.selectOption('select[data-sv-st]', 'done'); await a.waitForTimeout(700);
  const up = ad.mock.calls.filter((c) => c.method === 'PATCH' && /service_requests/.test(c.url)).pop();
  R.ok('changing the status saves it', !!up && up.body.status === 'done', JSON.stringify(up && up.body));
  await a.fill('input[name=domain]', '55'); await a.click('form[data-sv-price] button'); await a.waitForTimeout(700);
  const pu = ad.mock.calls.filter((c) => /platform_settings/.test(c.url) && ['POST', 'PATCH'].includes(c.method) && JSON.stringify(c.body).includes('price_domain')).pop();
  R.ok('super admin can change the price', !!pu && JSON.stringify(pu.body).includes('"55"'), JSON.stringify(pu && pu.body));
  R.ok('staff navigation has the entry', await a.evaluate(() => !!document.querySelector('#drawer a[href="#/admin/services"]')));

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

  for (const [n, c] of [['customer', cu], ['staff', ad], ['switch-on', on], ['visitor', pub]]) R.ok(`${n}: no console errors`, c.errors.length === 0, c.errors.slice(0, 2).join(' | '));
  await env.stop(); R.done();
})();
