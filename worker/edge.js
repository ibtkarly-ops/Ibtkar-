/*
 * worker/edge.js — حافة ابتكار (Cloudflare). يُنسخ عند البناء إلى dist/_worker.js:
 *   - Cloudflare Pages: «advanced mode» (يعمل مع الرفع المباشر/السحب والإفلات ومع wrangler).
 *   - Workers + static assets: wrangler.jsonc يشير إليه بـ main.
 *
 * ماذا يفعل:
 *   1) المواقع المنشورة تُخدَم من الحافة مباشرة: ‎/<اسم-الموقع>‎ على نطاق المنصة، و<اسم>.<النطاق-الجذر>، والنطاقات الخاصة
 *      المتحقق منها (جدول domains). الزائر يستلم HTML الموقع في أول رد: بلا تحميل المنصة (لا core.js ولا supabase.js)
 *      وبلا رحلة ثانية لقاعدة البيانات من المتصفح. ومحركات البحث وواتساب/فيسبوك ترى عنوان الموقع ووصفه وبياناته المنظمة.
 *   2) العزل: الرد يحمل `Content-Security-Policy: sandbox …` بلا allow-same-origin، فيعمل كود موقع العميل بأصل معتم
 *      (opaque origin) تماماً كما كان داخل iframe المعزول: لا يصل إلى localStorage المنصة ولا جلستها.
 *   3) الصمود: نسخة من كل موقع في Cache API؛ إن تعطلت قاعدة البيانات أو أبطأت تُعرض آخر نسخة سليمة (حتى 7 أيام).
 *      وأي خطأ غير متوقع ⇒ تُخدم المنصة كما كانت (العرض من المتصفح) فلا ينكسر شيء.
 *   4) رؤوس أمان لصفحات المنصة (منع تضمينها في مواقع أخرى clickjacking، HSTS، Permissions-Policy).
 * مفتاح إيقاف: متغير البيئة EDGE_SITES=off يعيد السلوك القديم حرفياً (كل شيء من الملفات الثابتة).
 */

const DEF = {
  SB_URL: 'https://ppegbmqkcdwopakewetl.supabase.co',
  SB_KEY: 'sb_publishable_5Ch9XW29qSLTxPuqvVVBnA_jjHsHtu0',
  // نطاقات المنصة نفسها (غير *.pages.dev و*.workers.dev وlocalhost). تُستبدل بمتغير البيئة APP_HOSTS (مفصولة بفواصل).
  APP_HOSTS: 'ibtkar.ly,www.ibtkar.ly,app.ibtkar.ly',
  PLATFORM_URL: 'https://ibtkar-app.pages.dev',
};
// نفس شرط PATH_SLUG في public/index.html
const RESERVED = ['app', 'admin', 'vendor', 'assets', 's', 'c'];
const SLUG_RE = /^\/([a-z0-9][a-z0-9-]{1,38}[a-z0-9])(\/?)$/;
// نفس صلاحيات iframe الموقع في المنصة (showSite) — بلا allow-same-origin
const SANDBOX = 'sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-top-navigation-to-custom-protocols';
const HOOK_V = 2;            // غيّره إذا تغيّر ناتج siteHook (جزء من ETag)
const CACHE_V = 1;           // غيّره لإبطال كل النسخ المخزنة
const FRESH = 15e3;          // عمر النسخة قبل التحقق من القاعدة (نشر جديد يظهر خلال 15 ثانية كحد أقصى)
const NEG_FRESH = 60e3;      // «لا يوجد موقع بهذا الاسم» يُحفظ دقيقة (يحمي القاعدة من الروابط العشوائية)
const STALE = 7 * 864e5;     // أقصى عمر لنسخة احتياطية تُعرض عند تعطل القاعدة
const CFG_FRESH = 300e3;     // إعداد النطاق الجذر
const TIMEOUT = 4000;

