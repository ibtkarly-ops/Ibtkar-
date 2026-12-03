#!/usr/bin/env node
/*
 * scripts/build.mjs — يبني نسخة النشر dist/ من public/ (public/index.html يبقى الملف الوحيد الذي تعدّله).
 *
 *   npm run build          ← dist/
 *   node scripts/build.mjs out-dir
 *
 * ما الذي يفعله:
 *  1) يقسم سكربت التطبيق إلى أجزاء تُحمَّل عند الحاجة فقط:
 *       core  : الصفحة العامة + الدخول + الموقع المنشور (يحمّله كل زائر)
 *       gen   : مولّد صفحات المواقع genSite (عند المعاينة/الإنشاء/الأمثلة)
 *       dash  : لوحة العميل (بعد الدخول)            ← تحتاج gen
 *       admin : لوحة الإدارة (للمشرفين فقط)        ← تحتاج dash
 *       en    : النصوص الإنجليزية (لمن يختار EN)
 *     التقسيم آلي من شجرة المراجع (acorn): الدالة تنتقل إلى جزء إذا كان كل من يستدعيها في ذلك الجزء.
 *     كل الأجزاء سكربتات عادية تتشارك النطاق العام (لا modules)، فلا يتغير أي سلوك:
 *     الدوال التي تستدعيها core من جزء آخر (vApp/vAdmin/vCContract/genSite) لها في core «بديل» بنفس الاسم
 *     يحمّل الجزء ثم يستدعي الدالة الحقيقية (التي تحل محل البديل لأنها تعريف function بنفس الاسم).
 *  2) يصغّر JS وCSS (esbuild) ويضع للملفات أسماء فيها بصمة المحتوى (assets/x.<hash>.js) لتُخزَّن سنة كاملة.
 *  3) الخط Readex Pro من ملفات المشروع نفسه بدل Google Fonts، وCSS مضمّن في الصفحة.
 *  4) sw.js (عامل خدمة آمن: الصفحة دائماً من الشبكة أولاً) و_headers (تخزين الملفات ثابتة البصمة).
 *  5) _worker.js من worker/edge.js: المواقع المنشورة تُخدم من حافة Cloudflare مباشرة (انظر رأس ذلك الملف)،
 *     مع _routes.json (الملفات لا تمر بالـ Worker) و.assetsignore.
 *
 * يتوقف البناء برسالة واضحة إذا ظهر شيء يجعل التقسيم غير آمن (مرجع وقت التحميل إلى جزء آخر، بديل لغير دالة...).
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';
import * as acorn from 'acorn';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'public');
const FONTS = path.join(ROOT, 'scripts', 'fonts');
const OUT = path.resolve(ROOT, process.argv[2] || 'dist');
const SEEDS = { admin: ['vAdmin', 'secAct', 'secChg', 'secWire', 'subAdmAct'], dash: ['vApp', 'vCContract', 'subAct'], gen: ['genSite'], ux: ['uxInit', 'uxAfter', 'uxLogin', 'uxIdle', 'uxAcctAct', 'ibkDlg', 'ibkAsk', 'ibkPrompt', 'ibkPalette', 'pwGate', 'pwMeter'] };
const LAZY_VENDOR = ['fflate', 'qrcode'];          // loadJs('vendor/x.js') داخل التطبيق

const fail = (msg) => { console.error('\nBUILD FAILED: ' + msg + '\n'); process.exit(1); };
const hash = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);
const kb = (n) => (n / 1024).toFixed(1) + ' KB';
const bytes = (x) => (typeof x === 'string' ? Buffer.byteLength(x) : x.length);
const minJs = (code, name) => {
  try { return transformSync(code, { minify: true, charset: 'utf8', target: 'esnext', legalComments: 'inline' }).code.trim(); }
  catch (e) { fail(`esbuild could not minify ${name}: ${e.message}`); }
};

/* ---------------------------------------------------------------- read the source page */
const html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
const MAIN_RE = /<script src="vendor\/supabase\.js"><\/script>\n<script>\n([\s\S]*?)\n<\/script>\n<\/body>/;
const mm = MAIN_RE.exec(html);
if (!mm) fail('could not find `<script src="vendor/supabase.js"></script><script>…</script></body>` at the end of public/index.html');
const JS = mm[1];
const STYLE_RE = /<style>\n([\s\S]*?)\n<\/style>/;
const sm = STYLE_RE.exec(html);
if (!sm) fail('could not find the <style> block');
const GFONTS_RE = /<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">[^\n]*\n<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^\n]*\n<noscript>[^\n]*<\/noscript>\n/;
if (!GFONTS_RE.test(html)) fail('Google Fonts <link> block not found (the build replaces it with the self-hosted font)');

