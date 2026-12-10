// IBTIKAR front end on a plain VPS: serves web/dist and runs the SAME edge worker (dist/_worker.js) on Node 20+.
// The worker is the one Cloudflare Pages runs; here it gets a tiny stand-in for the two things Pages provides:
//   env.ASSETS.fetch(request)  -> static files from dist, with the SPA fallback and the rules of dist/_headers
//   the client's address       -> read from the reverse proxy in front (Caddy / nginx) when TRUST_PROXY=1
// Nothing else is needed: Supabase stays where it is (SB_URL / SB_KEY are read from the environment like on Pages).
//
//   node infra/web-node/server.mjs            (see docs/SCALING.md for the 30-minute setup, the Caddyfile and the systemd unit)
//
// Environment (all optional except SB_URL / SB_KEY if the worker should serve customer sites from the edge):
//   IBK_DIST          folder with the build            default: ../../web/dist
//   PORT, BIND        listen address                   default: 8080 on 127.0.0.1 (put Caddy in front)
//   TRUST_PROXY=1     believe X-Forwarded-For / -Proto / Host from the proxy in front (only when BIND is loopback or a private net)
//   SB_URL, SB_KEY, PROXY_KEY, SITES_ROOT_DOMAIN, APP_HOSTS, PLATFORM_URL, EDGE_SITES, EDGE_TIMEOUT_MS, WAF, SEC_REPORT_KEY, ASSISTANTS
//   EDGE_CACHE_ENTRIES  size of the in-memory page cache (default 2000)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(process.env.IBK_DIST || path.join(HERE, '..', '..', 'web', 'dist'));
const PORT = process.env.PORT === undefined ? 8080 : Number(process.env.PORT);
const BIND = process.env.BIND || '127.0.0.1';
const TRUST = process.env.TRUST_PROXY === '1';
const KEYS = ['SB_URL', 'SB_KEY', 'PROXY_KEY', 'SITES_ROOT_DOMAIN', 'APP_HOSTS', 'PLATFORM_URL', 'EDGE_SITES', 'EDGE_TIMEOUT_MS', 'WAF', 'SEC_REPORT_KEY', 'ASSISTANTS'];

if (!fs.existsSync(path.join(ROOT, '_worker.js'))) { console.error(`ibtikar-web: ${ROOT}/_worker.js not found. Build first (cd web && node scripts/build.mjs) or set IBK_DIST.`); process.exit(1); }
// Cloudflare gives the worker a shared edge cache (caches.default) that keeps customer pages for minutes, so a visit does not
// cost a database call. On a VPS that cache does not exist, so this is a small in-memory one with the same two calls the worker
// uses (match / put) and the same max-age rule. Bounded: the oldest entries leave first.
const MEM = new Map();
const MEM_MAX = Math.max(100, Number(process.env.EDGE_CACHE_ENTRIES) || 2000);
const ckey = (r) => (typeof r === 'string' ? r : r.url);
if (!globalThis.caches) {
  globalThis.caches = {
    default: {
      async match(req) {
        const k = ckey(req), e = MEM.get(k);
        if (!e) return undefined;
        if (e.exp < Date.now()) { MEM.delete(k); return undefined; }
        MEM.delete(k); MEM.set(k, e);   // most recently used goes last
        return new Response(e.body, { status: e.status, headers: e.headers });
      },
      async put(req, res) {
        const m = /max-age=(\d+)/.exec(res.headers.get('cache-control') || '');
        const body = await res.arrayBuffer();
        MEM.set(ckey(req), { body, status: res.status, headers: [...res.headers], exp: Date.now() + (m ? Number(m[1]) * 1000 : 60000) });
        while (MEM.size > MEM_MAX) MEM.delete(MEM.keys().next().value);
      },
    },
  };
}

// dist/_worker.js is an ES module but has no package.json saying so (Cloudflare does not need one), and Node would guess,
// reparse it and print a warning at every start. So load a copy with the .mjs extension, named after its content (written
// atomically, safe when several processes start together). The bundle has no imports of its own, so nothing else is needed.
const workerSrc = fs.readFileSync(path.join(ROOT, '_worker.js'));
const workerCopy = path.join(os.tmpdir(), `ibk-worker-${crypto.createHash('sha256').update(workerSrc).digest('hex').slice(0, 16)}.mjs`);
if (!fs.existsSync(workerCopy)) {
  const part = `${workerCopy}.${process.pid}.tmp`;
  fs.writeFileSync(part, workerSrc);
  fs.renameSync(part, workerCopy);
}
const worker = (await import(pathToFileURL(workerCopy).href)).default;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.mp4': 'video/mp4', '.pdf': 'application/pdf', '.map': 'application/json',
};

