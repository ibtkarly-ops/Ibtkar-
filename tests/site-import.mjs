import { importSite, isPrivateIp, assertPublicUrl } from '../supabase/functions/site-import/core.js';
let pass = 0, fail = 0; const t = async (n, f) => { try { await f(); pass++; console.log('PASS ', n); } catch (e) { fail++; console.log('FAIL ', n, '-', e.message); } };
const eq = (a, b, m) => { if (a !== b) throw new Error((m || '') + ` expected ${b} got ${a}`); };
const ok = (c, m) => { if (!c) throw new Error(m || 'assert'); };
const rej = async (p, re) => { try { await p; } catch (e) { if (re.test(e.message)) return; throw new Error('wrong error ' + e.message); } throw new Error('did not reject'); };

const DNS = { 'shop.example': ['93.184.216.34'], 'cdn.example': ['93.184.216.35'], 'evil.example': ['10.0.0.5'], 'mixed.example': ['93.184.216.40', '127.0.0.1'], 'redir.example': ['93.184.216.50'], 'meta.example': ['169.254.169.254'] };
const resolve = async (h) => { if (!DNS[h]) throw new Error('nx'); return DNS[h]; };
const mk = (routes, log = []) => async (url, init) => {
  log.push(url); const r = routes[url];
  if (!r) return new Response('nf', { status: 404 });
  if (r.redirect) return new Response(null, { status: 302, headers: { location: r.redirect } });
  return new Response(r.body, { status: r.status || 200, headers: { 'content-type': r.type || 'text/html', ...(r.headers || {}) } });
};
const PNG = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
const site = {
  'https://shop.example/': { body: `<html><head><base href="/x/"><link rel="stylesheet" href="/s/main.css?v=3" integrity="sha384-x" crossorigin="anonymous"><script src="https://cdn.example/lib.js"></script><script src="/app.js"></script></head><body><a href="/about">A</a><a href="https://other.example/">out</a><a href="/missing">m</a><img src="https://cdn.example/p/logo.png" srcset="https://cdn.example/p/logo.png 1x, /big.png 2x"><div style="background:url('/bg.jpg')">مرحبا</div> ${'x'.repeat(300)}</body></html>` },
  'https://shop.example/about': { body: '<html><body><a href="/">home</a><a href="/about/team.html">t</a></body></html>' },
  'https://shop.example/about/team.html': { body: '<html><body>team</body></html>' },
  'https://shop.example/s/main.css?v=3': { type: 'text/css', body: '@import "/s/two.css"; body{background:url(../img/h.png);font-family:x} @font-face{src:url(https://cdn.example/f.woff2)}' },
  'https://shop.example/s/two.css': { type: 'text/css', body: 'a{color:red}' },
  'https://shop.example/img/h.png': { type: 'image/png', body: PNG },
  'https://cdn.example/f.woff2': { type: 'font/woff2', body: PNG },
  'https://cdn.example/p/logo.png': { type: 'image/png', body: PNG },
  'https://shop.example/big.png': { type: 'image/png', body: PNG },
  'https://shop.example/bg.jpg': { type: 'image/jpeg', body: PNG },
  'https://shop.example/app.js': { type: 'text/javascript', body: 'console.log(1)' },
  'https://cdn.example/lib.js': { type: 'text/javascript', body: 'evil()' },
};

