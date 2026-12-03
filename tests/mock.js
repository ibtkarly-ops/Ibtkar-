"use strict";
// Shared Playwright helpers: a fake signed-in Supabase session plus mocked
// REST / RPC / Auth / Edge-Function endpoints, so the dashboard can be
// exercised end to end (and screenshotted) without touching the live project.
//
//   const { launch } = require('./mock');
//   const { page, close, calls } = await launch({ role:'super_admin', tables:{...}, functions:{...} });
//
// `calls` records every mocked request ({method,url,body}) for assertions.

const path = require('path');
const http = require('http');
const fs = require('fs');
const { chromium } = require('playwright');

// Which build to test: IBK_DIR=dist runs the same tests against the optimized build
// (scripts/build.mjs). IBK_HTTP=1 serves that folder over http with the same
// "single-page-application" fallback as Cloudflare, instead of file:// URLs.
const DIR = path.resolve(__dirname, '..', process.env.IBK_DIR || 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
let serverP = null;
function serve(dir) {
  if (serverP) return serverP;
  serverP = new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      let f = path.join(dir, u);
      if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(dir, 'index.html');
      res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    srv.unref();
    srv.listen(0, '127.0.0.1', () => resolve('http://127.0.0.1:' + srv.address().port));
  });
  return serverP;
}

const REF = 'ppegbmqkcdwopakewetl';
const UID = '11111111-2222-3333-4444-555555555555';

const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const jwt = (payload) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.sig`;

function makeSession({ expiresIn = 3600, name = 'ايوب' } = {}) {
  const now = Math.floor(Date.now() / 1000);
  return {
    access_token: jwt({ sub: UID, role: 'authenticated', exp: now + expiresIn, email: 'admin@test.ly' }),
    token_type: 'bearer',
    expires_in: expiresIn,
    expires_at: now + expiresIn,
    refresh_token: 'rt-' + Math.random().toString(36).slice(2),
    user: { id: UID, aud: 'authenticated', role: 'authenticated', email: 'admin@test.ly', user_metadata: { full_name: name } },
  };
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,HEAD,OPTIONS',
  'access-control-expose-headers': 'content-range',
};

async function launch(opts = {}) {
  const {
    role = 'super_admin',
    signedIn = true,
    tables = {},
    rpc = {},
    functions = {},
    viewport = { width: 390, height: 844 },
    dark = false,
    expiresIn = 3600,
    scale = 1,
    lang = 'ar',
    native = true,        // keep the browser's own confirm()/prompt() so tests can answer them with page.on('dialog'); pass native:false to use the in-page dialogs
  } = opts;

  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport, deviceScaleFactor: scale });
  const page = await context.newPage();
  const calls = [];
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });

  const session = makeSession({ expiresIn });
  const profile = { id: UID, full_name: 'ايوب رضاء', role, lang: 'ar', status: 'active', created_at: new Date().toISOString() };
  const T = { profiles: [profile], notifications: [], websites: [], plans: [], banners: [], ...tables };

  await context.addInitScript(([ref, sess, isIn, isDark, lg, nat]) => {
    if (nat) window.__ibkNative = 1;
    try {
      if (isIn) localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(sess));
      if (isDark) localStorage.setItem('theme', 'dark');
      localStorage.setItem('lang', lg);
    } catch (e) { /* ignore */ }
  }, [REF, session, signedIn, dark, lang, native]);

  // Have I Been Pwned range API (the password breach check): always answered here, never from the real network.
  // opts.hibp = (prefix) => 'SUFFIX:COUNT\r\n…' (default: nothing found); opts.hibpDown = true makes the service unreachable.
  await context.route('https://api.pwnedpasswords.com/**', async (route) => {
    const req = route.request(), u = new URL(req.url());
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'Add-Padding', 'access-control-allow-methods': 'GET' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors, body: '' });
    calls.push({ method: req.method(), url: u.href, headers: req.headers(), body: null, hibp: true });
    if (opts.hibpDown) return route.abort('failed');
    return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/plain' }, body: opts.hibp ? await opts.hibp(u.pathname.split('/').pop()) : '' });
  });

  await context.route('**/*supabase.co/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();
    let body = null;
    try { body = req.postDataJSON(); } catch { body = req.postData(); }
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    calls.push({ method, url: url.pathname + url.search, body });
    const json = (status, data, extra = {}) => route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json', ...extra }, body: JSON.stringify(data) });

    if (url.pathname.startsWith('/auth/v1/token')) {
      const s = makeSession({ expiresIn });
      return json(200, s);
    }
    if (url.pathname.startsWith('/auth/v1/user')) return json(200, session.user);
    if (url.pathname.startsWith('/auth/v1/')) return json(200, {});

    if (url.pathname.startsWith('/functions/v1/')) {
      const name = url.pathname.split('/')[3];
      const h = functions[name];
      if (typeof h === 'function') {
        const r = await h(body, url);
        if (r && r.delayMs) await new Promise((x) => setTimeout(x, r.delayMs));
        if (r && r.hang) return new Promise(() => {});
        return json(r.status || 200, r.body ?? r);
      }
      return json(200, h ?? { ok: true });
    }

    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      const fn = url.pathname.split('/')[4];
      const h = rpc[fn];
      const v = typeof h === 'function' ? await h(body) : h;
      if (v && typeof v === 'object' && '__status' in v) return json(v.__status, v.__body ?? { message: v.__body });
      return json(200, v === undefined ? true : v);
    }

    if (url.pathname.startsWith('/rest/v1/')) {
      const table = url.pathname.split('/')[3];
      const accept = req.headers()['accept'] || '';
      let rows = T[table] || [];
      if (method === 'GET' || method === 'HEAD') {
        // minimal PostgREST-style filtering: ?col=eq.value (ignored params still return everything, as before)
        for (const [k, v] of url.searchParams) {
          if (['select', 'order', 'limit', 'offset'].includes(k)) continue;
          const m = /^eq\.(.*)$/.exec(v);
          if (m) rows = rows.filter((r) => String(r[k]) === m[1]);
        }
        const range = { 'content-range': `0-${Math.max(rows.length - 1, 0)}/${rows.length}` };
        if (method === 'HEAD') return route.fulfill({ status: 200, headers: { ...CORS, ...range } });
        if (accept.includes('vnd.pgrst.object')) return json(rows.length ? 200 : 406, rows[0] || { code: 'PGRST116', message: 'no rows' }, range);
        return json(200, rows, range);
      }
      // write: echo back with an id
      const echo = Array.isArray(body) ? body : [{ id: 'new-' + Math.random().toString(36).slice(2, 8), ...(body || {}) }];
      if (method === 'POST' && Array.isArray(T[table])) T[table].push(...echo);
      if (accept.includes('vnd.pgrst.object')) return json(201, echo[0]);
      return json(method === 'POST' ? 201 : 200, echo);
    }
    return json(200, {});
  });

  const file = opts.file || path.join(DIR, 'index.html');
  const base = process.env.IBK_HTTP ? (await serve(path.dirname(file))) + '/' + path.basename(file) : 'file://' + file;
  const url = base + (opts.hash || '');
  const open = async (hash = '') => { await page.goto(base + hash); };

  return { browser, context, page, calls, errors, T, session, open, url, close: () => browser.close() };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = { launch, sleep, serve, UID, REF, DIR };
