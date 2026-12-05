// IBTIKAR edge for a VPS: runs the SAME request handler as the Cloudflare Worker (dist/_worker.js) on plain Node 22.
// No framework, no dependencies. Static files come from STATIC_DIR (the built `dist/`), published sites from Supabase RPCs
// (Supabase Cloud or a self-hosted Supabase: only SB_URL / SB_KEY change).
//
// Env: PORT=8080  ASK_PORT=9090 (internal-only, for Caddy on-demand TLS)  STATIC_DIR  WORKER_FILE
//      SB_URL SB_KEY APP_HOSTS SITES_ROOT_DOMAIN PROXY_KEY WAF  TRUST_PROXY=1 (only behind Caddy/nginx)  RATE_PER_MIN
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const STATIC_DIR = path.resolve(process.env.STATIC_DIR || path.join(here, '../../dist'));
const WORKER_FILE = process.env.WORKER_FILE || path.join(STATIC_DIR, '_worker.js');
const PORT = +process.env.PORT || 8080;
const ASK_PORT = process.env.ASK_PORT === '0' ? 0 : +process.env.ASK_PORT || 9090;
const TRUST_PROXY = process.env.TRUST_PROXY === '1';

/* ---- the Worker module (ESM source, loaded from text so the file extension does not matter) ---- */
const src = fs.readFileSync(WORKER_FILE, 'utf8');
const worker = (await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'))).default;

/* ---- Cache API stand-in (the Worker uses it for the stale-while-error copy of each published site) ---- */
const MAXC = 2000, store = new Map();
globalThis.caches = { default: {
  async match(req) { const k = req.url, v = store.get(k); if (!v) return undefined; store.delete(k); store.set(k, v); return new Response(v.body, { headers: v.headers }); },
  async put(req, res) { const body = await res.text(); store.set(req.url, { body, headers: [...res.headers] }); if (store.size > MAXC) store.delete(store.keys().next().value); },
} };

/* ---- static assets (what env.ASSETS.fetch does on Cloudflare) ---- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.webmanifest': 'application/manifest+json', '.pdf': 'application/pdf', '.mp4': 'video/mp4' };
const HIDDEN = new Set(['_worker.js', '_routes.json', '_headers', '_redirects', '.assetsignore', 'README.md']);
const etagOf = (st) => '"' + st.size.toString(36) + '-' + Math.floor(st.mtimeMs).toString(36) + '"';
function cacheFor(rel) {
  if (rel.startsWith('assets/')) return 'public, max-age=31536000, immutable';
  if (rel.startsWith('vendor/')) return 'public, max-age=86400';
  if (rel === 'sw.js') return 'no-cache';
  return rel.endsWith('.html') ? 'no-cache' : 'public, max-age=3600';
}
function resolveFile(pathname) {
  let p;
  try { p = decodeURIComponent(pathname); } catch { return null; }
  if (p.includes('\0') || p.includes('\\')) return null;
  const rel = path.posix.normalize('/' + p).slice(1);
  const abs = path.resolve(STATIC_DIR, rel);
  if (abs !== STATIC_DIR && !abs.startsWith(STATIC_DIR + path.sep)) return null;          // path traversal
  if (rel.split('/').some((s) => HIDDEN.has(s) || (s.startsWith('.') && s !== '.well-known'))) return null;
  return { rel, abs };
}
function statFile(abs) { try { const st = fs.statSync(abs); return st.isFile() ? st : null; } catch { return null; } }
function serveStatic(request) {
  const url = new URL(request.url);
  let f = resolveFile(url.pathname), st = f && statFile(f.abs);
  if (f && !st) { const d = resolveFile(url.pathname.replace(/\/?$/, '/index.html')); if (d && statFile(d.abs)) { f = d; st = statFile(d.abs); } }
  let spa = false;
  if (!st) {
    // same as `not_found_handling: single-page-application`: extension-less misses fall back to index.html, files that do not exist are real 404s
    if (/\.[a-z0-9]{1,8}$/i.test(url.pathname)) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-cache' } });
    f = { rel: 'index.html', abs: path.join(STATIC_DIR, 'index.html') }; st = statFile(f.abs); spa = true;
    if (!st) return new Response('Not found', { status: 404 });
  }
  const headers = { 'content-type': MIME[path.extname(f.abs).toLowerCase()] || 'application/octet-stream', 'cache-control': cacheFor(f.rel), etag: etagOf(st), 'content-length': String(st.size), 'accept-ranges': 'none' };
  if (request.headers.get('if-none-match') === headers.etag) return new Response(null, { status: 304, headers: { etag: headers.etag, 'cache-control': headers['cache-control'] } });
  const body = request.method === 'HEAD' ? null : fs.readFileSync(f.abs);
  return new Response(body, { status: 200, headers });
}
const ASSETS = { fetch: async (req) => serveStatic(req instanceof Request ? req : new Request(req)) };

/* ---- env for the Worker (strings only; ASSETS provided here) ---- */
const env = { ASSETS };
for (const k of ['SB_URL', 'SB_KEY', 'APP_HOSTS', 'SITES_ROOT_DOMAIN', 'PROXY_KEY', 'WAF', 'PLATFORM_URL', 'EDGE_SITES', 'SEC_REPORT_KEY', 'EDGE_TIMEOUT_MS']) if (process.env[k] != null) env[k] = process.env[k];
const SB_URL = env.SB_URL || 'https://ppegbmqkcdwopakewetl.supabase.co', SB_KEY = env.SB_KEY || 'sb_publishable_5Ch9XW29qSLTxPuqvVVBnA_jjHsHtu0';

/* ---- distributed-limiter stand-in: per-IP sliding window in this process (single VPS = single process, so this IS global) ---- */
const RATE = +process.env.RATE_PER_MIN || 600, rl = new Map();
env.RATE_LIMITER = { async limit({ key }) {
  const now = Date.now(); if (rl.size > 20000) rl.clear();
  let b = rl.get(key); if (!b || now - b.t > 60e3) { b = { t: now, n: 0 }; rl.set(key, b); }
  return { success: ++b.n <= RATE };
} };

const ctx = { waitUntil(p) { Promise.resolve(p).catch(() => {}); } };
const HOP = new Set(['connection', 'keep-alive', 'transfer-encoding', 'upgrade']);

function clientIp(req) {
  if (TRUST_PROXY) { const x = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim(); if (x) return x; }
  return req.socket.remoteAddress || '';
}
async function toRequest(req) {
  const proto = TRUST_PROXY && req.headers['x-forwarded-proto'] === 'http' ? 'http' : TRUST_PROXY ? 'https' : 'http';
  const h = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (!HOP.has(k) && v != null) h.set(k, Array.isArray(v) ? v.join(', ') : v);
  // identity headers are NEVER taken from the client: they are rebuilt here from the socket / the trusted proxy
  h.delete('cf-connecting-ip'); h.set('cf-connecting-ip', clientIp(req));
  const host = String(req.headers.host || '').toLowerCase();
  const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : req;
  return new Request(`${proto}://${host}${req.url}`, { method: req.method, headers: h, body, duplex: body ? 'half' : undefined });
}
async function send(res, r, method) {
  const headers = {};
  r.headers.forEach((v, k) => { headers[k] = v; });
  res.writeHead(r.status, headers);
  if (method === 'HEAD' || r.status === 204 || r.status === 304 || !r.body) return res.end();
  res.end(Buffer.from(await r.arrayBuffer()));
}

const server = http.createServer(async (req, res) => {
  try {
    const r = await worker.fetch(await toRequest(req), env, ctx);
    await send(res, r, req.method);
  } catch (e) {
    console.error('edge error', e && e.message);
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Bad gateway');
  }
});
server.requestTimeout = 30e3; server.headersTimeout = 15e3; server.keepAliveTimeout = 5e3;

/* ---- Caddy on-demand TLS "ask" endpoint: only hostnames that belong to a published site / the platform get a certificate ---- */
async function rpc(fn, args) {
  const r = await fetch(SB_URL + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: SB_KEY, authorization: 'Bearer ' + SB_KEY, 'content-type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(4000) });
  if (!r.ok) throw new Error('rpc ' + r.status);
  return r.json();
}
const askCache = new Map();
async function allowed(domain) {
  domain = String(domain || '').toLowerCase();
  if (!/^(?=.{3,253}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(domain)) return false;
  const c = askCache.get(domain); if (c && Date.now() - c.t < 60e3) return c.v;
  let v = false;
  const apps = String(env.APP_HOSTS || 'ibtkar.ly,www.ibtkar.ly,app.ibtkar.ly').split(',').map((s) => s.trim().toLowerCase());
  const root = String(env.SITES_ROOT_DOMAIN || '').toLowerCase();
  if (apps.includes(domain) || (root && (domain === root || domain === 'www.' + root || domain === 'app.' + root))) v = true;
  else {
    try {
      if (root && domain.endsWith('.' + root)) { const rows = await rpc('get_published_site', { p_slug: domain.slice(0, -root.length - 1) }); v = Array.isArray(rows) && !!(rows[0] && rows[0].html); }
      else { const rows = await rpc('get_published_by_host', { p_host: domain }); v = Array.isArray(rows) && !!(rows[0] && rows[0].html); }
    } catch { v = false; }
  }
  if (askCache.size > 5000) askCache.clear();
  askCache.set(domain, { v, t: Date.now() });
  return v;
}
const askServer = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/healthz') { res.writeHead(200); return res.end('ok'); }
  if (u.pathname !== '/ask') { res.writeHead(404); return res.end(); }
  const ok = await allowed(u.searchParams.get('domain'));
  res.writeHead(ok ? 200 : 403); res.end(ok ? 'ok' : 'no');
});

export function start() {
  return new Promise((resolve) => {
    server.listen(PORT, process.env.HOST || '0.0.0.0', () => {
      const done = () => resolve({ server, askServer, port: server.address().port, askPort: askServer.listening ? askServer.address().port : 0 });
      if (ASK_PORT === 0 && process.env.ASK_PORT !== '0') return done();
      if (process.env.ASK_PORT === '0') return askServer.listen(0, '127.0.0.1', done);
      askServer.listen(ASK_PORT, process.env.ASK_HOST || '127.0.0.1', done);
    });
  });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const s = await start(); console.log('ibtikar edge on :' + s.port + ' (ask :' + s.askPort + ') static=' + STATIC_DIR); }
