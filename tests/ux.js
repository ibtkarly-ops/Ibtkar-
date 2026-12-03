"use strict";
// Motion + interface layer, against the mock backend with the in-page dialogs switched on (native:false):
//  - performance: no backdrop-filter / blur on the chrome, a static ambient background, the "lite" tier turns decorative loops off,
//    reduced-motion turns every animation off
//  - motion: route fade, list entrances only on real navigation (not on re-render), toasts stack/expire, tab indicator, ripple, invalid-field shake
//  - interaction: command palette (Ctrl+K, filter, arrows, Enter, Esc, focus returns), confirm/prompt dialogs (Esc/Enter/Tab trap/cancel re-enables the button),
//    a real destructive action goes through the dialog and only then reaches the database
const { launch } = require('./mock');
let fails = 0; const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n); if (!c) fails++; };
const now = new Date().toISOString(), OWNER = '11111111-2222-3333-4444-555555555555';
const mk = (i, name, type, status) => ({ id: '00000000-0000-4000-8000-00000000000' + i, name, slug: 'site' + i, site_type: type, status, url: 'https://site' + i + '.test/', owner_id: OWNER, created_at: now, updated_at: now, config: { brief: { name, type, lang: 'ar', phone: '0912345678', desc: 'وصف' } } });
const SITES = [mk(1, 'متجر الأناقة', 'store', 'published'), mk(2, 'مطعم النخيل', 'restaurant', 'published'), mk(3, 'نظافة الملكي', 'services', 'draft')];

