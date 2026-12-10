// Inside the app: the frame (sidebar, top bar, tabs) is drawn once, and every page builds in block by block.
const { start, context, reporter } = require('./support/run.cjs');
(async () => {
  const env = await start(); const R = reporter('inside');
  const probe = () => {
    window.__m = []; const t0 = performance.now();
    const go = () => {
      const d = document.getElementById('drawer'), tb = document.getElementById('tb'), tabs = document.getElementById('tabs');
      if (!d) return requestAnimationFrame(go);
      const seen = (name) => (ms) => ms.forEach((m) => { if (m.type === 'childList' && [...m.addedNodes].some((n) => /^(ASIDE|DIV|NAV|A|HEADER|BUTTON)$/.test(n.nodeName) && !/bdg|dr-pill|tpill|bn-pill/.test(n.className || ''))) window.__m.push([name, Math.round(performance.now() - t0), m.target.nodeName + '.' + (m.target.className || '').toString().slice(0, 12), [...m.addedNodes].map((n) => n.className || n.nodeName).join(',').slice(0, 60)]); });
      new MutationObserver(seen('drawer')).observe(d, { childList: true, subtree: true });
      new MutationObserver(seen('tb')).observe(tb, { childList: true, subtree: true });
      new MutationObserver(seen('tabs')).observe(tabs, { childList: true, subtree: true });
    };
    requestAnimationFrame(go);
  };
  for (const [name, o, route] of [['customer desktop', { role: 'customer', viewport: { width: 1280, height: 800 } }, '#/app'], ['customer phone', { role: 'customer', touch: true }, '#/app'], ['admin desktop', { role: 'super_admin', viewport: { width: 1280, height: 800 } }, '#/admin']]) {
    const c = await context(env, o); await c.addInitScript(probe);
    const p = await c.newPage(); await p.goto(env.base + '/' + route, { waitUntil: 'commit' }); await p.waitForTimeout(2600);
    const m = await p.evaluate(() => window.__m);
    // the first batch is the draw itself; afterwards only the name block (sidebar) and the bar's inner block (avatar) may change in place
    const first = (n) => m.findIndex((x) => x[0] === n);
    const later = (n, ok) => m.filter((x, i) => x[0] === n && i > first(n) && !ok.test(x[3]));
    R.ok(`${name}: the sidebar is drawn once (afterwards only the name block (and, for staff, the role-based list once) arrives)`, first('drawer') >= 0 && later('drawer', o.role === 'super_admin' ? /^(dr-me|dr-l has-pill|dr-l|dr-f)$/ : /^dr-me$/).length === 0, JSON.stringify(later('drawer', o.role === 'super_admin' ? /^(dr-me|dr-l has-pill|dr-l|dr-f)$/ : /^dr-me$/)));
    R.ok(`${name}: the tab bar is never rebuilt and the top bar only swaps its inner block`, later('tabs', /^$/).length === 0 && later('tb', /^tb-in$/).length === 0, JSON.stringify([...later('tabs', /^$/), ...later('tb', /^tb-in$/)]));
    if (o.viewport) {
      const side = await p.evaluate(() => { const i = [...document.querySelectorAll('.dr-i')]; return { n: i.length, pill: !!document.querySelector('.dr-pill.ready'), on: document.querySelectorAll('.dr-i.on').length }; });
      R.ok(`${name}: sidebar sections present with one highlighted and the sliding pill ready`, side.n >= 6 && side.on === 1 && side.pill, JSON.stringify(side));
    }
    R.ok(`${name}: no console errors`, c.errors.length === 0, c.errors.slice(0, 2).join(' | '));
    await c.close();
  }

  // every page inside the app builds in: blocks rise one after the other
  const c = await context(env, { role: 'customer', viewport: { width: 1280, height: 800 } }); const p = await c.newPage();
  await p.goto(env.base + '/#/app', { waitUntil: 'load' }); await p.waitForTimeout(1800);
  await p.click('#drawer a[href="#/app/support"]'); await p.waitForTimeout(80);
  const a = await p.evaluate(() => ({ cls: document.getElementById('v').className, anims: [...document.querySelectorAll('#v>*')].map((e) => getComputedStyle(e).animationName).join(','), delays: [...document.querySelectorAll('#v>*')].slice(0, 4).map((e) => getComputedStyle(e).animationDelay) }));
  R.ok('opening a page from the sidebar builds it in (class + a rise animation on its blocks)', /pg-in/.test(a.cls) && /rise/.test(a.anims), JSON.stringify(a));
  R.ok('the blocks are staggered (increasing delays)', a.delays.length >= 2 && parseFloat(a.delays[a.delays.length - 1]) > parseFloat(a.delays[0]), a.delays.join(' '));
  await p.waitForTimeout(1700);
  R.ok('the build-in class is removed afterwards (nothing keeps animating)', await p.evaluate(() => !/pg-in/.test(document.getElementById('v').className)));
  // ---- tabs inside one site: header + tab bar stay, only the body swaps ----
  const t = await context(env, { role: 'customer', viewport: { width: 1280, height: 800 } }); const tp = await t.newPage();
  await tp.goto(env.base + '/#/app/site/s1/overview', { waitUntil: 'load' }); await tp.waitForSelector('#v>.tabs', { timeout: 9000 }); await tp.waitForTimeout(1500);
  await tp.evaluate(() => { const v = document.getElementById('v'); window.__ph = v.querySelector(':scope>.ph'); window.__tabs = v.querySelector(':scope>.tabs'); window.__ghost = 0; new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.className && /ghost|fx-g/.test(n.className)) window.__ghost++; }))).observe(document.getElementById('app'), { childList: true, subtree: true }); });
  await tp.click('#v>.tabs a[href="#/app/site/s1/items"]'); await tp.waitForTimeout(120);
  const sw = await tp.evaluate(() => { const v = document.getElementById('v'); const body = v.querySelector(':scope>.tab-in'); return { sameHead: v.querySelector(':scope>.ph') === window.__ph, sameTabs: v.querySelector(':scope>.tabs') === window.__tabs, on: v.querySelector('.tabs a.on')?.getAttribute('href'), pg: /pg-/.test(v.className), body: !!body && getComputedStyle(body).animationName === 'tabIn', ts: v.style.getPropertyValue('--ts'), pills: v.querySelectorAll('.tabs .tpill').length, ghost: window.__ghost }; });
  R.ok('switching a site tab keeps the header and the tab bar (same elements), only the body is new', sw.sameHead && sw.sameTabs && /items/.test(sw.on) && sw.body, JSON.stringify(sw));
  R.ok('…no page-wide slide, no ghost copy, one sliding pill, entering from the next tab\'s side', !sw.pg && sw.ghost === 0 && sw.pills === 1 && sw.ts === '1', JSON.stringify(sw));
  await tp.click('#v>.tabs a[href="#/app/site/s1/overview"]'); await tp.waitForTimeout(150);
  R.ok('going back to an earlier tab enters from the other side', await tp.evaluate(() => document.getElementById('v').style.getPropertyValue('--ts') === '-1'));
  await tp.click('#tb .back'); await tp.waitForTimeout(700);
  R.ok('the Back button still steps back through the tabs', await tp.evaluate(() => /items/.test(location.hash) && /items/.test(document.querySelector('#v>.tabs a.on')?.getAttribute('href') || '')));
  await tp.waitForTimeout(500);
  R.ok('a tab body is complete after the swap (not left half-rendered)', await tp.evaluate(() => document.querySelectorAll('#v>.tab-in').length >= 1 && document.getElementById('v').innerText.length > 80));
  // ---- the likely next page is fetched quietly, so the first tap on a slow network shows it at once ----
  const wc = await context(env, { role: 'customer', touch: true }); const wp = await wc.newPage();
  await wp.goto(env.base + '/#/app', { waitUntil: 'load' }); await wp.waitForTimeout(4500);
  const warmed = await wp.evaluate(() => NAV.cache.has('#/app/sites'));
  R.ok('the sites list was fetched in the background while the dashboard was open', warmed);
  const before = wc.mock.calls.length;
  process.env.MOCK_DELAY = '700';
  await wp.click('#tabs a[href="#/app/sites"]'); await wp.waitForTimeout(250);
  const fast = await wp.evaluate(() => ({ grid: !!document.querySelector('#v .sgrid .scard, #v .sgrid>*'), skel: !!document.querySelector('#v .skp') }));
  R.ok('on a slow network (700 ms per request) the first tap shows the page within 250 ms, no grey blocks', fast.grid && !fast.skel, JSON.stringify(fast));
  await wp.click('#tabs a[href="#/app/notes"]'); await wp.waitForTimeout(500);
  R.ok('a page that was not warmed still works (skeleton, then the page)', await wp.evaluate(() => !!document.querySelector('#v .skp')));
  await wp.waitForTimeout(2500); process.env.MOCK_DELAY = '0';
  R.ok('…and it completes', await wp.evaluate(() => !document.querySelector('#v .skp') && document.getElementById('v').innerText.length > 20));
  R.ok('the remembered page is refreshed in the background (a new request was made)', wc.mock.calls.slice(before).some((x) => /rest\/v1\/websites/.test(x.url)));
  R.ok('warming made no writes (read-only)', wc.mock.calls.every((x) => ['GET', 'HEAD', 'OPTIONS'].includes(x.method) || /rpc|auth|notifications/.test(x.url)));
  // ---- phone drawer: its sections are drawn one under another, top to bottom ----
  const dc = await context(env, { role: 'super_admin', touch: true }); const dp = await dc.newPage();
  await dp.goto(env.base + '/#/admin', { waitUntil: 'load' }); await dp.waitForSelector('#tabs [data-act=menu]', { timeout: 9000 }); await dp.waitForTimeout(1500);
  const shut = await dp.evaluate(() => getComputedStyle(document.querySelector('.dr-i')).animationName);
  await dp.click('#tabs [data-act=menu]'); await dp.waitForTimeout(150);
  const dr = await dp.evaluate(() => { const els = [...document.querySelectorAll('.dr-top,.dr-me,.dr-l>:not(.dr-pill),.dr-f')]; return els.map((e) => ({ c: e.className.split(' ')[0], n: getComputedStyle(e).animationName, d: parseFloat(getComputedStyle(e).animationDelay) })); });
  const ds = dr.map((x) => x.d);
  R.ok('closed drawer has no animation running', shut === 'none');
  R.ok('open: every part (header, profile, group titles, sections, footer) rises in', dr.length >= 15 && dr.every((x) => x.n === 'drUp'), dr.length + ' parts');
  R.ok('the delays grow from top to bottom (a real cascade, not all at once)', ds.every((d, i) => i === 0 || d >= ds[i - 1] - 0.001) && ds[ds.length - 1] - ds[0] > 0.45, ds.map((d) => d.toFixed(2)).join(' '));
  R.ok('the footer comes last', dr[dr.length - 1].c === 'dr-f' && dr[dr.length - 1].d >= Math.max(...ds.slice(0, -1)));
  await dp.waitForTimeout(1800);
  await dp.click('.dr-x'); await dp.waitForTimeout(500);
  await dp.click('#tabs [data-act=menu]'); await dp.waitForTimeout(150);
  R.ok('it plays again every time the drawer is opened', await dp.evaluate(() => getComputedStyle(document.querySelector('.dr-i')).animationName === 'drUp'));
  // ---- the highlight glides between sections like the bottom bar's: it is seen moving, then the drawer closes ----
  await dp.waitForTimeout(1500);
  const gl = await dp.evaluate(() => { const on = document.querySelector('#drawer .dr-i.on'); const to = [...document.querySelectorAll('#drawer .dr-l .dr-i')].find((a) => a !== on); return { href: to.getAttribute('href'), pill: document.querySelector('.dr-pill').style.transform, ready: document.querySelector('.dr-pill').classList.contains('ready') }; });
  await dp.evaluate(() => { window.__g = []; const f = () => { const pl = document.querySelector('.dr-pill'); window.__g.push({ t: performance.now(), y: new DOMMatrix(getComputedStyle(pl).transform).m42, open: document.body.classList.contains('dr-open') }); if (window.__g.length < 80) requestAnimationFrame(f); }; f(); });
  await dp.tap('#drawer .dr-i[href="' + gl.href + '"]'); await dp.waitForTimeout(1300);
  const gs = await dp.evaluate(() => window.__g);
  const mid = gs.filter((x) => x.open && x.y > 0.5);
  const ys = [...new Set(gs.filter((x) => x.open).map((x) => Math.round(x.y)))];
  R.ok('tapping a section: the highlight glides while the drawer is still open (many in-between positions)', ys.length >= 6, ys.length + ' positions');
  R.ok('the drawer closes only after the glide, and the page changes', gs.some((x) => !x.open) && await dp.evaluate((h) => location.hash === h, gl.href));
  await dp.click('#tabs [data-act=menu]'); await dp.waitForTimeout(250);
  R.ok('reopened: the highlight already sits on the current section (no sliding from the old place)', await dp.evaluate(() => { const a = document.querySelector('#drawer .dr-i.on'); const pl = document.querySelector('.dr-pill'); return !!a && new DOMMatrix(pl.style.transform).m42 === a.offsetTop; }));
  R.ok('the highlight enters together with the sections (it is not visible before them)', await dp.evaluate(() => getComputedStyle(document.querySelector('.dr-pill')).animationName === 'fadeIn'));
  await dp.click('.dr-x'); await dp.waitForTimeout(400);
  // double tap during the glide must not double navigate
  await dp.click('#tabs [data-act=menu]'); await dp.waitForTimeout(1500);
  const two = await dp.evaluate(() => [...document.querySelectorAll('#drawer .dr-l .dr-i:not(.on)')].slice(0, 2).map((a) => a.getAttribute('href')));
  const h0 = await dp.evaluate(() => history.length);
  await dp.tap('#drawer .dr-i[href="' + two[0] + '"]'); await dp.waitForTimeout(60); await dp.evaluate((h) => { const a = document.querySelector('#drawer .dr-i[href="' + h + '"]'); a && a.click(); }, two[1]);
  await dp.waitForTimeout(1200);
  R.ok('a second tap during the glide is ignored (goes to the first choice only)', await dp.evaluate((h) => location.hash === h, two[0]));
  R.ok('drawer: no console errors', dc.errors.length === 0, dc.errors.slice(0, 2).join(' | '));
  // ---- phone: chat screens fit between the top bar and the bottom bar, composer always reachable ----
  const ph = await context(env, { viewport: { width: 390, height: 844 }, touch: true }); const pp = await ph.newPage();
  const fit = async (route, formSel) => { await pp.goto(env.base + '/' + route, { waitUntil: 'load' }); await pp.waitForTimeout(1800); return pp.evaluate((sel) => { const f = document.querySelector(sel).getBoundingClientRect(); const bn = document.getElementById('tabs').getBoundingClientRect(); const ta = document.querySelector(sel + ' textarea').getBoundingClientRect(); const b = document.querySelector(sel + ' .btn').getBoundingClientRect(); return { formBottom: Math.round(f.bottom), barTop: Math.round(bn.top), ta: Math.round(ta.height), btn: Math.round(b.width) }; }, formSel); };
  const nf = await fit('#/app/new', '.nsw .ac-in');
  R.ok('new-site chat: composer is above the bottom bar without scrolling', nf.formBottom <= nf.barTop, JSON.stringify(nf));
  R.ok('new-site chat: composer is one compact row (not a tall box with a huge button)', nf.ta <= 56 && nf.btn <= 50, JSON.stringify(nf));
  const sf = await fit('#/app/site/s1/chat', '.sitechat .ac-in');
  R.ok('site edit chat: composer is above the bottom bar without scrolling', sf.formBottom <= sf.barTop + 2, JSON.stringify(sf));
  R.ok('phone chat: no console errors', ph.errors.length === 0, ph.errors.slice(0, 2).join(' | '));
  // ---- public top bar: one highlight that glides between the links ----
  const pb = await context(env, { signedIn: false, viewport: { width: 1280, height: 800 } }); const pq = await pb.newPage();
  await pq.goto(env.base + '/', { waitUntil: 'load' }); await pq.waitForTimeout(2200);
  const pt = await pq.evaluate(() => { const n = document.getElementById('plinks'); const pl = n.querySelector('.pl-pill'); const a = n.querySelector('a.on'); return { pill: !!pl, onLeft: a.offsetLeft, tf: pl && new DOMMatrix(pl.style.transform).m41, bg: a && getComputedStyle(a).backgroundColor }; });
  R.ok('public top bar has one highlight, sitting under the current link', pt.pill && Math.abs(pt.tf - pt.onLeft) < 1, JSON.stringify(pt));
  R.ok('the link itself has no background of its own (the highlight is the only one)', /rgba\(0, 0, 0, 0\)|transparent/.test(pt.bg), pt.bg);
  await pq.evaluate(() => { window.__t = []; const f = () => { const pl = document.querySelector('.pl-pill'); window.__t.push(new DOMMatrix(getComputedStyle(pl).transform).m41); if (window.__t.length < 60) requestAnimationFrame(f); }; f(); });
  await pq.click('#plinks a[href="#/pricing"]'); await pq.waitForTimeout(1000);
  const tt = await pq.evaluate(() => ({ xs: [...new Set(window.__t.map(Math.round))], to: document.querySelector('#plinks a.on').offsetLeft, now: new DOMMatrix(document.querySelector('.pl-pill').style.transform).m41 }));
  R.ok('clicking another link: the highlight glides there (in-between positions)', tt.xs.length >= 6 && Math.abs(tt.now - tt.to) < 1, tt.xs.length + ' positions');
  R.ok('public: no console errors', pb.errors.length === 0, pb.errors.slice(0, 2).join(' | '));
  // ---- the sidebar's first appearance ----
  const sd = await context(env, { role: 'customer', viewport: { width: 1280, height: 800 } }); const sp = await sd.newPage();
  await sp.goto(env.base + '/#/app', { waitUntil: 'commit' }); await sp.waitForSelector('.dr-i', { timeout: 9000 });
  const sa = await sp.evaluate(() => ({ cls: document.getElementById('app').className, side: getComputedStyle(document.querySelector('.dr')).animationName, item: getComputedStyle(document.querySelector('.dr-i')).animationName }));
  R.ok('the sidebar slides in once and its sections arrive one after another', /k-side/.test(sa.cls) && sa.side === 'sideIn' && sa.item === 'drIn', JSON.stringify(sa));
  await sp.waitForTimeout(2000);
  R.ok('afterwards nothing keeps animating', await sp.evaluate(() => !/k-side/.test(document.getElementById('app').className)));
  const late = await context(env, { role: 'customer', viewport: { width: 1280, height: 800 } }); await late.addInitScript(() => { window.__sk = []; });
  const q = await late.newPage(); await q.goto(env.base + '/#/app', { waitUntil: 'commit' }); await q.waitForTimeout(40);
  R.ok('a skeleton drawn while the session is confirmed starts invisible (a quick load never flashes grey blocks)', await q.evaluate(() => { const s = document.querySelector('#v .skp.late'); return !s || getComputedStyle(s).opacity === '0'; }));
  const rm = await env.browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  require('./support/mockdb.cjs').install(rm, { role: 'customer', signedIn: true, lang: 'ar', dark: false, rpc: {}, tables: {} }).then(async () => {
    const r = await rm.newPage(); await r.goto(env.base + '/#/app', { waitUntil: 'load' }); await r.waitForTimeout(1500);
    await r.click('#drawer a[href="#/app/support"]'); await r.waitForTimeout(200);
    R.ok('reduced motion: no build-in animation', await r.evaluate(() => !/pg-in/.test(document.getElementById('v').className)));
    for (const [n, cx] of [['sidebar navigation', c], ['site tabs', t], ['warm', wc], ['sidebar first draw', sd], ['early skeleton', late]]) R.ok(`${n}: no console errors`, cx.errors.length === 0, cx.errors.slice(0, 2).join(' | '));
    await env.stop(); R.done();
  });
})();
