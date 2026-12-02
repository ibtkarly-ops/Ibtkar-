"use strict";
// The optimized build (scripts/build.mjs) loads parts of the app only when needed. On public/ (one file) everything is
// already there, so the same checks must also pass — they describe behaviour, not files.
const { launch } = require('./mock');
let fails = 0; const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n); if (!c) fails++; };
const built = !!process.env.IBK_HTTP;
(async () => {
  // 1) a visitor on the home page: no dashboard/admin code, Arabic only
  let h = await launch({ role: 'customer', signedIn: false, viewport: { width: 1280, height: 800 } });
  const got = []; h.page.on('request', (r) => { const m = /\/assets\/(\w+)\.[0-9a-f]{10}\.js$/.exec(r.url()); if (m) got.push(m[1]); });
  await h.open('#/login'); await h.page.waitForTimeout(1200);
  if (built) check('login page: core only', got.includes('core') && !['gen', 'dash', 'admin', 'en'].some((c) => got.includes(c)));
  // genSite used synchronously before its part has loaded (e.g. from the console or an old code path) still works
  const html = await h.page.evaluate(() => genSite({ name: 'x', type: 'store', lang: 'ar', desc: 'y' }));
  check('genSite works synchronously', /<!doctype html>/i.test(html) && /ibtikar-tpl/.test(html));
  if (built) check('…by loading its part on the spot', got.includes('gen'));
  await h.open('#/'); await h.page.waitForTimeout(1200);
  if (built) check('visitor never loads dashboard/admin code', !got.includes('dash') && !got.includes('admin') && !got.includes('en'));
  // switching to English loads the English texts first, then renders
  await h.page.click('#langbtn'); await h.page.waitForTimeout(800);
  check('EN switch renders English', /Featured service|Turn your idea/.test(await h.page.locator('#v').innerText()) && (await h.page.locator('#langbtn').innerText()).trim() === 'ع');
  if (built) check('English texts loaded on demand', got.includes('en'));
  await h.page.click('#langbtn'); await h.page.waitForTimeout(600);
  check('back to Arabic', /خدمتنا الأبرز|حوّل فكرتك/.test(await h.page.locator('#v').innerText()));
  check('no page errors (visitor)', h.errors.length === 0 || (console.log(h.errors), false));
  await h.close();

  // 2) English visitor straight away: first paint is already English (no keys like "h1a" leak)
  h = await launch({ role: 'customer', signedIn: false, lang: 'en' });
  await h.open('#/pricing'); await h.page.waitForTimeout(1500);
  const t = await h.page.locator('body').innerText();
  check('English first render, no raw keys', /Pricing/.test(t) && !/\bperMo\b|\bh1a\b|\bchoose\b/.test(t));
  await h.close();

  // 3) admin: dashboard + admin parts, contract view (admin -> dash dependency)
  h = await launch({ role: 'super_admin' });
  await h.open('#/admin'); await h.page.waitForTimeout(1500);
  check('admin dashboard renders', (await h.page.locator('#v').innerText()).length > 50);
  await h.open('#/admin/contracts'); await h.page.waitForTimeout(1200);
  check('admin contracts renders', (await h.page.locator('#v').innerText()).length > 20);
  await h.open('#/app'); await h.page.waitForTimeout(1200);
  check('customer area renders for admin too', (await h.page.locator('#v').innerText()).length > 20);
  check('no page errors (admin)', h.errors.length === 0 || (console.log(h.errors), false));
  await h.close();

  if (built) {
    // 4) a page opened before a deploy asks for a part that no longer exists: it reloads once instead of breaking
    h = await launch({ role: 'customer' });
    await h.page.route(/\/assets\/dash\.[0-9a-f]+\.js$/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>spa</title>' }));
    let navs = 0; h.page.on('framenavigated', (f) => { if (f === h.page.mainFrame()) navs++; });
    await h.open('#/app'); await h.page.waitForTimeout(2500);
    check('missing part after a deploy -> one reload, no loop', navs >= 2 && navs <= 3);
    await h.close();
  }
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 2 : 0);
})();
