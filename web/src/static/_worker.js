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
 *   5) WAF: يرفض اجتياز المسارات (../)، مسح المسارات الحساسة (.env/.git/wp-admin…)، حقن SQL/XSS/SSRF/أوامر النظام، والروابط الضخمة،
 *      ويطبّق حظر الـIP من لوحة الأمان ويحدّ معدل الطلبات؛ ويبلّغ لوحة الأمان (sec_report). WAF=log للمراقبة بلا منع، WAF=off للإيقاف.
 *      متغيرات اختيارية: SEC_REPORT_KEY (نفس قيمة إعداد المنصة security.report_key) ليصبح التبليغ «موثّقاً» ويُجلب حظر الـIP.
 * مفتاح إيقاف: متغير البيئة EDGE_SITES=off يعيد السلوك القديم حرفياً (كل شيء من الملفات الثابتة).
 */

const DEF = {
  SB_URL: 'https://ppegbmqkcdwopakewetl.supabase.co',
  SB_KEY: 'sb_publishable_5Ch9XW29qSLTxPuqvVVBnA_jjHsHtu0',
  // نطاقات المنصة نفسها (غير *.pages.dev و*.workers.dev وlocalhost). تُستبدل بمتغير البيئة APP_HOSTS (مفصولة بفواصل).
  APP_HOSTS: 'ibtkar.ly,www.ibtkar.ly,app.ibtkar.ly,api.ibtkar.ly,help.ibtkar.ly,admin.ibtkar.ly',
  PLATFORM_URL: 'https://ibtkar.ly',
};
// نفس شرط PATH_SLUG في public/index.html
const RESERVED = ['app', 'admin', 'vendor', 'assets', 's', 'c', 'mcp', 'oauth'];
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
   + 'var AK="ibk-a:"+S;window.__ibkAcct={tok:"",name:"",phone:""};try{var z0=JSON.parse(localStorage.getItem(AK)||"null");if(z0&&/^[0-9a-f]{48}$/.test(z0.tok))window.__ibkAcct={tok:z0.tok,name:String(z0.name||"").slice(0,80),phone:String(z0.phone||"").slice(0,30)}}catch(e){}window.__ibkAcctSet=function(z){window.__ibkAcct=z&&z.tok?{tok:z.tok,name:String(z.name||"").slice(0,80),phone:String(z.phone||"").slice(0,30)}:{tok:"",name:"",phone:""};try{if(window.__ibkAcct.tok)localStorage.setItem(AK,JSON.stringify(window.__ibkAcct));else localStorage.removeItem(AK)}catch(e){}};window.__ibkOrder=function(o){return P("/orders",{site:S,sid:sid,items:o.items,name:o.name||"",note:o.note||"",ref:o.ref||"",coupon:o.coupon||"",phone:o.phone||"",tok:window.__ibkAcct.tok||""})};'
   + 'window.__ibkStock=function(){return fetch(A+"/orders?site="+S).then(function(r){return r.json()}).then(function(j){return j&&j.stock||{}}).catch(function(){return{}})};'
   + 'window.__ibkBook=function(b){b.site=S;b.sid=sid;if(window.__ibkAcct.tok&&!b.tok)b.tok=window.__ibkAcct.tok;return fetch(A+"/bookings",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(b)}).then(function(r){return r.json()})};'
   + 'window.__ibkSlots=function(date,svc,staff,party){return fetch(A+"/bookings?site="+S+"&date="+encodeURIComponent(date)+"&service="+encodeURIComponent(svc)+(staff?"&staff="+encodeURIComponent(staff):"")+(party?"&party="+encodeURIComponent(party):"")).then(function(r){return r.json()})};'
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

/* Permanent copy (optional KV binding SITE_BACKUP): published-site reads are saved after every successful answer and
 * replayed when the database cannot be reached. An empty answer (unpublished / suspended) overwrites the copy. */
