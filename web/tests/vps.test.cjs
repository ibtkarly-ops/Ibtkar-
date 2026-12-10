// The VPS adapter (infra/web-node/server.mjs): the same edge worker as on Cloudflare, running on plain Node, in front of a mock Supabase.
// It must serve the app and its files exactly like Pages does, serve a customer site by host name from the database, keep the
// database out of the hot path with its page cache, ignore forged routing headers, refuse path tricks, and survive a burst.
const { spawn } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { reporter } = require('./support/run.cjs');

const DIST = path.resolve(__dirname, '..', 'dist');
const SERVER = path.resolve(__dirname, '..', '..', 'infra', 'web-node', 'server.mjs');
const KEY = crypto.randomBytes(16).toString('hex');
const SITE_HTML = '<!doctype html><html lang="ar"><head><meta charset="utf-8"><title>Demo Cafe</title></head><body><h1>Demo Cafe</h1></body></html>';

function raw(port, { method = 'GET', path: p = '/', headers = {}, body } = {}) {
  return new Promise((res, rej) => {
    const r = http.request({ host: '127.0.0.1', port, method, path: p, headers, agent: false }, (m) => {
      const chunks = []; m.on('data', (c) => chunks.push(c)); m.on('end', () => res({ status: m.statusCode, headers: m.headers, body: Buffer.concat(chunks) }));
    });
    r.on('error', rej); r.setTimeout(8000, () => r.destroy(new Error('timeout')));
    if (body) r.write(body); r.end();
  });
}