/* ---------------------------------------------------------------- parse + reference graph */
let ast;
try { ast = acorn.parse(JS, { ecmaVersion: 'latest', sourceType: 'script' }); }
catch (e) { fail('main script does not parse: ' + e.message); }

function boundNames(p, out = []) {
  if (!p) return out;
  if (p.type === 'Identifier') out.push(p.name);
  else if (p.type === 'ObjectPattern') p.properties.forEach((q) => boundNames(q.type === 'RestElement' ? q.argument : q.value, out));
  else if (p.type === 'ArrayPattern') p.elements.forEach((q) => boundNames(q, out));
  else if (p.type === 'RestElement') boundNames(p.argument, out);
  else if (p.type === 'AssignmentPattern') boundNames(p.left, out);
  return out;
}
const S = ast.body.map((n, i) => {
  let names = [], kind = 'other';
  if (n.type === 'FunctionDeclaration') { names = [n.id.name]; kind = n.async ? 'afn' : 'fn'; }
  else if (n.type === 'ClassDeclaration') { names = [n.id.name]; kind = 'class'; }
  else if (n.type === 'VariableDeclaration') { names = n.declarations.flatMap((d) => boundNames(d.id)); kind = n.kind; }
  return { i, n, names, kind, refs: new Map(), chunk: 'core', src: JS.slice(n.start, n.end) };
});
const owner = new Map();
for (const s of S) for (const nm of s.names) { if (owner.has(nm)) fail(`top-level name declared twice: ${nm}`); owner.set(nm, s); }

/* every identifier that names a top-level declaration. depth = enclosing functions (an IIFE runs now, so it does not count).
   Local variables that shadow a global name are counted too: that can only make the split more cautious. */
function scan(s) {
  const add = (name, depth, pos) => {
    const t = owner.get(name); if (!t || t === s) return;
    const r = s.refs.get(name) || { now: false, later: false, at: [] };
    if (depth === 0) { r.now = true; r.at.push(pos); } else r.later = true;
    s.refs.set(name, r);
  };
  (function rec(n, depth, parent, key) {
    if (!n || typeof n.type !== 'string') return;
    if (n.type === 'Identifier') {
      if (parent) {
        if ((parent.type === 'MemberExpression' && key === 'property' && !parent.computed) ||
            ((parent.type === 'Property' || parent.type === 'MethodDefinition' || parent.type === 'PropertyDefinition') && key === 'key' && !parent.computed) ||
            ((parent.type === 'LabeledStatement' || parent.type === 'BreakStatement' || parent.type === 'ContinueStatement') && key === 'label')) return;
      }
      add(n.name, depth, n.start); return;
    }
    const isFn = /Function/.test(n.type);
    const iife = isFn && parent && (parent.type === 'CallExpression' || parent.type === 'NewExpression') && key === 'callee';
    const d = isFn && !iife ? depth + 1 : depth;
    for (const k of Object.keys(n)) {
      if (k === 'start' || k === 'end' || k === 'loc') continue;
      if (n.type === 'Property' && n.shorthand && k === 'key') continue;          // {a} : visit the value only
      const v = n[k];
      if (Array.isArray(v)) v.forEach((c) => rec(c, d, n, k));
      else if (v && typeof v.type === 'string') rec(v, d, n, k);
    }
  })(s.n, 0, null, null);
}
S.forEach(scan);