const BACKUP = /^\/rest\/v1\/rpc\/(get_site_ptr|get_release_file|get_published_site|get_published_by_host)$/;
async function sbFetch(env, path, init) {
  const kv = env.SITE_BACKUP;
  if (!kv || !BACKUP.test(path)) return sbLive(env, path, init);
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(path + (init && init.body || '')));
  const key = 'v1:' + Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, '0')).join('');
  let rows;
  try { rows = await sbLive(env, path, init) } catch (e) {
    const copy = await kv.get(key).catch(() => null);
    if (copy === null) throw e;
    return JSON.parse(copy);
  }
  try {                                              // a failing backup store must never break a healthy request
    const next = JSON.stringify(rows), old = await kv.get(key);
    if (old !== next && (old !== null || (Array.isArray(rows) && rows.length))) await kv.put(key, next);
  } catch (e) { /* quota or store outage */ }
  return rows;
}
async function sbLive(env, path, init) {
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

/* ---------- Multi-file releases (pages + assets) ----------
 * get_site_ptr() returns either {release_id} (new immutable release) or {html} (legacy single document).
 * If that RPC is not deployed yet, or fails for any reason other than "no site", we fall back to the legacy lookup,
 * so deploying this Worker BEFORE the migration cannot take a site offline. */
const PTR = {
  slug: (k) => ['get_site_ptr', { p_slug: k, p_host: null }],
  host: (k) => ['get_site_ptr', { p_slug: null, p_host: k }],
};
async function getPtr(kind, key, env, ctx) {
  const cache = cacheOf();
  const ck = new Request(`https://ibk-edge.cache/v${CACHE_V}/ptr/${kind}/${encodeURIComponent(key)}`);
  let cached = null;
  if (cache) { try { const r = await cache.match(ck); if (r) cached = await r.json(); } catch (e) { cached = null } }
  const age = cached ? Date.now() - cached.at : Infinity;
  if (cached && age < (cached.none ? NEG_FRESH : FRESH)) return { ...cached, src: 'hit' };
  try {
    const [fn, args] = PTR[kind](key);
    const rows = await sbFetch(env, '/rest/v1/rpc/' + fn, { method: 'POST', body: JSON.stringify(args) });
    const row = Array.isArray(rows) ? rows[0] : null;
    const val = row && (row.release_id || row.html)
      ? { id: row.website_id, rel: row.release_id || null, html: row.release_id ? null : row.html, hash: row.hash || '', at: Date.now() }
      : { none: true, at: Date.now() };
    if (cache) later(ctx, cache.put(ck, new Response(JSON.stringify(val), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=' + (STALE / 1000) } })));
    return { ...val, src: 'miss' };
  } catch (e) {
    if (cached && !cached.none && age < STALE) return { ...cached, src: 'stale' };
    return getSite(kind, key, env, ctx);            // RPC missing / DB hiccup: legacy path (which has its own stale fallback)
  }
}
const FILE_FRESH = 864e5;
const FILE_NEG = 60;           // seconds a "no such file in this release" answer is kept, so random paths do not hit the DB each time
async function getReleaseFile(rel, path, env, ctx) {
  const cache = cacheOf();
  const ck = new Request(`https://ibk-edge.cache/v${CACHE_V}/rf/${rel}/${encodeURIComponent(path)}`);
  if (cache) { try { const r = await cache.match(ck); if (r) return await r.json(); } catch (e) { /* miss */ } }
  const rows = await sbFetch(env, '/rest/v1/rpc/get_release_file', { method: 'POST', body: JSON.stringify({ p_release: rel, p_path: path }) });
  const row = Array.isArray(rows) ? rows[0] : null;
  const val = row ? { kind: row.kind, mime: row.mime, sha: row.sha256, body: row.body, b64: row.body_b64 } : { none: true };
  if (cache) later(ctx, cache.put(ck, new Response(JSON.stringify(val), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=' + (val.none ? FILE_NEG : FILE_FRESH / 1000) } })));
  return val;
}
/* "/a//b/../c" style input never reaches the DB: anything suspicious is a 404, the rest is normalised to /seg/seg */
function cleanPath(raw) {
  let p;
  try { p = decodeURIComponent(raw) } catch (e) { return null }
  if (/[\\\0-\x1f]/.test(p) || p.includes('..') || p.includes('//') || p.length > 200) return null;
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return p || '/';
}
const HASHED = /[.-][0-9a-f]{8,}\.[a-z0-9]+$/i;
function b64bytes(b64) { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u }
async function serveRelease(request, env, ctx, site, url, origin) {
  const path = cleanPath(url.pathname);
  if (!path) return plain404();
  const hasExt = /\.[a-z0-9]{1,8}$/i.test(path);
  let f = await getReleaseFile(site.rel, path, env, ctx);
  if (f.none && !hasExt) f = { none: true };
  if (f.none) {
    if (!hasExt) { const nf = await getReleaseFile(site.rel, '/404', env, ctx); if (!nf.none && nf.kind === 'page') { const res = siteResponse(request, env, { id: site.id, html: nf.body, hash: nf.sha, src: site.src }, origin + path); return new Response(res.body, { status: 404, headers: res.headers }); } }
    return plain404();
  }
  if (f.kind === 'page') return siteResponse(request, env, { id: site.id, html: f.body, hash: f.sha, src: site.src }, origin + (path === '/' ? '/' : path));
  const etag = '"' + f.sha.slice(0, 40) + '"';
  const headers = {
    ...BASE_SEC,
    'content-type': f.mime,
    'cache-control': HASHED.test(path) ? 'public, max-age=31536000, immutable' : 'public, max-age=300, must-revalidate',
    etag,
    'access-control-allow-origin': '*',            // pages run in an opaque (sandboxed) origin: fonts / module scripts / fetch need CORS to load their own assets
    'cross-origin-resource-policy': 'cross-origin',
    'strict-transport-security': 'max-age=31536000',
    'x-ibk-edge': site.src,
  };
  if (f.mime.startsWith('image/svg')) headers['content-security-policy'] = "sandbox; default-src 'none'; style-src 'unsafe-inline'";   // an SVG opened directly must not run script
  const inm = request.headers.get('if-none-match');
  if (inm && inm.split(',').map((x) => x.trim().replace(/^W\//, '')).includes(etag)) return new Response(null, { status: 304, headers });
  const bytes = f.b64 != null ? b64bytes(f.b64) : f.body;
  headers['content-length'] = String(f.b64 != null ? bytes.length : new TextEncoder().encode(bytes).length);
  return new Response(request.method === 'HEAD' ? null : bytes, { status: 200, headers });
}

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
  } catch (e) { return ROOT_MEM ? ROOT_MEM.v : null }   // null = could not be read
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
    'permissions-policy': APP_SEC['permissions-policy'],
    'strict-transport-security': 'max-age=31536000',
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
  // zero-risk directives only: a script-src policy cannot be enforced because the live previews (srcdoc iframes) inherit this policy
  'content-security-policy': "frame-ancestors 'self'; base-uri 'self'; object-src 'none'",
  'cross-origin-opener-policy': 'same-origin-allow-popups',     // a page that opens us (e.g. a customer's site) loses window.opener; popups we open keep working
  'permissions-policy': 'camera=(), microphone=(self), geolocation=(), usb=(), payment=(), interest-cohort=(), browsing-topics=()',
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

/* A customer host while the database is unreachable and no cached copy exists. Pages keep the old behaviour (the platform app
 * renders the site from the browser) but with status 503, so search engines do not index the platform page in place of the
 * customer's site; files get a plain 503 instead of HTML. */
async function unavailable(request, env, url) {
  const headers = { 'retry-after': '30', 'cache-control': 'no-store' };
  if (isFilePath(url.pathname)) return new Response('Temporarily unavailable', { status: 503, headers: { ...BASE_SEC, ...headers, 'content-type': 'text/plain; charset=utf-8' } });
  const res = await app(request, env);
  const out = new Response(res.body, { status: 503, headers: res.headers });
  for (const [k, v] of Object.entries(headers)) out.headers.set(k, v);
  return out;
}

function siteHostFiles(url, origin) {
  if (url.pathname === '/robots.txt') return new Response(`User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
  if (url.pathname === '/sitemap.xml') return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${attr(origin)}/</loc></url></urlset>\n`, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
  return null;
}

/* ---------- WAF: جدار حماية على الحافة ----------
 * يفحص المسار والاستعلام (لا يقرأ أجسام الطلبات؛ واجهات Supabase لا تمر من هنا)، ويفشل «مفتوحاً»: أي خطأ داخلي = يمر الطلب.
 * WAF=off يوقفه، WAF=log يسجّل ولا يمنع (للتجربة قبل التفعيل). كل ما يُمنع يُرسل إلى sec_report (مُقيَّد: مرة/دقيقة لكل IP+قاعدة،
 * و30 بلاغاً/دقيقة لكل نسخة Worker) ليظهر في لوحة الأمان؛ الحظر التلقائي للـIP يحدث في القاعدة وعلى أدلة موثّقة (SEC_REPORT_KEY) فقط. */
const WAF_RULES = [
  // [id, kind, regex, scope]  scope 'p' = المسار فقط، 'a' = المسار + الاستعلام (بعد فك الترميز مرتين)
  ['traversal', 'waf.block', /(?:^|[\/\\])\.\.(?:[\/\\]|$)|\.\.[\/\\]|\0/, 'a'],
  ['probe', 'waf.probe', /^\/(?:\.env|\.git(?:\/|$)|\.svn|\.hg|\.ds_store|\.aws|\.ssh|\.htaccess|\.htpasswd|\.vscode|\.idea|wp-(?:admin|login|content|includes)|xmlrpc\.php|phpmyadmin|pma\/|adminer|cgi-bin|actuator|server-status|boaform|vendor\/phpunit|id_rsa|config\.(?:php|yml|yaml|ini)|(?:backup|dump|database|db)\.(?:zip|sql|tar|gz|bak))|\.(?:php\d?|asp|aspx|jsp|cgi|sql|bak)(?:$|\/)/, 'p'],
  ['sqli', 'waf.block', /\bunion\b[\s\/*+()]*(?:all\b[\s\/*+]*)?\bselect\b|\bselect\b[\s\S]{0,80}\bfrom\b[\s\S]{0,40}\b(?:information_schema|pg_catalog|pg_shadow|sqlite_master|mysql\.user|auth\.users)\b|\b(?:or|and)\b\s+['"]?\d+['"]?\s*=\s*['"]?\d+|;\s*(?:drop|truncate|alter)\s+\w|;\s*(?:delete\s+from|insert\s+into)\b|\b(?:sleep|benchmark|pg_sleep|load_file|extractvalue|updatexml)\s*\(|waitfor\s+delay|'\s*(?:or|and)\s*'[^']*'\s*=\s*'/, 'a'],
  ['xss', 'waf.block', /<\s*\/?\s*(?:script|iframe|object|embed|svg|math|base)\b|\bjavascript\s*:|\bvbscript\s*:|\bdata\s*:\s*text\/html|\bon(?:error|load|click|mouse\w+|focus|blur|key\w+|submit|toggle|animation\w+)\s*=|\bsrcdoc\s*=|\bexpression\s*\(|document\.(?:cookie|domain)|\beval\s*\(/, 'a'],
  ['ssrf', 'waf.block', /169\.254\.169\.254|metadata\.google\.internal|[?&][\w-]{1,24}=(?:file|gopher|dict|ldap|ftp|php|phar|jar|expect):\/\/|[?&][\w-]{1,24}=(?:https?:)?\/\/(?:localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1?\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)(?:[:\/?#]|$)/, 'a'],
  ['cmd', 'waf.block', /(?:[;|`]|\$\()\s*(?:cat|ls|id|whoami|uname|wget|curl|bash|sh|nc|ncat|powershell|python\d?|perl|php|rm|chmod)(?:\s|\/|$|\)|`)|\/etc\/(?:passwd|shadow)|\/proc\/self|\bcmd\.exe\b|\$\{\s*jndi\s*:/, 'a'],
];
const WAF_MAX_URL = 2048;
const WAF_RATE = 240, WAF_RATE_WIN = 60e3;      // طلبات/دقيقة لكل IP داخل نفس النسخة من الـWorker (تقريب؛ الحماية الكاملة من Cloudflare Rate Limiting)
const BL_FRESH = 30e3;
function decodeMany(s) {
  let out = s;
  for (let i = 0; i < 3; i++) { let d; try { d = decodeURIComponent(out) } catch (e) { d = out.replace(/%([0-9a-f]{2})/gi, (m, h) => String.fromCharCode(parseInt(h, 16))) } if (d === out) break; out = d; }
  return out.toLowerCase();
}
/* يُرجع {rule, kind} أو null */
function wafInspect(pathname, search, method) {
  if (method === 'TRACE' || method === 'TRACK' || method === 'CONNECT') return { rule: 'method', kind: 'waf.block', status: 405 };
  if (pathname.length + search.length > WAF_MAX_URL) return { rule: 'url_length', kind: 'waf.block', status: 414 };
  const p = decodeMany(pathname), a = p + decodeMany(search);
  for (const [rule, kind, re, scope] of WAF_RULES) if (re.test(scope === 'p' ? p : a)) return { rule, kind, status: 403 };
  return null;
}
let WAF_SEEN = new Map(), WAF_BUDGET = { at: 0, n: 0 }, WAF_RL = new Map(), BL = { set: new Set(), at: 0, busy: false };
function wafReport(env, ctx, kind, rule, ip, request, url) {
  try {
    const now = Date.now(), k = kind + '|' + rule + '|' + ip;
    if (WAF_SEEN.size > 2000) WAF_SEEN = new Map();
    if (now - (WAF_SEEN.get(k) || 0) < 60e3) return;
    WAF_SEEN.set(k, now);
    if (now - WAF_BUDGET.at > 60e3) WAF_BUDGET = { at: now, n: 0 };
    if (++WAF_BUDGET.n > 30) return;
    later(ctx, sbFetch(env, '/rest/v1/rpc/sec_report', { method: 'POST', body: JSON.stringify({
      p_kind: kind, p_path: url.pathname.slice(0, 200), p_ip: ip || null, p_key: env.SEC_REPORT_KEY || null,
      p_detail: { summary: 'WAF ' + rule + ' on ' + url.hostname, rule, method: request.method, host: url.hostname, ua: (request.headers.get('user-agent') || '').slice(0, 160) },
    }) }));
  } catch (e) { /* التبليغ لا يؤثر على الطلب */ }
}
async function blocklist(env, ctx) {
  if (!env.SEC_REPORT_KEY) return BL.set;               // بلا مفتاح الـWorker لا تُجلب القائمة (لا نكشفها لعموم الناس)
  if (Date.now() - BL.at > BL_FRESH && !BL.busy) {
    BL.busy = true;
    const first = BL.at === 0;
    const p = sbFetch(env, '/rest/v1/rpc/sec_blocklist', { method: 'POST', body: JSON.stringify({ p_key: env.SEC_REPORT_KEY }) })
      .then((rows) => { BL = { set: new Set(Array.isArray(rows) ? rows.filter((x) => typeof x === 'string') : []), at: Date.now(), busy: false }; })
      .catch(() => { BL.at = Date.now() - BL_FRESH + 10e3; BL.busy = false; });   // فشل التحديث: نحتفظ بآخر قائمة ونعيد بعد 10 ثوانٍ
    if (first) await Promise.race([p, new Promise((r) => setTimeout(r, 1200))]); else later(ctx, p);
  }
  return BL.set;
}
function wafPage(status, id) {
  const msg = status === 429 ? ['تم تجاوز عدد الطلبات المسموح. حاول بعد قليل.', 'Too many requests. Please try again shortly.'] : ['تم رفض الطلب لأسباب أمنية.', 'This request was blocked for security reasons.'];
  return new Response('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>' + status + '</title>'
    + '<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.7 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:#0b1020;color:#e8ecff;text-align:center}b{display:block;font-size:56px;color:#ff5d73}small{opacity:.6}</style></head>'
    + '<body><main><b>' + status + '</b><p>' + msg[0] + '</p><p><small dir="ltr">' + msg[1] + '</small></p><p><small dir="ltr">ref ' + id + '</small></p></main></body></html>', {
    status,
    headers: { ...BASE_SEC, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'", ...(status === 429 ? { 'retry-after': '30' } : {}), ...(status === 405 ? { allow: 'GET, HEAD, POST, OPTIONS' } : {}) },
  });
}
async function waf(request, env, ctx, url) {
  const mode = String(env.WAF || 'on').toLowerCase();
  if (mode === 'off') return null;
  // behind the sites proxy the connecting address is the proxy's own: take the visitor's, only with the shared secret
  const ip = ((trustedProxy(request, env) && request.headers.get('x-ibk-client-ip')) || request.headers.get('cf-connecting-ip') || '').trim();
  const id = Math.random().toString(16).slice(2, 10);
  if (ip) {
    const bl = await blocklist(env, ctx);
    if (bl.has(ip) && mode !== 'log') return wafPage(403, id);
    const now = Date.now();
    if (WAF_RL.size > 5000) WAF_RL = new Map();
    // Distributed limit when a Cloudflare Rate Limiting binding named RATE_LIMITER exists (wrangler: unsafe.bindings / ratelimits); otherwise the per-isolate approximation below
    if (env.RATE_LIMITER && typeof env.RATE_LIMITER.limit === 'function') {
      try { const r = await env.RATE_LIMITER.limit({ key: ip }); if (r && r.success === false) { wafReport(env, ctx, 'waf.rate', 'rate_global', ip, request, url); if (mode !== 'log') return wafPage(429, id); } } catch (e) { /* binding error: fall back to the local counter */ }
    }
    let b = WAF_RL.get(ip);
    if (!b || now - b.t > WAF_RATE_WIN) { b = { t: now, n: 0 }; WAF_RL.set(ip, b); }
    if (++b.n > WAF_RATE) { wafReport(env, ctx, 'waf.rate', 'rate', ip, request, url); if (mode !== 'log') return wafPage(429, id); }
  }
  const hit = wafInspect(url.pathname, url.search, request.method);
  if (!hit) return null;
  wafReport(env, ctx, hit.kind, hit.rule, ip, request, url);
  return mode === 'log' ? null : wafPage(hit.status, id);
}

/* constant-time comparison of the shared proxy secret */
function trustedProxy(request, env) {
  const k = env.PROXY_KEY, got = request.headers.get('x-ibk-proxy');
  if (typeof k !== 'string' || k.length < 16 || !got || got.length !== k.length) return false;
  let d = 0;
  for (let i = 0; i < k.length; i++) d |= k.charCodeAt(i) ^ got.charCodeAt(i);
  return d === 0;
}
function plain404() {
  return new Response('Not found', { status: 404, headers: { ...BASE_SEC, 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=60', 'x-ibk-edge': 'none' } });
}

/* ---------- المساعدات الذكية (Claude / ChatGPT): ربط بزر واحد ----------
 * العنوان الذي يراه المساعد هو https://<نطاق-المنصة>/mcp ولا يحمل أي مفتاح. المساعد يسجّل الدخول بنفسه (OAuth) ثم يحصل على مفتاحه.
 * هنا فقط (لا منطق أعمال: كل القرارات في دالة mcp وقاعدة البيانات):
 *   - وثائق الاكتشاف /.well-known/oauth-protected-resource و/.well-known/oauth-authorization-server (تُبنى من عنوان الطلب)،
 *   - تمرير POST /mcp و/oauth/register و/oauth/token إلى دالة mcp في Supabase كما هي،
 *   - GET /oauth/authorize ← صفحة «السماح بالربط» داخل التطبيق (#/oauth/authorize?...).
 * تعمل على نطاق المنصة فقط، وقبل الـWAF عمداً: مرشحاته تمنع redirect_uri=http://localhost (Claude Code) وأكثر من مصدر يشترك في عنوان IP واحد
 * (مراكز بيانات المساعدين). يبقى حظر الـIP من لوحة الأمان، وكل مدخل يتحقق منه الخادم بحدوده الخاصة. ASSISTANTS=off يوقفها. */
const AS_CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, accept, mcp-protocol-version, mcp-session-id',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-expose-headers': 'www-authenticate, mcp-session-id',
  'access-control-max-age': '86400',
};
const AS_FWD = ['authorization', 'content-type', 'accept', 'mcp-protocol-version', 'mcp-session-id'];
const AS_MAX = { mcp: 1500000, oauth: 16000 };
const AS_TIMEOUT = 25000;
const asDocs = (o) => ({
  prm: { resource: o + '/mcp', authorization_servers: [o], bearer_methods_supported: ['header'], resource_name: 'IBTIKAR' },
  as: {
    issuer: o, authorization_endpoint: o + '/oauth/authorize', token_endpoint: o + '/oauth/token', registration_endpoint: o + '/oauth/register',
    response_types_supported: ['code'], response_modes_supported: ['query'], grant_types_supported: ['authorization_code'],
    token_endpoint_auth_methods_supported: ['none'], code_challenge_methods_supported: ['S256'],
  },
});
function asReply(status, body, more) {
  const json = body != null && typeof body !== 'string';
  return new Response(body == null ? null : json ? JSON.stringify(body) : body, {
    status, headers: { ...BASE_SEC, ...AS_CORS, ...(json ? { 'content-type': 'application/json' } : {}), 'cache-control': 'no-store', ...(more || {}) },
  });
}
async function assistantsProxy(request, env, url, route) {
  const lim = route === 'mcp' ? AS_MAX.mcp : AS_MAX.oauth;
  if (Number(request.headers.get('content-length') || 0) > lim) return asReply(413, { error: 'too_large' });
  let body;
  try { body = await request.arrayBuffer(); } catch (e) { return asReply(400, { error: 'invalid_request' }); }
  if (body.byteLength > lim) return asReply(413, { error: 'too_large' });
  const sb = String(env.SB_URL || DEF.SB_URL).replace(/\/+$/, '');
  const target = sb + '/functions/v1/mcp' + (route === 'mcp' ? url.search : url.pathname.replace(/\/+$/, ''));
  const headers = {};
  for (const h of AS_FWD) { const v = request.headers.get(h); if (v) headers[h] = v; }
  let res;
  try { res = await fetch(target, { method: 'POST', headers, body: body.byteLength ? body : undefined, signal: AbortSignal.timeout(AS_TIMEOUT) }); }
  catch (e) { return asReply(502, { error: 'upstream_unavailable' }, { 'retry-after': '5' }); }
  const keep = {};
  for (const h of ['content-type', 'retry-after', 'www-authenticate', 'mcp-session-id']) { const v = res.headers.get(h); if (v) keep[h] = v; }
  // the function names its own address in the 401 challenge: point the assistant at the address it actually used
  if (keep['www-authenticate']) keep['www-authenticate'] = keep['www-authenticate'].replace(/resource_metadata="[^"]*"/, `resource_metadata="${url.origin}/.well-known/oauth-protected-resource"`);
  const empty = [101, 204, 205, 304].includes(res.status);
  return new Response(empty ? null : res.body, { status: res.status, headers: { ...BASE_SEC, ...AS_CORS, 'cache-control': 'no-store', ...keep } });
}
async function assistantsEdge(request, env, ctx, url) {
  if (String(env.ASSISTANTS || '').toLowerCase() === 'off') return null;
  if (request.headers.get('x-ibk-host') || !isPlatformHost(url.hostname, env)) return null;
  const p = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;
  let route = '';
  if (/^\/\.well-known\/oauth-protected-resource(\/mcp)?$/.test(p)) route = 'prm';
  else if (/^\/\.well-known\/oauth-authorization-server(\/mcp)?$/.test(p)) route = 'as';
  else if (p === '/mcp') route = 'mcp';
  else if (p === '/oauth/register' || p === '/oauth/token') route = 'oauth';
  else if (p === '/oauth/authorize') route = 'authorize';
  else if (p === '/') {
    // an assistant added with the bare address (https://ibtkar.ly, no /mcp) still finds the server: a JSON POST to the root is the MCP
    // endpoint, and a stream-only GET gets the 405 the protocol asks for. Browsers (Accept has text/html) and plain posts are untouched.
    const ct = request.headers.get('content-type') || '', ac = request.headers.get('accept') || '';
    if (request.method === 'POST' && /application\/json/i.test(ct)) route = 'mcp';
    else if (request.method === 'GET' && /text\/event-stream/i.test(ac) && !/text\/html/i.test(ac)) route = 'mcp';
  }
  if (!route) return null;
  const mode = String(env.WAF || 'on').toLowerCase();
  if (mode !== 'off' && mode !== 'log') {
    try {
      const ip = (request.headers.get('cf-connecting-ip') || '').trim();
      if (ip && (await blocklist(env, ctx)).has(ip)) return wafPage(403, Math.random().toString(16).slice(2, 10));
    } catch (e) { /* فشل مفتوح كما في الـWAF */ }
  }
  const m = request.method;
  if (m === 'OPTIONS') return new Response(null, { status: 204, headers: { ...BASE_SEC, ...AS_CORS } });
  const read = m === 'GET' || m === 'HEAD';
  if (route === 'prm' || route === 'as') {
    if (!read) return asReply(405, null, { allow: 'GET, HEAD, OPTIONS' });
    return new Response(m === 'HEAD' ? null : JSON.stringify(asDocs(url.origin)[route]), { status: 200, headers: { ...BASE_SEC, ...AS_CORS, 'content-type': 'application/json', 'cache-control': 'public, max-age=300' } });
  }
  if (route === 'authorize') {
    if (!read) return asReply(405, null, { allow: 'GET, HEAD, OPTIONS' });
    if (url.search.length > 4000) return asReply(414, { error: 'invalid_request', error_description: 'request too long' });
    return new Response(null, { status: 302, headers: { ...BASE_SEC, location: url.origin + '/#/oauth/authorize' + url.search, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
  }
  if (m !== 'POST') return asReply(405, null, { allow: 'POST, OPTIONS' });
  return assistantsProxy(request, env, url, route);
}

/* ---------- نقطة الدخول ---------- */
const INTERNAL = ['/_worker.js', '/_routes.json', '/_headers', '/_redirects', '/.assetsignore'];
async function handle(request, env, ctx) {
  const url = new URL(request.url);
  if (INTERNAL.includes(url.pathname)) return new Response('Not found', { status: 404, headers: { ...BASE_SEC, 'content-type': 'text/plain; charset=utf-8' } });
  try { const as = await assistantsEdge(request, env, ctx, url); if (as) return as; } catch (e) { /* يكمل الطلب كالمعتاد */ }
  try { const blocked = await waf(request, env, ctx, url); if (blocked) return blocked; } catch (e) { /* فشل مفتوح مقصود (الـWAF يفحص المسار فقط)، لكنه لم يعد صامتاً: يُبلَّغ عنه */ try { wafReport(env, ctx, 'waf.error', 'internal', (request.headers.get('cf-connecting-ip') || '').trim(), request, url) } catch (e2) { /* ignore */ } }
  const read = request.method === 'GET' || request.method === 'HEAD';
  if (!read || String(env.EDGE_SITES || '').toLowerCase() === 'off') return app(request, env);
  // worker/sites-proxy.js (route *.your-domain/*) forwards the visitor's host here: the sites are public, so trusting it
  // only selects which public site to show
  // X-IBK-Host is accepted ONLY together with the shared secret header X-IBK-Proxy (env.PROXY_KEY, set on both the proxy and this Worker).
  // Without the secret anyone could send "X-IBK-Host: victim.example" and make this origin render another tenant's page / canonical URL.
  const fwd = request.headers.get('x-ibk-host');
  const viaProxy = !!fwd && trustedProxy(request, env) && /^(?=.{3,253}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(fwd);
  const host = (viaProxy ? fwd : url.hostname).toLowerCase();
  const origin = viaProxy ? 'https://' + host : url.origin;
  const home = env.PLATFORM_URL || DEF.PLATFORM_URL;

  // One address for everything (one origin = one sign-in): www. and the section names forward to ibtkar.ly
  if (host === 'www.ibtkar.ly') return Response.redirect('https://ibtkar.ly' + url.pathname + url.search, 301);
  const short = /^(help|admin|app|api)\.ibtkar\.ly$/.exec(host);
  if (short && (url.pathname === '/' || short[1] === 'help')) {
    const to = { help: '/#/app/support', admin: '/#/admin', app: '/#/app', api: '/' }[short[1]];
    return Response.redirect('https://ibtkar.ly' + to, 302);
  }

  const platform = isPlatformHost(host, env);
  try {
    if (platform) {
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
    if (root && (host === root || host === 'www.' + root || host === 'app.' + root || host === 'api.' + root)) return app(request, env);
    if (root && host.endsWith('.' + root)) {
      const sub = host.slice(0, -root.length - 1);
      if (!/^[a-z0-9-]+$/.test(sub)) return app(request, env);
      kind = 'slug'; key = sub;
    }
    // A file path on a customer host is NOT a platform page: answer robots/sitemap, otherwise a real 404.
    // (It used to fall through to the platform's SPA fallback: HTTP 200 with the platform's HTML for /style.css, /favicon.ico, ...)
    const site = await getPtr(kind, key, env, ctx);
    if (site.none) {
      if (root === null) return unavailable(request, env, url);   // might be <name>.<root>: we cannot tell, so do not claim anything
      if (isFilePath(url.pathname)) return siteHostFiles(url, origin) || plain404();
      return kind === 'slug' ? notFound(request, home) : app(request, env); // نطاق غير معروف = المنصة
    }
    if (site.rel) {
      if (url.pathname === '/robots.txt' || url.pathname === '/sitemap.xml') { const own = await getReleaseFile(site.rel, url.pathname, env, ctx); if (own.none) return siteHostFiles(url, origin); }
      return await serveRelease(request, env, ctx, site, url, origin);
    }
    // legacy single-document site: files are never the platform page (real 404), everything else is the one document
    if (isFilePath(url.pathname)) return siteHostFiles(url, origin) || plain404();
    return siteResponse(request, env, site, origin + '/');
  } catch (e) {
    // القاعدة متعطلة ولا نسخة احتياطية: نخدم المنصة كما كانت (تعرض الموقع من المتصفح وتحاول من جديد)
    return platform ? app(request, env) : unavailable(request, env, url);
  }
}

// Workers treat every named export of this module as an entrypoint: export the handler only.
// (__test is read by tests/edge.js; the runtime ignores it.)
export default { fetch: handle, __test: { trustedProxy, siteHook, withHook, seoTags, isPlatformHost, notFoundPage, getSite, SANDBOX, RESERVED, wafInspect, WAF_RULES } };
