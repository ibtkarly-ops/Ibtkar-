// App shell: routing (with directional transitions), auth/phone gate, bottom navigation, pull-to-refresh, PWA wiring.
import { CFG, S, $, $$, sb, loadMe, getHome, applyTheme, icon, theme, setMeta, HOSTSTORE, fail, toast } from './core.js';

const VIEWS = {
  welcome: () => import('./views/welcome.js'), landing: () => import('./views/landing.js'), onboard: () => import('./views/onboard.js'), home: () => import('./views/home.js'), search: () => import('./views/search.js'),
  favs: () => import('./views/favs.js'), orders: () => import('./views/orders.js'), me: () => import('./views/me.js'), store: () => import('./views/store.js'),
  merchant: () => import('./views/merchant.js'), admin: () => import('./views/admin.js'),
};
const NOTABS = ['welcome', 'landing', 'onboard', 'store'];

export function parse() {
  const h = decodeURIComponent((location.hash || '#/').slice(1)).split('?')[0]; const p = h.split('/').filter(Boolean); const UUID = /^[0-9a-f-]{36}$/;
  if (HOSTSTORE && (!p.length || p[0] === 's')) return { v: 'store', slug: HOSTSTORE };
  if (!p.length) return { v: 'home' };
  switch (p[0]) {
    case 'welcome': return { v: 'welcome' }; case 'landing': return { v: 'landing' }; case 'onboard': return { v: 'onboard' };
    case 'c': return { v: 'home', cat: p[1] }; case 'search': return { v: 'search', q: p.slice(1).join('/') };
    case 'favs': return { v: 'favs' }; case 'orders': return { v: 'orders' }; case 'me': case 'account': return { v: 'me', claim: p[1] === 'claim' ? p[2] || '' : null };
    case 's': return { v: 'store', slug: p[1] };
    case 'merchant': { const id = UUID.test(p[1] || '') ? p[1] : null; return { v: 'merchant', id, tab: (id ? p[2] : p[1]) || 'orders' }; }
    case 'admin': return { v: 'admin', tab: p[1] || 'overview' };
    default: return { v: 'home' };
  }
}

