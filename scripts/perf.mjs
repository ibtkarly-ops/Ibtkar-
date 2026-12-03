#!/usr/bin/env node
/*
 * scripts/perf.mjs — قياس السرعة قبل/بعد على «جوال متوسط»: معالج أبطأ 4× + شبكة 4G بطيئة
 * (‏150ms تأخير، 1.6Mbps تنزيل، 750Kbps رفع — نفس افتراضات Lighthouse للجوال)، كاش فارغ في كل مرة.
 *
 *   npm run build && npm run perf                 (يقارن النسخة الأصلية في git ‏IBK_BASE مع dist/)
 *   RUNS=7 IBK_SLUG=royalskately node scripts/perf.mjs dist
 *
 * السيناريوهات:
 *   landing  الصفحة الرئيسية لزائر جديد                    : الأصل ↔ dist
 *   site     فتح موقع منشور /<اسم>                          : الأصل ↔ dist (من المتصفح) ↔ dist + الحافة (_worker.js)
 * الخادم المحلي يضغط بـ brotli مثل Cloudflare. طلبات Supabase تُوجَّه لخادم وهمي محلي يمر بنفس تقييد الشبكة.
 * محافظ لصالح الأصل: خطوط Google تُلغى في الجهتين (الأصل كان ينتظرها أيضاً).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';
import { execSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE_REF = process.env.IBK_BASE || '3d62adb';
const RUNS = Math.max(1, +process.env.RUNS || 5);
const SLUG = process.env.IBK_SLUG || 'royalskately';
const DIST = path.resolve(ROOT, process.argv[2] || 'dist');
const SB = 'ppegbmqkcdwopakewetl.supabase.co', KEY = 'sb_publishable_5Ch9XW29qSLTxPuqvVVBnA_jjHsHtu0';
if (!fs.existsSync(path.join(DIST, '_worker.js'))) { console.error('build first: npm run build'); process.exit(1); }

// ---------- the original version from git ----------
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ibk-perf-'));
execSync(`git archive ${BASE_REF} public | tar -x -C ${TMP}`, { cwd: ROOT });
const ORIG = path.join(TMP, 'public');

// ---------- a real published site (public data, read-only) or a stand-in ----------
let row;
try {
  const r = await fetch(`https://${SB}/rest/v1/rpc/get_published_site`, { method: 'POST', headers: { apikey: KEY, authorization: 'Bearer ' + KEY, 'content-type': 'application/json' }, body: JSON.stringify({ p_slug: SLUG }), signal: AbortSignal.timeout(8000) });
  row = (await r.json())[0];
} catch (e) { /* offline */ }
if (!row) row = { website_id: '00000000-0000-4000-8000-000000000001', hash: 'x', html: '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>موقع</title></head><body><h1>مرحبا</h1>' + '<section><p>نص تجريبي</p></section>'.repeat(400) + '</body></html>' };

// ---------- servers ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain' };
const brCache = new Map();
const br = (buf) => { const k = buf.length + ':' + buf.subarray(0, 64).toString('hex') + buf.subarray(-64).toString('hex'); if (!brCache.has(k)) brCache.set(k, zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } })); return brCache.get(k); };
const send = (res, status, headers, body, req) => {
  const h = { ...headers }; let b = body;
  if (b && b.length > 512 && /text|javascript|json|svg|xml/.test(h['content-type'] || '') && /br/.test(req.headers['accept-encoding'] || '')) { b = br(b); h['content-encoding'] = 'br'; }
  if (b) h['content-length'] = b.length;
  res.writeHead(status, h); res.end(b);
};
const fileResp = (dir, p) => {
  let f = path.join(dir, decodeURIComponent(p));
  if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dir, 'index.html');
  return { body: fs.readFileSync(f), type: MIME[path.extname(f)] || 'application/octet-stream' };
};
const listen = (handler, tls) => new Promise((ok) => { const s = tls ? https.createServer(tls, handler) : http.createServer(handler); s.listen(0, '127.0.0.1', () => ok({ s, url: (tls ? 'https' : 'http') + '://127.0.0.1:' + s.address().port })); });
// the browser's Supabase requests are https: the stand-in must be https too (throwaway self-signed certificate)
execSync(`openssl req -x509 -newkey rsa:2048 -nodes -keyout ${TMP}/k.pem -out ${TMP}/c.pem -days 1 -subj /CN=127.0.0.1 2>/dev/null`);
const TLS = { key: fs.readFileSync(path.join(TMP, 'k.pem')), cert: fs.readFileSync(path.join(TMP, 'c.pem')) };

