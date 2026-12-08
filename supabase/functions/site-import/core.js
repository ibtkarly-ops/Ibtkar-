// Site importer core: SSRF-safe fetching, a small same-origin crawler and URL rewriting.
// Pure ESM (no Deno / Node APIs): `fetch` and `resolve` (hostname -> [ip]) are injected, so Deno (edge function), Node (VPS) and the tests share it.
// Output is the exact `p_files` array that public.publish_release() expects.

export const LIMITS = { pages: 15, files: 250, textBytes: 1_900_000, binBytes: 1_400_000, totalChars: 18_000_000, redirects: 5, fetchMs: 10_000, deadlineMs: 45_000, depth: 3 };

const TEXT_EXT = new Set(['css', 'js', 'mjs', 'json', 'txt', 'xml', 'svg']);
const BIN_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'ico', 'woff', 'woff2', 'ttf', 'otf', 'pdf']);
const CT_EXT = { 'text/css': 'css', 'text/javascript': 'js', 'application/javascript': 'js', 'image/svg+xml': 'svg', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif', 'image/x-icon': 'ico', 'image/vnd.microsoft.icon': 'ico', 'font/woff': 'woff', 'font/woff2': 'woff2', 'font/ttf': 'ttf', 'font/otf': 'otf', 'application/font-woff': 'woff', 'application/pdf': 'pdf' };

/* ---------------- SSRF guard ---------------- */
export function isPrivateIp(ip) {
  ip = String(ip).trim().toLowerCase().replace(/^\[|\]$/g, '');
  const v4 = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b, c] = [+v4[1], +v4[2], +v4[3]];
    if ([a, b, c, +v4[4]].some((n) => n > 255)) return true;
    return a === 0 || a === 10 || a === 127 || a >= 224
      || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 0 && (c === 0 || c === 2)) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19))
      || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113);
  }
  if (!ip.includes(':')) return true;                         // not an IP at all: refuse
  const mapped = ip.match(/^(?:0{0,4}:){0,5}:?ffff:(\d{1,3}(?:\.\d{1,3}){3})$/) || ip.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (mapped) return isPrivateIp(mapped[1]);
  const hex = ip.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hex) { const x = parseInt(hex[1], 16), y = parseInt(hex[2], 16); return isPrivateIp(`${x >> 8}.${x & 255}.${y >> 8}.${y & 255}`); }
  if (ip === '::' || ip === '::1') return true;
  if (/^fe[89ab]/.test(ip) || /^f[cd]/.test(ip) || ip.startsWith('ff') || ip.startsWith('64:ff9b:') || ip.startsWith('2001:db8') || ip.startsWith('2002:') || ip.startsWith('100::')) return true;
  return false;
}

/** Throws Error('blocked:<why>') unless the URL is a public http(s) URL on port 80/443 whose host resolves ONLY to public addresses. */
export async function assertPublicUrl(raw, resolve) {
  let u;
  try { u = new URL(raw); } catch { throw new Error('blocked:invalid_url'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('blocked:scheme');
  if (u.username || u.password) throw new Error('blocked:credentials');
  if (u.port && u.port !== '80' && u.port !== '443') throw new Error('blocked:port');
  const h = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!h || h === 'localhost' || /\.(local|localhost|internal|localdomain|lan|home|corp)$/.test(h)) throw new Error('blocked:host');
  if (h.startsWith('[') || /^[\d.]+$/.test(h)) { if (isPrivateIp(h)) throw new Error('blocked:private_ip'); return u; }
  let ips;
  try { ips = await resolve(h); } catch { throw new Error('blocked:dns'); }
  if (!Array.isArray(ips) || ips.length === 0) throw new Error('blocked:dns');
  if (ips.some(isPrivateIp)) throw new Error('blocked:private_ip');
  return u;
}

/** GET with manual redirects (every hop re-validated), a body cap and a timeout. Never sends cookies/credentials. */
export async function fetchLimited(raw, o, maxBytes) {
  let url = raw;
  for (let hop = 0; hop <= (o.limits?.redirects ?? LIMITS.redirects); hop++) {
    const u = await assertPublicUrl(url, o.resolve);
    const res = await o.fetch(u.href, { method: 'GET', redirect: 'manual', credentials: 'omit', headers: { 'user-agent': 'IBTIKAR-Importer/1.0 (+site import requested by the site owner)', accept: '*/*' }, signal: AbortSignal.timeout(o.limits?.fetchMs ?? LIMITS.fetchMs) });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { try { url = new URL(res.headers.get('location'), u).href; } catch { throw new Error('blocked:bad_redirect'); } continue; }
    const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!res.ok) return { url: u.href, status: res.status, type, bytes: new Uint8Array(0) };
    const len = +res.headers.get('content-length') || 0;
    if (len > maxBytes) return { url: u.href, status: 413, type, bytes: new Uint8Array(0), tooBig: true };
    const reader = res.body.getReader(); const parts = []; let n = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.length; if (n > maxBytes) { try { await reader.cancel(); } catch { /* ignore */ } return { url: u.href, status: 413, type, bytes: new Uint8Array(0), tooBig: true }; } parts.push(value); }
    const bytes = new Uint8Array(n); let off = 0; for (const p of parts) { bytes.set(p, off); off += p.length; }
    return { url: u.href, status: res.status, type, bytes };
  }
  throw new Error('blocked:too_many_redirects');
}

