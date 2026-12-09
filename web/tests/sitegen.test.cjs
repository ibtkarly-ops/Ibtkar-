// What a visitor of a PUBLISHED customer site can actually do: the cart, search, discount codes, booking, and the
// contact links - exercised in Chromium over a mocked backend. Each block pins a bug that once shipped.
const { start, reporter } = require('./support/run.cjs');
const { mount, genDocs } = require('./support/site.cjs');

const ITEMS_AR = [
  'قميص قطني|45 د.ل|قميص مريح للصيف',
  'حذاء رياضي|120 د.ل|خفيف ومريح',
  'أسنان صناعية|١٬٢٥٠ د.ل|طقم كامل',
  'عطر|١٢٫٥ د.ل|رائحة هادئة',
].join('\n');
const ITEMS_EN = 'Cotton shirt|45 LYD|Comfortable\nSneakers|120 LYD|Light';
const SVC_AR = 'قص شعر|30 د.ل|قص احترافي|٣٠\nصبغة|90 د.ل|ألوان متعددة|90';
const REST_AR = '🍔 برجر لحم|18 د.ل|لحم طازج\nبيتزا|22 د.ل|جبنة';
const TYPES = ['store', 'company', 'services', 'restaurant', 'clinic', 'portfolio', 'blog', 'landing', 'education', 'other'];
const COUPON_KEYS = ['cphone', 'ccode', 'capply', 'cdisc', 'cerr', 'cerr_expired', 'cerr_exhausted', 'cerr_used', 'cerr_min', 'cerr_needs_phone', 'cnet', 'closeb', 'rmv', 'qinc', 'qdec', 'totalp'];

// Owner-typed text that tries to get out of its place: quotes, tags, a script and image handlers (each carries a marker saying which field ran).
const mark = (k) => `(window.__pwn=window.__pwn?window.__pwn.concat('${k}'):['${k}'])`;
const X = (k) => `"><svg onload="${mark(k)}"></svg><img src=x onerror="${mark(k)}"><script>${mark(k)}</scr` + `ipt>'`;
const JOE = 'Joe\'s "Special" <b>x</b>';
const EVIL = {
  name: 'Zed\'s "Shop" ' + X('name'), desc: X('desc'), addr: X('addr'), hours: X('hours'), tag: X('tag'), usp: X('usp'), notes: X('notes'),
  banner: X('banner'), email: 'a@b.co' + X('email'), phone: '0912345678' + X('phone'), wa: '0912345678' + X('wa'),
  ig: X('ig'), fb: X('fb'), tt: X('tt'), tg: X('tg'), logo: X('logo'), cur: 'LYD' + X('cur'),
  custom_css: 'body{color:red}</style><script>' + mark('css') + '</scr' + 'ipt>',
  copy: {
    items_title: X('items_title'), about: X('about'), why: [{ t: X('why_t'), d: X('why_d') }], highlights: [X('hl')], hero: { t: X('hero_t'), s: X('hero_s') },
    sections: [
      { type: 'stats', title: X('s_title'), items: [{ v: X('s_v'), l: X('s_l') }] },
      { type: 'pricing', title: 'p', items: [{ n: X('p_n'), p: X('p_p'), d: X('p_d'), f: [X('p_f')] }] },
      { type: 'list', title: 'l', items: [X('l_i')] },
      { type: 'cta', title: X('c_t'), body: X('c_b') },
    ],
  },
  items: [JOE + '|10 د.ل|desc ' + X('i_d1'), 'Back\\slash &amp; <i>y</i>|20 د.ل|' + X('i_d2'), X('i_n3') + '|5 د.ل|plain'].join('\n'),
};
// Long owner text: a business name of 70 characters, and values with no spaces (a pasted link, an e-mail address).
const LONG_NAME = 'مؤسسة النور الذهبي للتجارة العامة والمقاولات والخدمات اللوجستية المتكاملة';
const tok = (n, c = 'x') => c.repeat(n);
const URLISH = 'https://example.com/' + tok(70, 'a') + '/page?x=' + tok(20, '1');
const LONG_TEXT = {
  name: LONG_NAME, desc: URLISH + ' ' + URLISH, addr: tok(90, 'b'), hours: tok(80, 'h'), tag: tok(70, 't'), usp: tok(70, 'u') + '\n' + LONG_NAME,
  email: tok(60, 'e') + '@' + tok(40, 'd') + '.com', banner: tok(100, 'n'), ig: 'instagram.com/' + tok(60, 'i'),
  items: [tok(60, 'ن') + '|1234567.50 د.ل|' + URLISH, LONG_NAME + '|12 د.ل|' + tok(80, 'd'), 'عادي|5 د.ل|وصف'].join('\n'),
};

