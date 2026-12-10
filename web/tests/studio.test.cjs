// «جرّب الآن» on the landing page: the real site generator running in the page, in sandboxed frames.
// It must be a real generated site (not a picture), react to name/type/colour/design, stay isolated from the platform,
// never talk to the backend, survive a failed load, fit every screen, and hand the visitor's choice to the new-site page.
const { start, context, reporter } = require('./support/run.cjs');

const frames = (p) => p.frames().filter((f) => f !== p.mainFrame() && f.url() === 'about:srcdoc');
const front = (p) => p.evaluate(() => { const f = document.querySelector('#studio .stu-f.on'); return f ? { doc: f.srcdoc, idx: [...document.querySelectorAll('#studio .stu-f')].indexOf(f) } : null; });
const waitOn = (p) => p.waitForFunction(() => document.querySelectorAll('#studio .stu-f.on').length === 1 && !!document.querySelector('#studio .stu-f.on').srcdoc, null, { timeout: 9000 });
const show = async (p) => { await p.evaluate(() => document.getElementById('studio').scrollIntoView({ block: 'center' })); await waitOn(p); };

(async () => {
  const env = await start(); const R = reporter('studio');

  // ---- visitor, phone ----
  const c = await context(env, { signedIn: false, touch: true, viewport: { width: 390, height: 844 } });
  const bad = [];
  const p = await c.newPage();
  p.on('request', (r) => { const f = r.frame(); if (f && f !== p.mainFrame() && /sb\.test|supabase\.co|\/functions\/v1|\/rest\/v1/.test(r.url())) bad.push(r.url().slice(0, 90)); });
  await p.goto(env.base + '/', { waitUntil: 'load' });
  await p.waitForTimeout(700);
  const pre = await p.evaluate(() => ({ sec: !!document.getElementById('studio'), fr: document.querySelectorAll('#studio .stu-f').length, on: document.querySelectorAll('#studio .stu-f.on').length, sk: !!document.querySelector('#studio .stu-sk'), old: document.querySelectorAll('.demos, .demo').length, types: document.querySelectorAll('#studio .stu-ty button').length, cols: document.querySelectorAll('#studio .stu-co button').length }));
  R.ok('the landing page has the live studio (two frames, skeleton, 4 types, 6 colours) and the old static demo cards are gone', pre.sec && pre.fr === 2 && pre.sk && pre.types === 4 && pre.cols === 6 && pre.old === 0, JSON.stringify(pre));
  R.ok('nothing is drawn into the frame until the section is near the screen', pre.on === 0);

  await show(p);
  const first = await front(p);
  R.ok('a REAL generated site fills the frame (header, hero with the name, products, footer), animated background present', /<html/i.test(first.doc) && /متجر الورد/.test(first.doc) && /id="items"|id=items/.test(first.doc) && /data-animated-bg|bg-anim/.test(first.doc), `len ${first.doc.length}`);
  const inner = await frames(p)[0].evaluate(() => ({ h1: (document.querySelector('h1, .hero h1, .hb h1') || {}).textContent || '', sections: [...document.querySelectorAll('main > section, body > section, section')].length, w: document.documentElement.scrollWidth, vw: innerWidth }));
  R.ok('inside the frame the page itself renders (title text, sections) and does not scroll sideways', inner.sections >= 2 && inner.w <= inner.vw + 1, JSON.stringify(inner));
  const iso = await p.evaluate(() => { const f = document.querySelector('#studio .stu-f.on'); let rd = 'blocked'; try { rd = f.contentWindow.document ? 'READABLE' : 'blocked'; } catch (e) { rd = 'blocked'; } return { sb: f.getAttribute('sandbox'), rd, back: document.querySelector('#studio .stu-f:not(.on)').inert }; });
  R.ok('the frame is sandboxed with scripts only (no same-origin, no popups, no forms) and the page cannot read it', iso.sb === 'allow-scripts' && iso.rd === 'blocked', JSON.stringify(iso));
  R.ok('the hidden frame is inert (not focusable, not announced)', iso.back === true);
  R.ok('the frame never calls the backend (no Supabase or function request from inside it)', bad.length === 0, bad.join(' '));

  // ---- typing the name: debounced, the new page replaces the old one only after it has loaded ----
  const before = await front(p);
  await p.fill('#stuName', 'مخبز الأمل');
  await p.waitForFunction((i) => { const f = document.querySelector('#studio .stu-f.on'); return f && [...document.querySelectorAll('#studio .stu-f')].indexOf(f) !== i && /مخبز الأمل/.test(f.srcdoc); }, before.idx, { timeout: 6000 });
  const after = await front(p);
  R.ok('typing a name rebuilds the site with that name and swaps frames (no blank frame in between)', /مخبز الأمل/.test(after.doc) && after.idx !== before.idx);
  const blank = await p.evaluate(() => { let n = 0; const f = [...document.querySelectorAll('#studio .stu-f.on')]; return f.length; });
  R.ok('exactly one frame is visible after a swap', blank === 1);

  // ---- type, colour, design ----
  await p.tap('#studio .stu-ty button[data-ty="restaurant"]');
  await p.waitForFunction(() => /قائمة الطعام/.test((document.querySelector('#studio .stu-f.on') || {}).srcdoc || ''), null, { timeout: 6000 });
  const rest = await front(p);
  R.ok('choosing «مطعم» builds a restaurant site (menu section, its own layout)', /قائمة الطعام/.test(rest.doc));
  R.ok('the type buttons are a radio group and the chosen one is marked', await p.evaluate(() => [...document.querySelectorAll('#studio .stu-ty button')].map((b) => b.getAttribute('aria-checked') + ':' + b.dataset.ty).join()) === 'false:company,false:store,true:restaurant,false:landing');
  const ph = await p.evaluate(() => document.getElementById('stuName').placeholder);
  R.ok('the empty-name placeholder follows the type (restaurant example)', ph === 'مطعم السراج', ph);
  await p.tap('#studio .stu-co button[data-c="#ef4444"]');
  await p.waitForFunction(() => /ef4444/i.test((document.querySelector('#studio .stu-f.on') || {}).srcdoc || ''), null, { timeout: 6000 });
  R.ok('choosing a colour rebuilds the site in that colour', /ef4444/i.test((await front(p)).doc));
  const d0 = (await front(p)).doc; let changed = false;
  for (let i = 0; i < 4 && !changed; i++) {
    await p.tap('#stuShuf');
    await p.waitForTimeout(900);
    changed = (await front(p)).doc !== d0;
  }
  R.ok('«تصميم آخر» gives a different layout of the same business', changed);

  // ---- hostile text stays text ----
  await p.fill('#stuName', '<img src=x onerror="window.__pwn=1"><script>window.__pwn=2</script>');
  await p.fill('#stuDesc', '"><svg onload="window.__pwn=3">');
  await p.waitForFunction(() => /&lt;img/.test((document.querySelector('#studio .stu-f.on') || {}).srcdoc || ''), null, { timeout: 6000 }).catch(() => {});
  await p.waitForTimeout(600);
  const hostile = await p.evaluate(() => ({ pwn: window.__pwn, doc: (document.querySelector('#studio .stu-f.on') || {}).srcdoc || '' }));
  const live = await frames(p).find(Boolean).evaluate(() => ({ pwn: window.__pwn, img: document.querySelectorAll('img[onerror]').length, svg: document.querySelectorAll('svg[onload]').length })).catch(() => ({ pwn: 'x', img: -1, svg: -1 }));
  R.ok('markup typed into the name or description is shown as text and never runs (page or frame)', hostile.pwn === undefined && live.pwn === undefined && live.img === 0 && live.svg === 0 && !/<img src=x onerror/.test(hostile.doc), JSON.stringify(live));
  R.ok('the nodes are escaped in the generated document', /&lt;img/.test(hostile.doc));

  // ---- layout ----
  const lay = await p.evaluate(() => { const d = document.querySelector('#studio .stu-dev').getBoundingClientRect(); return { sw: document.documentElement.scrollWidth, vw: innerWidth, l: Math.round(d.left), r: Math.round(d.right), w: Math.round(d.width), h: Math.round(d.height) }; });
  R.ok('phone: no sideways scroll, the device frame is inside the screen and tall like a phone', lay.sw <= lay.vw && lay.l >= 0 && lay.r <= lay.vw && lay.h > lay.w * 1.8, JSON.stringify(lay));
  const tgt = await p.evaluate(() => [...document.querySelectorAll('#studio .stu-ty button, #studio .stu-act .btn, #studio .stu-co button')].map((b) => { const r = b.getBoundingClientRect(); return Math.round(Math.min(r.height, r.width)); }));
  R.ok('phone: every control is at least 44px to tap', Math.min(...tgt) >= 44, 'smallest ' + Math.min(...tgt));
  R.ok('no console errors on the visitor page', c.errors.length === 0, c.errors.slice(0, 2).join(' | '));

  // ---- the choice travels to the sign-up / new-site page ----
  const go = await p.evaluate(() => document.getElementById('stuGo').getAttribute('href'));
  R.ok('visitor: the call to action goes to sign-up', go === '#/signup');
  await p.fill('#stuName', 'مخبز الأمل'); await p.fill('#stuDesc', 'خبز طازج كل صباح');
  await p.tap('#studio .stu-ty button[data-ty="store"]');
  await p.evaluate(() => document.getElementById('stuGo').click());
  const saved = await p.evaluate(() => JSON.parse(sessionStorage.getItem('ibk.studio') || 'null'));
  R.ok('clicking it remembers type, name and description (session only)', saved && saved.ty === 'store' && saved.name === 'مخبز الأمل' && saved.desc === 'خبز طازج كل صباح', JSON.stringify(saved));
  await c.close();

  // ---- signed-in customer: the AI chat gets a first message; the form gets type, name and idea ----
  const u = await context(env, { role: 'customer', touch: true, viewport: { width: 390, height: 844 } });
  const q = await u.newPage();
  await q.goto(env.base + '/', { waitUntil: 'load' }); await q.waitForTimeout(500);
  R.ok('signed in: the call to action goes straight to the new-site page', await q.evaluate(() => document.getElementById('stuGo').getAttribute('href')) === '#/app/new');
  await q.evaluate(() => sessionStorage.setItem('ibk.studio', JSON.stringify({ ty: 'restaurant', name: 'مطعم الريف', desc: 'مشويات على الفحم', t: Date.now() })));
  await q.evaluate(() => { location.hash = '#/app/new'; });
  await q.waitForSelector('form[data-form="nsmsg"] textarea[name="m"]', { timeout: 9000 });
  await q.waitForTimeout(400);
  const msg = await q.evaluate(() => document.querySelector('form[data-form="nsmsg"] textarea[name="m"]').value);
  R.ok('the new-site chat starts with a message built from the visitor\'s choice (not sent automatically)', /مطعم/.test(msg) && /مطعم الريف/.test(msg) && /مشويات على الفحم/.test(msg), msg);
  R.ok('the choice is used once (cleared afterwards)', await q.evaluate(() => sessionStorage.getItem('ibk.studio')) === null);
  await q.evaluate(() => sessionStorage.setItem('ibk.studio', JSON.stringify({ ty: 'store', name: 'x', t: Date.now() - 7 * 36e5 })));
  await q.evaluate(() => { location.hash = '#/app'; }); await q.waitForTimeout(300);
  await q.evaluate(() => { location.hash = '#/app/new'; }); await q.waitForTimeout(700);
  R.ok('a choice older than six hours is ignored', await q.evaluate(() => document.querySelector('form[data-form="nsmsg"] textarea[name="m"]').value) === '');
  R.ok('no console errors in the app after hand-over', u.errors.length === 0, u.errors.slice(0, 2).join(' | '));
  await u.close();

  // ---- desktop, dark, English ----
  const d = await context(env, { signedIn: false, viewport: { width: 1280, height: 860 }, dark: true, lang: 'en' });
  const dp = await d.newPage();
  await dp.goto(env.base + '/', { waitUntil: 'load' }); await dp.waitForTimeout(600);
  await show(dp);
  const en = await dp.evaluate(() => ({ h: document.querySelector('#studio h2').textContent, name: document.querySelector('label[for=stuName]').textContent, go: document.getElementById('stuGo').textContent.trim(), doc: document.querySelector('#studio .stu-f.on').srcdoc.slice(0, 300), sw: document.documentElement.scrollWidth, vw: innerWidth, dir: document.documentElement.dir }));
  R.ok('English: copy and the generated site are English and left-to-right', /Try it now/.test(en.h) && en.name === 'Your business name' && /Build my site/.test(en.go) && /lang="en"/.test(en.doc) && en.dir === 'ltr', JSON.stringify({ h: en.h, go: en.go, dir: en.dir }));
  const lay2 = await dp.evaluate(() => { const a = document.querySelector('#studio .stu-ctl').getBoundingClientRect(), b = document.querySelector('#studio .stu-dev').getBoundingClientRect(); return { sideBySide: Math.abs(a.top - b.top) < 400 && (a.right <= b.left + 2 || b.right <= a.left + 2), h: Math.round(b.height) }; });
  R.ok('desktop: controls and phone sit side by side, no sideways scroll', lay2.sideBySide && en.sw <= en.vw, JSON.stringify(lay2));
  R.ok('desktop English: no console errors', d.errors.length === 0, d.errors.slice(0, 2).join(' | '));
  await d.close();

  // ---- the generator chunk cannot load: a calm message, no uncaught error, the page keeps working ----
  const f = await context(env, { signedIn: false, viewport: { width: 390, height: 844 } });
  await f.route(/\/assets\/gen\.[0-9a-f]+\.js/, (r) => r.abort());
  f.allowFail.push(/\/assets\/gen\.[0-9a-f]+\.js/);   // broken on purpose
  // the loader reloads the page once when a chunk is missing (self-heal after a deploy); mark that reload as already used to test a permanent failure
  await f.addInitScript(() => { try { sessionStorage.setItem('ibk-reload', '1'); } catch (e) {} });
  const fp = await f.newPage();
  const uncaught = [];
  fp.on('pageerror', (e) => { if (!/Failed to read the 'serviceWorker' property/.test(e.message)) uncaught.push(e.message); });
  await fp.goto(env.base + '/', { waitUntil: 'load' }); await fp.waitForTimeout(500);
  await fp.evaluate(() => document.getElementById('studio').scrollIntoView({ block: 'center' }));
  await fp.waitForFunction(() => { const e = document.querySelector('#studio .stu-err'); return e && !e.hidden; }, null, { timeout: 9000 });
  const msgErr = await fp.evaluate(() => document.querySelector('#studio .stu-err').textContent.trim());
  R.ok('if the generator cannot load, the studio says so in plain words', /تعذّر/.test(msgErr), msgErr);
  R.ok('...and nothing is thrown, and the rest of the page still works', uncaught.length === 0 && await fp.evaluate(() => !!document.querySelector('.hero h1')), uncaught.join(' | '));
  await f.close();

  await env.stop(); R.done();
})();
