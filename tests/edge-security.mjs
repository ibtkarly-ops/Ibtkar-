// Edge Worker security tests (no browser, no network). Run: node tests/edge-security.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const tmp = path.join(os.tmpdir(), 'ibk-worker-' + process.pid + '.mjs');
fs.copyFileSync(process.env.WORKER_FILE || new URL('../dist/_worker.js', import.meta.url), tmp);
const W = (await import(tmp)).default;
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('FAIL  ' + m); } };

const SITES = { royal: '<html><head><title>Royal</title></head><body>royal-site</body></html>', other: '<html><head></head><body>other-site</body></html>' };
globalThis.fetch = async (u, init) => {
  const s = String(u);
  if (s.includes('/rpc/get_published_site')) { const slug = JSON.parse(init.body).p_slug; return new Response(JSON.stringify(SITES[slug] ? [{ website_id: slug, html: SITES[slug], hash: 'h' + slug }] : []), { status: 200, headers: { 'content-type': 'application/json' } }); }
  if (s.includes('/rpc/get_site_ptr')) { const slug = JSON.parse(init.body).p_slug; return new Response(JSON.stringify(SITES[slug] ? [{ website_id: slug, release_id: null, html: SITES[slug], hash: 'h' + slug }] : []), { status: 200, headers: { 'content-type': 'application/json' } }); }
  if (s.includes('/rpc/get_published_by_host')) return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
  return new Response('[]', { status: 200 });
};
const PLATFORM = '<!doctype html><title>IBTIKAR platform</title>';
const env = { SITES_ROOT_DOMAIN: 'webai.ly', APP_HOSTS: 'ibtkar.ly', PROXY_KEY: 'k'.repeat(32), WAF: 'on', ASSETS: { fetch: async () => new Response(PLATFORM, { status: 200, headers: { 'content-type': 'text/html' } }) } };
const ctx = { waitUntil() {} };
const call = (url, headers = {}, e = env, method = 'GET') => W.fetch(new Request(url, { method, headers }), e, ctx);
const body = (r) => r.text();

console.log('trusted proxy header');
ok(W.__test.trustedProxy(new Request('https://x/', { headers: { 'x-ibk-proxy': env.PROXY_KEY } }), env), 'correct secret accepted');
ok(!W.__test.trustedProxy(new Request('https://x/', { headers: { 'x-ibk-proxy': 'wrong'.repeat(8) } }), env), 'wrong secret rejected');
ok(!W.__test.trustedProxy(new Request('https://x/'), env), 'missing secret rejected');
ok(!W.__test.trustedProxy(new Request('https://x/', { headers: { 'x-ibk-proxy': 'k'.repeat(32) } }), { PROXY_KEY: 'short' }), 'short configured key never trusted');
ok(!W.__test.trustedProxy(new Request('https://x/', { headers: { 'x-ibk-proxy': '' } }), {}), 'no key configured => never trusted');

console.log('host header injection');
let r = await call('https://ibtkar.ly/', { 'x-ibk-host': 'royal.webai.ly' });
ok((await body(r)).includes('IBTIKAR platform'), 'forged X-IBK-Host without secret: platform page, not the tenant page');
r = await call('https://ibtkar.ly/', { 'x-ibk-host': 'royal.webai.ly', 'x-ibk-proxy': env.PROXY_KEY });
ok((await body(r)).includes('royal-site'), 'X-IBK-Host with the secret selects the tenant');
r = await call('https://ibtkar.ly/', { 'x-ibk-host': 'royal.webai.ly', 'x-ibk-proxy': 'bad'.repeat(11) });
ok((await body(r)).includes('IBTIKAR platform'), 'wrong secret ignored');
r = await call('https://ibtkar.ly/', { 'x-ibk-host': '-bad..host', 'x-ibk-proxy': env.PROXY_KEY });
ok((await body(r)).includes('IBTIKAR platform'), 'malformed forwarded host ignored even with the secret');

console.log('tenant isolation on hosts');
r = await call('https://royal.webai.ly/');
let t = await body(r);
ok(r.status === 200 && t.includes('royal-site') && !t.includes('other-site'), 'royal.webai.ly serves only royal');
ok(/sandbox/.test(r.headers.get('content-security-policy') || '') && !/allow-same-origin/.test(r.headers.get('content-security-policy')), 'site responses are sandboxed without allow-same-origin');
ok(r.headers.get('x-content-type-options') === 'nosniff' && !!r.headers.get('permissions-policy') && !!r.headers.get('strict-transport-security'), 'site responses carry nosniff, Permissions-Policy, HSTS');
r = await call('https://missing.webai.ly/');
ok(r.status === 404, 'unknown subdomain => 404');

console.log('file paths on customer hosts');
for (const p of ['/style.css', '/favicon.ico', '/app.js', '/image.png', '/assets/core.js', '/.well-known/x']) {
  r = await call('https://royal.webai.ly' + p); t = await body(r);
  ok(r.status === 404 && !t.includes('IBTIKAR platform'), p + ' => real 404, never the platform page');
}
r = await call('https://royal.webai.ly/robots.txt'); t = await body(r);
ok(r.status === 200 && /User-agent/.test(t) && /text\/plain/.test(r.headers.get('content-type')), 'robots.txt served with text/plain');
r = await call('https://royal.webai.ly/sitemap.xml');
ok(r.status === 200 && /xml/.test(r.headers.get('content-type')), 'sitemap.xml served with xml type');

console.log('internal files and traversal');
for (const p of ['/_worker.js', '/_routes.json', '/_headers']) { r = await call('https://ibtkar.ly' + p); ok(r.status === 404, p + ' hidden'); }
for (const p of ['/../etc/passwd', '/%2e%2e/%2e%2e/etc/passwd', '/a/..%2f..%2fsecret', '/.env', '/wp-admin/x']) { r = await call('https://royal.webai.ly' + p); ok(r.status === 403, 'WAF blocks ' + p); }

console.log('waf rules');
for (const q of ['?q=<script>alert(1)</script>', "?id=1' or '1'='1", '?u=http://169.254.169.254/latest', '?x=;cat /etc/passwd']) { r = await call('https://royal.webai.ly/' + q); ok(r.status === 403, 'WAF blocks ' + q.slice(0, 30)); }
ok(W.__test.wafInspect('/', '', 'TRACE')?.status === 405, 'TRACE refused');

console.log('distributed rate limiter binding');
let calls = 0;
const e2 = { ...env, RATE_LIMITER: { limit: async () => { calls++; return { success: calls <= 2 }; } } };
const codes = [];
for (let i = 0; i < 4; i++) codes.push((await call('https://royal.webai.ly/', { 'cf-connecting-ip': '203.0.113.9' }, e2)).status);
ok(codes.join() === '200,200,429,429', 'RATE_LIMITER binding enforces the limit (' + codes.join() + ')');
const e3 = { ...env, RATE_LIMITER: { limit: async () => { throw new Error('down'); } } };
ok((await call('https://royal.webai.ly/', { 'cf-connecting-ip': '203.0.113.10' }, e3)).status === 200, 'binding failure falls back to local counter (does not take the site down)');

fs.unlinkSync(tmp);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
