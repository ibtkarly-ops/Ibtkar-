"use strict";
// Motion of a generated site, checked in a real browser (section 9 of the engine brief): entrance and background motion,
// scroll reveal with stagger, the owner's own figures counting up, images that shimmer until they load, press feedback,
// header/nav reacting to scroll, and the whole thing switching off for prefers-reduced-motion with the real values shown.
const { launch } = require('./mock');
let fails = 0; const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n); if (!c) fails++; };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const BRIEF = { name: 'صالون ليان', type: 'services', lang: 'ar', phone: '0912345678', wa: '0912345678', desc: 'صالون تجميل', color: '#7c3aed', style: 'modern',
  _data: { items: [{ n: 'قص شعر', c: '', p: '30', d: 'وصف', m: 45, img: 'https://img.test/a.png' }, { n: 'صبغة', c: '', p: '80', d: 'وصف', m: 90 }, { n: 'تسريح', c: '', p: '40', d: 'x', m: 30 }, { n: 'حمّام زيت', c: '', p: '25', d: 'y', m: 30 }] },
  bk_from: '10:00', bk_to: '18:00', bk_d0: '1', bk_d1: '1', bk_d2: '1', bk_d3: '1', bk_d4: '1', bk_step: '30',
  copy: { hero: { t: 'جمالك أولاً', s: 'احجزي موعدك' }, about: 'نبذة عن الصالون', sections: [{ type: 'stats', title: 'أرقامنا', items: [{ v: '500+', l: 'عميلة' }, { v: '12', l: 'سنة خبرة' }, { v: '98%', l: 'رضا' }, { v: '24/7', l: 'دعم' }] }] } };
const FINAL = ['500+', '12', '98%', '24/7'];
const nums = (p) => p.evaluate(() => [...document.querySelectorAll('.xstats b')].map((b) => b.textContent));
const cs = (p, sel, prop) => p.evaluate(([s, k]) => { const e = document.querySelector(s); return e ? getComputedStyle(e)[k] : null; }, [sel, prop]);