(async () => {
  const env = await start(); const R = reporter('sitegen');
  // a block that cannot finish is a failure of that block, not a crash that hides the other results
  const block = async (name, fn) => { try { await fn(); } catch (e) { R.ok(name + ' (did not finish)', false, String(e.message).split('\n')[0].slice(0, 160)); } };
  const specs = [
    { key: 'shop', type: 'store', over: { items: ITEMS_AR } },
    { key: 'shopDigits', type: 'store', over: { items: ITEMS_AR, phone: '٠٩١٢٣٤٥٦٧٨', wa: '٠٩١٢٣٤٥٦٧٨' } },
    { key: 'shopEn', type: 'store', lang: 'en', over: { items: ITEMS_EN } },
    { key: 'shopMixed', type: 'store', over: { items: 'قميص|45 د.ل|قميص مريح\nخدمة خاصة||السعر عند الطلب' } },
    { key: 'shopMixedEn', type: 'store', lang: 'en', over: { items: 'Shirt|45 LYD|Comfortable\nSpecial order||Price on request' } },
    { key: 'svc', type: 'services', over: { items: SVC_AR, bk_from: '٠٩:٠٠', bk_to: '١٧:٠٠', bk_step: '٣٠', bk_quote: true } },
    { key: 'social', type: 'company', over: { ig: 'instagram.com/ibtkar', fb: 'www.facebook.com/ibtkar.ly', tt: '@ibtkar', tg: 'https://t.me/ibtkar' } },
    { key: 'rest', type: 'restaurant', over: { items: REST_AR, bk_tbl: 90 } },
    { key: 'restEn', type: 'restaurant', lang: 'en', over: { items: 'Burger|18 LYD|Beef', bk_tbl: 90 } },
  ];
  for (const t of TYPES) for (const l of ['ar', 'en']) specs.push({ key: t + '-' + l, type: t, lang: l });
  specs.push({ key: 'evilShop', type: 'store', over: EVIL }, { key: 'evilEn', type: 'store', lang: 'en', over: EVIL },
    { key: 'evilSvc', type: 'services', over: Object.assign({}, EVIL, { items: JOE + '|30 د.ل|desc|30\n' + X('s2') + '|10 د.ل|x|15', bk_quote: true }) });
  for (const t of TYPES) specs.push({ key: 'long-' + t, type: t, over: Object.assign({}, LONG_TEXT, t === 'restaurant' ? { bk_tbl: 90 } : {}) });
  const docs = await genDocs(env, specs);
  R.ok('every sample site was generated', Object.values(docs).every((d) => typeof d === 'string' && !d.startsWith('ERR')), Object.entries(docs).filter(([, d]) => d.startsWith('ERR')).map(([k, d]) => k + ':' + d).join(' '));

  // ---- the generator: numbers typed on an Arabic keyboard ----
  R.ok('phone typed in Arabic digits still gets WhatsApp and call links', /https:\/\/wa\.me\/218912345678/.test(docs.shopDigits) && /href="tel:\+218912345678"/.test(docs.shopDigits));
  R.ok('...and the shop keeps its cart (no WhatsApp number used to mean no ordering at all)', /id="cart-send"/.test(docs.shopDigits));
  const data = (html) => { const m = /<script[^>]*id="site-data"[^>]*>([\s\S]*?)<\/script>/.exec(html); return m ? JSON.parse(m[1]) : null; };
  R.ok('booking hours typed in Arabic digits still switch booking on', !!(data(docs.svc) || {}).book, JSON.stringify((data(docs.svc) || {}).book || null).slice(0, 80));
  {
    const links = [...docs.social.matchAll(/href="(https:\/\/(?:instagram\.com|www\.facebook\.com|facebook\.com|tiktok\.com|t\.me)[^"]*)"/g)].map((m) => m[1]);
    const want = ['https://instagram.com/ibtkar', 'https://www.facebook.com/ibtkar.ly', 'https://tiktok.com/@ibtkar', 'https://t.me/ibtkar'];
    R.ok('social links pasted without https:// or typed as @name become working links', want.every((w) => links.includes(w)), links.join(' ').slice(0, 220));
  }
  R.ok('service minutes typed in Arabic digits are read (٣٠ -> 30)', ((data(docs.svc) || {}).items || []).some((i) => i.n === 'قص شعر' && i.m === 30), JSON.stringify(((data(docs.svc) || {}).items || [])[0] || null).slice(0, 100));
  for (const [k, label] of [['shop', 'Arabic'], ['shopEn', 'English']])
    R.ok(`${label} site carries every label the cart and discount box read`, COUPON_KEYS.every((key) => docs[k].includes('"' + key + '"')), COUPON_KEYS.filter((key) => !docs[k].includes('"' + key + '"')).join(','));

  // ---- the cart on a shop ----
  await block('shop cart', async () => {
    const m = await mount(env.browser, 'shop', docs.shop, { lang: 'ar' }); const p = m.page;
    const add = p.locator('#items-list .add:not(.so)');
    R.ok('empty cart: the send button is not a dead "#" link', (await p.getAttribute('#cart-send', 'href')) === null && (await p.getAttribute('#cart-send', 'aria-disabled')) === 'true');
    R.ok('cart button and close button are named in the site language', (await p.getAttribute('#cart-btn', 'aria-label')) === 'سلة الطلب' && (await p.getAttribute('#cart-x', 'aria-label')) === 'إغلاق', (await p.getAttribute('#cart-btn', 'aria-label')) + ' / ' + (await p.getAttribute('#cart-x', 'aria-label')));
    R.ok('the cart is a modal dialog', (await p.getAttribute('#cart', 'aria-modal')) === 'true' && (await p.getAttribute('#cart', 'aria-labelledby')) === 'cart-t');

    // search ignores hamza / ta marbuta spellings and word order
    const shown = () => p.locator('#items-list .item').count();
    const all = await shown();
    await p.fill('#q', 'اسنان'); R.ok('search "اسنان" finds "أسنان صناعية"', (await shown()) === 1, String(await shown()));
    await p.fill('#q', 'صناعيه اسنان'); R.ok('search ignores ta marbuta and word order', (await shown()) === 1, String(await shown()));
    await p.fill('#q', 'قميص'); R.ok('plain search still works', (await shown()) === 1);
    await p.fill('#q', 'zzzz'); R.ok('search with no match lists nothing', (await shown()) === 0);
    await p.fill('#q', ''); R.ok('clearing search restores the list', (await shown()) === all, `${await shown()}/${all}`);

    // prices with Arabic digits and separators add up
    await p.locator('#items-list .add[data-n="أسنان صناعية"]').click(); await p.locator('#items-list .add[data-n="عطر"]').click();
    await p.click('#cart-btn'); await p.waitForTimeout(350);
    R.ok('Arabic-digit prices with separators are summed (١٬٢٥٠ + ١٢٫٥)', /1262\.5/.test(await p.textContent('#cart-total')), await p.textContent('#cart-total'));
    R.ok('the send link is a WhatsApp link once the cart has items', /^https:\/\/wa\.me\/218912345678\?text=/.test((await p.getAttribute('#cart-send', 'href')) || ''));

    // keyboard: focus enters the dialog, stays inside, and comes back
    R.ok('opening the cart moves focus to its close button', (await p.evaluate(() => document.activeElement && document.activeElement.id)) === 'cart-x');
    let outside = 0;
    for (let i = 0; i < 14; i++) { await p.keyboard.press('Tab'); if (!(await p.evaluate(() => document.getElementById('cart').contains(document.activeElement)))) outside++; }
    R.ok('Tab never leaves the open cart', outside === 0, String(outside));
    await p.locator('#cart-x').focus(); await p.keyboard.press('Shift+Tab');
    R.ok('Shift+Tab from the first control wraps to the last', (await p.evaluate(() => document.getElementById('cart').contains(document.activeElement))) && (await p.evaluate(() => document.activeElement.id)) !== 'cart-x');
    // a quantity button keeps focus after the list is rebuilt
    const plus = p.locator('#cart-list [data-q="1"]').first();
    await plus.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
    const after = await p.evaluate(() => { const a = document.activeElement; return { q: a && a.getAttribute && a.getAttribute('data-q'), inList: !!(a && a.closest && a.closest('#cart-list')) }; });
    R.ok('pressing + with the keyboard keeps focus on that button', after.inList && after.q === '1', JSON.stringify(after));
    R.ok('...and the quantity went up', (await p.locator('#cart-list .qt span').first().textContent()) === '2');
    await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    R.ok('Escape closes the cart and returns focus to the cart button', !(await p.evaluate(() => document.getElementById('cart').classList.contains('on'))) && (await p.evaluate(() => document.activeElement && document.activeElement.id)) === 'cart-btn', await p.evaluate(() => document.activeElement && document.activeElement.id));

    // discount box: no "undefined" anywhere, and the discount reads properly
    await p.click('#cart-btn'); await p.waitForTimeout(300);
    const box = await p.evaluate(() => ({ apply: document.getElementById('cart-cpb').textContent, ph: document.getElementById('cart-phone').placeholder, cp: document.getElementById('cart-cp').placeholder, shown: !document.getElementById('cart-cpw').hidden }));
    R.ok('discount box is shown with real labels', box.shown && box.apply === 'تطبيق' && box.ph && box.cp && !/undefined/.test(box.ph + box.cp), JSON.stringify(box));
    await p.fill('#cart-phone', '٠٩١٢٣٤٥٦٧٨'); await p.fill('#cart-cp', 'welcome'); await p.click('#cart-cpb'); await p.waitForTimeout(500);
    R.ok('applying a code says "الخصم: -5 د.ل"', (await p.textContent('#cart-cpm')) === 'الخصم: -5 د.ل', await p.textContent('#cart-cpm'));
    const couponCall = m.log.bookings.find((b) => b.op === 'coupon');
    R.ok('the phone sent with the code uses Latin digits', !!couponCall && couponCall.phone === '0912345678', couponCall && couponCall.phone);
    R.ok('no console errors on the shop', m.log.errors.length === 0, m.log.errors.join(' | ').slice(0, 200));
    await m.ctx.close();
  });

  // ---- stock limits ----
  await block('stock limits', async () => {
    const m = await mount(env.browser, 'shop', docs.shop, { lang: 'ar', stock: { 'حذاء رياضي': 1, 'قميص قطني': 0 } }); const p = m.page;
    const shoe = p.locator('#items-list .add[data-n="حذاء رياضي"]');
    await shoe.click(); await shoe.click(); await shoe.click(); await p.waitForTimeout(250);
    R.ok('cannot add more than the stock', (await p.textContent('#cart-n')) === '1', await p.textContent('#cart-n'));
    R.ok('an add that changed nothing is not counted as add_to_cart', m.log.track.filter((t) => t.ev === 'add_to_cart').length === 1, String(m.log.track.filter((t) => t.ev === 'add_to_cart').length));
    R.ok('a sold-out item cannot be added', (await p.locator('#items-list .add.so').count()) === 1);
    await p.click('#cart-btn'); await p.waitForTimeout(300);
    R.ok('the + button is disabled at the stock limit', await p.evaluate(() => document.querySelector('#cart-list [data-q="1"]').disabled));
    await m.ctx.close();
  });

  // ---- english shop labels ----
  await block('english labels', async () => {
    const m = await mount(env.browser, 'shopEn', docs.shopEn, { lang: 'en' }); const p = m.page;
    await p.locator('#items-list .add').first().click(); await p.click('#cart-btn'); await p.waitForTimeout(300);
    R.ok('English cart labels are English', (await p.getAttribute('#cart-x', 'aria-label')) === 'Close' && /Increase quantity/.test((await p.getAttribute('#cart-list [data-q="1"]', 'aria-label')) || '') && (await p.textContent('#cart-cpb')) === 'Apply', (await p.getAttribute('#cart-x', 'aria-label')));
    await m.ctx.close();
  });

  // ---- booking: a customer typing the phone with Arabic digits ----
  await block('booking', async () => {
    const m = await mount(env.browser, 'svc', docs.svc, { lang: 'ar', touch: true }); const p = m.page;
    const step = () => p.evaluate(() => (document.querySelector('#bk-b h4') || {}).textContent || '');
    await p.locator('#items-list .bkb').first().click(); await p.waitForTimeout(450);
    await p.click('#bk [data-a="next"]'); await p.waitForTimeout(350);
    await p.locator('#bk [data-date]').first().click(); await p.waitForTimeout(150); await p.click('#bk [data-a="next"]'); await p.waitForTimeout(700);
    await p.locator('#bk .bk-t:not([disabled])').first().click(); await p.waitForTimeout(150); await p.click('#bk [data-a="next"]'); await p.waitForTimeout(450);
    await p.fill('#bk [data-f="name"]', 'سالم'); await p.fill('#bk [data-f="phone"]', '٠٩١٢٣٤٥٦٧٨');
    await p.click('#bk [data-a="next"]'); await p.waitForTimeout(450);
    R.ok('a phone typed in Arabic digits is accepted', await p.evaluate(() => !!document.querySelector('#bk .bk-sum')), await step());
    if (await p.locator('#bk [data-a="send"]').count()) { await p.click('#bk [data-a="send"]'); await p.waitForTimeout(900); }
    const book = m.log.bookings.find((b) => b.op === 'book');
    R.ok('the booking is sent with Latin digits', !!book && book.phone === '0912345678', book && book.phone);
    R.ok('the customer sees the booking number', (await p.locator('#bk .bk-no').count()) === 1 && /12/.test(await p.textContent('#bk .bk-no')));
    R.ok('no console errors during the booking', m.log.errors.length === 0, m.log.errors.join(' | ').slice(0, 200));
    await m.ctx.close();
  });

  // ---- quote request with a phone typed in Arabic digits ----
  await block('quote', async () => {
    const m = await mount(env.browser, 'svc', docs.svc, { lang: 'ar', touch: true }); const p = m.page;
    await p.locator('#items-list .bkq').first().click(); await p.waitForTimeout(450);
    await p.fill('#bk [data-f="details"]', 'أحتاج عرض سعر لخدمة كاملة لثلاثة أشخاص يوم الجمعة'); await p.fill('#bk [data-f="name"]', 'سالم'); await p.fill('#bk [data-f="phone"]', '٠٩١٢٣٤٥٦٧٨');
    await p.click('#bk [data-a="sendq"]'); await p.waitForTimeout(900);
    const q = m.log.bookings.find((b) => b.op === 'quote');
    R.ok('a quote request with an Arabic-digit phone is sent with Latin digits', !!q && q.phone === '0912345678', q ? q.phone : 'not sent: ' + (await p.evaluate(() => (document.querySelector('#bk .bk-e') || {}).textContent || '')));
    R.ok('the customer gets the quote number', (await p.locator('#bk .bk-done').count()) === 1);
    await m.ctx.close();
  });

  // ---- restaurant: emoji names and the table-booking dialog ----
  await block('restaurant', async () => {
    const m = await mount(env.browser, 'rest', docs.rest, { lang: 'ar', touch: true }); const p = m.page;
    const ph = await p.evaluate(() => [...document.querySelectorAll('#items-list .th.ph')].map((e) => e.textContent));
    R.ok('a name that starts with an emoji shows the whole emoji as its placeholder', ph[0] === '🍔', JSON.stringify(ph));
    await p.locator('[data-bk="book"]').first().click(); await p.waitForTimeout(500);
    const lab = await p.evaluate(() => { const g = (sel) => { const e = document.querySelector(sel); return e && e.getAttribute('aria-label'); }; return { close: g('#bk .bk-x'), fewer: g('#bk [data-a="pm"]'), more: g('#bk [data-a="pp"]') }; });
    R.ok('the table-booking buttons are named in Arabic', lab.close === 'إغلاق' && lab.fewer === 'أقل' && lab.more === 'أكثر', JSON.stringify(lab));
    await m.ctx.close();
    const e = await mount(env.browser, 'restEn', docs.restEn, { lang: 'en', touch: true });
    await e.page.locator('[data-bk="book"]').first().click(); await e.page.waitForTimeout(500);
    const le = await e.page.evaluate(() => { const g = (sel) => { const x = document.querySelector(sel); return x && x.getAttribute('aria-label'); }; return { close: g('#bk .bk-x'), fewer: g('#bk [data-a="pm"]'), more: g('#bk [data-a="pp"]') }; });
    R.ok('...and in English', le.close === 'Close' && le.fewer === 'Fewer' && le.more === 'More', JSON.stringify(le));
    await e.ctx.close();
  });

  // ---- a cart that mixes priced and unpriced items must not pass a partial sum off as the total ----
  await block('mixed cart', async () => {
    for (const [key, lang, plain, partial, priced, free] of [['shopMixed', 'ar', 'المجموع', 'المجموع (دون الأصناف التي بلا سعر)', 'قميص', 'خدمة خاصة'], ['shopMixedEn', 'en', 'Total', 'Total (items with no price not included)', 'Shirt', 'Special order']]) {
      const m = await mount(env.browser, key, docs[key], { lang }); const p = m.page;
      await p.locator(`#items-list .add[data-n="${priced}"]`).click();
      await p.click('#cart-btn'); await p.waitForTimeout(350);
      R.ok(`${lang}: only priced items in the cart -> the plain "Total" label`, (await p.textContent('#cart-tl')) === plain, await p.textContent('#cart-tl'));
      await p.keyboard.press('Escape'); await p.waitForTimeout(350);
      await p.locator(`#items-list .add[data-n="${free}"]`).click();
      await p.click('#cart-btn'); await p.waitForTimeout(350);
      R.ok(`${lang}: an item with no price joins -> the label says it is left out`, (await p.textContent('#cart-tl')) === partial, await p.textContent('#cart-tl'));
      R.ok(`${lang}: ...and the sum of the priced items is still shown`, /45/.test(await p.textContent('#cart-total')), await p.textContent('#cart-total'));
      R.ok(`${lang}: ...and the WhatsApp message says the same`, decodeURIComponent((await p.getAttribute('#cart-send', 'href')) || '').includes(partial + ': 45'), decodeURIComponent((await p.getAttribute('#cart-send', 'href')) || '').slice(-120));
      await p.locator(`#cart-list [data-rm="${free}"]`).click(); await p.waitForTimeout(250);
      R.ok(`${lang}: removing it brings the plain label back`, (await p.textContent('#cart-tl')) === plain, await p.textContent('#cart-tl'));
      R.ok(`${lang}: no console errors`, m.log.errors.length === 0, m.log.errors.join(' | ').slice(0, 160));
      await m.ctx.close();
    }
  });

  // ---- text typed by the owner is text, never code ----
  await block('hostile text', async () => {
    for (const [key, lang, touch] of [['evilShop', 'ar', true], ['evilEn', 'en', false], ['evilSvc', 'ar', true]]) {
      const m = await mount(env.browser, key, docs[key], { lang, touch, wait: 900 }); const p = m.page;
      await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } window.scrollTo(0, 0); });
      if (await p.locator('#cart-btn').count()) {
        await p.locator('#items-list .add:not(.so)').first().click(); await p.click('#cart-btn'); await p.waitForTimeout(400);
        if (key === 'evilShop') {
          R.ok('a name with quotes and tags shows as plain text in the cart', ((await p.textContent('#cart-list')) || '').includes(JOE), ((await p.textContent('#cart-list')) || '').slice(0, 80));
          R.ok('...and reaches the WhatsApp message intact', decodeURIComponent((await p.getAttribute('#cart-send', 'href')) || '').includes(JOE));
        }
        await p.keyboard.press('Escape'); await p.waitForTimeout(300);
      }
      if (await p.locator('[data-bk="book"]').count()) { await p.locator('[data-bk="book"]').first().click(); await p.waitForTimeout(600); }
      const pwn = await p.evaluate(() => window.__pwn || []);
      R.ok(`${key}: no owner text ran as code`, pwn.length === 0, 'ran: ' + pwn.join(','));
      R.ok(`${key}: no page errors`, m.log.errors.length === 0, m.log.errors.slice(0, 2).join(' || '));
      R.ok(`${key}: the tab title is the plain business name`, (await p.title()).startsWith('Zed\'s "Shop"'), (await p.title()).slice(0, 60));
      await m.ctx.close();
    }
  });

  // ---- a long business name or a long link never makes the page scroll sideways on a phone ----
  await block('long owner text on a phone', async () => {
    const bad = [];
    for (const t of TYPES) {
      const m = await mount(env.browser, 'long-' + t, docs['long-' + t], { lang: 'ar', touch: true, wait: 600 });
      const r = await m.page.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth, head: Math.round(document.querySelector('.hd').getBoundingClientRect().height) }));
      if (r.over > 1) bad.push(`${t}: +${r.over}px`);
      if (t === 'store') R.ok('a 70-character name wraps inside the header (two lines at most)', r.head < 110, 'header ' + r.head + 'px');
      await m.ctx.close();
    }
    R.ok('all 10 site types fit a phone with a 70-character name and unbroken links', bad.length === 0, bad.join(', '));
  });

  // ---- every site type, both languages: loads clean, fits the phone screen ----
  await block('all site types', async () => {
    const bad = [];
    for (const t of TYPES) for (const l of ['ar', 'en']) {
      const key = t + '-' + l;
      const m = await mount(env.browser, key, docs[key], { lang: l, wait: 450 });
      const r = await m.page.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth, lang: document.documentElement.lang, dir: document.documentElement.dir, deadHash: [...document.querySelectorAll('a[href="#"]')].length, title: document.title }));
      if (m.log.errors.length || r.over > 1 || r.lang !== l || r.dir !== (l === 'ar' ? 'rtl' : 'ltr') || r.deadHash || !r.title) bad.push(`${key}: ${JSON.stringify({ errors: m.log.errors.slice(0, 1), ...r })}`);
      await m.ctx.close();
    }
    R.ok('all 20 sample sites load without errors, overflow or dead "#" links', bad.length === 0, bad.slice(0, 2).join(' || ').slice(0, 300));
  });

  await env.stop(); R.done();
})().catch((e) => { console.error(e); process.exit(1); });