/* ---------------- helpers ---------------- */
async function h6(s) { const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))); return [...d.slice(0, 3)].map((b) => b.toString(16).padStart(2, '0')).join(''); }   // 6 hex chars: deliberately NOT matched by the edge's "content-hashed => immutable" rule
const seg = (s) => { let t = s; try { t = decodeURIComponent(s); } catch { /* keep */ } t = t.normalize('NFKD').replace(/[^A-Za-z0-9._~@+-]+/g, '_').replace(/^\.+/, '_').replace(/_+/g, '_'); return t.slice(0, 60) || '_'; };
function b64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
const extOf = (p) => { const m = /\.([A-Za-z0-9]{1,8})$/.exec(p); return m ? m[1].toLowerCase() : ''; };
const utf8 = (bytes) => new TextDecoder('utf-8', { fatal: false }).decode(bytes);

/* ---------------- crawler ---------------- */
export async function importSite(startUrl, opts) {
  const L = { ...LIMITS, ...(opts.limits || {}) }, o = { fetch: opts.fetch, resolve: opts.resolve, limits: L };
  const t0 = Date.now(), expired = () => Date.now() - t0 > L.deadlineMs;
  const start = await assertPublicUrl(startUrl, o.resolve);
  const origin = start.origin;
  const pages = new Map();          // key origin+pathname -> {url, path, html}
  const assets = new Map();         // absolute url -> {path, kind, body|body_b64, size} | {skip}
  const usedPaths = new Set(['/']);
  const skipped = [], warnings = [];
  let totalChars = 0;

  const pageKey = (u) => u.origin + u.pathname.replace(/\/+$/, '');
  const pagePathFor = (u) => {
    if (pageKey(u) === pageKey(start)) return '/';
    let segs = u.pathname.split('/').filter(Boolean).map(seg);
    if (segs.length && /^index\.html?$/i.test(segs[segs.length - 1])) segs.pop();
    if (segs.length) segs[segs.length - 1] = segs[segs.length - 1].replace(/\.html?$/i, '') || '_';
    let p = '/' + segs.join('/'); if (p === '/') p = '/home';
    let q = p, i = 2; while (usedPaths.has(q)) q = p + '-' + i++;
    usedPaths.add(q); return q;
  };
  const isPageHref = (u) => u.origin === origin && !/\.[a-z0-9]{2,5}$/i.test(u.pathname) || (u.origin === origin && /\.html?$/i.test(u.pathname));

  async function addAsset(absUrl, depth) {
    if (assets.has(absUrl)) return assets.get(absUrl);
    if (assets.size >= L.files - L.pages) { skipped.push({ url: absUrl, reason: 'file_limit' }); assets.set(absUrl, { skip: true }); return assets.get(absUrl); }
    if (expired()) { assets.set(absUrl, { skip: true }); return assets.get(absUrl); }
    const slot = { skip: true }; assets.set(absUrl, slot);
    let r;
    try { r = await fetchLimited(absUrl, o, L.textBytes); } catch (e) { skipped.push({ url: absUrl, reason: String(e.message || e).slice(0, 40) }); return slot; }
    if (r.status !== 200) { skipped.push({ url: absUrl, reason: r.tooBig ? 'too_big' : 'http_' + r.status }); return slot; }
    const pu = new URL(r.url);
    let ext = extOf(pu.pathname);
    if (!TEXT_EXT.has(ext) && !BIN_EXT.has(ext)) ext = CT_EXT[r.type] || '';
    if (!ext) { skipped.push({ url: absUrl, reason: 'unsupported_type' }); return slot; }
    if (ext === 'js' && pu.origin !== origin) { skipped.push({ url: absUrl, reason: 'third_party_script_kept_external' }); return slot; }   // never copy someone else's script into this site
    const text = TEXT_EXT.has(ext);
    if (BIN_EXT.has(ext) && /text\/html/.test(r.type)) { skipped.push({ url: absUrl, reason: 'not_a_' + ext }); return slot; }
    if (!text && r.bytes.length > L.binBytes) { skipped.push({ url: absUrl, reason: 'too_big' }); return slot; }
    const base = seg(pu.pathname.split('/').pop() || 'file').replace(/\.[A-Za-z0-9]+$/, '') || 'file';
    let path = `/a/${base}-${await h6(r.url)}.${ext}`; while (usedPaths.has(path)) path += '_'; usedPaths.add(path);
    slot.skip = false; slot.path = path; slot.ext = ext; slot.url = r.url;
    if (text) {
      let body = utf8(r.bytes);
      if (ext === 'css' && depth < L.depth) body = await rewriteCss(body, r.url, depth + 1);
      slot.body = body; slot.size = body.length;
    } else { slot.b64 = b64(r.bytes); slot.size = slot.b64.length; }
    totalChars += slot.size;
    return slot;
  }

  async function rewriteCss(css, baseUrl, depth) {
    const refs = new Set();
    css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (m, q, u) => { refs.add(u.trim()); return m; });
    css.replace(/@import\s+(['"])([^'"]+)\1/gi, (m, q, u) => { refs.add(u.trim()); return m; });
    const map = new Map();
    for (const ref of refs) {
      if (/^(data:|#|about:)/i.test(ref)) continue;
      let abs; try { abs = new URL(ref, baseUrl).href; } catch { continue; }
      const a = await addAsset(abs, depth);
      if (!a.skip) map.set(ref, a.path);
    }
    return css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (m, q, u) => map.has(u.trim()) ? `url(${q}${map.get(u.trim())}${q})` : m)
      .replace(/@import\s+(['"])([^'"]+)\1/gi, (m, q, u) => map.has(u.trim()) ? `@import ${q}${map.get(u.trim())}${q}` : m);
  }

  const TAG = /<(a|link|img|script|source|video|audio|image)\b([^>]*)>/gi;
  const ATTR = /\b(href|src|poster|data-src|srcset|data-srcset)\s*=\s*("([^"]*)"|'([^']*)')/gi;
  function refsOf(html, baseUrl) {
    const out = [];
    for (const m of html.matchAll(TAG)) {
      const tag = m[1].toLowerCase();
      for (const a of m[2].matchAll(ATTR)) {
        const name = a[1].toLowerCase(), val = a[3] ?? a[4] ?? '';
        const list = name.endsWith('srcset') ? val.split(',').map((s) => s.trim().split(/\s+/)[0]).filter(Boolean) : [val];
        for (const v of list) {
          if (!v || /^(#|data:|mailto:|tel:|javascript:|blob:|sms:|whatsapp:)/i.test(v)) continue;
          let abs; try { abs = new URL(v, baseUrl); } catch { continue; }
          if (abs.protocol !== 'http:' && abs.protocol !== 'https:') continue;
          out.push({ raw: v, tag, name, abs });
        }
      }
    }
    for (const m of html.matchAll(/\bstyle\s*=\s*"([^"]*)"/gi)) for (const u of m[1].matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi)) {
      if (/^(#|data:)/i.test(u[2])) continue; try { const abs = new URL(u[2].trim(), baseUrl); if (/^https?:$/.test(abs.protocol)) out.push({ raw: u[2], tag: 'style', name: 'style', abs }); } catch { /* skip */ }
    }
    return out;
  }

  // ---- crawl pages (breadth first) ----
  const queue = [start]; pages.set(pageKey(start), { url: start.href, path: '/' });
  const pendingAssets = new Set();
  while (queue.length && !expired()) {
    const u = queue.shift(); const key = pageKey(u); const pg = pages.get(key);
    let r;
    try { r = await fetchLimited(u.href, o, L.textBytes); } catch (e) { skipped.push({ url: u.href, reason: String(e.message || e).slice(0, 40) }); pages.delete(key); if (key === pageKey(start)) throw e; continue; }
    if (r.status !== 200 || !/html/.test(r.type)) { skipped.push({ url: u.href, reason: r.status !== 200 ? 'http_' + r.status : 'not_html' }); pages.delete(key); if (key === pageKey(start)) throw new Error('start_page_unavailable:' + r.status + ':' + r.type); continue; }
    pg.html = utf8(r.bytes); pg.final = new URL(r.url);
    for (const ref of refsOf(pg.html, pg.final)) {
      if (ref.tag === 'a') {
        if (ref.abs.origin === origin && isPageHref(ref.abs) && !pages.has(pageKey(ref.abs)) && pages.size < L.pages) { pages.set(pageKey(ref.abs), { url: ref.abs.href, path: pagePathFor(ref.abs) }); queue.push(ref.abs); }
        else if (ref.abs.origin === origin && extOf(ref.abs.pathname) === 'pdf') pendingAssets.add(ref.abs.href);
      } else if (ref.tag !== 'script' || ref.abs.origin === origin) pendingAssets.add(ref.abs.href);
    }
  }
  if (pages.size >= L.pages) warnings.push('page_limit_reached');
  if (expired()) warnings.push('deadline_reached');

  // ---- fetch assets (small parallel batches) ----
  const list = [...pendingAssets]; const BATCH = 6;
  for (let i = 0; i < list.length && !expired(); i += BATCH) {
    await Promise.all(list.slice(i, i + BATCH).map((a) => addAsset(a, 0).catch(() => {})));
    if (totalChars > L.totalChars) { warnings.push('size_limit_reached'); break; }
  }

  // ---- rewrite pages and assemble files ----
  const files = [];
  for (const pg of pages.values()) {
    if (pg.html == null) continue;
    let html = pg.html;
    html = html.replace(/<base\b[^>]*>/gi, '').replace(/\s+integrity\s*=\s*("[^"]*"|'[^']*')/gi, '').replace(/\s+crossorigin(\s*=\s*("[^"]*"|'[^']*'|[^\s>]+))?/gi, '');
    html = html.replace(TAG, (full, tag, attrs) => full.replace(attrs, attrs.replace(ATTR, (all, name, q, d, s) => {
      const val = d ?? s ?? '', quote = q[0], lname = name.toLowerCase();
      const rewrite = (v) => {
        if (!v || /^(#|data:|mailto:|tel:|javascript:|blob:)/i.test(v)) return v;
        let abs; try { abs = new URL(v, pg.final); } catch { return v; }
        if (tag.toLowerCase() === 'a') { const p = pages.get(pageKey(abs)); return p && p.html != null ? p.path + (abs.hash || '') : v; }
        const a = assets.get(abs.href); return a && !a.skip ? a.path : v;
      };
      if (lname.endsWith('srcset')) return `${name}=${quote}${val.split(',').map((c) => { const [u, ...rest] = c.trim().split(/\s+/); return [rewrite(u), ...rest].join(' '); }).join(', ')}${quote}`;
      return `${name}=${quote}${rewrite(val)}${quote}`;
    })));
    html = html.replace(/\bstyle\s*=\s*"([^"]*)"/gi, (all, v) => 'style="' + v.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (m, q, u) => { try { const a = assets.get(new URL(u.trim(), pg.final).href); return a && !a.skip ? `url(${q}${a.path}${q})` : m; } catch { return m; } }) + '"');
    if (utf8(new TextEncoder().encode(html)).length > L.textBytes) { skipped.push({ url: pg.url, reason: 'page_too_big' }); continue; }
    const visible = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/gi, ' ').replace(/\s+/g, ' ').trim();
    if (visible.length < 200 && (html.match(/<script/gi) || []).length >= 3) warnings.push('js_rendered:' + pg.path);
    files.push({ path: pg.path, kind: 'page', body: html });
  }
  if (!files.some((f) => f.path === '/')) throw new Error('start_page_unavailable');
  for (const a of assets.values()) if (!a.skip) files.push(a.b64 != null ? { path: a.path, kind: 'asset', body_b64: a.b64 } : { path: a.path, kind: 'asset', body: a.body });
  return { files, pages: files.filter((f) => f.kind === 'page').length, assets: files.filter((f) => f.kind === 'asset').length, skipped: skipped.slice(0, 40), skippedCount: skipped.length, warnings, ms: Date.now() - t0 };
}
