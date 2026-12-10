// Admin inbox: everything waiting for staff in one place (read-only, links to the pages that confirm).
const { start, context, reporter } = require('./support/run.cjs');
const { UID } = require('./support/mockdb.cjs');
const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
const SUB = (o) => ({ id: 'o' + Math.random().toString(36).slice(2, 6), user_id: UID, plan_id: 'p2', kind: 'new', months: 1, total: 99, status: 'pending', receipt_path: null, pay_ref: null, created_at: ago(30), profiles: { full_name: 'ايوب رضاء' }, ...o });
const PAY = [{ id: 'sp1', website_id: 's1', customer_id: UID, amount_received: 120, currency: 'LYD', status: 'pending', modification_id: null, created_at: ago(300) }];
const EDITS = [
  { id: 'e1', kind: 'ai', status: 'analyzing', description: 'غيّر شكل الموقع كله\n\n[صور مرفقة من صاحب الموقع (استخدم الروابط كما هي): https://x.supabase.co/storage/v1/object/public/site-assets/s1/a.webp]', final_price: null, estimated_price: 0, website_id: 's1', user_id: UID, created_at: ago(2000) },
  { id: 'e2', kind: 'ai', status: 'approved', description: 'أضف قسم أسعار', final_price: 35, estimated_price: 35, website_id: 's1', user_id: UID, created_at: ago(90) },
  { id: 'e3', kind: 'ai', status: 'approved', description: 'تعديل مجاني', final_price: 0, estimated_price: 0, website_id: 's1', user_id: UID, created_at: ago(90) }
];
const TABLES = { subscription_orders: [SUB({ id: 'oa', receipt_path: UID + '/r.png', pay_ref: 'TX-1', created_at: ago(120) }), SUB({ id: 'ob', created_at: ago(15) })], site_payments: PAY, modification_requests: EDITS };

