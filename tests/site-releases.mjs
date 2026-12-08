// Multi-file site delivery through the edge Worker (no browser, no network; Supabase is faked). Run: node tests/site-releases.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const tmp = path.join(os.tmpdir(), 'ibk-worker-rel-' + process.pid + '.mjs');
fs.copyFileSync(process.env.WORKER_FILE || new URL('../dist/_worker.js', import.meta.url), tmp);
const W = (await import(tmp)).default;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('FAIL  ' + m); } };

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const WOFF2 = Buffer.from('774f4632000100000000', 'hex');
const sha = (x) => 'a'.repeat(30) + Buffer.from(String(x)).toString('hex').padEnd(34, '0').slice(0, 34);
const mk = (rel, files) => Object.fromEntries(Object.entries(files).map(([p, f]) => [rel + '|' + p, { sha256: sha(rel + p), ...f }]));
// two tenants, each with release files; royal also has a legacy-free release v2 we can switch to
let FILES = {
  ...mk('rel-royal-1', {
    '/': { kind: 'page', mime: 'text/html; charset=utf-8', body: '<html><head><title>Royal</title><link rel="stylesheet" href="/css/app.css"></head><body>royal-home<script src="/js/app.js"></script></body></html>' },
    '/about': { kind: 'page', mime: 'text/html; charset=utf-8', body: '<html><head></head><body>royal-about</body></html>' },
    '/404': { kind: 'page', mime: 'text/html; charset=utf-8', body: '<html><head></head><body>royal-custom-404</body></html>' },
    '/css/app.css': { kind: 'asset', mime: 'text/css; charset=utf-8', body: 'body{color:#00f}' },
    '/js/app.js': { kind: 'asset', mime: 'text/javascript; charset=utf-8', body: 'console.log("royal")' },
    '/js/app.0123456789ab.js': { kind: 'asset', mime: 'text/javascript; charset=utf-8', body: 'console.log("hashed")' },
    '/img/logo.png': { kind: 'asset', mime: 'image/png', body_b64: PNG.toString('base64') },
    '/fonts/site.woff2': { kind: 'asset', mime: 'font/woff2', body_b64: WOFF2.toString('base64') },
    '/img/evil.svg': { kind: 'asset', mime: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>' },
    '/media/صورة.png': { kind: 'asset', mime: 'image/png', body_b64: PNG.toString('base64') },
  }),
  ...mk('rel-royal-2', { '/': { kind: 'page', mime: 'text/html; charset=utf-8', body: '<html><head></head><body>royal-v2</body></html>' } }),
  ...mk('rel-other-1', {
    '/': { kind: 'page', mime: 'text/html; charset=utf-8', body: '<html><head></head><body>other-home</body></html>' },
    '/css/app.css': { kind: 'asset', mime: 'text/css; charset=utf-8', body: 'body{color:#f00}' },
    '/private.txt': { kind: 'asset', mime: 'text/plain; charset=utf-8', body: 'other-secret' },
  }),
};
let ACTIVE = { royal: 'rel-royal-1', other: 'rel-other-1' };
const LEGACY = { legacy: '<html><head></head><body>legacy-site</body></html>' };
let PTR_DEPLOYED = true, FAIL_DB = false, rpcCalls = [];
globalThis.fetch = async (u, init) => {
  const s = String(u); const j = (x, st = 200) => new Response(JSON.stringify(x), { status: st, headers: { 'content-type': 'application/json' } });
  rpcCalls.push(s.split('/rpc/')[1]);
  if (FAIL_DB) return j({ message: 'down' }, 503);
  const arg = init && init.body ? JSON.parse(init.body) : {};
  if (s.includes('/rpc/get_site_ptr')) {
    if (!PTR_DEPLOYED) return j({ message: 'function not found' }, 404);
    const slug = arg.p_slug || (arg.p_host === 'shop.royal.example' ? 'royal' : null);
    if (ACTIVE[slug]) return j([{ website_id: slug, release_id: ACTIVE[slug], version: 1, html: null, hash: ACTIVE[slug] }]);
    if (LEGACY[slug]) return j([{ website_id: slug, release_id: null, version: null, html: LEGACY[slug], hash: 'h' + slug }]);
    return j([]);
  }
  if (s.includes('/rpc/get_release_file')) { const f = FILES[arg.p_release + '|' + arg.p_path]; return j(f ? [f] : []); }
  if (s.includes('/rpc/get_published_site')) return j(LEGACY[arg.p_slug] ? [{ website_id: arg.p_slug, html: LEGACY[arg.p_slug], hash: 'h' }] : []);
  if (s.includes('/rpc/get_published_by_host')) return j([]);
  return j([]);
};
const PLATFORM = '<!doctype html><title>IBTIKAR platform</title>';
const env = { SITES_ROOT_DOMAIN: 'webai.ly', APP_HOSTS: 'ibtkar.ly', PROXY_KEY: 'k'.repeat(32), WAF: 'on', ASSETS: { fetch: async () => new Response(PLATFORM, { status: 200, headers: { 'content-type': 'text/html' } }) } };
const ctx = { waitUntil() {} };
const call = (url, headers = {}, method = 'GET') => W.fetch(new Request(url, { method, headers }), env, ctx);
const R = 'https://royal.webai.ly';

console.log('pages');
let r = await call(R + '/'); let t = await r.text();
ok(r.status === 200 && t.includes('royal-home') && /text\/html/.test(r.headers.get('content-type')), 'home page served');
ok(/sandbox/.test(r.headers.get('content-security-policy')) && !/allow-same-origin/.test(r.headers.get('content-security-policy')), 'page keeps the sandbox CSP');
r = await call(R + '/about'); t = await r.text();
ok(r.status === 200 && t.includes('royal-about'), '/about is a real second page');
r = await call(R + '/about/'); t = await r.text();
ok(r.status === 200 && t.includes('royal-about'), 'trailing slash resolves to the same page');
r = await call(R + '/nope'); t = await r.text();
ok(r.status === 404 && t.includes('royal-custom-404') && !t.includes('IBTIKAR platform'), 'unknown page => 404 status with the site\'s own 404 page');

console.log('assets');
r = await call(R + '/css/app.css'); t = await r.text();
ok(r.status === 200 && t === 'body{color:#00f}' && /^text\/css/.test(r.headers.get('content-type')), 'CSS body + Content-Type');
r = await call(R + '/js/app.js');
ok(r.status === 200 && /^text\/javascript/.test(r.headers.get('content-type')), 'JS Content-Type');
r = await call(R + '/img/logo.png'); let b = Buffer.from(await r.arrayBuffer());
ok(r.status === 200 && r.headers.get('content-type') === 'image/png' && b.equals(PNG), 'PNG bytes are exact (base64 round trip)');
ok(r.headers.get('content-length') === String(PNG.length), 'content-length matches binary size');
r = await call(R + '/fonts/site.woff2'); b = Buffer.from(await r.arrayBuffer());
ok(r.status === 200 && r.headers.get('content-type') === 'font/woff2' && b.equals(WOFF2), 'WOFF2 bytes + type');
ok(r.headers.get('access-control-allow-origin') === '*', 'assets are CORS-readable (pages run in a sandboxed opaque origin)');
ok(r.headers.get('x-content-type-options') === 'nosniff', 'nosniff on assets');
r = await call(R + '/media/' + encodeURIComponent('صورة.png'));
ok(r.status === 200 && r.headers.get('content-type') === 'image/png', 'Arabic file name (URL-encoded) works');
r = await call(R + '/img/evil.svg');
ok(r.status === 200 && /sandbox/.test(r.headers.get('content-security-policy')) && /default-src 'none'/.test(r.headers.get('content-security-policy')), 'SVG served with a sandbox CSP (no script when opened directly)');

console.log('caching');
r = await call(R + '/js/app.0123456789ab.js');
ok(/immutable/.test(r.headers.get('cache-control')) && /31536000/.test(r.headers.get('cache-control')), 'content-hashed file => immutable 1y');
r = await call(R + '/css/app.css');
const et = r.headers.get('etag');
ok(!!et && /must-revalidate/.test(r.headers.get('cache-control')) && !/immutable/.test(r.headers.get('cache-control')), 'plain file => short cache, revalidate');
r = await call(R + '/css/app.css', { 'if-none-match': et });
ok(r.status === 304, 'If-None-Match => 304');
r = await call(R + '/css/app.css', {}, 'HEAD');
ok(r.status === 200 && (await r.text()) === '' && r.headers.get('content-length') === String('body{color:#00f}'.length), 'HEAD: headers only, correct length');

console.log('missing / dangerous paths never fall back to HTML');
for (const p of ['/css/missing.css', '/img/none.png', '/favicon.ico', '/js/x.exe']) {
  r = await call(R + p); t = await r.text();
  ok(r.status === 404 && !t.includes('IBTIKAR platform') && !t.includes('royal-home'), p + ' => real 404 (not the platform, not the index)');
}
for (const p of ['/css/%2e%2e/%2e%2e/private.txt', '/..%2fprivate.txt', '/css/..%5cprivate.txt', '/%00.css', '/css//app.css', '/%zz']) {
  r = await call(R + p); t = await r.text();
  ok(r.status !== 200 || !t.includes('other-secret'), p + ' does not leak and is not served');
}

console.log('tenant isolation');
r = await call('https://other.webai.ly/css/app.css'); t = await r.text();
ok(t === 'body{color:#f00}', 'other.webai.ly gets ITS css, not royal\'s');
r = await call(R + '/private.txt');
ok(r.status === 404, 'royal cannot read other\'s private.txt');
r = await call('https://other.webai.ly/private.txt'); t = await r.text();
ok(r.status === 200 && t === 'other-secret', 'other reads its own private.txt (control)');
r = await call('https://ibtkar.ly/css/app.css', { 'x-ibk-host': 'royal.webai.ly' });
ok(!(await r.text()).includes('body{color:#00f}'), 'forged X-IBK-Host without secret cannot reach a tenant asset');
r = await call('https://ibtkar.ly/css/app.css', { 'x-ibk-host': 'royal.webai.ly', 'x-ibk-proxy': env.PROXY_KEY });
ok((await r.text()) === 'body{color:#00f}', 'via the trusted proxy the tenant asset is served');
r = await call('https://shop.royal.example/css/app.css', { 'x-ibk-host': 'shop.royal.example', 'x-ibk-proxy': env.PROXY_KEY });
ok((await r.text()) === 'body{color:#00f}', 'verified custom domain serves the same release');

console.log('legacy single-document sites still work');
r = await call('https://legacy.webai.ly/'); t = await r.text();
ok(r.status === 200 && t.includes('legacy-site'), 'legacy home');
r = await call('https://legacy.webai.ly/any/deep/path'); t = await r.text();
ok(r.status === 200 && t.includes('legacy-site'), 'legacy SPA-style path still returns the document');
r = await call('https://legacy.webai.ly/style.css');
ok(r.status === 404, 'legacy file path => real 404');

console.log('rollback / new release becomes visible (cache is keyed by release id)');
ACTIVE.royal = 'rel-royal-2';
await new Promise((res) => setTimeout(res, 20));
const W2 = (await import(tmp + '?x=' + Date.now())).default;   // fresh isolate: no in-memory state, pointer re-read
r = await W2.fetch(new Request(R + '/'), env, ctx); t = await r.text();
ok(t.includes('royal-v2'), 'after the pointer switches the new release is served');
ACTIVE.royal = 'rel-royal-1';
r = await W2.fetch(new Request(R + '/about'), env, ctx); t = await r.text();
ok(r.status === 404 || t.includes('royal-about'), 'old file of the previous release is addressed by its own release id (no cross-release mixing)');

console.log('failure modes');
PTR_DEPLOYED = false;
const W3 = (await import(tmp + '?y=' + Date.now())).default;
r = await W3.fetch(new Request('https://legacy.webai.ly/'), env, ctx); t = await r.text();
ok(r.status === 200 && t.includes('legacy-site'), 'get_site_ptr not deployed yet => falls back to the legacy RPC (no outage if the Worker ships before the migration)');
PTR_DEPLOYED = true; FAIL_DB = true;
const W4 = (await import(tmp + '?z=' + Date.now())).default;
r = await W4.fetch(new Request(R + '/css/app.css'), env, ctx);
ok(r.status !== 200 || (await r.text()) !== 'body{color:#f00}', 'DB down never serves another tenant\'s data');
FAIL_DB = false;

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
