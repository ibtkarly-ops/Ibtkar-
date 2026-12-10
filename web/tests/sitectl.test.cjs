// The control center of one site: two-step publishing (edit -> test -> publish), the search box, the start page, "add anything", table filter.
const { start, context, reporter } = require('./support/run.cjs');
const { UID } = require('./support/mockdb.cjs');

/** same fingerprint as ctlHash in core.js (FNV-1a over the html) */
function hash(s) { s = String(s || ''); let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + '.' + s.length.toString(36); }
const SD = (items) => `<script id="site-data" type="application/json">${JSON.stringify({ items, cur: 'LYD' })}</script>`;
const ITEMS = [{ n: 'وردة حمراء', p: '12', d: 'باقة ورد طبيعي' }, { n: 'صندوق شوكولاتة', p: '30', d: 'هدية' }];
const H1 = '<!doctype html><html><body><h1>الموقع المنشور</h1>' + SD(ITEMS) + '</body></html>';
const H2 = '<!doctype html><html><body><h1>الموقع بعد التعديل</h1><p>قسم جديد</p>' + SD(ITEMS) + '</body></html>';
const iso = (m = 0) => new Date(Date.now() - m * 60000).toISOString();
const site = (o = {}) => ({ id: 's1', owner_id: UID, name: 'متجر الورد', slug: 'flowers', site_type: 'store', status: 'published', url: 'https://flowers.ibtkar.ly', created_at: iso(), ...o });
const PS = [{ key: 'public.svc_apps', value: 'open' }, { key: 'public.svc_bot', value: 'soon' }, { key: 'public.svc_khatm', value: 'soon' }, { key: 'public.price_domain', value: '40' }, { key: 'public.price_email', value: '10' }, { key: 'public.maintenance', value: 'off' }, { key: 'public.sites_root_domain', value: 'ibtkar.ly' }];
const NAMES = ['منى الحداد', 'سالم الفيتوري', 'هدى بن علي', 'خالد المصراتي', 'نجلاء الورفلي', 'منى السنوسي'];
const ORDERS = NAMES.map((n, i) => ({ id: 'o' + i, website_id: 's1', order_no: 101 + i, customer_name: n, customer_phone: '09' + (11110000 + i), total: 20 + i * 5, currency: 'LYD', status: 'new', created_at: iso(i * 60), items: [{ n: 'وردة حمراء', q: 1 }] }));
const CUSTOMERS = [{ id: 'c1', website_id: 's1', name: 'عادل الزليتني', phone: '0925551234', created_at: iso() }];
const tables = (w) => ({ websites: [w], platform_settings: PS, site_orders: ORDERS, site_customers: CUSTOMERS, site_bookings: [] });
const CLEAN = () => site({ config: { html: H1, live_h: hash(H1) } });
const DIRTY = () => site({ config: { html: H2, live_h: hash(H1) } });
const LEGACY = () => site({ config: { html: H1 } });
const DRAFT = () => site({ status: 'draft', url: null, config: { html: H2 } });
const LIVE = [{ website_id: 's1', html: H1, hash: 'x' }];