/* ── chrome: bottom navigation ── */
const T = (k, h, i, n) => ({ k, h, i, n });
function tabsFor(r) {
  if (r.v === 'merchant') { const b = `#/merchant/${r.id ? r.id + '/' : ''}`; return { mode: 'm', active: r.tab, list: [T('orders', b + 'orders', 'receipt', 'الطلبات'), T('products', b + 'products', 'box', 'المنتجات'), T('stats', b + 'stats', 'chart', 'الأرقام'), T('store', b + 'store', 'store', 'المتجر'), T('plan', b + 'plan', 'list', 'الاشتراك')] }; }
  if (r.v === 'admin') return { mode: 'a', active: r.tab, list: [T('overview', '#/admin/overview', 'grid', 'نظرة'), T('stores', '#/admin/stores', 'store', 'المتاجر'), T('security', '#/admin/security', 'shield', 'الأمان'), T('settings', '#/admin/settings', 'sliders', 'الإعدادات'), T('audit', '#/admin/audit', 'list', 'السجل')] };
  return { mode: 'c', active: r.v, list: [T('home', '#/', 'home', 'الرئيسية'), T('search', '#/search', 'search', 'بحث'), T('favs', '#/favs', 'heart', 'المفضلة'), T('orders', '#/orders', 'receipt', 'طلباتي'), T('me', '#/me', 'user', 'حسابي')] };
}
let tabMode = null;
function chrome(r) {
  const el = $('#tabs'); const off = NOTABS.includes(r.v); el.classList.toggle('off', off); $('#view').classList.toggle('notabs', off); if (off) return;
  const t = tabsFor(r);
  if (tabMode !== t.mode || r.v === 'merchant' || tabMode === null) { tabMode = t.mode; el.innerHTML = `<nav aria-label="التنقل">${t.list.map(x => `<a class="tb" data-tab="${x.k}" href="${x.h}">${icon(x.i)}<span>${x.n}</span></a>`).join('')}</nav>`; }
  $$('.tb', el).forEach(a => { const on = a.dataset.tab === t.active; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
}

/* ── guards ── */
function redirectFor(r) {
  if (!sb) return null;
  if (!S.user) {
    if (r.v === 'landing') return null;
    if (r.v === 'home' && !r.cat && !matchMedia('(display-mode: standalone)').matches) return '#/landing';
    if ((CFG.require_login && r.v !== 'welcome') || ['merchant', 'admin', 'onboard'].includes(r.v)) { if (r.v !== 'welcome') sessionStorage.mt_next = location.hash || '#/'; return '#/welcome'; }
    return null;
  }
  if (r.v === 'landing') return '#/';
  if (S.profile && !S.profile.has_phone && r.v !== 'onboard') { if (!sessionStorage.mt_next && r.v !== 'welcome') sessionStorage.mt_next = location.hash || '#/'; return '#/onboard'; }
  if ((r.v === 'welcome' || (r.v === 'onboard' && S.profile?.has_phone))) { const n = sessionStorage.mt_next; sessionStorage.removeItem('mt_next'); return n && !/welcome|onboard/.test(n) ? n : '#/'; }
  return null;
}

/* ── view lifecycle ── */
let leave = [], navBusy = false, navAgain = false, current = { ptr: false };
export const ctxFor = r => ({ el: $('#view'), r, onLeave: f => leave.push(f), set ptr(v) { current.ptr = v; }, refresh: () => go() });
export async function go() { if (navBusy) { navAgain = true; return; } navBusy = true; try { do { navAgain = false; await goOnce(); } while (navAgain); } finally { navBusy = false; } }
async function goOnce() {
  const r = parse(); const red = redirectFor(r);
  if (red && red !== (location.hash || '#/')) { location.replace(red); return; }
  leave.forEach(f => { try { f(); } catch { } }); leave = []; current = { ptr: false };
  const draw = async () => {
    try {
      const view = $('#view'); view.className = 'page'; void view.offsetWidth; chrome(r);
      if (r.v !== 'store') { theme(); setMeta('متاجر | اطلب من متاجر ليبيا عبر واتساب', 'ابحث بين متاجر ليبيا، افتح موقع المتجر، واطلب بضغطة عبر واتساب.'); }
      if (NOTABS.includes(r.v)) view.classList.add('notabs');
      const mod = await VIEWS[r.v](); await mod.default(ctxFor(r));
      window.scrollTo({ top: 0, behavior: 'instant' });
    } catch (e) { fail(e); }
  };
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion:reduce)').matches) { try { const vt = document.startViewTransition(draw); vt.ready.catch(() => { }); vt.finished.catch(() => { }); await vt.updateCallbackDone; return; } catch { } }
  await draw();
}

/* ── history direction for slide transitions ── */
const stack = [location.hash || '#/'];
addEventListener('hashchange', () => {
  const h = location.hash || '#/'; const prev = stack[stack.length - 2]; const a = parse(); const root = ['home', 'search', 'favs', 'orders', 'me'];
  let dir = 'fwd'; if (h === prev) { stack.pop(); dir = 'back'; } else stack.push(h);
  if (stack.length > 60) stack.shift();
  if (root.includes(a.v) && root.includes(parse.last || '')) dir = 'tab';
  parse.last = a.v; document.documentElement.dataset.dir = dir; go();
});

/* ── pull to refresh ── */
(() => {
  const el = document.createElement('div'); el.className = 'ptr'; el.innerHTML = icon('refresh'); document.body.append(el); let y0 = null, dy = 0;
  addEventListener('touchstart', e => { y0 = current.ptr && scrollY <= 0 && !$('#layer .ov') ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  addEventListener('touchmove', e => { if (y0 === null) return; dy = e.touches[0].clientY - y0; if (dy > 0) { el.style.translate = `-50% ${Math.min(dy * .5, 70) - 70}px`; el.firstChild.style.transform = `rotate(${dy * 3}deg)`; } }, { passive: true });
  addEventListener('touchend', async () => { if (y0 === null) return; const hit = dy > 120; y0 = null; el.style.translate = ''; if (hit) { el.classList.add('on', 'spin'); S.home = null; await go(); setTimeout(() => el.classList.remove('on', 'spin'), 300); } else el.firstChild.style.transform = ''; });
})();

/* ── PWA ── */
addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.__installEvt = e; $('#inst')?.removeAttribute('hidden'); });
if ('serviceWorker' in navigator && CFG.sw !== false && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => { });
addEventListener('online', () => toast('عاد الاتصال ✓', 'ok')); addEventListener('offline', () => toast('لا يوجد اتصال بالإنترنت'));

/* ── boot ── */
(async function boot() {
  applyTheme(localStorage.mt_theme || 'auto');
  if (sb) {
    await loadMe();
    if (/[?&]code=/.test(location.search)) history.replaceState(null, '', location.pathname + (location.hash || ''));
    sb.auth.onAuthStateChange(async (_e, session) => { if ((session?.user?.id || null) !== (S.user?.id || null)) { await loadMe(); go(); } });
    getHome().catch(() => { });
  }
  parse.last = parse().v;
  await go();
  const sp = $('#splash'); sp.classList.add('gone'); setTimeout(() => sp.remove(), 700);
})();
