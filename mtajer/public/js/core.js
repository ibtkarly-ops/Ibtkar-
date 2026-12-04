// Shared foundation: config, state, Supabase client, helpers, UI primitives (toast, sheet, confetti, fly-to-cart), cart.
export const CFG = { require_login: true, ...(window.MT_CONFIG || {}) };
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const num = n => Number(n) || 0;
export const S = { user: null, profile: null, staff: false, owner: false, home: null, cfg: { currency: 'د.ل', price: 100 }, favs: new Set() };
export const money = n => num(n).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ' + (S.cfg.currency || 'د.ل');
export const safeUrl = u => (typeof u === 'string' && /^https:\/\//.test(u)) ? u : '';
export const sb = (CFG.url && window.supabase) ? window.supabase.createClient(CFG.url, CFG.anon, { auth: { persistSession: true, autoRefreshToken: true, flowType: 'pkce', detectSessionInUrl: true } }) : null;
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
export async function rpc(fn, args) { if (!sb) throw new Error('not_configured'); const { data, error } = await sb.rpc(fn, args || {}); if (error) throw error; return data; }
export async function q(p) { const { data, error } = await p; if (error) throw error; return data; }
export const haptic = (ms = 12) => { try { navigator.vibrate?.(ms); } catch { } };

/* ── icons (stroke set) ── */
const P = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  heart: '<path d="M12 21s-7-4.6-9.3-9.1C1.2 8.8 3 5 6.5 5c2 0 3.5 1.1 5.5 3 2-1.9 3.5-3 5.5-3C21 5 22.8 8.8 21.3 11.9 19 16.4 12 21 12 21z"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  store: '<path d="M4 9l1-5h14l1 5M4 9a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0M5 11v9h14v-9"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  cart: '<path d="M3 4h2l2.5 11h10L20 7H6.5"/><circle cx="9" cy="19" r="1.3"/><circle cx="17" cy="19" r="1.3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', back: '<path d="M9 5l7 7-7 7"/>', fwd: '<path d="M15 5l-7 7 7 7"/>',
  share: '<path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>', moon: '<path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/>', download: '<path d="M12 3v12M7 11l5 5 5-5M5 21h14"/>',
  logout: '<path d="M9 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4M16 17l5-5-5-5M21 12H9"/>', phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z"/>',
  pin: '<path d="M12 21s7-6 7-12a7 7 0 1 0-14 0c0 6 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>', bag: '<path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4"/>', check: '<path d="M5 12l5 5 9-10"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
};
export const icon = (n, cls = '') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${P[n] || ''}</svg>`;
export const GOOGLE = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.2 5.5-4.7 7.2l7.5 5.8c4.4-4.1 7-10.1 7-17.5z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>';

/* ── formatting / text ── */
export const ago = d => { const s = (Date.now() - new Date(d)) / 1000; if (s < 60) return 'الآن'; if (s < 3600) return 'قبل ' + Math.floor(s / 60) + ' د'; if (s < 86400) return 'قبل ' + Math.floor(s / 3600) + ' س'; return 'قبل ' + Math.floor(s / 86400) + ' يوم'; };
export const fdate = d => d ? new Date(d).toLocaleDateString('ar-LY', { year: 'numeric', month: 'short', day: 'numeric', numberingSystem: 'latn' }) : '—';
export const daysLeft = d => d ? Math.ceil((new Date(d) - Date.now()) / 864e5) : null;
export async function copy(t) { try { await navigator.clipboard.writeText(t); toast('تم النسخ ✓', 'ok'); } catch { prompt('انسخ:', t); } }
// same Arabic normalisation as the database (mt_norm) so client-side search behaves like the server's
export const jsNorm = t => String(t || '').toLowerCase().replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\s+/g, ' ').trim();
const tri = s => { s = '  ' + s + ' '; const o = new Set(); for (let i = 0; i < s.length - 2; i++) o.add(s.slice(i, i + 3)); return o; };
export const sim = (a, b) => { const x = tri(a), y = tri(b); let n = 0; x.forEach(t => y.has(t) && n++); return n / (x.size + y.size - n || 1); };
const AR2EN = { ا: 'a', أ: 'a', إ: 'e', آ: 'a', ب: 'b', ت: 't', ث: 'th', ج: 'j', ح: 'h', خ: 'kh', د: 'd', ذ: 'th', ر: 'r', ز: 'z', س: 's', ش: 'sh', ص: 's', ض: 'd', ط: 't', ظ: 'z', ع: 'a', غ: 'gh', ف: 'f', ق: 'q', ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', ة: 'a', و: 'w', ي: 'y', ى: 'a', ئ: 'e', ؤ: 'o', ء: '' };
export const slugify = t => String(t || '').trim().toLowerCase().replace(/[ً-ٟ]/g, '').split('').map(c => AR2EN[c] ?? c).join('').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 38);
export const ini = n => esc([...String(n || '?').trim()][0] || '?');
// same rule as mt_phone(): digits, 00 / leading 0 → Libya 218, 9..15 digits
export function normPhone(t) { let d = String(t || '').replace(/[٠-٩]/g, x => '٠١٢٣٤٥٦٧٨٩'.indexOf(x)).replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); if (d.length === 10 && d.startsWith('0')) d = '218' + d.slice(1); if (d.length === 9 && d.startsWith('9')) d = '218' + d; return d.length >= 9 && d.length <= 15 ? d : null; }
export const prettyPhone = p => p ? '+' + p.replace(/^(218)(\d{2})(\d{3})(\d+)$/, '$1 $2 $3 $4') : '';
export const waLink = (phone, text) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
const onColor = hex => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return '#fff'; const v = parseInt(m[1], 16); return (0.299 * (v >> 16) + 0.587 * (v >> 8 & 255) + 0.114 * (v & 255)) > 170 ? '#14201f' : '#fff'; };
export function theme(color) { const r = document.documentElement.style; r.setProperty('--ac', color || '#0B737A'); r.setProperty('--on', onColor(color || '#0B737A')); $$('meta[name=theme-color]').forEach(m => m.content = color || '#0B737A'); }
export function setMeta(title, desc) { document.title = title; const d = $('meta[name=description]'); if (d && desc) d.content = desc; const o = $('meta[property="og:title"]'); if (o) o.content = title; }
export function applyTheme(mode) { document.documentElement.dataset.theme = mode || 'auto'; }

/* ── motion & feedback ── */
export function toast(msg, kind = '') { const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg; $('#toasts').append(t); setTimeout(() => { t.style.transition = '.3s'; t.style.opacity = 0; t.style.transform = 'translateY(-10px)'; setTimeout(() => t.remove(), 300); }, 3200); }
export const errMsg = e => ({ not_configured: 'التطبيق غير موصول بقاعدة البيانات بعد.', forbidden: 'ليست لديك صلاحية.', product_limit: 'وصلت للحد الأقصى من المنتجات.' }[e?.message] || ({ '42501': 'ليست لديك صلاحية لهذا الإجراء.', '54000': 'وصلت للحد الأقصى من المنتجات.', '23514': 'قيمة غير صالحة، راجع الحقول.', '23505': 'القيمة مستعملة من قبل.' }[e?.code]) || 'حدث خطأ، حاول مرة أخرى.');
export const fail = e => { console.error(e); toast(errMsg(e), 'er'); };
export function countUp(el, to, { dur = 900, fmt = v => Math.round(v).toLocaleString('en-US') } = {}) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) { el.textContent = fmt(to); return; }
  const t0 = performance.now(); const step = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(to * e); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step);
}
export function confetti(n = 46) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return; const cols = ['#0B737A', '#14b8a6', '#f59e0b', '#ef4444', '#8b5cf6', '#22c55e'];
  for (let i = 0; i < n; i++) { const c = document.createElement('i'); c.className = 'cf'; const a = Math.random() * Math.PI * 2, d = 140 + Math.random() * 260; c.style.cssText = `left:50%;top:42%;background:${cols[i % cols.length]};--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d - 120}px;--rot:${Math.random() * 720 - 360}deg;animation-delay:${Math.random() * 120}ms`; document.body.append(c); setTimeout(() => c.remove(), 1800); }
}
export function flyTo(from, to) {
  if (!from || !to || matchMedia('(prefers-reduced-motion:reduce)').matches) return; const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(); const d = document.createElement('i'); d.className = 'fly'; document.body.append(d);
  const x0 = a.left + a.width / 2 - 11, y0 = a.top + a.height / 2 - 11, x1 = b.left + b.width / 2 - 11, y1 = b.top + b.height / 2 - 11; d.style.cssText = `left:${x0}px;top:${y0}px`;
  const an = d.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${(x1 - x0) / 2}px,${(y1 - y0) / 2 - 70}px) scale(1.2)`, opacity: 1, offset: .5 }, { transform: `translate(${x1 - x0}px,${y1 - y0}px) scale(.3)`, opacity: .4 }], { duration: 650, easing: 'cubic-bezier(.4,0,.2,1)' }); an.onfinish = () => d.remove();
}
export function reveal(root = document) { const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -30px' }); $$('.rv:not(.in)', root).forEach(el => io.observe(el)); }
export const skCards = (n, h = 250) => Array.from({ length: n }, (_, i) => `<div class="sk" style="height:${h}px;border-radius:24px;animation-delay:${i * 80}ms"></div>`).join('');

/* ── bottom sheet (drag to dismiss, closes with the back button) ── */
let sheetSeq = 0;
export function sheet(html, onMount) {
  const id = ++sheetSeq; const o = document.createElement('div'); o.className = 'ov';
  o.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div><button class="x" aria-label="إغلاق" data-close>${icon('x')}</button><div class="sbody">${html}</div></div>`;
  const sh = o.firstChild; let closed = false, y0 = null, dy = 0;
  const finish = () => { if (closed) return; closed = true; document.removeEventListener('keydown', onKey); removeEventListener('popstate', onPop); o.classList.add('out'); sh.classList.add('out'); setTimeout(() => o.remove(), 260); o.onclose?.(); };
  const close = () => { if (closed) return; if (history.state?.sheet === id) { removeEventListener('popstate', onPop); history.back(); } finish(); };
  const onPop = () => finish(); const onKey = e => { if (e.key === 'Escape') close(); };
  o.addEventListener('click', e => { if (e.target === o || e.target.closest('[data-close]')) close(); });
  const g = $('.grab', sh); g.addEventListener('pointerdown', e => { y0 = e.clientY; g.setPointerCapture(e.pointerId); sh.style.animation = 'none'; });
  g.addEventListener('pointermove', e => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); sh.style.transform = `translateY(${dy}px)`; });
  const up = () => { if (y0 === null) return; y0 = null; if (dy > 110) close(); else { sh.style.transition = 'transform .3s var(--ease)'; sh.style.transform = ''; setTimeout(() => sh.style.transition = '', 300); } dy = 0; };
  g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  document.addEventListener('keydown', onKey); addEventListener('popstate', onPop); try { history.pushState({ sheet: id }, ''); } catch { }
  $('#layer').append(o); o.close = close; o.body = $('.sbody', sh); onMount?.(o, close); return o;
}
export const confirmBox = (msg, ok = 'تأكيد', danger = false) => new Promise(res => { let done = false; const m = sheet(`<h3>${esc(msg)}</h3><div class="row"><button class="btn grow ${danger ? 'er' : ''}" data-y>${esc(ok)}</button><button class="btn line grow" data-close>إلغاء</button></div>`); $('[data-y]', m).onclick = () => { done = true; res(true); m.close(); }; m.onclose = () => { if (!done) res(false); }; });

/* ── cart (one store at a time) ── */
export const Cart = {
  d: (() => { try { return JSON.parse(localStorage.getItem('mt_cart') || 'null') || { slug: null, items: {} }; } catch { return { slug: null, items: {} }; } })(),
  listeners: new Set(),
  save() { localStorage.setItem('mt_cart', JSON.stringify(this.d)); this.listeners.forEach(f => f()); },
  count() { return Object.values(this.d.items).reduce((a, i) => a + i.q, 0); },
  total() { return Object.values(this.d.items).reduce((a, i) => a + i.q * i.p, 0); },
  qty(id) { return this.d.items[id]?.q || 0; },
  set(slug, store, p, q) { if (this.d.slug !== slug) this.d = { slug, store: { name: store.name, color: store.color }, items: {} }; if (q <= 0) delete this.d.items[p.id]; else this.d.items[p.id] = { n: p.name, p: num(p.price), q: Math.min(q, 99), img: p.image_url || '' }; if (!Object.keys(this.d.items).length) this.d = { slug: null, items: {} }; this.save(); },
  clear() { this.d = { slug: null, items: {} }; this.save(); },
};

/* ── session / profile ── */
let mePromise = null;
export function loadMe() {
  if (!sb) return Promise.resolve();
  return mePromise ||= (async () => {
    try {
      const { data } = await sb.auth.getSession(); const user = data.session?.user || null; let profile = null;
      if (user) { try { profile = await rpc('mta_my_profile'); } catch (e) { console.error(e); } }
      S.user = user; S.profile = profile; S.staff = !!profile?.is_staff; S.owner = !!profile?.is_owner; S.favs = new Set(profile?.fav_ids || []);
    } finally { mePromise = null; }
  })();
}
export async function getHome() { if (!S.home) { S.home = await rpc('mt_home'); S.cfg = { ...S.cfg, ...S.home.config }; } return S.home; }
export const firstName = () => String(S.profile?.full_name || S.user?.user_metadata?.full_name || '').trim().split(/\s+/)[0] || '';
export const avatar = (cls = '') => `<span class="av ${cls}">${safeUrl(S.profile?.avatar_url) ? `<img referrerpolicy="no-referrer" src="${esc(S.profile.avatar_url)}" alt="">` : ini(S.profile?.full_name || S.user?.email || '؟')}</span>`;

/* ── store helpers shared by several views ── */
export const HOSTSTORE = (() => { const b = CFG.base_domain, h = location.hostname; if (!b || !h.endsWith('.' + b)) return null; const sub = h.slice(0, -b.length - 1); return sub && !sub.includes('.') && !['www', 'app', 'api', 'admin', 'mail'].includes(sub) ? sub : null; })();
export const homeUrl = () => HOSTSTORE ? `${location.protocol}//${CFG.base_domain}/` : '#/';
export const storeHref = slug => HOSTSTORE === slug ? '#/' : '#/s/' + slug;
export const shareUrl = slug => CFG.base_domain ? `https://${slug}.${CFG.base_domain}/` : `${location.origin}${location.pathname}#/s/${slug}`;
export async function toggleFav(id, btn) {
  if (!S.user) { toast('سجّل الدخول لحفظ المفضلة'); return; }
  const on = !S.favs.has(id); on ? S.favs.add(id) : S.favs.delete(id); $$(`[data-fav="${id}"]`).forEach(b => b.classList.toggle('on', on)); haptic(on ? 18 : 8);
  try { const r = await rpc('mta_toggle_fav', { p_store: id }); if (!r.ok) throw new Error(r.error); } catch (e) { on ? S.favs.delete(id) : S.favs.add(id); $$(`[data-fav="${id}"]`).forEach(b => b.classList.toggle('on', !on)); toast('تعذّر حفظ المفضلة', 'er'); }
}
export const scard = (s, i = 0) => `<a class="sc rv" href="${storeHref(esc(s.slug))}" style="--c:${esc(s.color)};transition-delay:${Math.min(i, 6) * 40}ms" data-slug="${esc(s.slug)}"><div class="cv" ${safeUrl(s.cover_url) ? `style="background-image:url('${esc(s.cover_url)}')"` : ''}></div>
  <button class="fv ${S.favs.has(s.id) ? 'on' : ''}" data-fav="${esc(s.id)}" aria-label="المفضلة">${icon('heart')}</button><div class="lg">${safeUrl(s.logo_url) ? `<img loading="lazy" src="${esc(s.logo_url)}" alt="">` : ini(s.name)}</div>
  <div class="bd"><h3>${esc(s.name)}</h3><p class="muted sm" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:2.6em">${esc(s.description || '')}</p>
  <div class="mt">${s.city ? `<span class="chip n">${icon('pin', 'ic')} ${esc(s.city)}</span>` : ''}${(s.categories || []).slice(0, 2).map(c => `<span class="chip">${esc(c)}</span>`).join('')}<span class="chip ${s.accepts_orders ? 'g' : 'n'}"><i class="dot ${s.accepts_orders ? '' : 'off'}"></i>${s.accepts_orders ? 'يستقبل الطلبات' : 'مغلق مؤقتًا'}</span></div></div></a>`;
// hearts inside a card must not open the store
export function wireCards(root) { root.addEventListener('click', e => { const f = e.target.closest('.fv'); if (f) { e.preventDefault(); e.stopPropagation(); toggleFav(f.dataset.fav, f); } }, true); }

export const ST = { new: ['جديد', 'g'], confirmed: ['مؤكَّد', ''], preparing: ['قيد التجهيز', 'y'], delivered: ['تم التسليم', 'n'], cancelled: ['ملغي', 'r'] };
export function subState(s) {
  const live = s.status === 'trial' ? new Date(s.trial_ends_at) > Date.now() : s.status === 'active' ? new Date(s.paid_until) > Date.now() : false;
  if (live) { const d = daysLeft(s.status === 'trial' ? s.trial_ends_at : s.paid_until); return { live, label: (s.status === 'trial' ? 'تجريبي مجاني' : 'اشتراك فعّال') + ` · باقي ${d} يوم`, cls: d <= 5 ? 'y' : 'g', d }; }
  if (s.status === 'suspended') return { live, label: 'موقوف', cls: 'r' };
  if (s.status === 'pending') return { live, label: s.trial_granted ? 'أضف أول منتج لتبدأ شهرك المجاني' : 'بانتظار التفعيل', cls: 'y' };
  return { live, label: 'انتهى الاشتراك — المتجر مخفي', cls: 'r' };
}

export function setBadge(name, n) { const t = $(`#tabs [data-tab="${name}"]`); if (!t) return; let b = $('.badge', t); if (!n) { b?.remove(); return; } if (!b) { b = document.createElement('span'); b.className = 'badge'; t.append(b); } b.textContent = n > 99 ? '99+' : n; }

/* ── storefront theme: preset defaults + the merchant's explicit choices (validated again by the database) ── */
export const THEME_PRE = { classic: { btn: 'round', card: 'shadow', font: 'readex', layout: 'grid', hero: 'cover' }, soft: { btn: 'pill', card: 'shadow', font: 'readex', layout: 'grid', hero: 'cover' }, sharp: { btn: 'square', card: 'outline', font: 'readex', layout: 'grid', hero: 'cover' }, bold: { btn: 'round', card: 'flat', font: 'readex', layout: 'grid', hero: 'banner' } };
export const themeOf = t => { const x = t && typeof t === 'object' ? t : {}; const preset = THEME_PRE[x.preset] ? x.preset : 'classic'; return { ...THEME_PRE[preset], ...x, preset }; };
export function loadFont(f) { if (!f || f === 'readex' || document.getElementById('font-' + f)) return; const l = document.createElement('link'); l.id = 'font-' + f; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=' + (f === 'tajawal' ? 'Tajawal:wght@400;500;700;800' : 'Amiri:wght@400;700') + '&display=swap'; document.head.append(l); }