/* ---------------------------------------------------------------- partition */
for (const [c, names] of Object.entries(SEEDS)) for (const nm of names) {
  const s = owner.get(nm);
  if (!s) fail(`chunk seed "${nm}" not found`);
  if (s.kind !== 'fn' && s.kind !== 'afn') fail(`chunk seed "${nm}" must be a function declaration`);
  s.chunk = c; s.seed = true;
}
const referrers = new Map(S.map((s) => [s, new Set()]));
for (const s of S) for (const nm of s.refs.keys()) referrers.get(owner.get(nm)).add(s);
const movable = (s) => !s.seed && s.names.length === 1 && ['fn', 'afn', 'const', 'class'].includes(s.kind);
for (let changed = true; changed;) {
  changed = false;
  for (const s of S) {
    if (!movable(s) || s.chunk !== 'core') continue;
    const rs = referrers.get(s); if (!rs.size) continue;
    const cs = new Set([...rs].map((r) => r.chunk));
    if (cs.size === 1 && !cs.has('core')) { s.chunk = [...cs][0]; changed = true; }
  }
}

/* English texts: the `en:{…}` of `const T={ar:{…},en:{…}}` + every top-level `Object.assign(T.en,{…})` */
const tDecl = owner.get('T');
if (!tDecl || tDecl.kind !== 'const') fail('const T (translations) not found');
const tObj = tDecl.n.declarations[0].init;
const enProp = tObj && tObj.type === 'ObjectExpression' && tObj.properties.find((p) => p.key && (p.key.name === 'en' || p.key.value === 'en'));
if (!enProp || enProp.value.type !== 'ObjectExpression') fail('T.en object literal not found');
const enLiteral = JS.slice(enProp.value.start, enProp.value.end);
tDecl.src = JS.slice(tDecl.n.start, enProp.value.start) + '{}' + JS.slice(enProp.value.end, tDecl.n.end);
const isEnAssign = (n) => n.type === 'ExpressionStatement' && n.expression.type === 'CallExpression' &&
  JS.slice(n.expression.callee.start, n.expression.callee.end) === 'Object.assign' &&
  n.expression.arguments[0] && JS.slice(n.expression.arguments[0].start, n.expression.arguments[0].end) === 'T.en';
for (const s of S) if (isEnAssign(s.n)) s.chunk = 'en';
const enCount = S.filter((s) => s.chunk === 'en').length;

/* ---------------------------------------------------------------- safety checks */
const CHUNKS = ['gen', 'dash', 'admin', 'en', 'ux'];
const deps = Object.fromEntries(CHUNKS.map((c) => [c, new Set()]));
const stubs = new Map();
const problems = [];
for (const s of S) {
  for (const [nm, r] of s.refs) {
    const t = owner.get(nm), tc = t.chunk;
    if (tc === s.chunk || tc === 'core') continue;
    if (s.chunk === 'core') {
      if (r.now) problems.push(`core runs ${nm} (chunk ${tc}) while loading — it would not exist yet`);
      else if (t.kind !== 'fn' && t.kind !== 'afn') problems.push(`core uses ${nm} (chunk ${tc}) but it is a ${t.kind}, not a function declaration, so it cannot get a loader stub`);
      else stubs.set(nm, { chunk: tc, async: t.kind === 'afn' });
    } else {
      deps[s.chunk].add(tc);
      if (r.now) problems.push(`chunk ${s.chunk} runs ${nm} (chunk ${tc}) while loading`);
    }
  }
}
// the dependency graph must be acyclic so each chunk loads after what it uses
const order = [];
const visit = (c, stack = []) => {
  if (order.includes(c)) return;
  if (stack.includes(c)) problems.push('chunk dependency cycle: ' + [...stack, c].join(' -> '));
  else { deps[c].forEach((d) => visit(d, [...stack, c])); if (!order.includes(c)) order.push(c); }
};
CHUNKS.forEach((c) => visit(c));
if (problems.length) fail('\n  - ' + [...new Set(problems)].join('\n  - '));
// t()/T read while the core script itself runs would happen before the English texts load.
// In an async IIFE (the start-up code) only what runs before its first await counts: the rest runs after core has loaded.
function firstAwait(n) {
  let best = Infinity;
  (function rec(x, inFn) {
    if (!x || typeof x.type !== 'string') return;
    if (x.type === 'AwaitExpression' && !inFn) best = Math.min(best, x.start);
    const fn = /Function/.test(x.type);
    for (const k of Object.keys(x)) { const v = x[k]; if (Array.isArray(v)) v.forEach((c) => rec(c, inFn || fn)); else if (v && typeof v.type === 'string') rec(v, inFn || fn); }
  })(n.body, false);
  return best;
}
const asyncIife = (n) => n.type === 'ExpressionStatement' && n.expression.type === 'CallExpression' && /Function/.test(n.expression.callee.type) && n.expression.callee.async;
const earlyT = S.filter((s) => {
  if (s.chunk !== 'core' || s === tDecl || /^Object\.assign\(T\.ar\b/.test(s.src)) return false;
  const limit = asyncIife(s.n) ? firstAwait(s.n.expression.callee) : Infinity;
  return ['t', 'T'].some((n) => s.refs.get(n) && s.refs.get(n).at.some((p) => p < limit));
}).map((s) => s.names[0] || s.src.slice(0, 50));
if (earlyT.length) fail('translations read while core loads (English would not be there yet): ' + earlyT.join(', '));

/* ---------------------------------------------------------------- write */
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'assets'), { recursive: true });
const write = (rel, content) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, content); return content.length; };
const emit = (name, ext, content) => {
  const rel = `assets/${name}.${hash(content)}.${ext}`;
  write(rel, content); return '/' + rel;
};

