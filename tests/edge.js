"use strict";
// The edge worker (worker/edge.js → dist/_worker.js) that serves published sites straight from Cloudflare.
// Part 1 calls the worker in-process with a fake Supabase (local http server), a fake asset server and a fake Cache API.
// Part 2 serves it over http to a real browser: the site is the top document, isolated (opaque origin), with no app JS.
//   node tests/edge.js                 tests worker/edge.js
//   IBK_DIR=dist node tests/edge.js    tests the built dist/_worker.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.resolve(ROOT, process.env.IBK_DIR || 'public');
const SRC = fs.existsSync(path.join(DIR, '_worker.js')) ? path.join(DIR, '_worker.js') : path.join(ROOT, 'worker', 'edge.js');
let fails = 0; const check = (n, c, extra) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n + (c || extra === undefined ? '' : '   → ' + extra)); if (!c) fails++; };

// ---------- fake Supabase ----------
const ID = { royal: '11111111-1111-4111-8111-111111111111', ai: '22222222-2222-4222-8222-222222222222', shop: '33333333-3333-4333-8333-333333333333' };
const ROYAL = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>رويال سكيت</title><meta name="description" content="متجر أحذية تزلج"><meta property="og:title" content="رويال سكيت"><meta property="og:description" content="متجر أحذية تزلج"><meta property="og:type" content="website"></head><body><header><h1>رويال</h1></header><script>document.body.dataset.ok="1"</script></body></html>';
const AI = '<!doctype html><html><head><title>Cafe "Noor" <Best></title><meta name="description" content="Coffee &amp; cake"></head><body><img src="data:image/png;base64,AA"><img class="hero" src="https://cdn.example.com/hero.jpg"></body></html>';
const SHOP = '<!doctype html><html><head><title>Shop</title></head><body>shop</body></html>';
const SB = { down: false, delay: 0, calls: [], tracks: [], root: 'mysite.com',
  slugs: { royal: [ID.royal, ROYAL, 'h-royal'], 'ai-cafe': [ID.ai, AI, null] }, hosts: { 'shop.example.com': [ID.shop, SHOP, 'h-shop'] } };
const sbServer = http.createServer((req, res) => {
  let body = ''; req.on('data', (d) => { body += d; }); req.on('end', async () => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST, GET, OPTIONS' };
    if (req.url.startsWith('/functions/v1/')) {
      if (req.method === 'POST' && req.url === '/functions/v1/track') try { SB.tracks.push(JSON.parse(body)); } catch (e) {}
      res.writeHead(204, cors); return res.end();
    }
    SB.calls.push(req.method + ' ' + req.url + ' ' + body);
    if (SB.delay) await new Promise((r) => setTimeout(r, SB.delay));
    if (SB.down) { res.writeHead(503); return res.end('down'); }
    if (req.headers.apikey !== 'sb_publishable_5Ch9XW29qSLTxPuqvVVBnA_jjHsHtu0') { res.writeHead(401); return res.end('[]'); }
    const json = (x) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(x)); };
    const row = (r) => (r ? [{ website_id: r[0], html: r[1], hash: r[2] }] : []);
    const b = body ? JSON.parse(body) : {};
    if (req.url === '/rest/v1/rpc/get_published_site') return json(row(SB.slugs[b.p_slug]));
    if (req.url === '/rest/v1/rpc/get_published_by_host') return json(row(SB.hosts[b.p_host]));
    if (req.url.startsWith('/rest/v1/platform_settings')) return json([{ value: SB.root }]);
    res.writeHead(404); res.end('[]');
  });
});

