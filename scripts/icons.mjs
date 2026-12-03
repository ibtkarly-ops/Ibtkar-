#!/usr/bin/env node
/*
 * scripts/icons.mjs — يرسم صور التطبيق من شعار ابتكار (نفس أشكال favicon.svg) ويحفظها في public/:
 *   icons/icon-192.png, icons/icon-512.png     أيقونة التثبيت (PWA)
 *   icons/icon-maskable-512.png                 أيقونة أندرويد التي يقصّها النظام (الشعار داخل المنطقة الآمنة)
 *   apple-touch-icon.png (180)                  أيقونة الشاشة الرئيسية في iPhone
 *   og-image.jpg (1200×630)                     الصورة التي تظهر عند مشاركة الرابط (واتساب، فيسبوك، X…)
 * تشغيل: npm run icons   (يحتاج playwright: npm i --no-save playwright)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
const font = (sub) => 'data:font/woff2;base64,' + fs.readFileSync(path.join(ROOT, 'scripts', 'fonts', `readex-pro-${sub}.woff2`)).toString('base64');
const FACE = `@font-face{font-family:R;font-weight:300 700;src:url(${font('arabic')}) format('woff2');unicode-range:U+0600-06FF,U+FB50-FDFF,U+FE70-FEFC}
@font-face{font-family:R;font-weight:300 700;src:url(${font('latin')}) format('woff2');unicode-range:U+0000-00FF,U+2000-206F}`;
// the three bars of the logo, in a 40×40 box (same paths as the favicon)
// viewBox centred on the bars' visual mass (they are flush left with slanted right ends)
const MARK = (fill = '#2433ff') => `<svg viewBox="1 3.5 36 36" xmlns="http://www.w3.org/2000/svg"><path d="M5 5 33 5 25 14 5 14Z" fill="${fill}"/><path d="M5 17 27 17 19 26 5 26Z" fill="${fill}"/><path d="M5 29 21 29 13 38 5 38Z" fill="${fill}" opacity=".82"/></svg>`;

const page0 = (w, h, body, css = '') => `<!doctype html><html><head><meta charset="utf-8"><style>${FACE}
*{margin:0;box-sizing:border-box}html,body{width:${w}px;height:${h}px;overflow:hidden;background:transparent}${css}</style></head><body>${body}</body></html>`;

const icon = (size, { round, pad, bg }) => page0(size, size,
  `<div class="i">${MARK()}</div>`,
  `.i{width:${size}px;height:${size}px;background:${bg};border-radius:${round ? size * 0.225 : 0}px;display:grid;place-items:center}
   .i svg{width:${size * (1 - 2 * pad)}px;height:${size * (1 - 2 * pad)}px}`);

const og = page0(1200, 630, `
<div class="frame"><div class="bg"></div><div class="glow a"></div><div class="glow b"></div>
<main>
  <div class="txt">
    <div class="brand"><b>ابتكار</b><span>IBTIKAR</span></div>
    <h1>ابتكر موقعك بمحادثة</h1>
    <p>صف ما تريد بكلماتك، ونجهّز لك موقعاً كاملاً<br>تعدّله وتنشره وتتابعه من مكان واحد.</p>
    <div class="pills"><i>متاجر</i><i>مطاعم</i><i>شركات</i><i>صفحات تعريفية</i></div>
  </div>
  <div class="logo">${MARK()}</div>
</main></div>`, `
body{font-family:R,system-ui,sans-serif;color:#fff}
.frame{position:relative;width:1200px;height:630px;overflow:hidden}
.bg{position:absolute;inset:0;background:#0f1b4c}
.glow{position:absolute;border-radius:50%;filter:blur(90px);opacity:.75}
.glow.a{width:620px;height:620px;left:-140px;top:-220px;background:#2433ff}
.glow.b{width:520px;height:520px;left:180px;bottom:-300px;background:#00c2a8;opacity:.55}
main{position:absolute;inset:0;direction:rtl;display:flex;align-items:center;justify-content:space-between;padding:0 88px 0 80px;gap:40px}
.txt{max-width:720px}
.brand{display:flex;align-items:baseline;gap:16px;margin-bottom:22px}
.brand b{font-size:44px;font-weight:700}
.brand span{font-size:22px;font-weight:500;letter-spacing:.32em;opacity:.7;direction:ltr}
h1{font-size:76px;line-height:1.15;font-weight:700;margin-bottom:22px;background:linear-gradient(90deg,#fff 0%,#c9d0ff 60%,#7ff0e0 100%);-webkit-background-clip:text;background-clip:text;color:transparent}
p{font-size:28px;line-height:1.6;font-weight:300;opacity:.88;margin-bottom:30px}
.pills{display:flex;gap:12px;flex-wrap:wrap}
.pills i{font-style:normal;font-size:21px;font-weight:500;padding:8px 20px;border-radius:999px;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.22)}
.logo{flex:none;width:260px;height:260px;border-radius:60px;background:#fff;display:grid;place-items:center;box-shadow:0 30px 80px -20px rgba(0,0,0,.55)}
.logo svg{width:196px;height:196px}`);

const shots = [
  ['icons/icon-192.png', 192, icon(192, { round: true, pad: 0.12, bg: '#fff' }), true],
  ['icons/icon-512.png', 512, icon(512, { round: true, pad: 0.12, bg: '#fff' }), true],
  ['icons/icon-maskable-512.png', 512, icon(512, { round: false, pad: 0.24, bg: '#fff' }), false],
  ['apple-touch-icon.png', 180, icon(180, { round: false, pad: 0.16, bg: '#fff' }), false],
  ['og-image.jpg', [1200, 630], og, false],
];
const browser = await chromium.launch();
for (const [rel, size, html, transparent] of shots) {
  const [w, h] = Array.isArray(size) ? size : [size, size];
  const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await p.setContent(html);
  await p.evaluate(() => document.fonts.ready);
  fs.mkdirSync(path.dirname(path.join(PUB, rel)), { recursive: true });
  const jpg = rel.endsWith('.jpg');
  await p.screenshot({ path: path.join(PUB, rel), type: jpg ? 'jpeg' : 'png', ...(jpg ? { quality: 90 } : { omitBackground: transparent }), clip: { x: 0, y: 0, width: w, height: h } });
  await p.close();
  console.log(rel, `${w}x${h}`, (fs.statSync(path.join(PUB, rel)).size / 1024).toFixed(1) + ' KB');
}
await browser.close();