// Supabase stand-in (browser side, throttled like everything else; edge side gets +80ms for the edge→database hop)
const sbHandler = (extraMs) => (req, res) => {
  let body = ''; req.on('data', (d) => { body += d; }); req.on('end', async () => {
    if (extraMs) await new Promise((r) => setTimeout(r, extraMs));
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'content-range' };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    const u = req.url;
    if (u.startsWith('/functions/')) { res.writeHead(204, cors); return res.end(); }
    let out = '[]';
    if (u.startsWith('/rest/v1/rpc/get_published_site')) out = JSON.stringify([row]);
    else if (u.startsWith('/rest/v1/rpc/')) out = 'null';
    else if (u.startsWith('/auth/')) out = '{}';
    send(res, 200, { ...cors, 'content-type': 'application/json', 'content-range': '0-0/0' }, Buffer.from(out), req);
  });
};
const sbBrowser = await listen(sbHandler(0), TLS);
const sbEdge = await listen(sbHandler(80));

const staticSite = (dir) => listen((req, res) => { const f = fileResp(dir, req.url.split('?')[0]); send(res, 200, { 'content-type': f.type }, f.body, req); });
const tmpW = path.join(TMP, 'edge.mjs'); fs.copyFileSync(path.join(DIST, '_worker.js'), tmpW);
const worker = (await import(pathToFileURL(tmpW).href)).default;
const edgeSite = (dir) => listen(async (req, res) => {
  const env = { SB_URL: sbEdge.url, ASSETS: { fetch: async (r) => { const f = fileResp(dir, new URL(r.url).pathname); return new Response(f.body, { headers: { 'content-type': f.type } }); } } };
  const out = await worker.fetch(new Request('http://' + req.headers.host + req.url, { headers: req.headers }), env, { waitUntil() {} });
  const h = Object.fromEntries(out.headers); delete h['content-length'];
  send(res, out.status, h, Buffer.from(await out.arrayBuffer()), req);
});
const servers = { orig: await staticSite(ORIG), dist: await staticSite(DIST), edge: await edgeSite(DIST) };