await t('private ip classifier', () => {
  for (const ip of ['127.0.0.1', '10.1.1.1', '192.168.0.1', '172.16.0.1', '172.31.255.255', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '999.1.1.1', 'garbage']) ok(isPrivateIp(ip), ip);
  for (const ip of ['93.184.216.34', '8.8.8.8', '172.32.0.1', '2606:4700::1111']) ok(!isPrivateIp(ip), ip);
});
await t('assertPublicUrl blocks bad targets', async () => {
  for (const u of ['file:///etc/passwd', 'ftp://shop.example/', 'http://localhost/', 'http://127.0.0.1/', 'http://[::1]/', 'http://169.254.169.254/latest', 'https://shop.example:8443/', 'https://u:p@shop.example/', 'http://evil.example/', 'http://mixed.example/', 'http://meta.example/', 'http://nx.example/', 'http://svc.internal/', 'notaurl', 'http://2130706433/']) await rej(assertPublicUrl(u, resolve), /blocked/);
  await assertPublicUrl('https://shop.example/', resolve);
});
await t('full import: pages, assets, rewriting', async () => {
  const log = []; const r = await importSite('https://shop.example/', { fetch: mk(site, log), resolve });
  const byPath = Object.fromEntries(r.files.map((f) => [f.path, f]));
  ok(byPath['/'], 'index'); eq(r.pages, 3); ok(byPath['/about'] && byPath['/about/team'], 'subpages');
  const home = byPath['/'].body;
  ok(!/<base/i.test(home) && !/integrity=/.test(home) && !/crossorigin/.test(home), 'base/integrity/crossorigin removed');
  ok(!home.includes('/s/main.css'), 'css rewritten'); ok(/href="\/a\/main-[0-9a-f]{6}\.css"/.test(home), 'css local');
  ok(home.includes('href="/about"'), 'internal page link'); ok(home.includes('https://other.example/'), 'external link kept'); ok(home.includes('href="/missing"'), 'unfetched link untouched');
  ok(home.includes('https://cdn.example/lib.js'), 'third-party script stays external'); ok(!r.files.some((f) => f.body === 'evil()'), 'third-party JS never copied');
  ok(/src="\/a\/app-[0-9a-f]{6}\.js"/.test(home), 'same-origin js local');
  ok(/srcset="\/a\/logo-[0-9a-f]{6}\.png 1x, \/a\/big-[0-9a-f]{6}\.png 2x"/.test(home), 'srcset');
  ok(/url\('\/a\/bg-[0-9a-f]{6}\.jpg'\)/.test(home), 'inline style url'); ok(home.includes('مرحبا'), 'arabic preserved');
  const css = r.files.find((f) => /^\/a\/main-/.test(f.path)); ok(/@import "\/a\/two-/.test(css.body) && /url\(\/a\/h-/.test(css.body) && /url\(\/a\/f-[0-9a-f]{6}\.woff2\)/.test(css.body), 'css refs rewritten: ' + css.body);
  const png = r.files.find((f) => /^\/a\/h-/.test(f.path)); ok(png.body_b64 === btoa(String.fromCharCode(...PNG)) && png.body === undefined, 'binary base64');
  for (const f of r.files) { ok(/^\/[A-Za-z0-9._~@+\/-]*$/.test(f.path), 'safe path ' + f.path); ok(f.kind === 'page' || f.kind === 'asset'); }
  ok(r.skipped.some((s) => s.reason === 'http_404'), 'skips reported');
});
await t('redirect to private ip is blocked mid-chain', async () => {
  const routes = { 'https://shop.example/': { redirect: 'https://redir.example/x' }, 'https://redir.example/x': { redirect: 'http://169.254.169.254/latest/meta-data' } };
  const log = []; await rej(importSite('https://shop.example/', { fetch: mk(routes, log), resolve }), /blocked/);
  ok(!log.some((u) => u.includes('169.254')), 'metadata never requested');
});
await t('asset on private host is not fetched', async () => {
  const log = []; const routes = { 'https://shop.example/': { body: '<img src="http://evil.example/a.png"><img src="http://127.0.0.1/b.png">' + 'y'.repeat(300) } };
  const r = await importSite('https://shop.example/', { fetch: mk(routes, log), resolve });
  ok(!log.some((u) => /evil|127\.0/.test(u)), 'not requested'); ok(r.skipped.length === 2); ok(r.files[0].body.includes('http://evil.example/a.png'));
});
await t('size caps', async () => {
  const routes = { 'https://shop.example/': { body: '<img src="/b.png"><link rel=stylesheet href="/c.css">' + 'z'.repeat(300) }, 'https://shop.example/b.png': { type: 'image/png', body: new Uint8Array(2000) }, 'https://shop.example/c.css': { type: 'text/css', body: 'a{}'.repeat(500) } };
  const r = await importSite('https://shop.example/', { fetch: mk(routes), resolve, limits: { binBytes: 1000, textBytes: 1000 } });
  ok(r.skipped.some((s) => s.reason === 'too_big'), JSON.stringify(r.skipped)); eq(r.assets, 0);
});
await t('page limit + redirects limit', async () => {
  const routes = { 'https://shop.example/': { body: Array.from({ length: 30 }, (_, i) => `<a href="/p${i}">x</a>`).join('') + 'q'.repeat(300) } };
  for (let i = 0; i < 30; i++) routes[`https://shop.example/p${i}`] = { body: '<html>p</html>' };
  const r = await importSite('https://shop.example/', { fetch: mk(routes), resolve, limits: { pages: 5 } }); ok(r.pages <= 5 && r.warnings.includes('page_limit_reached'));
  const loop = { 'https://shop.example/': { redirect: 'https://shop.example/' } };
  await rej(importSite('https://shop.example/', { fetch: mk(loop), resolve }), /too_many_redirects/);
});
await t('start page failures', async () => {
  await rej(importSite('https://shop.example/', { fetch: mk({}), resolve }), /start_page_unavailable/);
  await rej(importSite('https://shop.example/', { fetch: mk({ 'https://shop.example/': { type: 'application/json', body: '{}' } }), resolve }), /start_page_unavailable/);
  await rej(importSite('http://127.0.0.1/', { fetch: mk({}), resolve }), /blocked/);
});
await t('hostile paths cannot escape or collide', async () => {
  const routes = { 'https://shop.example/': { body: '<a href="/a/../../etc">x</a><a href="/%2e%2e/x">y</a><a href="/a%20b/c%00d">z</a><img src="/i/..%2f..%2fsecret.png">' + 'w'.repeat(300) }, 'https://shop.example/a%20b/c%00d': { body: '<html>ok</html>' } };
  const r = await importSite('https://shop.example/', { fetch: mk(routes), resolve });
  for (const f of r.files) ok(!/\.\.|\/\/|%|\\|\0/.test(f.path), 'bad path ' + f.path);
});
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