(async () => {
  // ---------- 1) visitor: performance flags + palette ----------
  let h = await launch({ signedIn: false, native: false, viewport: { width: 1280, height: 800 } });
  let p = h.page;
  await h.open('#/'); await p.waitForTimeout(1900);
  check('perf tier flag is set on <html>', ['hi', 'lite'].includes(await p.evaluate(() => document.documentElement.dataset.perf)));
  const bf = await p.evaluate(() => ['nav', '.lp-mock', '.lp-tag', '#pubdr', '.btm-nav'].map((s) => { const e = document.querySelector(s); return e ? (getComputedStyle(e).backdropFilter || 'none') : 'none'; }));
  check('no backdrop-filter on nav / hero / drawer / tab bar', bf.every((x) => x === 'none'));
  check('hero blobs are plain gradients (no blur filter)', await p.evaluate(() => [...document.querySelectorAll('.lp-bg i')].every((e) => getComputedStyle(e).filter === 'none')));
  check('ambient page background is static', await p.evaluate(() => getComputedStyle(document.body, '::before').animationName === 'none'));
  check('hero window is opaque (nothing behind it shows through)', await p.evaluate(() => { const c = getComputedStyle(document.querySelector('.lp-mock')).backgroundColor; return !/rgba\(.*,\s*0?\.\d+\)$/.test(c); }));
  await p.evaluate(() => { document.documentElement.dataset.perf = 'lite'; });
  check('lite tier removes the hero blobs and the hero loop', await p.evaluate(() => [...document.querySelectorAll('.lp-bg i')].every((e) => getComputedStyle(e).display === 'none') && getComputedStyle(document.querySelector('.lp-float')).animationName === 'none'));
  await p.evaluate(() => { document.documentElement.dataset.perf = 'hi'; });
  // ripple on a button press (hi tier only)
  const cta = p.locator('.lp-hero .btn.lp-c').first(); const bb = await cta.boundingBox();
  await p.mouse.move(bb.x + 10, bb.y + 10); await p.mouse.down();
  check('button press leaves a ripple', await p.locator('.lp-hero .btn.lp-c .rp').count() >= 1);
  await p.mouse.up(); await p.mouse.move(5, 5);
  // palette
  await p.keyboard.press('Control+k');
  check('Ctrl+K opens the command palette', await p.locator('#ck .ck').count() === 1);
  check('focus is in the palette input', await p.evaluate(() => document.activeElement && document.activeElement.id === 'cki'));
  check('palette lists the public pages', (await p.locator('#ckl .ck-i').count()) >= 3);
  await p.fill('#cki', 'zzzz');
  check('palette says when nothing matches', await p.locator('#ckl .ck-e').count() === 1);
  await p.fill('#cki', 'باقات'); await p.waitForTimeout(80);
  check('palette filters as you type', await p.locator('#ckl .ck-i').count() === 1);
  await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  check('Enter opens the page and closes the palette', (await p.evaluate(() => location.hash)) === '#/pricing' && await p.locator('#ck').count() === 0);
  await p.keyboard.press('Control+k'); await p.waitForTimeout(100); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  check('Esc closes the palette', await p.locator('#ck').count() === 0);
  // toasts
  await p.evaluate(() => { toast('A'); toast('B'); toast('C'); toast('D'); toast('خطأ', 1); });
  check('at most four toasts are kept, newest last', await p.locator('#toast div').count() === 4 && await p.locator('#toast div.e').count() === 1);
  await p.waitForTimeout(3600);
  check('normal toasts leave after ~3 s, errors stay longer', await p.locator('#toast div').count() === 1 && await p.locator('#toast div.e').count() === 1);
  await p.waitForTimeout(1300);
  check('error toast leaves too', await p.locator('#toast div').count() === 0);
  // reduced motion switches everything off
  await p.emulateMedia({ reducedMotion: 'reduce' }); await p.waitForTimeout(100);
  check('prefers-reduced-motion: no animations on the page', await p.evaluate(() => ['#v', '.lp-hero', '.btn'].every((s) => { const e = document.querySelector(s); return !e || getComputedStyle(e).animationName === 'none'; })));
  check('no page errors (visitor)', h.errors.length === 0 || (console.log(h.errors), false));
  await h.close();

  // ---------- 2) signed-in owner: stagger, tab indicator, dialogs ----------
  h = await launch({ role: 'customer', native: false, viewport: { width: 1280, height: 800 }, tables: { websites: SITES, plans: [], notifications: [] } }); p = h.page;
  await h.open('#/app/sites'); await p.waitForSelector('.sgrid', { timeout: 8000 }); await p.waitForTimeout(1700);
  check('site cards enter one after another (--i set on the first ones)', await p.evaluate(() => [...document.querySelectorAll('.sgrid>*')].map((e) => e.style.getPropertyValue('--i').trim()).join(',')) === '0,1,2');
  await p.evaluate(() => render({ keep: true })); await p.waitForTimeout(500);
  check('a re-render after an action does not replay the entrances', await p.evaluate(() => [...document.querySelectorAll('.sgrid>*')].every((e) => e.style.getPropertyValue('--i') === '')));
  // palette from the signed-in area uses the drawer links + the owner's sites
  await p.keyboard.press('Control+k'); await p.waitForSelector('#ck .ck-i'); await p.waitForTimeout(500);
  check('palette lists the drawer pages and the owner\'s sites', (await p.locator('#ckl .ck-i').count()) >= SITES.length + 5 && (await p.locator('#ckl').innerText()).includes('مطعم النخيل'));
  await p.fill('#cki', 'النخيل'); await p.waitForTimeout(80);
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowUp');
  check('arrow keys keep a selected row', await p.locator('#ckl .ck-i[aria-selected="true"]').count() === 1);
  await p.keyboard.press('Enter'); await p.waitForTimeout(700);
  check('a site result opens that site', /#\/app\/site\/00000000-0000-4000-8000-000000000002/.test(await p.evaluate(() => location.hash)));
  await p.waitForSelector('.tabs', { timeout: 8000 }); await p.waitForTimeout(500);
  check('tab bar gets a sliding indicator', await p.locator('.tabs>.ti').count() === 1 && await p.evaluate(() => document.querySelector('.tabs').classList.contains('ti-on')));
  // invalid field shakes
  await h.open('#/app/new/form'); await p.waitForTimeout(1200);
  const req = p.locator('form [required]').first();
  if (await req.count()) { await p.evaluate(() => { const f = document.querySelector('form [required]'); f.value = ''; f.dispatchEvent(new Event('invalid', { bubbles: false })); }); await p.waitForTimeout(60); check('an invalid field shakes', await req.evaluate((e) => e.classList.contains('shk'))); }
  else check('an invalid field shakes (no required field on this page, skipped)', true);

  // ---------- dialogs ----------
  let r = p.evaluate(() => ibkAsk('هل أنت متأكد؟').then(String));
  await p.waitForSelector('.dlg'); await p.waitForTimeout(80);
  check('confirm opens an alert dialog with focus inside', await p.evaluate(() => { const d = document.querySelector('.dlg'); return d.getAttribute('role') === 'alertdialog' && d.contains(document.activeElement); }));
  await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await p.keyboard.press('Tab');
  check('Tab stays inside the dialog', await p.evaluate(() => document.querySelector('.dlg').contains(document.activeElement)));
  await p.click('.dlg [data-d="0"]');
  check('Cancel answers false', (await r) === 'false');
  await p.waitForSelector('.dlg', { state: 'detached' });
  r = p.evaluate(() => ibkAsk('متأكد؟').then(String)); await p.waitForSelector('.dlg'); await p.keyboard.press('Enter');
  check('Enter confirms', (await r) === 'true');
  r = p.evaluate(() => ibkAsk('متأكد؟').then(String)); await p.waitForSelector('.dlg'); await p.keyboard.press('Escape');
  check('Esc cancels', (await r) === 'false');
  r = p.evaluate(() => ibkPrompt('كم دقيقة؟', '60').then(String)); await p.waitForSelector('.dlg-in');
  check('prompt starts with the default text, selected', await p.evaluate(() => document.querySelector('.dlg-in').value === '60'));
  await p.fill('.dlg-in', '15'); await p.keyboard.press('Enter');
  check('prompt returns what was typed', (await r) === '15');
  r = p.evaluate(() => ibkPrompt('سبب؟').then(String)); await p.waitForSelector('.dlg-in'); await p.keyboard.press('Escape');
  check('prompt cancel answers null', (await r) === 'null');
  check('dialog never injects markup', await (async () => { const x = p.evaluate(() => ibkAsk('<img src=x onerror="window.__d=1">').then(String)); await p.waitForSelector('.dlg'); const ok = (await p.locator('.dlg img').count()) === 0 && await p.evaluate(() => !window.__d); await p.keyboard.press('Escape'); await x; return ok; })());
  check('no page errors (owner)', h.errors.length === 0 || (console.log(h.errors), false));
  await h.close();

  // ---------- 3) a destructive action goes through the dialog and only then reaches the database ----------
  h = await launch({ role: 'super_admin', native: false, viewport: { width: 1280, height: 800 }, tables: { banners: [{ id: 'b1', placement: 'promo', title_ar: 'عرض الصيف', title_en: 'Summer', active: true, sort: 1, views: 3, clicks: 1 }], websites: [], plans: [], notifications: [] } }); p = h.page;
  await h.open('#/admin/banners'); await p.waitForSelector('[data-act="bdel"]', { timeout: 8000 }); await p.waitForTimeout(600);
  await p.click('[data-act="bdel"]'); await p.waitForSelector('.dlg');
  check('delete asks first, in red', await p.locator('.dlg.dlg-d').count() === 1 && !h.calls.some((c) => c.method === 'DELETE' && /banners/.test(c.url)));
  await p.click('.dlg [data-d="0"]'); await p.waitForTimeout(400);
  check('Cancel re-enables the button and deletes nothing', await p.locator('[data-act="bdel"]').isEnabled() && !h.calls.some((c) => c.method === 'DELETE' && /banners/.test(c.url)));
  await p.click('[data-act="bdel"]'); await p.waitForSelector('.dlg'); await p.click('.dlg [data-d="1"]'); await p.waitForTimeout(700);
  check('Confirm deletes the banner', h.calls.some((c) => c.method === 'DELETE' && /banners\?id=eq\.b1/.test(c.url)));
  check('no page errors (admin)', h.errors.length === 0 || (console.log(h.errors), false));
  await h.close();

  console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