/* ---------- نفس سكربت المنصة الذي يُحقن في الموقع (siteHook في public/index.html) — اختبار tests/edge.js يتحقق من التطابق ---------- */
function siteHook(sbUrl, site, view) {
  const api = sbUrl + '/functions/v1';
  return '<script>(function(){var S=' + JSON.stringify(site) + ',A=' + JSON.stringify(api) + ',sid="";try{sid=sessionStorage.getItem("ibk-sid")||""}catch(e){}'
   + 'if(!/^[a-z0-9]{8,32}$/.test(sid)){sid=(Math.random().toString(36).slice(2,10)+Date.now().toString(36)).slice(0,24);try{sessionStorage.setItem("ibk-sid",sid)}catch(e){}}'
   + 'var off=navigator.doNotTrack==="1";function P(u,b){try{return fetch(A+u,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(b),keepalive:true})}catch(e){}}'
   + 'window.__ibk=function(ev,it,v){if(!off)P("/track",{site:S,ev:ev,item:it||null,value:v==null?null:v,sid:sid,path:location.pathname})};'
   + 'window.__ibkOrder=function(o){return P("/orders",{site:S,sid:sid,items:o.items,name:o.name||"",note:o.note||"",ref:o.ref||""})};'
   + 'window.__ibkStock=function(){return fetch(A+"/orders?site="+S).then(function(r){return r.json()}).then(function(j){return j&&j.stock||{}}).catch(function(){return{}})};'
   + 'window.__ibkBook=function(b){b.site=S;b.sid=sid;return fetch(A+"/bookings",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(b)}).then(function(r){return r.json()})};'
   + 'window.__ibkSlots=function(date,svc){return fetch(A+"/bookings?site="+S+"&date="+encodeURIComponent(date)+"&service="+encodeURIComponent(svc)).then(function(r){return r.json()})};'
   + (view ? 'if(!off)P("/track",{site:S,ev:"view",sid:sid,path:location.pathname,ref:document.referrer});' : '')
   + '})()<\/script>';
}
const HEAD_RE = /<head(?:\s[^>]*)?>/i;
const withHook = (html, tag) => HEAD_RE.test(html) ? html.replace(HEAD_RE, (m) => m + tag) : tag + html;

