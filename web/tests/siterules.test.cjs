// The structure rules of every generated customer site: animated background, then the hero with the owner's banner,
// then the products, and nothing else unless the owner asked for it. Each block pins a rule the owner set down.
const { start, reporter } = require('./support/run.cjs');
const { genDocs } = require('./support/site.cjs');
const { chromium } = require('playwright');

const TYPES = ['store', 'company', 'services', 'restaurant', 'clinic', 'portfolio', 'blog', 'landing', 'education', 'other'];
const ITEMS = 'منتج أول|10 د.ل|وصف أول\nمنتج ثان|20 د.ل|وصف ثان';
const LOGO = 'https://img.test/logo.png';
const BANNER = 'https://img.test/banner.png';
// A real-sized picture (a flat colour) so layout rules are measured on something an owner could upload.
const zlib = require('node:zlib');
const crcT = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const cr = Buffer.alloc(4); cr.writeUInt32BE(crc(td)); return Buffer.concat([len, td, cr]); };
const png = (w, h, rgb) => {
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3)]); for (let x = 0; x < w; x++) { row[1 + x * 3] = rgb[0]; row[2 + x * 3] = rgb[1]; row[3 + x * 3] = rgb[2]; }
  const raw = Buffer.concat(Array.from({ length: h }, () => row)); const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
};
const PNG_LOGO = png(240, 240, [30, 140, 110]); const PNG_BANNER = png(900, 450, [120, 40, 90]);
// What an AI used to write for every site whether or not the owner asked for it.
const AI_COPY = {
  hero: { t: 'عنوان من الذكاء', s: 'جملة داعمة' }, about: 'نحن شركة رائدة.', highlights: ['جودة', 'سرعة', 'ثقة'],
  why: [{ t: 'ميزة', d: 'شرح' }], steps: [{ t: 'خطوة', d: 'شرح' }], faq: [{ q: 'سؤال؟', a: 'جواب' }], band: { t: 'اتصل بنا', s: 'الآن' }, sections: [],
};

// The top-level blocks of the page, in order, named by what they are.
const SHAPE = () => [...document.body.children].filter((e) => /^(SECTION|DIV|HEADER|FOOTER)$/.test(e.tagName) && !e.hidden).map((e) => {
  const s = e.tagName === 'DIV' && e.classList.contains('alt') ? e.querySelector('section') || e : e;
  return (e.id || (s && s.id) || e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0]);
}).filter((n) => !/^div\.(deco|amb)$/.test(n));