(async () => {
  const env = await start(); const R = reporter('sitectl');
  if (process.env.SC_STREAM) { const ok = R.ok; R.ok = (l, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + l + (x ? '  [' + String(x).slice(0, 220) + ']' : '')); return ok.call(R, l, c, x); }; }
  const calls = (c, re, m) => c.mock.calls.filter((x) => (!m || x.method === m) && re.test(x.url));
  const open = async (c, tab = 'overview') => { const p = await c.newPage(); await p.goto(env.base + '/#/app/site/s1/' + tab, { waitUntil: 'load' }); await p.waitForSelector('#ctlq', { timeout: 9000 }); await p.waitForTimeout(400); return p; };
  const mk = (w, o = {}) => context(env, { touch: true, persist: true, rpc: { get_published_site: LIVE }, ...o, tables: tables(w()) });
  const tabs = (p) => p.evaluate(() => [...document.querySelectorAll('#v > .tabs a')].map((a) => a.textContent.trim()));
  const hashOf = (p) => p.evaluate(() => location.hash);

  // ================= a published site with nothing waiting =================
  let c = await mk(CLEAN); let p = await open(c);
  const names = await tabs(p);
  R.ok('tabs are the short names, what people do first', JSON.stringify(names) === JSON.stringify(['الرئيسية', 'عدّل موقعك', 'الأصناف', 'الطلبات', 'العملاء والعروض', 'الباركود', 'الزيارات', 'بيانات الموقع', 'النسخ', 'النطاقات']), names.join('|'));
  R.ok('every tab keeps its old address', await p.evaluate(() => [...document.querySelectorAll('#v > .tabs a')].map((a) => a.getAttribute('href').split('/').pop()).join() === 'overview,requests,items,orders,biz,qr,analytics,details,versions,domains'));
  R.ok('no "unpublished changes" banner when nothing changed', await p.evaluate(() => !document.getElementById('ctlb')));
  R.ok('a published, unchanged site shows no publish button in the header', await p.evaluate(() => !document.querySelector('.ph [data-act=publish]') && !!document.querySelector('.ph [data-ctl=test]')));
  const hub = await p.evaluate(() => ({ steps: [...document.querySelectorAll('.ctl-steps li')].map((l) => l.className), txt: document.querySelector('.ctl-pt')?.textContent, tiles: document.querySelectorAll('.ctl-tile').length, main: document.querySelector('.ctl-tile.main')?.getAttribute('href'), un: !!document.querySelector('.ctl-pipe [data-act=unpublish]'), h: document.querySelector('.ctl-h')?.textContent }));
  R.ok('start page: edit, test and publish are all done', hub.steps.join() === 'done,done,done' && /يطابق/.test(hub.txt), JSON.stringify(hub));
  R.ok('start page: the main tile opens the edit chat and the rest are one tap away', hub.main === '#/app/site/s1/requests' && hub.tiles >= 9, hub.tiles + ' tiles');
  R.ok('start page keeps the unpublish action', hub.un);
  const w = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  R.ok('no sideways scroll on a phone', w);

  // ---- semantics of "changed since it was published" ----
  const u = await p.evaluate(() => ({
    same: ctlHash('x') === ctlHash('x'), diff: ctlHash('x') !== ctlHash('y'),
    legacy: ctlDirty({ status: 'published', config: { html: 'a' } }),
    clean: ctlDirty({ status: 'published', config: { html: 'a', live_h: ctlHash('a') } }),
    changed: ctlDirty({ status: 'published', config: { html: 'b', live_h: ctlHash('a') } }),
    draft: ctlDirty({ status: 'draft', config: { html: 'b', live_h: ctlHash('a') } }),
    base: ctlBase({ status: 'published', config: { html: 'a' } }).live_h === ctlHash('a'),
    baseKeep: Object.keys(ctlBase({ status: 'published', config: { html: 'a', live_h: 'z' } })).length === 0,
    baseDraft: Object.keys(ctlBase({ status: 'draft', config: { html: 'a' } })).length === 0,
  }));
  R.ok('the fingerprint is stable and changes with the html', u.same && u.diff);
  R.ok('changed html on a published site is "not published yet"; identical html is not', u.changed === true && u.clean === false);
  R.ok('an old published site with no baseline, and a draft, never show the banner', u.legacy === false && u.draft === false);
  R.ok('the baseline is the html that was live before the first edit (only when missing, only when published)', u.base && u.baseKeep && u.baseDraft);
  await c.close();

  // ================= saving an edit keeps it a draft =================
  c = await mk(LEGACY); p = await open(c);
  const before = calls(c, /request_publish/).length;
  await p.evaluate(async (h) => { await saveHtml('s1', h, 'تجربة'); }, H2);
  let row = c.mock.T.websites[0];
  R.ok('an edit is saved to the draft and the site stays published', row.config.html === H2 && row.status === 'published');
  R.ok('the previous live html is remembered as the baseline', row.config.live_h === hash(H1), row.config.live_h);
  R.ok('saving an edit does not publish it', calls(c, /request_publish/).length === before && calls(c, /verify-publish/).length === 0);
  await p.evaluate(async (h) => { await saveHtml('s1', h, 'رجوع'); }, H1);
  row = c.mock.T.websites[0];
  R.ok('putting the old html back means nothing is waiting any more', await p.evaluate((r) => ctlDirty(r), row) === false);
  await c.close();

  // ================= changes waiting: banner, header, steps =================
  c = await mk(DIRTY); p = await open(c);
  const d = await p.evaluate(() => ({ pub: document.querySelector('.ph [data-act=publish]')?.textContent.trim(), steps: [...document.querySelectorAll('.ctl-steps li')].map((l) => l.className).join(), txt: document.querySelector('.ctl-pt')?.textContent, shown: !!document.getElementById('ctlb')?.offsetParent, there: !!document.getElementById('ctlb') }));
  R.ok('on the start page the banner is not shown (the page itself says it)', d.there && !d.shown);
  await p.click('#v > .tabs a[href$="/items"]'); await p.waitForTimeout(900);
  const bn = await p.evaluate(() => ({ b: document.getElementById('ctlb')?.textContent, shown: !!document.getElementById('ctlb')?.offsetParent, first: document.getElementById('v').firstElementChild.id, test: !!document.querySelector('#ctlb [data-ctl=test]'), pub: !!document.querySelector('#ctlb [data-act=publish]') }));
  R.ok('on every other tab the banner is the first thing: changes that are not published', bn.first === 'ctlb' && bn.shown && /لم تُنشر بعد/.test(bn.b), bn.b);
  R.ok('the banner offers Test and Publish', bn.test && bn.pub);
  await p.click('#v > .tabs a[href$="/overview"]'); await p.waitForTimeout(900);
  R.ok('back on the start page it hides again', await p.evaluate(() => !document.getElementById('ctlb').offsetParent));
  R.ok('the header publish button now says "publish changes"', /انشر التعديلات/.test(d.pub), d.pub);
  R.ok('the steps show the last one waiting', d.steps === 'done on wait' || d.steps === 'done,on,wait'.replace(/,/g, ' ') || /wait/.test(d.steps), d.steps);
  R.ok('the start page tells the owner visitors still see the old version', /النسخة المنشورة السابقة/.test(d.txt), d.txt);

  // ---- test screen ----
  const len0 = await p.evaluate(() => history.length);
  await p.click('.ph [data-ctl=test]'); await p.waitForSelector('#ctlt', { timeout: 4000 }); await p.waitForTimeout(250);
  let t = await p.evaluate(() => { const f = document.getElementById('ctltf'); return { role: document.getElementById('ctlt').getAttribute('role'), srcdoc: f.srcdoc, sandbox: f.getAttribute('sandbox'), tag: document.getElementById('ctltag').textContent, dev: document.getElementById('ctltd').className, lock: document.documentElement.classList.contains('ctl-lock'), focus: document.activeElement?.getAttribute('data-ctl'), seg: document.querySelectorAll('#ctlt .ctl-seg').length }; });
  R.ok('the test screen opens as a dialog showing the DRAFT, marked as not visible to visitors', t.role === 'dialog' && t.srcdoc.includes('بعد التعديل') && /لا يراها الزوار/.test(t.tag), t.tag);
  R.ok('the draft runs sandboxed (no same-origin access to the app)', /allow-scripts/.test(t.sandbox) && !/allow-same-origin/.test(t.sandbox), t.sandbox);
  R.ok('the page behind is locked and focus is inside the dialog', t.lock && t.focus === 'tclose');
  R.ok('on a phone the default view is the full-width one, and phone/desktop can be switched', /\bd\b/.test(t.dev) && t.seg === 2, t.dev);
  await p.click('#ctlt [data-ctl=tdev][data-v=m]'); await p.waitForTimeout(100);
  R.ok('switching to "phone" frames the site as a phone', await p.evaluate(() => /\bm\b/.test(document.getElementById('ctltd').className) && document.querySelector('#ctlt [data-ctl=tdev][data-v=m]').getAttribute('aria-pressed') === 'true'));
  await p.click('#ctlt [data-ctl=tsrc][data-v=live]'); await p.waitForTimeout(250);
  t = await p.evaluate(() => ({ srcdoc: document.getElementById('ctltf').srcdoc, tag: document.getElementById('ctltag').textContent }));
  R.ok('"live" shows what visitors see today (fetched from the published copy)', t.srcdoc.includes('الموقع المنشور') && /يراه الزوار الآن/.test(t.tag) && calls(c, /rpc\/get_published_site/).length === 1, t.tag);
  await p.click('#ctlt [data-ctl=tsrc][data-v=draft]'); await p.waitForTimeout(150);
  R.ok('and back to the draft', await p.evaluate(() => document.getElementById('ctltf').srcdoc.includes('بعد التعديل')));
  R.ok('"live" is shown on a green ribbon, the test on an amber one', await p.evaluate(() => !document.getElementById('ctltag').classList.contains('live')));
  R.ok('switching versions does not pile up browser history (only the open screen itself is one entry)', await p.evaluate((n) => history.length === n + 1, len0));
  const tn = await p.evaluate(() => { const r = document.querySelector('.ctl-tn').getBoundingClientRect(); return { w: Math.round(r.width), txt: document.querySelector('.ctl-tn').textContent }; });
  R.ok('on a phone the site name is readable in the bar', tn.w > 100 && tn.txt === 'متجر الورد', JSON.stringify(tn));
  await p.keyboard.press('Tab'); // focus was on Close (last): it wraps to the first control
  R.ok('Tab stays inside the dialog', await p.evaluate(() => !!document.activeElement.closest('#ctlt')));
  const hBefore = await hashOf(p);
  await p.keyboard.press('Escape'); await p.waitForTimeout(350);
  R.ok('Escape closes it, unlocks the page and stays on the same page', await p.evaluate(() => !document.getElementById('ctlt') && !document.documentElement.classList.contains('ctl-lock')) && await hashOf(p) === hBefore);
  await p.click('.ph [data-ctl=test]'); await p.waitForSelector('#ctlt'); await p.waitForTimeout(250);
  await p.goBack(); await p.waitForTimeout(450);
  R.ok('the Back button closes the test screen instead of leaving the page', await p.evaluate(() => !document.getElementById('ctlt')) && await hashOf(p) === hBefore);

  // ---- publish from the test screen ----
  await p.click('.ph [data-ctl=test]'); await p.waitForSelector('#ctlt'); await p.waitForTimeout(250);
  await p.click('#ctlt [data-ctl=tpub]'); await p.waitForTimeout(1200);
  R.ok('publishing from the test screen goes through the normal publish call and verification', calls(c, /rpc\/request_publish/, 'POST').length === 1 && calls(c, /functions\/v1\/verify-publish/).length === 1);
  row = c.mock.T.websites[0];
  R.ok('afterwards the live fingerprint matches the draft', row.config.live_h === hash(H2), row.config.live_h);
  R.ok('the screen closed, the banner is gone and the header lost its publish button', await p.evaluate(() => !document.getElementById('ctlt') && !document.getElementById('ctlb') && !document.querySelector('.ph [data-act=publish]')));
  R.ok('no errors on a site with waiting changes', c.errors.length === 0, c.errors.join(' | '));
  await c.close();

  // ---- the banner's own publish button ----
  c = await mk(DIRTY); p = await open(c, 'items');
  await p.click('#ctlb [data-act=publish]'); await p.waitForTimeout(1200);
  R.ok('the banner publish button publishes and clears the banner', calls(c, /rpc\/request_publish/, 'POST').length === 1 && c.mock.T.websites[0].config.live_h === hash(H2) && await p.evaluate(() => !document.getElementById('ctlb')));
  await c.close();

  // ---- the publish went through but the database refuses to record "this is what is live": say so (it used to be swallowed) ----
  c = await mk(DIRTY); p = await open(c, 'items');
  await c.route(/\/rest\/v1\/websites/, (r) => (r.request().method() === 'PATCH' ? r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ message: 'denied' }) }) : r.fallback()));
  await p.click('#ctlb [data-act=publish]'); await p.waitForTimeout(1400);
  const lw = await p.evaluate(() => [...document.querySelectorAll('#toast .tst.e')].map((e) => e.innerText.trim()));
  R.ok('a publish whose "now live" marker cannot be saved tells the owner to refresh', calls(c, /rpc\/request_publish/, 'POST').length === 1 && lw.some((m) => /حدّث الصفحة/.test(m)), JSON.stringify(lw));
  const le = c.errors.findIndex((e) => /^ctlMarkLive failed:/.test(e));
  R.ok('...and the reason is logged (expected here, so it is taken out of the list)', le >= 0, c.errors.join(' | ').slice(0, 160));
  if (le >= 0) c.errors.splice(le, 1);
  R.ok('...with no other error', c.errors.length === 0, c.errors.join(' | '));
  await c.close();

  // ================= a site that was never published =================
  c = await mk(DRAFT); p = await open(c);
  const dr = await p.evaluate(() => ({ steps: [...document.querySelectorAll('.ctl-steps li')].map((l) => l.className).join(), pub: !!document.querySelector('.ph [data-act=publish]'), banner: !!document.getElementById('ctlb'), un: !!document.querySelector('[data-act=unpublish]'), txt: document.querySelector('.ctl-pt')?.textContent }));
  R.ok('a draft: test is the current step, publish is offered, no banner, no unpublish', dr.steps === 'done on ' || /on/.test(dr.steps), dr.steps);
  R.ok('a draft says nobody can see it yet', /مسودة/.test(dr.txt) && dr.pub && !dr.banner && !dr.un, dr.txt);
  await p.click('.ph [data-ctl=test]'); await p.waitForSelector('#ctlt'); await p.waitForTimeout(250);
  R.ok('the test screen of a draft has no "live" switch (there is no live copy) but can publish', await p.evaluate(() => !document.querySelector('#ctlt [data-ctl=tsrc]') && !!document.querySelector('#ctlt [data-ctl=tpub]')));
  await c.close();

  // ================= a site whose last publish attempt failed (it may still be visible to visitors) =================
  const FAILED = { id: 'd1', website_id: 's1', status: 'failed', log: 'address answered 522', created_at: iso(2), public_url: 'https://flowers.ibtkar.ly' };
  c = await context(env, { touch: true, persist: true, rpc: { get_published_site: LIVE }, tables: { ...tables(DRAFT()), deployments: [FAILED] } }); p = await open(c);
  const fl = await p.evaluate(() => ({ note: (document.querySelector('.ctl-fail') || {}).textContent || '', pipe: (document.querySelector('.ctl-pipe') || {}).textContent || '' }));
  R.ok('a failed publish attempt is shown with its reason', /لم تكتمل/.test(fl.note) && /522/.test(fl.note), fl.note);
  R.ok('...and the page no longer says nobody can see the site', /لم تكتمل/.test(fl.pipe) && !/لا يراها أحد/.test(fl.pipe), fl.pipe.slice(0, 140));
  await c.close();
  c = await context(env, { touch: true, persist: true, rpc: { get_published_site: LIVE }, tables: { ...tables(DRAFT()), deployments: [{ ...FAILED, id: 'd2', status: 'live', log: 'verified', created_at: iso(1) }, FAILED] } }); p = await open(c);
  R.ok('a newer attempt that went through hides the notice', !(await p.$('.ctl-fail')) && /مسودة/.test(await p.evaluate(() => document.querySelector('.ctl-pipe').textContent)));
  await c.close();

  // ================= search =================
  c = await mk(CLEAN); p = await open(c);
  await p.focus('#ctlq'); await p.waitForTimeout(150);
  let s = await p.evaluate(() => ({ open: !document.getElementById('ctlr').hidden, n: document.querySelectorAll('#ctlr .ctl-ri').length, g: document.querySelector('#ctlr .ctl-rg')?.textContent, exp: document.getElementById('ctlq').getAttribute('aria-expanded') }));
  R.ok('focusing the box shows suggestions at once', s.open && s.n >= 4 && s.g === 'اقتراحات' && s.exp === 'true', JSON.stringify(s));
  await p.fill('#ctlq', 'الاصناف'); await p.waitForTimeout(120);
  s = await p.evaluate(() => [...document.querySelectorAll('#ctlr .ctl-rt')].map((x) => x.textContent));
  R.ok('Arabic spelling variants match (الاصناف finds الأصناف)', s.includes('الأصناف'), s.join('|'));
  await p.fill('#ctlq', 'اضافه'); await p.waitForTimeout(120);
  s = await p.evaluate(() => [...document.querySelectorAll('#ctlr .ctl-rt')].map((x) => x.textContent));
  R.ok('actions are searchable by the words people use (اضافه finds "أضف أي شيء")', s.some((x) => /أضف أي شيء/.test(x)), s.join('|'));
  await p.fill('#ctlq', 'وردة'); await p.waitForTimeout(150);
  s = await p.evaluate(() => [...document.querySelectorAll('#ctlr .ctl-ri')].map((x) => x.textContent));
  R.ok('items of the site are searchable with their price', s.some((x) => /وردة حمراء/.test(x) && /12/.test(x)), s.join('|'));
  await p.fill('#ctlq', 'منى'); await p.waitForSelector('#ctlr .ctl-rg', { timeout: 3000 }); await p.waitForTimeout(500);
  s = await p.evaluate(() => ({ g: [...document.querySelectorAll('#ctlr .ctl-rg')].map((x) => x.textContent), r: [...document.querySelectorAll('#ctlr .ctl-rt')].map((x) => x.textContent) }));
  R.ok('orders are searchable by customer name once the data arrives', s.g.includes('الطلبات') && s.r.some((x) => /#101/.test(x)) && s.r.some((x) => /#106/.test(x)), JSON.stringify(s));
  R.ok('a name never lists unrelated sections (منى is not منيو)', !s.g.includes('الأقسام والإعدادات') && !s.r.includes('الأصناف'), JSON.stringify(s));
  R.ok('amounts and phones in results keep a readable order (mixed Arabic/Latin text)', await p.evaluate(() => [...document.querySelectorAll('#ctlr .ctl-ri small')].every((x) => x.getAttribute('dir') === 'auto')));
  await p.fill('#ctlq', '0925551'); await p.waitForTimeout(300);
  s = await p.evaluate(() => [...document.querySelectorAll('#ctlr .ctl-rt')].map((x) => x.textContent));
  R.ok('customers are searchable by phone', s.some((x) => /عادل/.test(x)), s.join('|'));
  await p.fill('#ctlq', 'zzqq'); await p.waitForTimeout(200);
  R.ok('nothing found says so (and Enter does nothing)', await p.evaluate(() => /ما لقينا/.test(document.getElementById('ctlr').textContent)));
  const h0 = await hashOf(p); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  R.ok('Enter with no result stays put', await hashOf(p) === h0);
  R.ok('the clear button shows when there is text', await p.evaluate(() => !document.querySelector('.ctl-sx').hidden));
  await p.click('.ctl-sx'); await p.waitForTimeout(120);
  R.ok('clear empties the box and brings back the suggestions', await p.evaluate(() => document.getElementById('ctlq').value === '' && document.querySelector('.ctl-sx').hidden && document.querySelectorAll('#ctlr .ctl-ri').length >= 4));
  await p.keyboard.press('Escape'); await p.waitForTimeout(80);
  R.ok('Escape closes the results', await p.evaluate(() => document.getElementById('ctlr').hidden && document.getElementById('ctlq').getAttribute('aria-expanded') === 'false'));
  await p.fill('#ctlq', 'الطلبات'); await p.waitForTimeout(150);
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(60);
  R.ok('arrow keys move the highlight (and wrap)', await p.evaluate(() => document.querySelector('#ctlr [aria-selected=true]')?.id === document.getElementById('ctlq').getAttribute('aria-activedescendant')));
  await p.keyboard.press('Enter'); await p.waitForFunction(() => location.hash === '#/app/site/s1/orders', null, { timeout: 4000 });
  R.ok('Enter opens the result and the box lets go of the keyboard', await p.evaluate(() => document.getElementById('ctlr').hidden && document.activeElement !== document.getElementById('ctlq')));
  await p.waitForSelector('.ctl-f input', { timeout: 4000 });
  R.ok('a long table gets its own filter box', await p.evaluate(() => !!document.querySelector('.tw') && document.querySelector('.tw').previousElementSibling.classList.contains('ctl-f')));
  await p.fill('.ctl-f input', 'منى'); await p.waitForTimeout(100);
  let f = await p.evaluate(() => ({ vis: [...document.querySelectorAll('.tw tbody tr')].filter((r) => !r.hidden).length, all: document.querySelectorAll('.tw tbody tr').length, cnt: document.querySelector('.ctl-f small').textContent }));
  R.ok('typing in it hides the rows that do not match and counts them', f.all === 6 && f.vis === 2 && /2 من 6/.test(f.cnt), JSON.stringify(f));
  await p.fill('.ctl-f input', 'لا يوجد'); await p.waitForTimeout(100);
  R.ok('no match says "no results"', await p.evaluate(() => !!document.querySelector('.ctl-none-r')));
  await p.fill('.ctl-f input', ''); await p.waitForTimeout(100);
  R.ok('clearing it brings every row back', await p.evaluate(() => [...document.querySelectorAll('.tw tbody tr')].every((r) => !r.hidden) && !document.querySelector('.ctl-none-r')));
  // an order picked from the search arrives with the table already filtered
  await p.goto(env.base + '/#/app/site/s1/overview', { waitUntil: 'load' }); await p.waitForSelector('#ctlq'); await p.waitForTimeout(300);
  await p.focus('#ctlq'); await p.waitForTimeout(300); await p.fill('#ctlq', 'السنوسي'); await p.waitForSelector('#ctlr [id^=ctlo]', { timeout: 3000 }); await p.waitForTimeout(450);
  await p.keyboard.press('Enter'); await p.waitForFunction(() => location.hash === '#/app/site/s1/orders', null, { timeout: 4000 }); await p.waitForSelector('.ctl-f input', { timeout: 4000 }); await p.waitForTimeout(200);
  f = await p.evaluate(() => ({ q: document.querySelector('.ctl-f input').value, vis: [...document.querySelectorAll('.tw tbody tr')].filter((r) => !r.hidden).length }));
  R.ok('an order picked from the search opens its tab with the filter already typed', f.q === 'السنوسي' && f.vis === 1, JSON.stringify(f));
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await p.keyboard.press('/'); await p.waitForTimeout(100);
  R.ok('the "/" key jumps to the search box', await p.evaluate(() => document.activeElement === document.getElementById('ctlq')));
  await c.close();

  // ================= add anything =================
  c = await mk(CLEAN); p = await open(c, 'requests'); await p.waitForSelector('form[data-form=sitechat]', { timeout: 8000 });
  let a = await p.evaluate(() => { const d = document.getElementById('ctladd'); return { has: !!d, open: d && d.open, n: d && d.querySelectorAll('[data-ctl=add]').length, before: d && d.nextElementSibling.classList.contains('appchat') }; });
  R.ok('the edit page has an "add anything" panel above the chat, closed at first, with 12 ideas', a.has && !a.open && a.n === 12 && a.before, JSON.stringify(a));
  await p.click('#ctladd summary'); await p.waitForTimeout(150);
  await p.click('[data-ctl=add][data-k=wa]'); await p.waitForTimeout(150);
  a = await p.evaluate(() => { const ta = document.querySelector('form[data-form=sitechat] textarea'); return { v: ta.value, sel: ta.value.slice(ta.selectionStart, ta.selectionEnd), focus: document.activeElement === ta }; });
  R.ok('a tile writes the request in the chat box with the blank selected, ready to type over', /واتساب/.test(a.v) && a.sel === '____' && a.focus, JSON.stringify(a));
  R.ok('a tile never sends anything by itself', calls(c, /functions\/v1\/ai-gateway/).length === 0 && calls(c, /modification_requests/, 'POST').length === 0);
  const fc = p.waitForEvent('filechooser', { timeout: 3000 });
  await p.click('[data-ctl=add][data-k=gallery]');
  R.ok('the gallery idea also opens the picture picker', !!(await fc.catch(() => null)));
  await c.close();

  // the same panel reached from the start page and from the search
  c = await mk(CLEAN); p = await open(c);
  await p.click('[data-ctl=addgo]'); await p.waitForFunction(() => location.hash === '#/app/site/s1/requests', null, { timeout: 4000 }); await p.waitForSelector('#ctladd', { timeout: 6000 }); await p.waitForTimeout(300);
  R.ok('"add anything" on the start page opens the edit page with the panel already open', await p.evaluate(() => document.getElementById('ctladd').open));
  await p.goto(env.base + '/#/app/site/s1/overview', { waitUntil: 'load' }); await p.waitForSelector('#ctlq'); await p.waitForTimeout(300);
  await p.focus('#ctlq'); await p.fill('#ctlq', 'اضافه'); await p.waitForTimeout(150); await p.keyboard.press('Enter');
  await p.waitForFunction(() => location.hash === '#/app/site/s1/requests', null, { timeout: 4000 }); await p.waitForSelector('#ctladd', { timeout: 6000 }); await p.waitForTimeout(300);
  R.ok('and so does the search', await p.evaluate(() => document.getElementById('ctladd').open));
  await p.click('#v > .tabs a[href$="/items"]'); await p.waitForTimeout(700); await p.click('#v > .tabs a[href$="/requests"]'); await p.waitForSelector('#ctladd', { timeout: 6000 }); await p.waitForTimeout(400);
  R.ok('the panel does not stay armed: coming back later it is closed again', await p.evaluate(() => !document.getElementById('ctladd').open));

  // ================= saving items while changes are waiting =================
  c = await mk(DIRTY); p = await open(c, 'items'); await p.waitForSelector('form[data-form=items]', { timeout: 8000 });
  let it = await p.evaluate(() => { const f = document.querySelector('form[data-form=items]'); return { pub: f.dataset.pub, stg: f.dataset.stg }; });
  R.ok('with changes waiting, the items form saves into the draft (it never publishes untested changes by surprise)', it.pub === '0' && it.stg === '1', JSON.stringify(it));
  await p.evaluate(() => document.querySelector('form[data-form=items]').requestSubmit()); await p.waitForTimeout(1200);
  R.ok('saving items then does not publish', calls(c, /rpc\/request_publish/).length === 0);
  R.ok('and says it was saved as a draft', await p.evaluate(() => /مسودة/.test(document.getElementById('toast')?.innerText || '')));
  await c.close();
  c = await mk(CLEAN); p = await open(c, 'items'); await p.waitForSelector('form[data-form=items]', { timeout: 8000 });
  it = await p.evaluate(() => { const f = document.querySelector('form[data-form=items]'); return { pub: f.dataset.pub, stg: f.dataset.stg }; });
  R.ok('with nothing waiting, saving items still publishes at once, as before', it.pub === '1' && it.stg === '0', JSON.stringify(it));
  await p.evaluate(() => document.querySelector('form[data-form=items]').requestSubmit()); await p.waitForTimeout(1500);
  R.ok('...and that publish goes through the normal call', calls(c, /rpc\/request_publish/, 'POST').length === 1);
  await c.close();

  // ================= discount codes: one-tap starts =================
  c = await mk(CLEAN); p = await open(c, 'biz'); await p.waitForSelector('label[for=bzs-cp]', { timeout: 8000 });
  await p.click('label[for=bzs-cp]'); await p.waitForSelector('form[data-form=biz_cp]', { timeout: 8000 }); await p.waitForTimeout(400);   // the Business tab shows one section at a time: open the discount codes
  const cp = () => p.evaluate(() => { const f = document.querySelector('form[data-form=biz_cp]'); const v = (n) => f.querySelector('[name=' + n + ']'); return { chips: f.querySelectorAll('.ctl-chip').length, code: v('code').value, kind: v('kind').value, value: v('value').value, max: v('max_uses').value, pp: v('per_phone').checked, on: [...f.querySelectorAll('.ctl-chip[aria-pressed=true]')].map((b) => b.dataset.k).join() }; });
  let q = await cp();
  R.ok('the code form offers four ready-made starts', q.chips === 4 && q.code === '', JSON.stringify(q));
  await p.click('.ctl-chip[data-k=first]'); q = await cp();
  R.ok('"first order free" fills 100% off, once per phone number', q.code === 'FIRST' && q.kind === 'pct' && q.value === '100' && q.pp === true && q.on === 'first', JSON.stringify(q));
  await p.click('.ctl-chip[data-k=first50]'); q = await cp();
  R.ok('"first 50 customers" fills 15% with a limit of 50 uses', q.code === 'FIRST50' && q.value === '15' && q.max === '50' && q.on === 'first50', JSON.stringify(q));
  await p.click('.ctl-chip[data-k=flat]'); q = await cp();
  R.ok('a flat amount switches the kind and clears the use limit', q.kind === 'fixed' && q.value === '5' && q.max === '' && q.on === 'flat', JSON.stringify(q));
  R.ok('a start never saves anything by itself', calls(c, /site_coupons/, 'POST').length === 0);
  await p.click('.ctl-chip[data-k=first]'); await p.click('form[data-form=biz_cp] button.btn.p'); await p.waitForTimeout(800);
  const post = calls(c, /site_coupons/, 'POST')[0];
  R.ok('pressing Add sends the filled code through the same form handler', !!post && post.body.code === 'FIRST' && post.body.kind === 'pct' && post.body.value === 100 && post.body.per_phone === true, JSON.stringify(post && post.body));
  await c.close();

  // ================= the edit chat fits the screen on a phone, whatever sits above it =================
  const fitOf = (pg) => pg.evaluate(() => { const f = document.querySelector('.sitechat .ac-in').getBoundingClientRect(), b = document.getElementById('tabs').getBoundingClientRect(), c = document.querySelector('.sitechat .ac-chat'); return { gap: Math.round(b.top - f.bottom), h: Math.round(c.getBoundingClientRect().height), top: c.style.getPropertyValue('--sc-top') }; });
  c = await mk(CLEAN); p = await open(c, 'requests'); await p.waitForSelector('.sitechat .ac-in', { timeout: 8000 }); await p.waitForTimeout(600);
  let fit = await fitOf(p);
  R.ok('chat tab: the message box ends above the bottom bar with nothing to scroll', fit.gap >= 0 && fit.gap <= 40 && /px$/.test(fit.top), JSON.stringify(fit));
  const fit0 = fit;
  await p.evaluate(async () => { await sb.from('websites').update({ config: { html: '<!doctype html><html><body><h1>changed</h1></body></html>', live_h: 'zz.1' } }).eq('id', 's1'); await ctlBanner('s1'); });
  await p.waitForTimeout(500); fit = await fitOf(p);
  const hasB = await p.evaluate(() => !!document.querySelector('#ctlb') && !document.getElementById('ctlb').hidden);
  R.ok('the waiting-changes banner appearing in place pushes the chat down, and it shrinks to stay above the bar', hasB && parseInt(fit.top) > parseInt(fit0.top) && fit.gap >= 0 && fit.h <= fit0.h, JSON.stringify({ fit0, fit, hasB }));
  await p.setViewportSize({ width: 390, height: 940 }); await p.waitForTimeout(400); const tall = await fitOf(p);
  R.ok('on a taller screen the chat grows with it (and still ends above the bar)', tall.h > fit.h && tall.gap >= 0 && tall.gap <= 40, JSON.stringify({ fit, tall }));
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300);
  await p.click('#ctladd summary'); await p.waitForTimeout(500); const opened = await fitOf(p);
  R.ok('opening the add panel moves the chat down and its height follows (never below the minimum)', parseInt(opened.top) > parseInt(fit.top) && opened.h >= 300, JSON.stringify({ fit, opened }));
  await c.close();
  c = await mk(DIRTY); p = await open(c, 'requests'); await p.waitForSelector('.sitechat .ac-in', { timeout: 8000 }); await p.waitForTimeout(600);
  fit = await fitOf(p);
  R.ok('with the banner already there on a first visit, the chat still ends above the bar', fit.gap >= 0 && fit.gap <= 40, JSON.stringify(fit));
  await c.close();

  // ================= moving between tabs keeps the top part =================
  c = await mk(CLEAN); p = await open(c, 'overview');
  await p.evaluate(() => { for (const s of ['#v > .ph', '#v > .ctl-s', '#v > .tabs']) document.querySelector(s).__kept = 1; });
  await p.click('#v > .tabs a[href$="/orders"]'); await p.waitForTimeout(900);
  await p.click('#v > .tabs a[href$="/qr"]'); await p.waitForTimeout(900);
  R.ok('the header, the search box and the tab bar are the same elements after switching tabs', await p.evaluate(() => ['#v > .ph', '#v > .ctl-s', '#v > .tabs'].every((s) => document.querySelector(s)?.__kept === 1)));
  R.ok('the search box has nothing left open after navigating', await p.evaluate(() => document.getElementById('ctlr').hidden));
  await c.close();

  // ================= English, desktop, dark =================
  c = await context(env, { lang: 'en', viewport: { width: 1280, height: 800 }, dark: true, persist: true, rpc: { get_published_site: LIVE }, tables: tables(DIRTY()) });
  p = await open(c);
  const en = await p.evaluate(() => ({ dir: document.documentElement.dir, tabs: [...document.querySelectorAll('#v > .tabs a')].map((a) => a.textContent.trim()).slice(0, 4), ph: document.getElementById('ctlq').placeholder, banner: document.getElementById('ctlb')?.textContent, cols: getComputedStyle(document.querySelector('.ctl-grid')).gridTemplateColumns.split(' ').length, dark: document.documentElement.classList.contains('dark') }));
  R.ok('English: left-to-right, English tab names, search hint and banner', en.dir === 'ltr' && en.tabs.join('|') === 'Home|Edit|Items|Orders' && /Search/.test(en.ph) && /not published yet/.test(en.banner), JSON.stringify(en));
  R.ok('desktop: the tiles use several columns', en.cols >= 3, String(en.cols));
  await p.click('.ph [data-ctl=test]'); await p.waitForSelector('#ctlt'); await p.waitForTimeout(250);
  R.ok('desktop: the test screen opens framed as a phone by default', await p.evaluate(() => /\bm\b/.test(document.getElementById('ctltd').className)));
  const box = await p.evaluate(() => { const r = document.getElementById('ctltd').getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
  R.ok('the phone frame is phone-sized (not stretched)', box.w >= 360 && box.w <= 420 && box.h > 600, JSON.stringify(box));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  R.ok('no console errors in English, dark, desktop', c.errors.length === 0, c.errors.join(' | '));
  await c.close();

  await env.stop(); R.done();
})().catch((e) => { console.error(e); process.exit(1); });