// ---------- fake asset server (Cloudflare ASSETS binding) with the SPA fallback ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.txt': 'text/plain', '.xml': 'application/xml' };
const ASSETS = { async fetch(req) {
  const p = decodeURIComponent(new URL(req.url).pathname);
  let f = path.join(DIR, p);
  if (!f.startsWith(DIR) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(DIR, 'index.html');
  return new Response(req.method === 'HEAD' ? null : fs.readFileSync(f), { headers: { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'x-from': 'assets' } });
} };

// ---------- fake Cache API ----------
const store = new Map();
globalThis.caches = { default: {
  async match(req) { const e = store.get(req.url); return e ? new Response(e.body, { headers: e.headers }) : undefined; },
  async put(req, res) { store.set(req.url, { body: await res.text(), headers: [...res.headers] }); },
} };

(async () => {
  await new Promise((r) => sbServer.listen(0, '127.0.0.1', r));
  const SB_URL = 'http://127.0.0.1:' + sbServer.address().port;
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ibk-edge-')), 'edge.mjs');
  fs.copyFileSync(SRC, tmp);
  const mod = await import(pathToFileURL(tmp).href);
  const edge = { ...mod.default.__test, default: mod.default };
  check('module exports only the default handler (Workers treat named exports as entrypoints)', Object.keys(mod).join() === 'default');
  console.log('worker: ' + path.relative(ROOT, SRC));
  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  const env0 = { ASSETS, SB_URL };
  const go = async (url, init = {}, env = env0) => { const r = await edge.default.fetch(new Request(url, init), env, ctx); await Promise.all(waits.splice(0)); return r; };
  const rpcCalls = () => SB.calls.filter((c) => c.includes('/rpc/')).length;

  // ---- 1. hook parity with the app (public/index.html) ----
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const hookSrc = /function siteHook\(site,view\)\{[\s\S]*?\n\}/.exec(appJs)[0], wh = /const withHook=[^\n]*/.exec(appJs)[0];
  const client = new Function('SB_URL', hookSrc + '\n' + wh + '\nreturn {siteHook,withHook};')(SB_URL);
  check('site hook identical to the app (view on)', client.siteHook(ID.royal, true) === edge.siteHook(SB_URL, ID.royal, true));
  check('site hook identical to the app (view off)', client.siteHook(ID.royal, false) === edge.siteHook(SB_URL, ID.royal, false));
  const samples = ['<html><head><title>a</title></head></html>', '<html><HEAD lang="x"><title>b</title>', '<header>no head</header><p>x</p>', 'plain'];
  check('hook placement identical to the app (also: <header> is not <head>)', samples.every((s) => client.withHook(s, '<X>') === edge.withHook(s, '<X>')) && edge.withHook(samples[2], '<X>') === '<X>' + samples[2]);

  // ---- 2. path mode on the platform host ----
  let r = await go('https://ibtkar-app.pages.dev/royal');
  let body = await r.text();
  check('/<slug> served by the edge (200, html)', r.status === 200 && /text\/html/.test(r.headers.get('content-type')) && body.includes('<h1>رويال</h1>'));
  check('isolated: CSP sandbox without allow-same-origin', r.headers.get('content-security-policy') === edge.SANDBOX && !/allow-same-origin/.test(edge.SANDBOX));
  check('platform hook injected with the page view', body.includes('window.__ibkOrder') && body.includes(JSON.stringify(ID.royal)) && body.includes('ev:"view"'));
  check('first request = miss, ETag set, revalidate always', r.headers.get('x-ibk-edge') === 'miss' && /^".+"$/.test(r.headers.get('etag') || '') && r.headers.get('cache-control') === 'no-cache');
  check('existing og tags are not duplicated; canonical added', (body.match(/og:title/g) || []).length === 1 && body.includes('<link rel="canonical" href="https://ibtkar-app.pages.dev/royal">'));
  const etag = r.headers.get('etag'), n1 = rpcCalls();
  r = await go('https://ibtkar-app.pages.dev/royal');
  check('second request within 15s from the edge cache (no database call)', r.headers.get('x-ibk-edge') === 'hit' && rpcCalls() === n1 && (await r.text()) === body);
  r = await go('https://ibtkar-app.pages.dev/royal', { headers: { 'if-none-match': etag } });
  check('If-None-Match → 304 without a body', r.status === 304 && (await r.text()) === '');
  r = await go('https://ibtkar-app.pages.dev/royal', { method: 'HEAD' });
  check('HEAD → 200 without a body', r.status === 200 && (await r.text()) === '');
  r = await go('https://ibtkar-app.pages.dev/royal/?utm=x', { redirect: 'manual' });
  check('trailing slash → 301 to the clean link (query kept)', r.status === 301 && r.headers.get('location') === 'https://ibtkar-app.pages.dev/royal?utm=x');
  r = await go('https://ibtkar-app.pages.dev/nope-site');
  body = await r.text();
  check('unknown site → real 404 page (noindex, locked-down CSP)', r.status === 404 && body.includes('404') && /noindex/.test(body) && /default-src 'none'/.test(r.headers.get('content-security-policy')));
  const n2 = rpcCalls(); await go('https://ibtkar-app.pages.dev/nope-site');
  check('unknown site remembered for a minute (random links do not hit the database)', rpcCalls() === n2);

  // ---- 3. the platform itself ----
  for (const p of ['/', '/app', '/admin', '/assets']) {
    const before = rpcCalls();
    r = await go('https://ibtkar-app.pages.dev' + p);
    body = await r.text();
    if (p === '/') check('/ → the app (index.html) with anti-framing + permissions headers', r.headers.get('x-from') === 'assets' && body.includes('id="v"') && r.headers.get('x-frame-options') === 'SAMEORIGIN' && r.headers.get('content-security-policy') === "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" && r.headers.get('cross-origin-opener-policy') === 'same-origin-allow-popups' && /camera=\(\)/.test(r.headers.get('permissions-policy') || '') && /max-age=31536000/.test(r.headers.get('strict-transport-security') || ''));
    else check(`${p} (reserved) → the app, no database lookup`, r.headers.get('x-from') === 'assets' && rpcCalls() === before);
  }
  r = await go('https://ibtkar-app.pages.dev/favicon.svg');
  check('files pass through untouched (no app headers on non-html)', r.headers.get('x-from') === 'assets' && /svg/.test(r.headers.get('content-type')) && !r.headers.get('x-frame-options'));
  const internal = await Promise.all(['/_worker.js', '/_routes.json', '/_headers', '/.assetsignore'].map((p) => go('https://ibtkar-app.pages.dev' + p).then((x) => x.status)));
  check('build-internal files are never served', internal.every((s) => s === 404), internal.join());
  r = await go('https://ibtkar-app.pages.dev/royal', { method: 'POST', body: 'x' });
  check('non-GET → the app/assets', r.headers.get('x-from') === 'assets');
  r = await go('https://ibtkar-app.pages.dev/royal', {}, { ...env0, EDGE_SITES: 'off' });
  check('kill switch EDGE_SITES=off → old behaviour (app renders the site in the browser)', r.headers.get('x-from') === 'assets' && (await r.text()).includes('id="v"'));
  r = await go('http://localhost:8788/royal');
  check('localhost counts as the platform (wrangler dev)', r.status === 200 && r.headers.get('x-ibk-edge') && !/strict-transport/.test([...r.headers.keys()].join()));

  // ---- 4. SEO tags for sites that lack them (AI-generated) ----
  r = await go('https://ibtkar-app.pages.dev/ai-cafe');
  body = await r.text();
  check('missing og:title/description/url/image + canonical added, safely escaped', body.includes('<meta property="og:title" content="Cafe &quot;Noor&quot; &lt;Best&gt;">') && body.includes('<meta property="og:description" content="Coffee &amp; cake">') && body.includes('<meta property="og:image" content="https://cdn.example.com/hero.jpg">') && body.includes('<meta property="og:url" content="https://ibtkar-app.pages.dev/ai-cafe">') && body.includes('rel="canonical"'));
  check('no hash in the database → content-based ETag', /^"[0-9a-z]+\.\d+\.[0-9a-z]+"$/.test(r.headers.get('etag') || ''));

  // ---- 5. resilience: database down / slow ----
  const realNow = Date.now;
  Date.now = () => realNow() + 20e3;           // the cached copy is now older than 15s
  SB.down = true;
  r = await go('https://ibtkar-app.pages.dev/royal');
  body = await r.text();
  check('database down → last good copy (stale) still served', r.status === 200 && r.headers.get('x-ibk-edge') === 'stale' && body.includes('<h1>رويال</h1>'));
  r = await go('https://ibtkar-app.pages.dev/never-cached');
  check('database down + no copy → falls back to the app (never a 5xx)', r.status === 200 && r.headers.get('x-from') === 'assets');
  SB.down = false; SB.delay = 1500;
  let t0 = realNow();
  r = await go('https://ibtkar-app.pages.dev/royal', {}, { ...env0, EDGE_TIMEOUT_MS: '300' });
  check('database slow → stale copy after the timeout, not a hang', r.headers.get('x-ibk-edge') === 'stale' && realNow() - t0 < 1400, (realNow() - t0) + 'ms');
  SB.delay = 0;
  SB.slugs.royal = [ID.royal, ROYAL.replace('رويال</h1>', 'رويال 2</h1>'), 'h-royal-2'];
  r = await go('https://ibtkar-app.pages.dev/royal');
  check('database back → fresh version (republish visible), new ETag', (await r.text()).includes('رويال 2') && r.headers.get('x-ibk-edge') === 'miss' && r.headers.get('etag') !== etag);
  delete SB.slugs.royal;
  Date.now = () => realNow() + 40e3;
  r = await go('https://ibtkar-app.pages.dev/royal');
  check('site stopped/unpublished → 404 (no stale copy of a removed site)', r.status === 404);
  SB.slugs.royal = [ID.royal, ROYAL, 'h-royal'];
  Date.now = realNow; store.clear();

  // ---- 6. subdomains and customer domains ----
  const envRoot = { ...env0, SITES_ROOT_DOMAIN: 'ibtkar.ly' };
  r = await go('https://royal.ibtkar.ly/', {}, envRoot);
  body = await r.text();
  check('subdomain <slug>.<root> → the site', r.status === 200 && body.includes('<h1>رويال</h1>') && body.includes('href="https://royal.ibtkar.ly/"'));
  r = await go('https://royal.ibtkar.ly/menu', {}, envRoot);
  check('subdomain: any page path → the site (canonical stays /)', r.status === 200 && (await r.text()).includes('<link rel="canonical" href="https://royal.ibtkar.ly/">'));
  r = await go('https://zzz.ibtkar.ly/', {}, envRoot);
  check('subdomain without a site → 404', r.status === 404);
  r = await go('https://www.ibtkar.ly/', {}, envRoot);
  check('www/app of the root → the platform', r.headers.get('x-from') === 'assets');
  r = await go('https://ibtkar.ly/royal', {}, envRoot);
  check('root domain path link /<slug> still works', r.status === 200 && (await r.text()).includes('<h1>رويال</h1>'));
  r = await go('https://royal.mysite.com/');
  check('root domain read from platform_settings when not configured', r.status === 200 && (await r.text()).includes('<h1>رويال</h1>') && SB.calls.some((c) => c.includes('platform_settings')));
  r = await go('https://shop.example.com/');
  check('verified customer domain → its site', r.status === 200 && (await r.text()).includes('shop') && SB.calls.some((c) => c.includes('get_published_by_host') && c.includes('shop.example.com')));
  r = await go('https://shop.example.com/robots.txt');
  body = await r.text();
  check('customer domain: own robots.txt pointing to its sitemap', /Sitemap: https:\/\/shop\.example\.com\/sitemap\.xml/.test(body));
  r = await go('https://shop.example.com/sitemap.xml');
  check('customer domain: own sitemap.xml', (await r.text()).includes('<loc>https://shop.example.com/</loc>'));
  r = await go('https://shop.example.com/favicon.svg');
  check('customer domain: other files from the platform', r.headers.get('x-from') === 'assets');
  r = await go('https://ibtkar-app.pages.dev/', { headers: { 'x-ibk-host': 'royal.ibtkar.ly' } }, envRoot);
  body = await r.text();
  check('via worker/sites-proxy.js (x-ibk-host): the subdomain site, canonical on the visitor host', r.status === 200 && body.includes('<h1>رويال</h1>') && body.includes('href="https://royal.ibtkar.ly/"'));
  r = await go('https://ibtkar-app.pages.dev/robots.txt', { headers: { 'x-ibk-host': 'royal.ibtkar.ly' } }, envRoot);
  check('via proxy: robots.txt of the visitor host', (await r.text()).includes('Sitemap: https://royal.ibtkar.ly/sitemap.xml'));
  r = await go('https://ibtkar-app.pages.dev/royal', { headers: { 'x-ibk-host': 'bad host!' } });
  check('malformed x-ibk-host ignored', r.status === 200 && (await r.text()).includes('href="https://ibtkar-app.pages.dev/royal"'));
  r = await go('https://unknown.example.org/');
  check('unknown domain → the platform (fail-open), with app headers', r.headers.get('x-from') === 'assets' && r.headers.get('x-frame-options') === 'SAMEORIGIN');

  // ---- 7. real browser: isolation, no app JS, analytics ----
  const srv = http.createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    const rq = new Request('http://' + req.headers.host + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) });
    const out = await edge.default.fetch(rq, env0, ctx);
    res.writeHead(out.status, Object.fromEntries(out.headers));
    res.end(Buffer.from(await out.arrayBuffer()));
  });
  await new Promise((r2) => srv.listen(0, '127.0.0.1', r2));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const reqs = []; page.on('request', (q) => reqs.push(q.url()));
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  SB.tracks = [];
  await page.goto(base + '/royal');
  await page.waitForFunction(() => document.body && document.body.dataset.ok === '1');
  await page.waitForTimeout(400);
  check('browser: site rendered as the top document with its own title', (await page.title()) === 'رويال سكيت' && (await page.locator('h1').textContent()) === 'رويال');
  const iso = await page.evaluate(() => ({ origin: self.origin, ls: (() => { try { localStorage.getItem('x'); return 'open'; } catch (e) { return 'blocked'; } })(), ck: (() => { try { return document.cookie, 'open'; } catch (e) { return 'blocked'; } })() }));
  check('browser: opaque origin — no access to the platform storage/session', iso.origin === 'null' && iso.ls === 'blocked' && iso.ck === 'blocked', JSON.stringify(iso));
  check('browser: zero platform JavaScript downloaded (no core.js / supabase.js)', !reqs.some((u) => /\/assets\/|supabase|vendor\//.test(u)), reqs.join(' '));
  check('browser: page view recorded with session id', SB.tracks.some((t) => t.ev === 'view' && t.site === ID.royal && /^[a-z0-9]{8,32}$/.test(t.sid)), JSON.stringify(SB.tracks));
  check('browser: order/stock helpers available to the site', await page.evaluate(() => typeof window.__ibkOrder === 'function' && typeof window.__ibkStock === 'function'));
  check('browser: no script errors', errs.length === 0, errs.join(' | '));
  await page.goto(base + '/nope-site');
  check('browser: 404 page renders', (await page.locator('b').textContent()) === '404');
  await browser.close();
  srv.close(); sbServer.close();
  console.log(fails ? `\n${fails} FAILED` : '\nall passed');
  process.exit(fails ? 2 : 0);
})().catch((e) => { console.error('Error', e); process.exit(3); });