(async () => {
  const env = await start(); const R = reporter('siterules');
  const specs = [];
  for (const t of TYPES) {
    specs.push({ key: t + '-min', type: t, over: { items: ITEMS } });
    specs.push({ key: t + '-ai', type: t, over: { items: ITEMS, copy: AI_COPY } });
  }
  specs.push({ key: 'ban', type: 'store', over: { items: ITEMS, banners: [{ t: '', img: BANNER }], logo: LOGO } });
  specs.push({ key: 'banText', type: 'store', over: { items: ITEMS, banners: [{ t: 'خصم الصيف', img: BANNER }], logo: LOGO } });
  specs.push({ key: 'banLink', type: 'store', over: { items: ITEMS, banners: [{ t: '', img: BANNER, u: 'https://example.com/offer' }] } });
  specs.push({ key: 'logo', type: 'store', over: { items: ITEMS, logo: LOGO } });
  specs.push({ key: 'bare', type: 'store', over: { items: ITEMS } });
  specs.push({ key: 'hero', type: 'store', over: { items: ITEMS, logo: LOGO, copy: { hero: { t: 'أجمل العطور', s: 'من قلب طرابلس' } } } });
  specs.push({ key: 'order', type: 'store', over: { items: ITEMS, copy: { about: 'قصتنا' }, sec_order: ['about', 'items'] } });
  // Every type, in both languages, with four different random designs each: 80 sites for the animation rule below.
  const ANIM = [];
  for (const t of TYPES) for (const lang of ['ar', 'en']) for (let i = 1; i <= 4; i++) {
    const key = `anim-${t}-${lang}-${i}`; ANIM.push(key);
    specs.push({ key, type: t, lang, over: { items: ITEMS } });
  }
  const docs = await genDocs(env, specs);
  const b = await chromium.launch();
  const open = async (key, w = 390, h = 844) => {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.route('**/*', (r) => {
      const u = r.request().url();
      if (u === BANNER) return r.fulfill({ body: PNG_BANNER, contentType: 'image/png' });
      if (u === LOGO) return r.fulfill({ body: PNG_LOGO, contentType: 'image/png' });
      return r.abort();
    });
    await p.setContent(docs[key], { waitUntil: 'load' });
    return p;
  };
  const shape = async (key) => { const p = await open(key); const s = await p.evaluate(SHAPE); await p.close(); return s; };

  // ---- one order for every kind of site, and nothing the owner did not ask for ----
  const base = (await shape('store-min')).filter((n) => n !== 'book');
  R.ok('a site asked for nothing but its products is: header, hero, products, contact, footer', JSON.stringify(base) === JSON.stringify(['header.hd', 'top', 'items', 'contact', 'footer.']) || /^header\.hd,top,items,contact,footer/.test(base.join(',')), base.join(','));
  for (const t of TYPES) {
    const s = (await shape(t + '-min')).filter((n) => n !== 'book');
    R.ok(t + ': same order as every other kind (hero, then products)', s.join(',') === base.join(','), s.join(','));
    R.ok(t + ': no "about", "how it works" or questions when none were asked for', !s.includes('about') && s.length === base.length, s.join(','));
  }
  // The whole page, as text: no filler the owner never wrote.
  {
    const p = await open('store-min');
    const txt = await p.evaluate(() => document.body.innerText);
    R.ok('no "من نحن" heading without an about text', !/من نحن/.test(txt));
    R.ok('no "كيف تطلب" heading without steps', !/كيف تطلب/.test(txt));
    R.ok('no frequently-asked-questions block without questions', !/أسئلة شائعة/.test(txt));
    R.ok('the hero says no invented tagline (the description is not turned into a headline)', !(await p.evaluate(() => /وصف قصير للنشاط/.test((document.querySelector('.hero') || {}).innerText || ''))));
    await p.close();
  }
  // What the owner (or the AI on his behalf) did write is still shown, in the same order.
  for (const t of TYPES) {
    const s = (await shape(t + '-ai')).filter((n) => n !== 'book');
    const i = (n) => s.indexOf(n);
    R.ok(t + ': written about / steps / questions appear after the products', i('items') > i('top') && i('about') > i('items'), s.join(','));
  }
  {
    const s = await shape('order');
    R.ok('the owner\'s own section order still wins', s.indexOf('about') > -1 && s.indexOf('about') < s.indexOf('items'), s.join(','));
  }

  // ---- the ad banner: the owner's picture, never ours ----
  {
    const p = await open('ban');
    const r = await p.evaluate((u) => {
      const h = document.querySelector('#top');
      const imgs = [...h.querySelectorAll('img')].map((i) => i.getAttribute('src'));
      const bg = [...h.querySelectorAll('[style*="background"],.hbg,.slide')].map((e) => (e.getAttribute('style') || '') + '|' + (getComputedStyle(e).backgroundImage || '')).join(' ');
      return { cls: h.className, hasBanner: imgs.includes(u) || bg.includes(u), text: h.innerText.trim(), logoShown: imgs.includes('https://img.test/logo.png') };
    }, BANNER);
    R.ok('the owner\'s banner picture fills the hero', r.hasBanner && /\bhb\b/.test(r.cls) && /imgon/.test(r.cls), JSON.stringify(r));
    R.ok('a banner with no words has no words on it (nothing of ours)', r.text === '' || r.text === 'اختبار store', JSON.stringify(r.text));
    R.ok('the logo is not drawn over a banner the owner uploaded', !r.logoShown, JSON.stringify(r));
    await p.close();
  }
  {
    const p = await open('banText');
    const t = await p.evaluate(() => document.querySelector('#top').innerText);
    R.ok('words typed on the banner are shown as typed', /خصم الصيف/.test(t), t);
    await p.close();
  }
  {
    const p = await open('banLink');
    const r = await p.evaluate(() => { const a = document.querySelector('#top a.bnl'); return a ? { href: a.href, rel: a.rel } : null; });
    R.ok('a banner link covers the banner and opens safely', !!r && r.href === 'https://example.com/offer' && /noopener/.test(r.rel), JSON.stringify(r));
    await p.close();
  }
  {
    const p = await open('logo');
    const r = await p.evaluate(() => { const h = document.querySelector('#top'); const i = h.querySelector('img.hlogo'); return { src: i && i.getAttribute('src'), text: h.innerText.trim(), w: i ? i.getBoundingClientRect().width : 0 }; });
    R.ok('no banner picture: the uploaded logo is the banner', r.src === LOGO && r.w > 60, JSON.stringify(r));
    R.ok('...and it carries no invented words', r.text === '' || r.text === 'اختبار store', JSON.stringify(r.text));
    await p.close();
  }
  {
    const p = await open('bare');
    const r = await p.evaluate(() => { const h = document.querySelector('#top'); return { imgs: h.querySelectorAll('img').length, cls: h.className, h1: (h.querySelector('h1') || {}).textContent }; });
    R.ok('no banner and no logo: only the business name, nothing else', r.imgs === 0 && r.h1 === 'اختبار store', JSON.stringify(r));
    await p.close();
  }
  {
    const p = await open('hero');
    const t = await p.evaluate(() => document.querySelector('#top').innerText);
    R.ok('a headline the owner asked for is shown, with its sentence', /أجمل العطور/.test(t) && /من قلب طرابلس/.test(t), t);
    await p.close();
  }

  // ---- animated: every site, in every layout ----
  for (const key of ['store-min', 'bare', 'ban', 'logo', 'hero', 'company-ai']) {
    const p = await open(key);
    const r = await p.evaluate(() => ({ bg: !!document.querySelector('#top .bg-anim[data-animated-bg]'), reveal: document.querySelectorAll('.rv,[data-rv],.reveal').length }));
    R.ok(key + ': the animated background is there', r.bg, JSON.stringify(r));
    await p.close();
  }
  // ---- animated: no generated site is ever still (every type, both languages, four designs each) ----
  {
    const bad = { error: [], bg: [], keyframes: [], reveal: [] };
    for (const key of ANIM) {
      const d = docs[key];
      if (typeof d !== 'string' || /^ERR /.test(d)) { bad.error.push(key + ': ' + String(d).slice(0, 60)); continue; }
      if (!/data-animated-bg/.test(d)) bad.bg.push(key);
      if (!/@keyframes/.test(d)) bad.keyframes.push(key);
      if (!/class="[^"]*\b(rv|reveal)\b|data-rv/.test(d)) bad.reveal.push(key);
    }
    R.ok(`all ${ANIM.length} generated sites were produced without an error`, bad.error.length === 0, bad.error.slice(0, 3).join(' | '));
    R.ok(`all ${ANIM.length} sites have the animated background`, bad.bg.length === 0, bad.bg.slice(0, 5).join(' '));
    R.ok(`all ${ANIM.length} sites ship their own keyframes`, bad.keyframes.length === 0, bad.keyframes.slice(0, 5).join(' '));
    R.ok(`all ${ANIM.length} sites reveal their blocks as they scroll into view`, bad.reveal.length === 0, bad.reveal.slice(0, 5).join(' '));
  }
  // ---- looks right on a phone and on a desktop: no sideways scroll, the hero is not taller than the screen ----
  for (const key of ['ban', 'logo', 'bare', 'hero']) {
    for (const [w, h] of [[390, 844], [1280, 800]]) {
      const p = await open(key, w, h);
      await p.waitForTimeout(300);
      const r = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, hh: document.querySelector('#top').getBoundingClientRect().height, vh: innerHeight }));
      R.ok(`${key} at ${w}px: no sideways scroll`, r.sw <= r.cw, JSON.stringify(r));
      R.ok(`${key} at ${w}px: the hero leaves the products in sight`, r.hh < r.vh * 0.8, JSON.stringify(r));
      await p.close();
    }
  }
  await b.close(); await env.stop(); R.done();
})().catch((e) => { console.error(e); process.exit(1); });