(async () => {
  const R = reporter('vps');

  // ---- a mock Supabase that knows one published site ----
  const calls = { ptr: 0, other: 0, keyOk: true };
  const sb = http.createServer((req, rsp) => {
    let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
      if (req.headers.apikey !== 'test-anon-key') calls.keyOk = false;
      const send = (o) => { rsp.writeHead(200, { 'content-type': 'application/json' }); rsp.end(JSON.stringify(o)); };
      if (req.url.startsWith('/rest/v1/rpc/get_site_ptr')) {
        calls.ptr++;
        const a = JSON.parse(b || '{}');
        return send(a.p_slug === 'demo-cafe' ? [{ website_id: 'w-1', html: SITE_HTML, hash: 'h1' }] : []);
      }
      calls.other++;
      send(req.url.includes('platform_settings') ? [{ value: 'ibtkar.ly' }] : []);
    });
  });
  await new Promise((r) => sb.listen(0, '127.0.0.1', r));
  const sbPort = sb.address().port;

  // ---- the adapter ----
  const child = spawn(process.execPath, [SERVER], {
    env: { ...process.env, PORT: '0', BIND: '127.0.0.1', IBK_DIST: DIST, TRUST_PROXY: '1', SB_URL: `http://127.0.0.1:${sbPort}`, SB_KEY: 'test-anon-key', PROXY_KEY: KEY, SITES_ROOT_DOMAIN: 'ibtkar.ly', WAF: 'on' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '', errOut = '';
  child.stderr.on('data', (d) => (errOut += d));
  const port = await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('adapter did not start: ' + out + errOut)), 10000);
    child.stdout.on('data', (d) => { out += d; const m = /listening on http:\/\/127\.0\.0\.1:(\d+)/.exec(out); if (m) { clearTimeout(t); res(+m[1]); } });
    child.on('exit', (c) => rej(new Error('adapter exited ' + c + ' ' + out + errOut)));
  });

  const h = await raw(port, { path: '/__health' });
  R.ok('health check answers ok', h.status === 200 && h.body.toString() === 'ok');

  // ---- the app ----
  const idx = fs.readFileSync(path.join(DIST, 'index.html'));
  const home = await raw(port, { path: '/', headers: { 'x-forwarded-proto': 'https', host: 'ibtkar.ly' } });
  R.ok('GET / returns the built index.html with the worker\'s security headers', home.status === 200 && /text\/html/.test(home.headers['content-type']) && home.body.equals(idx) && /frame-ancestors/.test(home.headers['content-security-policy'] || '') && /max-age/.test(home.headers['strict-transport-security'] || ''), `${home.status} ${home.body.length}/${idx.length}`);
  R.ok('the microphone is allowed for the app itself (dictation) and nothing else sensitive', /microphone=\(self\)/.test(home.headers['permissions-policy'] || '') && /camera=\(\)/.test(home.headers['permissions-policy'] || ''));
  const ver = await raw(port, { path: '/version.txt' });
  R.ok('/version.txt tells which build is running', ver.status === 200 && /^IBTIKAR web v\d+/.test(ver.body.toString()), ver.body.toString().split('\n')[0]);
  const aname = fs.readdirSync(path.join(DIST, 'assets')).find((f) => /\.js$/.test(f));
  const abytes = fs.readFileSync(path.join(DIST, 'assets', aname));
  const as = await raw(port, { path: '/assets/' + aname });
  R.ok('a hashed asset: exact bytes, javascript type, cached for a year as immutable', as.status === 200 && as.body.equals(abytes) && /javascript/.test(as.headers['content-type']) && /immutable/.test(as.headers['cache-control']) && Number(as.headers['content-length']) === abytes.length);
  const spa = await raw(port, { path: '/app/sites/123' });
  R.ok('an app route without a file falls back to the single-page app (like Pages)', spa.status === 200 && spa.body.equals(idx));
  const nf = await raw(port, { path: '/assets/nope.js' });
  R.ok('a missing file is a real 404, not the app', nf.status === 404 && !nf.body.equals(idx));
  const head = await raw(port, { method: 'HEAD', path: '/' });
  R.ok('HEAD answers headers only', head.status === 200 && head.body.length === 0 && Number(head.headers['content-length']) === idx.length);
  const post = await raw(port, { method: 'POST', path: '/', headers: { 'content-type': 'text/plain' }, body: 'x' });
  R.ok('a POST to the app is refused politely (no crash, no 5xx)', post.status >= 400 && post.status < 500, String(post.status));

  // ---- path tricks and private files ----
  const tricks = ['/..%2f..%2fetc/passwd', '/%2e%2e/%2e%2e/etc/passwd', '/assets/../../package.json', '/assets/..%5c..%5cpackage.json', '/%00.js', '/_worker.js', '/_headers', '/_routes.json'];
  const tr = await Promise.all(tricks.map((t) => raw(port, { path: t })));
  const leaked = tr.some((x, i) => /root:|"name"\s*:|export default|Cache-Control/.test(x.body.toString()) && !x.body.equals(idx));
  R.ok('traversal tricks and the worker\'s own files are never served', !leaked && tr.every((x) => x.status !== 500), tr.map((x) => x.status).join(','));

  // ---- a customer site, by host name, from the database ----
  const site = await raw(port, { path: '/', headers: { host: 'demo-cafe.ibtkar.ly', 'x-forwarded-proto': 'https' } });
  R.ok('demo-cafe.ibtkar.ly is served from the database, isolated (sandbox CSP)', site.status === 200 && /Demo Cafe/.test(site.body.toString()) && /sandbox/.test(site.headers['content-security-policy'] || ''), `${site.status} ${site.headers['content-security-policy'] || ''}`.slice(0, 120));
  R.ok('the database call carries the key from the environment', calls.keyOk);
  const ghost = await raw(port, { path: '/', headers: { host: 'ghost.ibtkar.ly', 'x-forwarded-proto': 'https' } });
  R.ok('a name with no site is a 404, not the platform page', ghost.status === 404 && !ghost.body.equals(idx), String(ghost.status));

  // ---- forged routing headers ----
  const forged = await raw(port, { path: '/', headers: { host: 'ibtkar.ly', 'x-forwarded-proto': 'https', 'x-ibk-host': 'demo-cafe.ibtkar.ly', 'x-ibk-proxy': KEY, 'cf-connecting-ip': '1.2.3.4' } });
  R.ok('a visitor cannot pick another site by sending routing headers, even with the real key', forged.status === 200 && forged.body.equals(idx) && !/Demo Cafe/.test(forged.body.toString()));

  // ---- the cache keeps the database out of the hot path, a burst is absorbed ----
  const before = calls.ptr;
  async function burst(n, conc, mk) {
    const lat = []; const codes = {}; let bad = 0, i = 0;
    const t0 = process.hrtime.bigint();
    await Promise.all(Array.from({ length: conc }, async () => {
      while (i < n) {
        const k = i++; const s = process.hrtime.bigint();
        try { const r = await raw(port, mk(k)); codes[r.status] = (codes[r.status] || 0) + 1; if (r.status !== 200) bad++; } catch { codes.err = (codes.err || 0) + 1; bad++; }
        lat.push(Number(process.hrtime.bigint() - s) / 1e6);
      }
    }));
    lat.sort((a, b) => a - b);
    return { bad, codes, rps: Math.round(n / (Number(process.hrtime.bigint() - t0) / 1e9)), p99: Math.round(lat[Math.floor(lat.length * 0.99)]) };
  }
  // Real visitors come from many addresses (Caddy passes each one in X-Forwarded-For). 600 different visitors, 2-3 requests each.
  const ip = (k) => `10.${(k % 600 >> 8) + 1}.${(k % 600) & 255}.${(k * 7) % 250 + 1}`;
  const bs = await burst(1500, 40, (k) => ({ path: '/', headers: { host: 'demo-cafe.ibtkar.ly', 'x-forwarded-proto': 'https', 'x-forwarded-for': ip(k) } }));
  R.ok('1,500 visits to a customer site from 600 different visitors (40 at a time): all served, and the database was asked 0 more times (page cache)', bs.bad === 0 && calls.ptr === before, `ok=${1500 - bs.bad}/1500 ${JSON.stringify(bs.codes)}, db calls +${calls.ptr - before}, ${bs.rps} req/s, p99 ${bs.p99} ms (this sandbox, not a benchmark)`);
  const ba = await burst(1500, 40, (k) => ({ path: '/assets/' + aname, headers: { 'x-forwarded-for': ip(k + 300) } }));
  R.ok('1,500 asset downloads from 600 different visitors (40 at a time): all served', ba.bad === 0, `${JSON.stringify(ba.codes)}, ${ba.rps} req/s, p99 ${ba.p99} ms (this sandbox, not a benchmark)`);
  // One address hammering is still limited by the worker's own firewall (240 a minute): 300 quick requests from one visitor must hit 429, and another visitor must be unaffected.
  const one = await burst(300, 20, () => ({ path: '/', headers: { 'x-forwarded-for': '203.0.113.9' } }));
  const other = await raw(port, { path: '/', headers: { 'x-forwarded-for': '198.51.100.4' } });
  R.ok('one address sending 300 requests in a moment is limited (429), and a different visitor is not affected', (one.codes[429] || 0) >= 40 && one.codes[200] >= 150 && other.status === 200, `${JSON.stringify(one.codes)}, other visitor ${other.status}`);
  const alive = await raw(port, { path: '/__health' });
  R.ok('still healthy after the bursts, and nothing was printed as an error', alive.status === 200 && errOut === '', errOut.slice(0, 200));

  // ---- clean stop ----
  const code = await new Promise((res) => { child.on('exit', (c) => res(c)); child.kill('SIGTERM'); });
  R.ok('SIGTERM stops it cleanly (exit code 0)', code === 0, String(code));
  sb.close();
  R.done();
})().catch((e) => { console.error('FAIL vps harness:', e && e.stack ? e.stack : e); process.exit(1); });
