"use strict";
// Size budget of the built app (dist/ only; skipped for public/). Brotli sizes = what a visitor downloads.
// A failure here means a change made the first visit heavier: either trim it or raise the budget on purpose.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const DIR = path.resolve(__dirname, '..', process.env.IBK_DIR || 'public');
let fails = 0; const check = (n, c, extra) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n + (extra === undefined ? '' : '   (' + extra + ')')); if (!c) fails++; };
const KB = 1024;
const br = (rel) => zlib.brotliCompressSync(fs.readFileSync(path.join(DIR, rel))).length;
const kb = (n) => (n / KB).toFixed(1) + ' KB';

if (!fs.existsSync(path.join(DIR, '_worker.js'))) { console.log('SKIP  ' + DIR + ' is not a build (run npm run build; IBK_DIR=dist)'); process.exit(0); }
const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
const assets = fs.readdirSync(path.join(DIR, 'assets'));
const find = (re) => { const f = assets.find((a) => re.test(a)); if (!f) { check('asset ' + re + ' exists', false); return null; } return 'assets/' + f; };

const BUDGET = {                    // brotli bytes
  'index.html': 20 * KB,
  core: 64 * KB,
  supabase: 50 * KB,
  'font arabic': 24 * KB,
  'font latin-core': 20 * KB,
  critical: 175 * KB,               // everything the home page needs before it becomes interactive
  chunk: 30 * KB,                   // each lazy chunk
  chunkOver: { gen: 36 * KB,        // the site generator + the visitor widget of service sites (staff, tables, coupons, attachments, accounts, invoices)
               admin: 34 * KB },    // Security Command Center + subscriptions admin (admins only)
  worker: 12 * KB,
};
const sizes = {
  'index.html': br('index.html'),
  core: br(find(/^core\.[0-9a-f]+\.js$/)),
  supabase: br(find(/^supabase\.[0-9a-f]+\.js$/)),
  'font arabic': fs.statSync(path.join(DIR, find(/^readex-pro-arabic\.[0-9a-f]+\.woff2$/))).size,
  'font latin-core': fs.statSync(path.join(DIR, find(/^readex-pro-latin-core\.[0-9a-f]+\.woff2$/))).size,
};
for (const [k, v] of Object.entries(sizes)) check(`${k} ≤ ${kb(BUDGET[k])}`, v <= BUDGET[k], kb(v));
const critical = Object.values(sizes).reduce((a, b) => a + b, 0);
check(`critical path (page + core + supabase + 2 fonts) ≤ ${kb(BUDGET.critical)}`, critical <= BUDGET.critical, kb(critical));
for (const c of ['gen', 'dash', 'admin', 'en', 'ux']) { const f = find(new RegExp('^' + c + '\\.[0-9a-f]+\\.js$')); if (f) { const n = br(f); check(`lazy chunk ${c} ≤ ${kb(BUDGET.chunkOver[c] || BUDGET.chunk)}`, n <= (BUDGET.chunkOver[c] || BUDGET.chunk), kb(n)); } }
const w = br('_worker.js');
check(`edge worker ≤ ${kb(BUDGET.worker)}`, w <= BUDGET.worker, kb(w));
// structure that keeps the first visit fast
check('home page prerendered into the HTML', html.includes('<main id="v" data-pre="home"><section class="lp-hero">'));
check('no render-blocking third-party CSS/fonts', !/fonts\.googleapis|fonts\.gstatic/.test(html));
check('app scripts are not in the HTML (cacheable files instead)', !/<script>\s*const SB_URL/.test(html) && html.length < 120 * KB, kb(html.length));
check('scripts preloaded from <head>', /<head>[\s\S]*as="script"[\s\S]*<\/head>/.test(html));
check('only content-hashed files are cached for a year', /\/assets\/\*\n\s+Cache-Control: public, max-age=31536000, immutable/.test(fs.readFileSync(path.join(DIR, '_headers'), 'utf8')));
const routes = JSON.parse(fs.readFileSync(path.join(DIR, '_routes.json'), 'utf8'));
check('_routes.json: files skip the worker, pages + robots/sitemap (per domain) go through it', routes.exclude.includes('/assets/*') && !routes.exclude.some((r) => /robots|sitemap|index/.test(r)) && routes.include.join() === '/*');
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 2 : 0);
