// Node edge (VPS) end-to-end test over real HTTP: node tests/vps-edge.test.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('FAIL  ' + m); } };

// mock Supabase REST (RPC only)
const SITES = { royal: '<html><head><title>Royal</title></head><body>royal-site</body></html>' };
const sb = http.createServer((req, res) => {
  let b = ''; req.on('data', (d) => b += d); req.on('end', () => {
    const fn = req.url.split('/').pop(); let a = {}; try { a = JSON.parse(b || '{}'); } catch {}
    let rows = [];
    if (fn === 'get_published_site' && SITES[a.p_slug]) rows = [{ website_id: a.p_slug, html: SITES[a.p_slug], hash: 'h' }];
    if (fn === 'get_site_ptr') {
      if (a.p_slug && SITES[a.p_slug]) rows = [{ website_id: a.p_slug, release_id: null, html: SITES[a.p_slug], hash: 'h' }];
      if (a.p_host === 'www.royal-shop.com') rows = [{ website_id: 'royal', release_id: null, html: SITES.royal, hash: 'h' }];
    }
    if (fn === 'get_published_by_host' && a.p_host === 'www.royal-shop.com') rows = [{ website_id: 'royal', html: SITES.royal, hash: 'h' }];
    res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(rows));
  });
});
await new Promise((r) => sb.listen(0, '127.0.0.1', r));
const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'ibk-dist-'));
fs.cpSync(new URL('../dist', import.meta.url), dist, { recursive: true });
Object.assign(process.env, { PORT: '0', ASK_PORT: '0', HOST: '127.0.0.1', STATIC_DIR: dist, SB_URL: 'http://127.0.0.1:' + sb.address().port, SB_KEY: 'test', APP_HOSTS: 'ibtkar.ly', SITES_ROOT_DOMAIN: 'webai.ly', PROXY_KEY: 'p'.repeat(32), RATE_PER_MIN: '1000' });
const { start } = await import('../vps/edge/server.mjs');
const S = await start();
const base = 'http://127.0.0.1:' + S.port, ask = 'http://127.0.0.1:' + S.askPort;
// fetch() cannot override the Host header, so use http.request
const get = (p, host, headers = {}, method = 'GET') => new Promise((resolve, reject) => {
  const rq = http.request({ host: '127.0.0.1', port: S.port, path: p, method, headers: { host, ...headers } }, (res) => {
    const ch = []; res.on('data', (d) => ch.push(d)); res.on('end', () => { const buf = Buffer.concat(ch); resolve({ status: res.statusCode, headers: { get: (k) => { const v = res.headers[k.toLowerCase()]; return v == null ? null : String(v); } }, text: async () => buf.toString('utf8') }); });
  }); rq.on('error', reject); rq.end();
});

console.log('platform + static');
let r = await get('/', 'ibtkar.ly'); let t = await r.text();
ok(r.status === 200 && /text\/html/.test(r.headers.get('content-type')) && t.includes('<html'), 'platform index served');
ok(!!r.headers.get('x-frame-options') && r.headers.get('x-content-type-options') === 'nosniff', 'platform security headers present');
r = await get('/#/app', 'ibtkar.ly'); ok(r.status === 200, 'SPA route');
r = await get('/some/spa/route', 'ibtkar.ly'); t = await r.text(); ok(r.status === 200 && t.includes('<html'), 'extension-less miss falls back to index.html');
const asset = fs.readdirSync(path.join(dist, 'assets')).find((f) => f.endsWith('.js'));
r = await get('/assets/' + asset, 'ibtkar.ly');
ok(r.status === 200 && /javascript/.test(r.headers.get('content-type')) && /immutable/.test(r.headers.get('cache-control')), 'JS asset: MIME + immutable cache');
const et = r.headers.get('etag'); r = await get('/assets/' + asset, 'ibtkar.ly', { 'if-none-match': et }); ok(r.status === 304, 'conditional request => 304');
const font = fs.readdirSync(path.join(dist, 'assets')).find((f) => f.endsWith('.woff2'));
r = await get('/assets/' + font, 'ibtkar.ly'); ok(r.headers.get('content-type') === 'font/woff2', 'font MIME');
r = await get('/missing.js', 'ibtkar.ly'); ok(r.status === 404 && !/html/.test(r.headers.get('content-type')), 'missing file => real 404');
for (const p of ['/_worker.js', '/_headers', '/README.md', '/.git/config', '/assets/../_worker.js', '/%2e%2e/etc/passwd', '/..%2f..%2fetc%2fpasswd']) { r = await get(p, 'ibtkar.ly'); ok([403, 404].includes(r.status), p + ' not served (' + r.status + ')'); }

console.log('published sites (tenant routing)');
r = await get('/', 'royal.webai.ly'); t = await r.text(); ok(r.status === 200 && t.includes('royal-site'), 'subdomain serves the site');
ok(/sandbox/.test(r.headers.get('content-security-policy')) && !/allow-same-origin/.test(r.headers.get('content-security-policy')), 'site is sandboxed');
r = await get('/', 'ghost.webai.ly'); ok(r.status === 404, 'unknown subdomain 404');
r = await get('/', 'www.royal-shop.com'); t = await r.text(); ok(t.includes('royal-site'), 'verified custom domain serves the site');
r = await get('/', 'evil.com'); t = await r.text(); ok(!t.includes('royal-site'), 'unknown custom domain does not show a tenant');
r = await get('/style.css', 'royal.webai.ly'); t = await r.text(); ok(r.status === 404 && !t.includes('<html'), 'file on customer host => 404 (never platform HTML)');
r = await get('/', 'ibtkar.ly', { 'x-ibk-host': 'royal.webai.ly' }); t = await r.text(); ok(!t.includes('royal-site'), 'forged X-IBK-Host ignored');
r = await get('/', 'ibtkar.ly', { 'x-ibk-host': 'royal.webai.ly', 'x-ibk-proxy': process.env.PROXY_KEY }); t = await r.text(); ok(t.includes('royal-site'), 'X-IBK-Host + secret accepted');

console.log('waf + rate limit + ip trust');
r = await get('/?q=<script>alert(1)</script>', 'royal.webai.ly'); ok(r.status === 403, 'WAF blocks XSS probe');
r = await get('/.env', 'ibtkar.ly'); ok(r.status === 403, 'WAF blocks /.env');
r = await get('/', 'ibtkar.ly', { 'cf-connecting-ip': '8.8.8.8' }); ok(r.status === 200, 'client-supplied cf-connecting-ip does not break routing');

console.log('on-demand TLS ask');
const a = (d) => fetch(ask + '/ask?domain=' + encodeURIComponent(d)).then((x) => x.status);
ok(await a('ibtkar.ly') === 200, 'platform host allowed'); ok(await a('royal.webai.ly') === 200, 'published subdomain allowed');
ok(await a('www.royal-shop.com') === 200, 'verified custom domain allowed'); ok(await a('ghost.webai.ly') === 403, 'unknown subdomain refused');
ok(await a('evil.com') === 403, 'unknown domain refused'); ok(await a('bad host') === 403 && await a('') === 403, 'malformed domain refused');
ok((await fetch(ask + '/healthz')).status === 200, 'healthz');

S.server.close(); S.askServer.close(); sb.close(); fs.rmSync(dist, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