// ---------- one measured visit ----------
const browser = await chromium.launch();
async function visit(base, pth, ready, live) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'ar', ignoreHTTPSErrors: true });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 7.5e5 / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const types = new Map(); let bytes = 0, jsBytes = 0, reqs = 0;
  cdp.on('Network.responseReceived', (e) => types.set(e.requestId, e.type));
  cdp.on('Network.loadingFinished', (e) => { reqs++; bytes += e.encodedDataLength; if (types.get(e.requestId) === 'Script') jsBytes += e.encodedDataLength; });
  await page.route((u) => u.hostname === SB, (r) => { const u = new URL(r.request().url()); r.continue({ url: sbBrowser.url + u.pathname + u.search }); });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const t0 = Date.now();
  await page.goto(base + pth, { waitUntil: 'commit' });
  await ready(page);
  const readyMs = Date.now() - t0;
  if (live) await live(page);
  const liveMs = live ? Date.now() - t0 : null;
  await page.waitForLoadState('load'); await page.waitForTimeout(300);
  const paint = await page.evaluate(() => new Promise((ok) => {
    const fcp = (performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime || null; let lcp = null;
    try { new PerformanceObserver((l) => { const e = l.getEntries(); if (e.length) lcp = e[e.length - 1].startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); } catch (e) {}
    setTimeout(() => ok({ fcp, lcp }), 50);
  }));
  await ctx.close();
  return { readyMs, liveMs, fcp: paint.fcp, lcp: paint.lcp, kb: bytes / 1024, jsKb: jsBytes / 1024, reqs };
}
const median = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
async function scenario(name, base, pth, ready, live) {
  const rs = []; for (let i = 0; i < RUNS; i++) rs.push(await visit(base, pth, ready, live));
  const m = Object.fromEntries(['readyMs', 'liveMs', 'fcp', 'lcp', 'kb', 'jsKb', 'reqs'].map((k) => [k, median(rs.map((r) => r[k]))]));
  console.log(`  ${name.padEnd(34)} visible ${String(Math.round(m.readyMs)).padStart(5)} ms${m.liveMs ? '   app ready ' + String(Math.round(m.liveMs)).padStart(5) + ' ms' : '                    '}   FCP ${String(m.fcp == null ? '-' : Math.round(m.fcp)).padStart(5)}   LCP ${String(m.lcp == null ? '-' : Math.round(m.lcp)).padStart(5)}   ${m.kb.toFixed(0).padStart(4)} KB (JS ${m.jsKb.toFixed(0)})   ${m.reqs} req`);
  return m;
}

const landingReady = (p) => p.waitForSelector('.lp-hero', { state: 'visible', timeout: 60000 });
const landingLive = (p) => p.waitForFunction(() => { const v = document.getElementById('v'); return v && !v.dataset.pre && v.querySelector('.lp-hero') && v.querySelector('.prv'); }, null, { timeout: 60000, polling: 50 });
const siteFrameReady = async (p) => { // old way: the site is inside the sandboxed iframe of the platform page
  const t = Date.now() + 60000;
  for (;;) { const f = p.frames().find((fr) => fr !== p.mainFrame()); if (f && await f.$('h1').catch(() => null)) return; if (Date.now() > t) throw new Error('site never appeared'); await p.waitForTimeout(25); }
};
const siteTopReady = (p) => p.waitForSelector('h1', { state: 'attached', timeout: 60000 });

console.log(`IBTIKAR performance — mobile (CPU 4× slower, 150ms RTT, 1.6Mbps), cold cache, median of ${RUNS}`);
console.log(`before = git ${BASE_REF} (public/), after = ${path.relative(ROOT, DIST)}/   site = /${SLUG} (${(row.html.length / 1024).toFixed(0)} KB of HTML)\n`);
console.log('Home page (new visitor):');
const L0 = await scenario('before', servers.orig.url, '/', landingReady, landingLive);
const L1 = await scenario('after', servers.dist.url, '/', landingReady, landingLive);
console.log('\nPublished site (/' + SLUG + '):');
const S0 = await scenario('before (platform + iframe)', servers.orig.url, '/' + SLUG, siteFrameReady);
const S1 = await scenario('after, without the edge worker', servers.dist.url, '/' + SLUG, siteFrameReady);
const S2 = await scenario('after, edge worker (_worker.js)', servers.edge.url, '/' + SLUG, siteTopReady);
const pct = (a, b) => Math.round((1 - b / a) * 100) + '%';
console.log(`\nsummary: home visible ${pct(L0.readyMs, L1.readyMs)} sooner (app ready ${pct(L0.liveMs, L1.liveMs)}), LCP ${pct(L0.lcp, L1.lcp)}, ${pct(L0.kb, L1.kb)} fewer bytes; site ready ${pct(S0.readyMs, S2.readyMs)} faster with the edge (${pct(S0.readyMs, S1.readyMs)} without), ${pct(S0.kb, S2.kb)} fewer bytes`);
if (process.env.PERF_OUT) fs.writeFileSync(process.env.PERF_OUT, JSON.stringify({ runs: RUNS, slug: SLUG, L0, L1, S0, S1, S2 }, null, 2));
await browser.close();
for (const s of [...Object.values(servers), sbBrowser, sbEdge]) s.s.close();
fs.rmSync(TMP, { recursive: true, force: true });