(async () => {
  const h = await launch({ role: 'customer', viewport: { width: 1100, height: 900 } });
  await h.open('#/'); await h.page.waitForTimeout(400);
  const html = await h.page.evaluate((b) => genSite(b), BRIEF);
  check('the page itself carries the real figures (crawlers, no-JS and print see them)', FINAL.slice(0, 3).every((v, i) => html.includes('<b>' + v + '</b>')));

  // ---- normal motion ----
  let release; const gate = new Promise((r) => { release = r; });
  const p = await h.context.newPage(); await p.setViewportSize({ width: 1100, height: 900 });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.route('https://img.test/**', async (r) => { await gate; r.fulfill({ status: 200, contentType: 'image/png', body: PNG }); });
  await p.setContent(html); await p.waitForTimeout(600);
  check('hero text and buttons enter with an animation', (await cs(p, '.hero h1', 'animationName')) === 'up' && (await cs(p, '.hero .cta', 'animationName')) === 'up');
  check('the soft animated background moves', (await cs(p, '.bg-anim i', 'animationName')) !== 'none' && (await cs(p, '.bg-anim i', 'animationDuration')) !== '0s');
  check('sections below the fold wait hidden, then reveal as they are reached', await p.evaluate(() => { const s = [...document.querySelectorAll('.s.rv')].find((e) => e.getBoundingClientRect().top > innerHeight + 200); return !!s && getComputedStyle(s).opacity === '0' && !s.classList.contains('in'); }));
  check('cards reveal one after another (staggered delays)', await p.evaluate(() => new Set([...document.querySelectorAll('.item.rv')].map((e) => getComputedStyle(e).transitionDelay)).size >= 2));
  check('figures start at zero, not at their final value, while out of view', (await nums(p)).join() === '0+,0,0%,24/7');
  // images: shimmer while loading
  await p.locator('#items-list').scrollIntoViewIfNeeded(); await p.waitForTimeout(500);
  check('an image still loading shows a shimmer placeholder', await p.evaluate(() => { const i = document.querySelector('.item img'); return !!i && !i.classList.contains('imok') && getComputedStyle(i).animationName === 'imsk'; }));
  release(); await p.waitForFunction(() => { const i = document.querySelector('.item img'); return i && i.classList.contains('imok'); }, null, { timeout: 8000 });
  check('once loaded it fades and zooms in', (await cs(p, '.item img', 'animationName')) === 'imin');
  await p.waitForTimeout(900);
  const box = await p.locator('.item').first().boundingBox(); await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(1000);
  check('hovering a service card lifts it and zooms its image', (await cs(p, '.item', 'transform')) !== 'none' && (await cs(p, '.item img', 'transform')) !== 'none');
  // counters
  await p.locator('.xstats').scrollIntoViewIfNeeded(); await p.waitForTimeout(450);
  const mid = await nums(p);
  check('figures count up while they enter the screen', parseInt(mid[0]) > 0 && parseInt(mid[0]) < 500 && parseInt(mid[2]) > 0 && parseInt(mid[2]) < 98 && mid[3] === '24/7');
  await p.waitForTimeout(1700);
  check('and land exactly on the owner\'s own values (including a figure that is not a plain number)', (await nums(p)).join() === FINAL.join());
  // press feedback
  await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(500);
  const bb = await p.locator('.hero .btn').first().boundingBox(); await p.mouse.move(bb.x + 10, bb.y + 10); await p.mouse.down();
  check('pressing a button starts a ripple from the touch point', await p.evaluate(() => { const b = document.querySelector('.hero .btn.rp'); return !!b && getComputedStyle(b, '::after').content === '""'; }));
  await p.mouse.up(); await p.waitForTimeout(800);
  check('the ripple cleans itself up', (await p.locator('.btn.rp').count()) === 0);
  // header + nav react to scrolling
  await p.evaluate(() => document.getElementById('items').scrollIntoView()); await p.waitForTimeout(700);
  check('header tightens and the nav highlights the section being read', await p.evaluate(() => document.querySelector('.hd').classList.contains('sc') && !!document.querySelector('.pill a.on')));
  check('no page errors', errs.length === 0 || (console.log(errs), false));
  await p.close();

  // ---- reduced motion ----
  const q = await h.context.newPage(); await q.setViewportSize({ width: 1100, height: 900 });
  const errs2 = []; q.on('pageerror', (e) => errs2.push(e.message));
  await q.route('https://img.test/**', async (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await q.emulateMedia({ reducedMotion: 'reduce' }); await q.setContent(html); await q.waitForTimeout(700);
  check('reduced motion: figures show their real values at once', (await nums(q)).join() === FINAL.join());
  check('reduced motion: no entrance or background animation', (await cs(q, '.hero h1', 'animationName')) === 'none' && (await cs(q, '.bg-anim i', 'animationName')) === 'none');
  check('reduced motion: nothing is left hidden waiting for a scroll', await q.evaluate(() => [...document.querySelectorAll('.rv')].every((e) => getComputedStyle(e).opacity === '1')));
  await q.locator('#items-list').scrollIntoViewIfNeeded(); await q.waitForTimeout(500);
  check('reduced motion: images show without shimmer or zoom', await q.evaluate(() => { const i = document.querySelector('.item img'); return !!i && getComputedStyle(i).animationName === 'none' && getComputedStyle(i).opacity === '1'; }));
  const qb = await q.locator('.hero .btn').first().boundingBox(); await q.mouse.move(qb.x + 10, qb.y + 10); await q.mouse.down();
  check('reduced motion: no ripple', (await q.locator('.btn.rp').count()) === 0); await q.mouse.up();
  check('reduced motion: no page errors', errs2.length === 0 || (console.log(errs2), false));
  await h.close();
  process.exit(fails ? 2 : 0);
})();