(async () => {
  const env = await start(); const R = reporter('inbox');
  const ad = await context(env, { role: 'super_admin', tables: TABLES }); const p = await ad.newPage();
  await p.goto(env.base + '/#/admin', { waitUntil: 'load' }); await p.waitForSelector('.att', { timeout: 9000 }); await p.waitForTimeout(500);
  const tile = await p.evaluate(() => { const a = [...document.querySelectorAll('.att a')].find((x) => /inbox/.test(x.getAttribute('href'))); return a && { n: a.querySelector('b').textContent, hot: a.classList.contains('hot'), t: a.innerText.replace(/\s+/g, ' ') }; });
  // needs action: sub with receipt (1) + site payment (1) + service receipt_sent r3 (1) + edit to price e1 (1) = 4
  R.ok('the dashboard tile counts what waits for staff (receipts + edits to price)', !!tile && tile.n === '4' && tile.hot, JSON.stringify(tile));
  R.ok('the admin menu has the inbox entry', await p.evaluate(() => !!document.querySelector('#drawer a[href="#/admin/inbox"], .side a[href="#/admin/inbox"]')));

  await p.click('.att a[href="#/admin/inbox"]'); await p.waitForSelector('.ib-s', { timeout: 8000 }); await p.waitForTimeout(300);
  const d = await p.evaluate(() => {
    const secs = [...document.querySelectorAll('.ib-s')].map((s) => ({ h: s.querySelector('h3').innerText.replace(/\s+/g, ' '), rows: [...s.querySelectorAll('.ib-r')].map((r) => ({ href: r.getAttribute('href'), txt: r.innerText.replace(/\s+/g, ' '), hot: r.classList.contains('hot') })) }));
    return { secs, tiles: [...document.querySelectorAll('.att a')].map((a) => a.querySelector('b').textContent), over: document.documentElement.scrollWidth > innerWidth + 1, back: !document.querySelector('#tb .back')?.hidden };
  });
  const [need, wait] = d.secs;
  R.ok('two sections: needs your action (4) and waiting for the customer', d.secs.length === 2 && need.rows.length === 4 && /4/.test(need.h), JSON.stringify(d.secs.map((s) => s.h)));
  R.ok('every "needs action" row links to the page that confirms it', ['#/admin/subs', '#/admin/payments', '#/admin/services', '#/admin/requests'].every((h) => need.rows.some((r) => r.href === h)), need.rows.map((r) => r.href).join(' '));
  R.ok('oldest first (the edit waiting 2000 minutes is on top, it says so)', /سعّر|تسعير/.test(need.rows[0].txt) && /يوم/.test(need.rows[0].txt), need.rows[0].txt);
  R.ok('rows show customer, what and age; the priced ones show the amount', need.rows.every((r) => /ايوب رضاء/.test(r.txt) && /منذ/.test(r.txt)) && need.rows.filter((r) => !/تسعيرك/.test(r.txt)).every((r) => /د\.ل/.test(r.txt)), need.rows.map((r) => r.txt).join(' || '));
  R.ok('the picture links are stripped from an edit request\'s text', !need.rows.some((r) => /supabase\.co|صور مرفقة/.test(r.txt)));
  R.ok('waiting for the customer: unpaid order (ob), unpaid domain (r1), priced edit (e2) — not the free edit', wait.rows.length === 3 && !wait.rows.some((r) => /تعديل مجاني/.test(r.txt)) && wait.rows.every((r) => !r.hot), wait.rows.map((r) => r.txt.slice(0, 40)).join(' | '));
  R.ok('summary tiles: 4 / 3 / open tickets', d.tiles[0] === '4' && d.tiles[1] === '3' && d.tiles[2] === '1', d.tiles.join(','));
  await p.waitForTimeout(900);
  const fin = await p.evaluate(() => ({ over: document.documentElement.scrollWidth > innerWidth + 1, back: !!document.querySelector('#tb .back') && !document.querySelector('#tb .back').hidden }));
  R.ok('inner page: back button shown, no sideways scroll', fin.back && !fin.over, JSON.stringify(fin));

  // a source that fails is reported, never shown as empty
  const bad = await context(env, { role: 'super_admin', tables: TABLES }); const q = await bad.newPage();
  await q.route('**/rest/v1/site_payments**', (r) => r.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ message: 'boom' }) }));
  await q.goto(env.base + '/#/admin/inbox', { waitUntil: 'load' }); await q.waitForSelector('.ib-s', { timeout: 9000 });
  const w = await q.evaluate(() => ({ warn: document.querySelector('.ib-warn')?.innerText.replace(/\s+/g, ' '), n: document.querySelectorAll('.ib-s')[0].querySelectorAll('.ib-r').length }));
  R.ok('a failing source is named in a warning, the rest still shows', !!w.warn && /حوالات المواقع/.test(w.warn) && w.n === 3, JSON.stringify(w));

  // nothing waiting
  const none = await context(env, { role: 'super_admin', tables: { subscription_orders: [], site_payments: [], modification_requests: [], service_requests: [], support_tickets: [] } }); const z = await none.newPage();
  await z.goto(env.base + '/#/admin/inbox', { waitUntil: 'load' }); await z.waitForSelector('.ib-s', { timeout: 9000 });
  R.ok('nothing waiting: says so', await z.evaluate(() => /لا شيء ينتظرك/.test(document.body.innerText) && document.querySelectorAll('.ib-r').length === 0));

  // staff who are not the owner can open it too; a customer cannot
  const cu = await context(env, { tables: TABLES }); const c = await cu.newPage();
  await c.goto(env.base + '/#/admin/inbox', { waitUntil: 'load' }); await c.waitForTimeout(1200);
  R.ok('a customer opening the address sees no inbox data', await c.evaluate(() => document.querySelectorAll('.ib-r').length === 0 && !/ايوب رضاء/.test(document.getElementById('v').innerText)));

  // English / dark / desktop
  const en = await context(env, { role: 'super_admin', lang: 'en', dark: true, viewport: { width: 1280, height: 800 }, tables: TABLES }); const e = await en.newPage();
  await e.goto(env.base + '/#/admin/inbox', { waitUntil: 'load' }); await e.waitForSelector('.ib-s', { timeout: 9000 });
  R.ok('English: titles and ages in English, no sideways scroll', await e.evaluate(() => /Admin inbox/.test(document.body.innerText) && /ago/.test(document.body.innerText) && document.documentElement.scrollWidth <= innerWidth + 1));

  for (const [n, c2] of [['admin', ad], ['failing-source', bad], ['empty', none], ['customer', cu], ['english', en]]) R.ok(`${n}: no console errors`, c2.errors.length === 0, c2.errors.slice(0, 2).join(' | '));
  await env.stop(); R.done();
})();