// dist/_headers: "/pattern" lines followed by indented "Name: value" lines. `*` matches anything (Cloudflare Pages syntax, the subset we use).
function readHeaderRules() {
  let txt = '';
  try { txt = fs.readFileSync(path.join(ROOT, '_headers'), 'utf8'); } catch { return []; }
  const rules = []; let cur = null;
  for (const raw of txt.split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    if (/^\s/.test(raw)) { const i = raw.indexOf(':'); if (cur && i > 0) cur.h.push([raw.slice(0, i).trim(), raw.slice(i + 1).trim()]); }
    else { cur = { re: new RegExp('^' + raw.trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'), h: [] }; rules.push(cur); }
  }
  return rules;
}
const RULES = readHeaderRules();

function pickFile(pathname) {
  let p; try { p = decodeURIComponent(pathname); } catch { return null; }
  if (p.includes('\0')) return null;
  let f = path.join(ROOT, p);
  if (f !== ROOT && !f.startsWith(ROOT + path.sep)) return null;
  try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch { /* handled below */ }
  if (fs.existsSync(f) && fs.statSync(f).isFile()) return f;
  // a path with a file extension that does not exist is a real 404; anything else is a page of the single-page app
  if (/\.[a-z0-9]{2,5}$/i.test(p)) return null;
  return path.join(ROOT, 'index.html');
}

// the stand-in for Cloudflare's static assets binding
async function assets(request) {
  const url = new URL(request.url);
  const method = request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') return new Response('Method Not Allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  const f = pickFile(url.pathname);
  if (!f) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const st = await fs.promises.stat(f);
  const headers = new Headers({ 'content-type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'content-length': String(st.size), 'last-modified': st.mtime.toUTCString() });
  for (const r of RULES) if (r.re.test(url.pathname)) for (const [k, v] of r.h) headers.set(k, v);
  if (!headers.has('cache-control')) headers.set('cache-control', 'public, max-age=0, must-revalidate');
  if (method === 'HEAD') return new Response(null, { status: 200, headers });
  return new Response(Readable.toWeb(fs.createReadStream(f)), { status: 200, headers });
}

const env = { ASSETS: { fetch: (r) => assets(r instanceof Request ? r : new Request(r)) } };
for (const k of KEYS) if (process.env[k] !== undefined && process.env[k] !== '') env[k] = process.env[k];

const ctx = { waitUntil(p) { Promise.resolve(p).catch(() => {}); }, passThroughOnException() {} };

function toRequest(req) {
  const h = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) h.set(k, Array.isArray(v) ? v.join(', ') : v);
  // a visitor can never supply the headers the worker trusts: they are rebuilt here from what this process knows
  for (const k of ['cf-connecting-ip', 'x-ibk-host', 'x-ibk-proxy', 'x-ibk-client-ip']) h.delete(k);
  const xf = TRUST ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : '';
  h.set('cf-connecting-ip', xf || req.socket.remoteAddress || '');
  const host = (TRUST && req.headers['x-forwarded-host']) || req.headers.host || 'localhost';
  const proto = (TRUST && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim()) || 'http';
  if (env.PROXY_KEY && env.PROXY_KEY.length >= 16) { h.set('x-ibk-host', String(host).split(':')[0].toLowerCase()); h.set('x-ibk-proxy', env.PROXY_KEY); }
  const init = { method: req.method, headers: h, redirect: 'manual' };
  if (req.method !== 'GET' && req.method !== 'HEAD') { init.body = Readable.toWeb(req); init.duplex = 'half'; }
  return new Request(`${proto}://${host}${req.url}`, init);
}

async function send(res, out, head) {
  const headers = {};
  for (const [k, v] of out.headers) if (k !== 'set-cookie') headers[k] = v;
  const cookies = typeof out.headers.getSetCookie === 'function' ? out.headers.getSetCookie() : [];
  if (cookies.length) headers['set-cookie'] = cookies;
  res.writeHead(out.status, out.statusText || undefined, headers);
  if (head || !out.body) return res.end();
  Readable.fromWeb(out.body).on('error', () => res.destroy()).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.url === '/__health') { res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }); return res.end('ok'); }
    const out = await worker.fetch(toRequest(req), env, ctx);
    await send(res, out, req.method === 'HEAD');
  } catch (e) {
    console.error('ibtikar-web: request failed:', e && e.message ? e.message : e);
    if (!res.headersSent) { res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }); }
    res.end('Internal error');
  }
});
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;
server.listen(PORT, BIND, () => {
  const a = server.address();
  console.log(`ibtikar-web listening on http://${a.address}:${a.port}  dist=${ROOT}  supabase=${env.SB_URL ? 'configured' : 'NOT configured (customer sites fall back to the app)'}  proxy-trust=${TRUST ? 'on' : 'off'}`);
});
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 8000).unref(); });