const attr = (s) => String(s).replace(/&(?![a-z0-9#]+;)/gi, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/* وسوم المشاركة/البحث الناقصة فقط (قوالب ابتكار فيها أغلبها؛ مواقع الذكاء الاصطناعي قد لا تحويها) */
function seoTags(html, canonical) {
  const has = (re) => re.test(html), out = [];
  const title = (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1];
  const dm = /<meta\s+name=["']description["']\s+content=(["'])([\s\S]*?)\1/i.exec(html);
  if (!has(/<link[^>]+rel=["']?canonical/i)) out.push(`<link rel="canonical" href="${attr(canonical)}">`);
  if (title && title.trim() && !has(/property=["']og:title["']/i)) out.push(`<meta property="og:title" content="${attr(title.trim())}">`);
  if (dm && dm[2].trim() && !has(/property=["']og:description["']/i)) out.push(`<meta property="og:description" content="${attr(dm[2].trim())}">`);
  if (!has(/property=["']og:type["']/i)) out.push('<meta property="og:type" content="website">');
  if (!has(/property=["']og:url["']/i)) out.push(`<meta property="og:url" content="${attr(canonical)}">`);
  if (!has(/property=["']og:image["']/i)) {
    const im = /<img\b[^>]*?\ssrc=["'](https:\/\/[^"'\s>]+)["']/i.exec(html);
    if (im) out.push(`<meta property="og:image" content="${attr(im[1])}">`);
  }
  if (!has(/name=["']twitter:card["']/i)) out.push('<meta name="twitter:card" content="summary">');
  return out.join('');
}

/* ---------- قراءة الموقع من Supabase مع نسخة احتياطية في Cache API ---------- */
const cacheOf = () => { try { return typeof caches !== 'undefined' && caches.default ? caches.default : null } catch (e) { return null } };
const later = (ctx, p) => { const q = Promise.resolve(p).catch(() => {}); if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(q); return q };

async function sbFetch(env, path, init) {
  const key = env.SB_KEY || DEF.SB_KEY;
  const r = await fetch((env.SB_URL || DEF.SB_URL) + path, {
    ...init,
    headers: { apikey: key, authorization: 'Bearer ' + key, 'content-type': 'application/json', accept: 'application/json', ...(init && init.headers) },
    signal: AbortSignal.timeout(+env.EDGE_TIMEOUT_MS || TIMEOUT),
  });
  if (!r.ok) throw new Error('supabase ' + r.status);
  return r.json();
}

const LOOKUP = {
  slug: (k) => ['get_published_site', { p_slug: k }],
  host: (k) => ['get_published_by_host', { p_host: k }],
};

async function getSite(kind, key, env, ctx) {
  const cache = cacheOf();
  const ck = new Request(`https://ibk-edge.cache/v${CACHE_V}/${kind}/${encodeURIComponent(key)}`);
  let cached = null;
  if (cache) { try { const r = await cache.match(ck); if (r) cached = await r.json(); } catch (e) { cached = null } }
  const age = cached ? Date.now() - cached.at : Infinity;
  if (cached && age < (cached.none ? NEG_FRESH : FRESH)) return { ...cached, src: 'hit' };
  try {
    const [fn, args] = LOOKUP[kind](key);
    const rows = await sbFetch(env, '/rest/v1/rpc/' + fn, { method: 'POST', body: JSON.stringify(args) });
    const row = Array.isArray(rows) ? rows[0] : null;
    const val = row && row.html ? { id: row.website_id, html: row.html, hash: row.hash || '', at: Date.now() } : { none: true, at: Date.now() };
    if (cache) later(ctx, cache.put(ck, new Response(JSON.stringify(val), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=' + (STALE / 1000) } })));
    return { ...val, src: 'miss' };
  } catch (e) {
    if (cached && !cached.none && age < STALE) return { ...cached, src: 'stale' };
    throw e;
  }
}

let ROOT_MEM = null; // {v, at} داخل نفس النسخة من الـ Worker
async function rootDomain(env, ctx) {
  if (typeof env.SITES_ROOT_DOMAIN === 'string') return env.SITES_ROOT_DOMAIN.trim().toLowerCase();
  if (ROOT_MEM && Date.now() - ROOT_MEM.at < CFG_FRESH) return ROOT_MEM.v;
  try {
    const rows = await sbFetch(env, '/rest/v1/platform_settings?select=value&key=eq.public.sites_root_domain', { method: 'GET' });
    const v = String((rows && rows[0] && rows[0].value) || '').trim().toLowerCase();
    ROOT_MEM = { v, at: Date.now() };
    return v;
  } catch (e) { return ROOT_MEM ? ROOT_MEM.v : '' }
}

/* ---------- تصنيف الطلب ---------- */
function isPlatformHost(host, env) {
  if (host === 'localhost' || host === '[::1]' || /^\d+(\.\d+){3}$/.test(host)) return true;
  if (/\.(pages|workers)\.dev$/.test(host)) return true;
  const list = String(env.APP_HOSTS != null ? env.APP_HOSTS : DEF.APP_HOSTS).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.includes(host);
}
const isFilePath = (p) => /\.[a-z0-9]{1,8}$/i.test(p) || p.startsWith('/assets/') || p.startsWith('/vendor/') || p.startsWith('/icons/') || p.startsWith('/.well-known/');

/* ---------- الردود ---------- */
const BASE_SEC = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' };
function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) } return (h >>> 0).toString(36) }

function siteResponse(request, env, site, canonical) {
  const tag = siteHook(env.SB_URL || DEF.SB_URL, site.id, true) + seoTags(site.html, canonical);
  const etag = '"' + (site.hash || fnv(site.html)).slice(0, 40) + '.' + HOOK_V + '.' + fnv(canonical) + '"';
  const headers = {
    ...BASE_SEC,
    'content-type': 'text/html; charset=utf-8',
    'content-security-policy': SANDBOX,
    'cache-control': 'no-cache',
    etag,
    'x-ibk-edge': site.src,
  };
  const inm = request.headers.get('if-none-match');
  if (inm && inm.split(',').map((s) => s.trim().replace(/^W\//, '')).includes(etag)) return new Response(null, { status: 304, headers });
  return new Response(request.method === 'HEAD' ? null : withHook(site.html, tag), { status: 200, headers });
}

function notFoundPage(home) {
  return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>404</title>'
    + '<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.7 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:#f6f7fb;color:#0f1b4c;text-align:center}'
    + 'b{display:block;font-size:64px;line-height:1;color:#2433ff;margin-bottom:8px}a{color:#2433ff}p{margin:6px 0}small{opacity:.7}</style></head>'
    + '<body><main><b>404</b><p>لا يوجد موقع منشور بهذا الرابط.</p><p><small dir="ltr">No published site at this address.</small></p>'
    + (home ? `<p><a href="${attr(home)}">ابتكار — IBTIKAR</a></p>` : '') + '</main></body></html>';
}
function notFound(request, home) {
  return new Response(request.method === 'HEAD' ? null : notFoundPage(home), {
    status: 404,
    headers: { ...BASE_SEC, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'", 'x-ibk-edge': 'none' },
  });
}

/* صفحات المنصة: رؤوس أمان إضافية على HTML فقط (الملفات الثابتة لها _headers) */
const APP_SEC = {
  'x-frame-options': 'SAMEORIGIN',
  'content-security-policy': "frame-ancestors 'self'",
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), usb=(), payment=(), interest-cohort=()',
};
async function app(request, env) {
  const res = await env.ASSETS.fetch(request);
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('text/html')) return res;
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries({ ...BASE_SEC, ...APP_SEC })) if (!out.headers.has(k)) out.headers.set(k, v);
  if (new URL(request.url).protocol === 'https:') out.headers.set('strict-transport-security', 'max-age=31536000');
  return out;
}

function siteHostFiles(url, origin) {
  if (url.pathname === '/robots.txt') return new Response(`User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
  if (url.pathname === '/sitemap.xml') return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${attr(origin)}/</loc></url></urlset>\n`, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
  return null;
}

/* ---------- نقطة الدخول ---------- */
const INTERNAL = ['/_worker.js', '/_routes.json', '/_headers', '/_redirects', '/.assetsignore'];
async function handle(request, env, ctx) {
  const url = new URL(request.url);
  if (INTERNAL.includes(url.pathname)) return new Response('Not found', { status: 404, headers: { ...BASE_SEC, 'content-type': 'text/plain; charset=utf-8' } });
  const read = request.method === 'GET' || request.method === 'HEAD';
  if (!read || String(env.EDGE_SITES || '').toLowerCase() === 'off') return app(request, env);
  // worker/sites-proxy.js (route *.your-domain/*) forwards the visitor's host here: the sites are public, so trusting it
  // only selects which public site to show
  const fwd = request.headers.get('x-ibk-host');
  const viaProxy = !!fwd && /^[a-z0-9.-]{3,253}$/i.test(fwd);
  const host = (viaProxy ? fwd : url.hostname).toLowerCase();
  const origin = viaProxy ? 'https://' + host : url.origin;
  const home = env.PLATFORM_URL || DEF.PLATFORM_URL;

  try {
    if (isPlatformHost(host, env)) {
      // نطاق المنصة: ‎/<اسم-الموقع>‎
      const m = SLUG_RE.exec(url.pathname);
      if (!m || RESERVED.includes(m[1])) return app(request, env);
      if (m[2]) return Response.redirect(origin + '/' + m[1] + url.search, 301);
      const site = await getSite('slug', m[1], env, ctx);
      return site.none ? notFound(request, '/') : siteResponse(request, env, site, origin + '/' + m[1]);
    }

    // نطاق فرعي <اسم>.<الجذر> أو نطاق خاص لعميل
    const root = await rootDomain(env, ctx);
    let kind = 'host', key = host;
    if (root && (host === root || host === 'www.' + root || host === 'app.' + root)) return app(request, env);
    if (root && host.endsWith('.' + root)) {
      const sub = host.slice(0, -root.length - 1);
      if (!/^[a-z0-9-]+$/.test(sub)) return app(request, env);
      kind = 'slug'; key = sub;
    }
    if (isFilePath(url.pathname)) return siteHostFiles(url, origin) || app(request, env);
    const site = await getSite(kind, key, env, ctx);
    if (site.none) return kind === 'slug' ? notFound(request, home) : app(request, env); // نطاق غير معروف = المنصة
    return siteResponse(request, env, site, origin + '/');
  } catch (e) {
    // القاعدة متعطلة ولا نسخة احتياطية: نخدم المنصة كما كانت (تعرض الموقع من المتصفح وتحاول من جديد)
    return app(request, env);
  }
}

// Workers treat every named export of this module as an entrypoint: export the handler only.
// (__test is read by tests/edge.js; the runtime ignores it.)
export default { fetch: handle, __test: { siteHook, withHook, seoTags, isPlatformHost, notFoundPage, getSite, SANDBOX, RESERVED } };