// fonts (variable Readex Pro, OFL — see scripts/fonts/OFL.txt)
const FONT_RANGES = {
  arabic: 'U+0600-06FF,U+0750-077F,U+0870-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC',
  'latin-ext': 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF',
  // Google's "latin" range split in two (scripts/fonts/README.md): the part every page shows (ASCII + common punctuation)
  // and the rest, downloaded only by a page that actually contains one of those characters
  'latin-core': 'U+0020-007E,U+00A0,U+00AB,U+00B7,U+00BB,U+00D7,U+2013-2014,U+2018-201A,U+201C-201E,U+2022,U+2026',
  'latin-rest': 'U+00A1-00AA,U+00AC-00B6,U+00B8-00BA,U+00BC-00D6,U+00D8-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-2012,U+2015-2017,U+201B,U+201F-2021,U+2023-2025,U+2027-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
};
const fontUrl = {};
for (const sub of Object.keys(FONT_RANGES)) fontUrl[sub] = emit('readex-pro-' + sub, 'woff2', fs.readFileSync(path.join(FONTS, `readex-pro-${sub}.woff2`)));
write('assets/OFL.txt', fs.readFileSync(path.join(FONTS, 'OFL.txt')));
const fontFace = Object.entries(FONT_RANGES).map(([sub, r]) =>
  `@font-face{font-family:'Readex Pro';font-style:normal;font-weight:300 700;font-display:swap;src:url(${fontUrl[sub]}) format('woff2');unicode-range:${r}}`).join('');

// vendor libraries: hashed copies for the new page. The lazy ones also keep their original path, for a tab
// opened before a deploy that loads them later (loadJs('vendor/x.js')). supabase.js is only ever loaded by the
// page itself, and HTML is revalidated on every load, so no old page can ask for it: no legacy copy (−220 KB).
const vendorUrl = {};
for (const v of ['supabase', ...LAZY_VENDOR]) {
  const raw = fs.readFileSync(path.join(SRC, 'vendor', v + '.js'), 'utf8');
  let out = raw;
  if (v === 'qrcode') out = '/*! QR Code Generator for JavaScript (c) 2009 Kazuhiko Arase, MIT license — http://www.d-project.com/ */\n' + minJs(raw, 'vendor/qrcode.js');
  vendorUrl[v] = emit(v, 'js', out);
  if (LAZY_VENDOR.includes(v)) write('vendor/' + v + '.js', out);
}
const relinkVendor = (code) => code.replace(/(["'`])vendor\/(fflate|qrcode)\.js\1/g, (m, q, v) => q + vendorUrl[v] + q);

// chunks (dependencies first, so their hashes are known)
const chunkSrc = (c) => S.filter((s) => s.chunk === c).map((s) => s.src).join('\n');
const manifest = {};
const chunkSize = {};
for (const c of order) {
  let code = c === 'en' ? `Object.assign(T.en,${enLiteral});\n` + chunkSrc('en') : chunkSrc(c);
  code = relinkVendor(minJs(code + `\n;__ibkOK(${JSON.stringify(c)});`, 'chunk ' + c));
  chunkSize[c] = bytes(code);
  manifest[c] = { u: emit(c, 'js', code), d: [...deps[c]] };
}

// core: loader + the rest of the app + stubs for the functions that live in chunks
const LOADER = `(function(){
var M=${JSON.stringify(manifest)},ok={},inflight={};
window.__ibkOK=function(n){ok[n]=1};
function exec(n,src){if(ok[n])return;var s=document.createElement('script');s.text=src+'\\n//# sourceURL='+location.origin+M[n].u;document.head.appendChild(s);s.remove();if(!ok[n])throw new Error('ibk: chunk '+n+' failed to run')}
function stale(n){try{if(!sessionStorage.getItem('ibk-reload')){sessionStorage.setItem('ibk-reload','1');location.reload()}}catch(e){}return new Error('ibk: chunk '+n+' missing (new deploy?)')}
function isJs(t){return !/text\\/html/i.test(t||'')}
function get(n){return inflight[n]||(inflight[n]=fetch(M[n].u).then(function(r){if(!r.ok||!isJs(r.headers.get('content-type')))throw stale(n);return r.text()}).catch(function(e){delete inflight[n];throw e}))}
function plan(names){var out=[],seen={};(function walk(l){l.forEach(function(n){if(!n||seen[n]||!M[n])return;seen[n]=1;walk(M[n].d);out.push(n)})})(names);return out.filter(function(n){return !ok[n]})}
window.__ibkNeed=function(){var l=plan([].slice.call(arguments));if(!l.length)return Promise.resolve();return Promise.all(l.map(get)).then(function(srcs){l.forEach(function(n,i){exec(n,srcs[i])})})};
window.__ibkSync=function(n){plan([n]).forEach(function(c){var x=new XMLHttpRequest();x.open('GET',M[c].u,false);x.send();if(x.status!==200||!isJs(x.getResponseHeader('content-type')))throw stale(c);exec(c,x.responseText)})};
addEventListener('load',function(){setTimeout(function(){try{sessionStorage.removeItem('ibk-reload')}catch(e){}},5000)});
})();`;
const STUBS = [...stubs].map(([nm, { chunk, async }]) => async
  ? `async function ${nm}(){var f=${nm};await window.__ibkNeed(${JSON.stringify(chunk)});if(${nm}===f)throw new Error('ibk: ${nm}');return ${nm}.apply(this,arguments)}`
  : `function ${nm}(){var f=${nm};window.__ibkSync(${JSON.stringify(chunk)});if(${nm}===f)throw new Error('ibk: ${nm}');return ${nm}.apply(this,arguments)}`).join('\n');
const coreCode = relinkVendor(minJs(LOADER + '\n' + S.filter((s) => s.chunk === 'core').map((s) => s.src).join('\n') + '\n' + STUBS, 'core'));
const coreUrl = emit('core', 'js', coreCode);

/* ---------------------------------------------------------------- the home page, drawn at build time
   vHome() (Arabic, no data yet) is evaluated here from the same source — its statements and everything they reference,
   taken from the reference graph — and put inside <main id="v" data-pre="home">. The visitor sees the hero with the first
   bytes of HTML instead of after ~0.5 MB of JavaScript; render() then swaps in the live page (plans…) in place
   (no skeleton, no fade, scroll kept). Other routes, English, or a failure here: the page behaves exactly as before. */
async function prerenderHome() {
  const root = owner.get('vHome'); if (!root) return { why: 'vHome not found' };
  const EXTERNAL = new Set(['sb']);                     // the database client: stubbed below
  // statements that change an object after its declaration (ICP.eye=…, Object.assign(T.ar,…)) belong with it
  const rootName = (x) => { while (x && x.type === 'MemberExpression') x = x.object; return x && x.type === 'Identifier' ? x.name : null; };
  const mutated = (s) => {
    if (s.names.length || s.n.type !== 'ExpressionStatement') return null;
    const e = s.n.expression;
    if (e.type === 'AssignmentExpression') return rootName(e.left);
    if (e.type === 'CallExpression' && JS.slice(e.callee.start, e.callee.end) === 'Object.assign' && e.arguments[0]) return rootName(e.arguments[0]);
    return null;
  };
  const need = new Set(), queue = [root];
  for (let grew = true; grew;) {
    while (queue.length) { const s = queue.pop(); if (!s || need.has(s)) continue; need.add(s); for (const nm of s.refs.keys()) if (!EXTERNAL.has(nm)) queue.push(owner.get(nm)); }
    const names = new Set([...need].flatMap((s) => s.names));
    for (const s of S) if (!need.has(s)) { const m = mutated(s); if (m && names.has(m)) queue.push(s); }
    grew = queue.length > 0;
  }
  const code = S.filter((s) => need.has(s)).map((s) => s.src).join('\n');
  const q = new Proxy(function () {}, { get: (t, k) => (k === 'then' ? (res) => res({ data: [], error: null, count: 0 }) : q), apply: () => q });
  const store = { getItem: () => null, setItem() {}, removeItem() {} };
  const deny = new Proxy({}, { get: (t, k) => { throw new Error('prerender touched document.' + String(k)); } });
  const ctx = { sb: q, localStorage: store, sessionStorage: store, document: deny, console,
    location: { hash: '', pathname: '/', search: '', hostname: 'ibtkar.ly', origin: 'https://ibtkar.ly', href: 'https://ibtkar.ly/' },
    navigator: { language: 'ar', languages: ['ar'], userAgent: 'build' }, matchMedia: () => ({ matches: false, addEventListener() {} }) };
  ctx.window = ctx; ctx.self = ctx;
  try {
    const out = await vm.runInNewContext(code + '\n;L="ar";vHome()', ctx, { timeout: 3000 });
    if (typeof out !== 'string' || !out.includes('class="lp-hero"')) return { why: 'unexpected output' };
    if (/="(undefined|null|NaN)"|>(undefined|null|NaN)</.test(out)) return { why: 'output contains undefined/null — a dependency was missed' };
    return { html: out, n: need.size };   // byte-identical to what render() produces, so swapIn() keeps the same nodes
  } catch (e) { return { why: e.message }; }
}
const PRE = await prerenderHome();
if (!PRE.html) console.warn('  note: home page not prerendered (' + PRE.why + ') — the app renders it in the browser as before');

// page
const css = minCss(sm[1]);
function minCss(c) { try { return transformSync(c, { loader: 'css', minify: true, charset: 'utf8' }).code.trim(); } catch (e) { fail('CSS: ' + e.message); } }
let page = html
  .replace(GFONTS_RE, `<link rel="preload" href="${fontUrl.arabic}" as="font" type="font/woff2" crossorigin>\n` +
    // the two scripts sit at the end of <body>: announce them now so they download while the page is being parsed
    `<link rel="preload" href="${vendorUrl.supabase}" as="script"><link rel="preload" href="${coreUrl}" as="script">\n`)
  .replace(STYLE_RE, () => `<style>${fontFace}${css}</style>`)
  .replace(MAIN_RE, () => `<script src="${vendorUrl.supabase}"></script>\n<script src="${coreUrl}"></script>\n` +
    `<script>if('serviceWorker'in navigator&&(location.protocol==='https:'||location.hostname==='localhost')&&!document.documentElement.classList.contains('ibk-site'))addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').catch(function(){})})</script>\n</body>`);
if (PRE.html) {
  if (!page.includes('<main id="v">')) fail('<main id="v"> not found');
  page = page.replace('<main id="v">', () => '<main id="v" data-pre="home">' + PRE.html);
}
// the small inline scripts in <head> (published-site prefetch, JSON-LD stays as is)
page = page.replace(/<script>\n([\s\S]*?)\n<\/script>/g, (m, code) => '<script>' + minJs(code, 'inline head script').replace(/<\/script/gi, '<\\/script') + '</script>');
page = page.replace(/\n{2,}/g, '\n');
if (/fonts\.googleapis|<script>\nconst SB_URL/.test(page)) fail('page still references Google Fonts or the inline app script');
write('index.html', page);

// static files and folders (icons/, manifest, robots, sitemap, share image…)
for (const f of fs.readdirSync(SRC)) {
  if (f === 'index.html' || f === 'vendor' || f.startsWith('.')) continue;
  fs.cpSync(path.join(SRC, f), path.join(OUT, f), { recursive: true });
}
const manifestIcons = JSON.parse(fs.readFileSync(path.join(OUT, 'manifest.json'), 'utf8')).icons || [];
for (const i of manifestIcons) if (!fs.existsSync(path.join(OUT, i.src))) fail('manifest.json icon missing in the build: ' + i.src);

// service worker: navigations network-first (a deploy is visible at once), hashed /assets/ cache-first, nothing else touched
const BUILD = hash(page + coreCode);
write('sw.js', `/* IBTIKAR service worker — build ${BUILD}. Pages always come from the network when online;
   only the content-hashed files under /assets/ are served from the cache. Supabase and other origins are never touched. */
const C='ibk-${BUILD}',OFFLINE='<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ابتكار</title><body style="font:16px system-ui;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center;color:#171717"><div><h1 style="font-size:20px">لا يوجد اتصال بالإنترنت</h1><p>تحقق من الاتصال ثم أعد المحاولة.</p><button onclick="location.reload()" style="font:inherit;padding:10px 22px;border-radius:12px;border:0;background:#2433ff;color:#fff">إعادة المحاولة</button></div>';
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['/',${JSON.stringify(coreUrl)},${JSON.stringify(vendorUrl.supabase)}])).catch(()=>{}).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('ibk-')&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);if(u.origin!==location.origin)return;
  if(r.mode==='navigate'){
    e.respondWith(fetch(r).then(res=>{if(res.ok&&u.pathname==='/'){const cp=res.clone();caches.open(C).then(c=>c.put('/',cp))}return res})
      .catch(()=>caches.match('/').then(m=>m||new Response(OFFLINE,{headers:{'content-type':'text/html; charset=utf-8'}}))));
    return;
  }
  if(u.pathname.startsWith('/assets/')){
    e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{if(res.ok&&!/text\\/html/.test(res.headers.get('content-type')||'')){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res})));
  }
});
`);

// Cloudflare (Pages / Workers static assets) headers
write('_headers', `/assets/*
  Cache-Control: public, max-age=31536000, immutable
/vendor/*
  Cache-Control: public, max-age=86400
/sw.js
  Cache-Control: no-cache
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
  Content-Security-Policy: frame-ancestors 'self'; base-uri 'self'; object-src 'none'
  Cross-Origin-Opener-Policy: same-origin-allow-popups
  Permissions-Policy: camera=(), microphone=(), geolocation=(), usb=(), payment=(), interest-cohort=(), browsing-topics=()
`);

/* ---------------------------------------------------------------- edge worker
   worker/edge.js → _worker.js (Cloudflare Pages advanced mode; wrangler.jsonc main for Workers).
   It must agree with the app on the Supabase project, the reserved path names and the hook injected into sites. */
const EDGE = fs.readFileSync(path.join(ROOT, 'worker', 'edge.js'), 'utf8');
{
  const sbUrl = /const SB_URL='([^']+)'/.exec(JS), sbKey = /const SB_KEY='([^']+)'/.exec(JS);
  if (!sbUrl || !sbKey || !EDGE.includes(`SB_URL: '${sbUrl[1]}'`) || !EDGE.includes(`SB_KEY: '${sbKey[1]}'`)) fail('worker/edge.js SB_URL/SB_KEY differ from public/index.html');
  const list = (s) => s && s.replace(/['\s]/g, '');
  const appRes = /const PATH_SLUG=[^\n]*?\[([^\]]+)\]\.includes/.exec(JS), edgeRes = /const RESERVED = \[([^\]]+)\]/.exec(EDGE);
  if (!appRes || !edgeRes || list(appRes[1]) !== list(edgeRes[1])) fail('reserved slugs differ between PATH_SLUG (public/index.html) and RESERVED (worker/edge.js)');
  const toks = (s) => s && s.trim().split(/\s+/).sort().join(' ');
  const sandbox = /<iframe id="sf" title="site" sandbox="([^"]+)"/.exec(JS), edgeSb = /const SANDBOX = 'sandbox ([^']+)'/.exec(EDGE);
  if (!sandbox || !edgeSb || toks(sandbox[1]) !== toks(edgeSb[1])) fail('worker/edge.js SANDBOX differs from the site iframe sandbox in showSite');
  // the static-file headers (_headers) and the worker's APP_SEC must carry the same security headers (the worker only fills in what _headers did not set)
  const hdr = (name) => { const m = new RegExp('^  ' + name + ': (.+)$', 'mi').exec(fs.readFileSync(path.join(OUT, '_headers'), 'utf8')); return m && m[1].trim(); };
  const appSec = /const APP_SEC = \{([\s\S]*?)\n\};/.exec(EDGE);
  if (!appSec) fail('APP_SEC not found in worker/edge.js');
  for (const [k, label] of [['x-frame-options', 'X-Frame-Options'], ['content-security-policy', 'Content-Security-Policy'], ['cross-origin-opener-policy', 'Cross-Origin-Opener-Policy'], ['permissions-policy', 'Permissions-Policy']]) {
    const m = new RegExp("'" + k + "': ([\"'])([\\s\\S]*?)\\1,").exec(appSec[1]);
    if (!m || m[2] !== hdr(label)) fail(`${label} differs between worker/edge.js APP_SEC and the _headers file`);
  }
}
write('_worker.js', EDGE);
// Pages: only page requests run the worker; files go straight to the asset server (free, and _headers apply)
// (robots.txt / sitemap.xml stay with the worker: a customer's domain gets its own, the platform gets the files)
const routeExclude = fs.readdirSync(OUT).filter((f) => !['index.html', '_worker.js', '_headers', '_routes.json', 'robots.txt', 'sitemap.xml'].includes(f) && !f.startsWith('.'))
  .map((f) => (fs.statSync(path.join(OUT, f)).isDirectory() ? `/${f}/*` : `/${f}`)).sort();
if (routeExclude.length > 99) fail('_routes.json: too many root entries (' + routeExclude.length + ')');
write('_routes.json', JSON.stringify({ version: 1, include: ['/*'], exclude: routeExclude }, null, 2) + '\n');
// Workers static assets: never serve the worker or the routes file as files
write('.assetsignore', '_worker.js\n_routes.json\n');
{
  // wrangler.jsonc (Workers) lists the same exclusions in run_worker_first: warn when a new root file is missing there
  const wr = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  const missing = routeExclude.filter((r) => !wr.includes(`"!${r}"`));
  if (missing.length) console.warn('  note: add to wrangler.jsonc assets.run_worker_first: ' + missing.map((r) => `"!${r}"`).join(', '));
}

/* ---------------------------------------------------------------- report */
const br = (b) => zlib.brotliCompressSync(b).length;
const gz = (rel) => br(fs.readFileSync(path.join(OUT, rel)));
const coreRel = coreUrl.slice(1), pageGz = br(Buffer.from(page));
console.log(`\nbuilt ${path.relative(ROOT, OUT) || OUT}/  (source script ${kb(bytes(JS))}, ${S.length} top-level statements, ${enCount + 1} English blocks)`);
console.log(`  index.html            ${kb(bytes(page)).padStart(9)}   br ${kb(pageGz)}`);
console.log(`  core.js               ${kb(bytes(coreCode)).padStart(9)}   br ${kb(gz(coreRel))}   ← every visitor`);
for (const c of order) console.log(`  ${(c + '.js').padEnd(21)} ${kb(chunkSize[c]).padStart(9)}   br ${kb(gz(manifest[c].u.slice(1)))}   deps: ${manifest[c].d.join(',') || '-'}`);
console.log(`  supabase.js           ${kb(fs.statSync(path.join(OUT, vendorUrl.supabase.slice(1))).size).padStart(9)}   br ${kb(gz(vendorUrl.supabase.slice(1)))}`);
console.log(`  stubs in core: ${[...stubs.keys()].join(', ')}`);
