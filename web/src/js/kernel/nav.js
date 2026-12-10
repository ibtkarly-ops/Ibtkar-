/* ==========================================================================================================
   kernel/nav.js — router, history, Back, page transitions, scroll memory, instant back navigation.

   Design rules (each one fixes a real problem of the old app):
   1. The chrome is persistent; a navigation only swaps the content of #v. Nothing else is rebuilt.
   2. Every page except the three home pages has a Back button. Back = real browser history when the app has pushed
      an entry, otherwise the logical parent page (deep links, reloads, new tabs). Android's Back button and the
      swipe-from-the-edge gesture do the same thing.
   3. Going back is instant: the previous page is painted from memory in the same frame, scroll restored, then
      refreshed quietly in the background (only swapped in if the data really changed and you have not started typing).
   4. Tapping a link gives feedback in the same frame (CSS :active + progress bar); a skeleton appears after 90 ms
      only if the page is not ready yet. Slow networks get a message instead of a frozen screen.
   5. Animations are transform/opacity only: forward = slide in, back = slide out the other way, siblings = fade-rise.
   ========================================================================================================== */

var NAV = { idx: 0, token: 0, scroll: {}, cache: new Map(), replacing: false, dirHint: '', lastDepth: 0, lastPath: '' };
try { history.scrollRestoration = 'manual'; } catch (e) {}

const routeOf = (h) => {
  const o = (h || '#/').slice(2);
  const [l, ...d] = o.split('/');
  return { l, u: d.join('/'), o, depth: o ? o.split('/').filter(Boolean).length : 0 };
};
const RM = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
/* a page that needed a sign-in first (only the assistants' Allow page) is offered again right after signing in; anything else goes to the dashboard */
const NEXT_OK = /^#\/oauth\/authorize\?[\x21-\x7e]{1,3900}$/;
function nextHash() {
  let h = '';
  try { h = sessionStorage.getItem('ibk_next') || ''; sessionStorage.removeItem('ibk_next'); } catch (e) {}
  return NEXT_OK.test(h) ? h : '#/app';
}

/* ---------- views ------------------------------------------------------------------------------------------ */
function routeView(l, u) {
  switch (l) {
    case '': return vHome();
    case 'pricing': return vPricing();
    case 'apps': return vApps();
    case 'login': return vAuth('login');
    case 'signup': return vAuth('signup');
    case 'forgot': return vAuth('forgot');
    case 'reset': return vAuth('reset');
    case 'help': return vHelp();
    case 'app': return vApp(u);
    case 'admin': return vAdmin(u);
    case 'c': return vContract(u.split('/')[0]);
    case 'oauth': return window.__ibkNeed('dash').then(() => vOauth(u));
    default: return vNotFound();
  }
}
function vNotFound() {
  return `<div class="wrap sec"><div class="empty big"><div class="empty-i">${ic('search')}</div><h2>404</h2><p>${tt('هذه الصفحة غير موجودة.', 'This page does not exist.')}</p><a class="btn p" href="#/">${t('home')}</a></div></div>`;
}
const SK_DASH = '<div class="skp"><div class="sk skh"></div><div class="sk-row4"><i class="sk"></i><i class="sk"></i><i class="sk"></i><i class="sk"></i></div><div class="sk-row2"><i class="sk"></i><i class="sk"></i></div></div>';
const SK_LIST = '<div class="skp"><div class="sk skt"></div><div class="sk sks"></div>' + '<i class="sk skr"></i>'.repeat(5) + '</div>';
const SK_PUB = '<div class="wrap sec"><div class="skp"><div class="sk skt"></div><div class="sk sks"></div><div class="sk-row3"><i class="sk"></i><i class="sk"></i><i class="sk"></i></div></div></div>';
const SK_CARDS = '<div class="skp"><div class="sk skt"></div><div class="sk-row3">' + '<i class="sk"></i>'.repeat(3) + '</div></div>';
const skel = (kind, path) => (kind === 'pub' ? SK_PUB : /^app\/?$/.test(path || '') ? SK_HELLO : /^admin\/?$/.test(path || '') ? SK_DASH : /^(app|admin)\/sites\/?$/.test(path || '') ? SK_CARDS : SK_LIST);
const errorHTML = (e) => `<div class="wrap sec"><div class="empty big"><div class="empty-i er">${ic('bolt')}</div>
  <h2>${e && e.message === 'slow' ? t('slow') : t('err')}</h2>
  <small dir="ltr" class="errd">${esc(String((e && e.message) || e).slice(0, 160))}</small>
  <div class="row2 c"><button class="btn p" data-act="retry">${t('retry')}</button><button class="btn s" data-act="back">${tt('رجوع', 'Back')}</button><button class="btn s" data-act="resetsession">${t('resetsession')}</button></div></div></div>`;

/* ---------- Back button ---------------------------------------------------------------------------------------------- */
function updateBack(hash) {
  const root = isRootRoute(hash);
  const b = document.querySelector('#tb .back');
  if (b) b.hidden = root;
  const app = $app();
  app.classList.toggle('is-root', root);
  const pb = document.getElementById('pback');
  if (pb) pb.hidden = root;
}
function go(h, o) {
  o = o || {};
  if ((location.hash || '#/') === h) { render({ keep: true }); return; }
  if (o.replace) { NAV.replacing = true; NAV.dirHint = o.dir || 'f'; location.replace(h); } else location.hash = h;
}
function goBack() {
  const h = location.hash || '#/';
  if (ovAny()) { history.back(); return; }
  if (NAV.idx > 0) history.back();
  else { NAV.replacing = true; NAV.dirHint = 'b'; location.replace(parentOf(h)); }
}

/* ---------- title, large-title collapse ---------------------------------------------------------------------------------- */
var TITLE_IO = null;
function setTitle(V, hash) {
  const h = V.querySelector('.ph h1, h1, .ph h2, h2');
  const txt = (h && h.textContent.trim()) || '';
  const bar = document.getElementById('tbt');
  document.title = (txt ? txt + ' · ' : '') + 'ابتكار | IBTIKAR';
  if (!bar) return;
  bar.textContent = txt;
  bar.classList.remove('show');
  TITLE_IO && TITLE_IO.disconnect();
  if (!h || !('IntersectionObserver' in window)) { bar.classList.toggle('show', !!txt); return; }
  TITLE_IO = new IntersectionObserver((es) => es.forEach((x) => bar.classList.toggle('show', !x.isIntersecting && x.boundingClientRect.top < 0)), { rootMargin: '-56px 0px 0px 0px' });
  TITLE_IO.observe(h);
}

/* ---------- reveal on scroll (landing) : anything already visible is never hidden --------------------------------- */
var RVIO = null;
function reveal(V) {
  const els = [...V.querySelectorAll('[data-rv]')];
  if (!els.length) return;
  if (RM() || !('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
  RVIO = RVIO || new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { x.target.classList.add('in'); RVIO.unobserve(x.target); } }), { rootMargin: '0px 0px -6% 0px' });
  // read every position first, then write: interleaving them forces a fresh layout per element
  const lim = innerHeight * 0.96, vis = els.map((e) => e.getBoundingClientRect().top < lim);
  els.forEach((e, i) => {
    if (vis[i]) { e.classList.add('in'); return; }
    e.style.setProperty('--rd', (i % 3) * 70 + 'ms');
    e.classList.add('rv'); RVIO.observe(e);
  });
  setTimeout(() => V.querySelectorAll('.rv:not(.in)').forEach((e) => e.classList.add('in')), 5000); // never leave anything hidden
}
function stagger(V) {
  V.querySelectorAll('.sgrid,.stats,.s4,.dgrid,.tcards,.tpls,.lp-types,.tkl,.qa,.secgrid,.grid,.tw tbody,.hub,.qk,.scards,.att,.sv-l,.ib-l').forEach((p) => {
    for (let i = 0, c = 0; i < p.children.length && c < 14; i++) { const k = p.children[i]; if (k.style) k.style.setProperty('--i', c++); }
  });
}
function countUp(V, keep) {
  V.querySelectorAll('[data-count]').forEach((h) => {
    const b = +h.dataset.count, g = performance.now();
    if (keep || RM() || !isFinite(b)) { h.textContent = b; return; }
    (function f(y) {
      const w = Math.min((y - g) / 650, 1);
      h.textContent = Math.round(b * (1 - Math.pow(1 - w, 3)));
      if (w < 1) requestAnimationFrame(f);
    })(g);
  });
}
function centerActiveTab(V) {
  V.querySelectorAll('.tabs').forEach((tb) => {
    const a = tb.querySelector('a.on');
    if (!a || tb.scrollWidth <= tb.clientWidth) return;
    const r = a.getBoundingClientRect(), t = tb.getBoundingClientRect();
    tb.scrollLeft += r.left + r.width / 2 - (t.left + t.width / 2);
  });
}

/* ---------- after every paint ------------------------------------------------------------------------------------------ */
function afterRender(V, ctx) {
  stageSync(V);
  setTitle(V, ctx.hash);
  paintUnread();
  stagger(V);
  reveal(V);
  countUp(V, ctx.keep);
  try { ibkThumbWire(V); } catch (e) {}
  uxAfter(V).catch(() => {});
  const sg = document.getElementById('esigncv');
  if (sg && !sg._wired) { sg._wired = true; wireSignPad(sg); }
  try { ctWire(); } catch (e) {}
  if (V.querySelector('#studio')) { try { studioWire(V); } catch (e) {} }
  try { studioPrefill(V); } catch (e) {}
  if (ctx.l === 'app' && typeof ctlAfter === 'function') { try { ctlAfter(V, ctx); } catch (e) {} }
  if (ctx.l === 'admin' && /^security/.test(ctx.u)) { try { secWire(); } catch (e) {} }
  tabPills(V);
  centerActiveTab(V);
  V.querySelectorAll('iframe.emb:not(.ok)').forEach((f) => {
    const done = () => f.classList.add('ok');
    f.addEventListener('load', done, { once: true });
    setTimeout(done, 6000);
  });
  if (!ctx.keep) { V.focus({ preventScroll: true }); }
}
/* a single pill slides from the previous tab to the new one (the page itself re-renders, the pill remembers where it was) */
const TP = { sig: '', x: 0 };
function tabPills(V) {
  V.querySelectorAll('.tabs').forEach((bar) => {
    const on = bar.querySelector('a.on');
    if (!on) return;
    bar.querySelectorAll('.tpill').forEach((x) => x.remove());
    const sig = [...bar.children].map((a) => a.getAttribute('href')).join('|');
    const pill = document.createElement('i');
    pill.className = 'tpill';
    bar.classList.add('tp');
    bar.prepend(pill);
    const x = on.offsetLeft;
    pill.style.cssText = `width:${on.offsetWidth}px;height:${on.offsetHeight}px;top:${on.offsetTop}px;transform:translate3d(${TP.sig === sig && !RM() ? TP.x : x}px,0,0)`;
    if (TP.sig === sig && TP.x !== x && !RM()) {
      void pill.offsetWidth;
      pill.classList.add('go');
      pill.style.transform = `translate3d(${x}px,0,0)`;
    }
    TP.sig = sig; TP.x = x;
  });
}
/* Moving between the tabs of one site (overview, items, QR, requests…): the page header and the tab bar stay where they are,
   only the highlight glides and the body below swaps, entering from the side of the new tab. No page-wide slide, no skeleton. */
const SITE_TAB = /^(app\/site\/[^/]+)\/([^/]+)/;
function tabSwap(V, html, sgn) {
  const tpl = document.createElement('template'); tpl.innerHTML = html;
  const next = [...tpl.content.children], cur = [...V.children];
  const ti = next.findIndex((n) => n.classList.contains('tabs')), ci = cur.findIndex((n) => n.classList.contains('tabs'));
  if (ti < 0 || ti !== ci) { V.innerHTML = html; return; }
  for (let i = 0; i < ti; i++) if (cur[i].outerHTML !== next[i].outerHTML) cur[i].replaceWith(next[i]);
  const links = (bar) => [...bar.children].filter((a) => a.tagName === 'A');
  const same = links(next[ti]).map((a) => a.getAttribute('href')).join('|') === links(cur[ci]).map((a) => a.getAttribute('href')).join('|');
  if (same) {
    const on = next[ti].querySelector('a.on');
    links(cur[ci]).forEach((a) => a.classList.toggle('on', !!on && a.getAttribute('href') === on.getAttribute('href')));
  } else cur[ci].replaceWith(next[ti]);
  cur.slice(ci + 1).forEach((e) => e.remove());
  V.style.setProperty('--ts', sgn);
  next.slice(ti + 1).forEach((n, k) => { n.classList.add('tab-in'); n.style.setProperty('--k', Math.min(k, 6)); V.append(n); });
}
/* inside the app every page "builds in": its blocks rise one after the other (not only grids, and also right after a skeleton) */
function buildIn(V) {
  if (RM()) return;
  delete V.dataset.soft;
  V.classList.remove('pg-in'); void V.offsetWidth; V.classList.add('pg-in');
  clearTimeout(V.__b);
  V.__b = setTimeout(() => V.classList.remove('pg-in'), 1400);
}
/* content arriving over a skeleton that was already on screen: the skeleton had "drawn" the page once, so the content is simply there
   (no build-in, no fade from nothing: the skeleton vanished and the page went blank for a moment) and the skeleton, kept as a ghost on
   top, dissolves away. #v[data-soft] keeps the first-open rule (.k-enter #v>*) from rising the blocks again; animate/buildIn clear it. */
function dissolveSkeleton(V, sk) {
  V.dataset.soft = '1';
  clearTimeout(V.__b);
  V.classList.remove('pg-in');
  FX.ghost(sk, 'd');
}
function animate(V, type) {
  if (RM() || !type) return;
  delete V.dataset.soft;
  V.classList.remove('pg-f', 'pg-b', 'pg-t');
  void V.offsetWidth;
  V.classList.add('pg-' + type);
  clearTimeout(V.__a);
  V.__a = setTimeout(() => V.classList.remove('pg-f', 'pg-b', 'pg-t'), 900);
}

/* ---------- the renderer -------------------------------------------------------------------------------------------------- */
const CACHEABLE = (o) => /^(app|admin)(\/|$)/.test(o) && !/(^|\/)(new|settings|support|contracts|billing|link|assistants)(\/|$)/.test(o) && !/\/details$/.test(o);
function typing(V) {
  const a = document.activeElement;
  return !!(a && V.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) || !!V.querySelector('form[data-dirty]');
}
async function render(opts) {
  opts = opts || {};
  const hash = location.hash || '#/';
  const tok = ++NAV.token;
  const keep = !!opts.keep;
  const dir = opts.dir || 'r';
  const wantY = dir === 'b' ? NAV.scroll[NAV.idx] || 0 : 0;
  const V = document.getElementById('v');
  const { l, u, o, depth } = routeOf(hash);

  // signed-in people never need the login/signup pages
  if (me && /^(login|signup)$/.test(l) && !OAUTH_RET) { go(nextHash(), { replace: true }); return; }
  if (hash === '#/admin/servers') { go('#/admin/ops', { replace: true }); return; }
  // the app areas need a session
  if (!me && /^(app|admin)$/.test(l)) { go('#/login', { replace: true }); return; }
  // the assistants' Allow page needs a session too: remember it for this tab and come back to it right after signing in
  if (!me && l === 'oauth') { try { sessionStorage.setItem('ibk_next', hash); } catch (e) {} go('#/login', { replace: true }); return; }

  if (l === 's') { await showSite(u.split('/')[0], true); return; }

  // maintenance mode (kept from the old app)
  if (SVC.maint === 'on' && !isAdm() && !isSec() && l !== 'login') {
    setMode('pub', 'pub');
    delete V.dataset.pre;
    V.innerHTML = `<div class="wrap sec"><div class="empty big"><div class="empty-i">${ic('gear')}</div><h2>${tt('المنصة في وضع الصيانة', 'Under maintenance')}</h2><p>${esc(SVC.msg || tt('سنعود قريباً.', 'We will be back soon.'))}</p><a class="btn s" href="#/login">${tt('دخول الإدارة', 'Staff sign in')}</a></div></div>`;
    return;
  }

  const appmode = !!me && !!prof && (l === 'app' || (l === 'admin' && (isAdm() || isSec())));
  const kind = appmode ? (l === 'admin' ? 'admin' : 'app') : 'pub';
  // the page being left is cloned so it can slide out while the new one slides in (see fx.js)
  const mm = SITE_TAB.exec(o), pm = SITE_TAB.exec(NAV.lastPath || '');
  const tabSw = !keep && !opts.first && appmode && !!mm && !!pm && mm[1] === pm[1] && mm[2] !== pm[2] && !!V.querySelector(':scope>.tabs');
  let sgn = 1;
  if (tabSw) {
    const hs = [...V.querySelectorAll(':scope>.tabs a')].map((a) => a.getAttribute('href'));
    const a = hs.indexOf(V.querySelector(':scope>.tabs a.on') ? V.querySelector(':scope>.tabs a.on').getAttribute('href') : ''), b = hs.indexOf(hash);
    sgn = a >= 0 && b >= 0 && b < a ? -1 : 1;
  }
  V.classList.remove('tab-busy');
  const snap = !keep && !opts.first && !tabSw ? FX.snap(V) : null;
  let snapUsed = false;
  const ghost = (ty) => { if (snap && !snapUsed && ty) { snapUsed = true; FX.ghost(snap, ty); } };

  // signing in/out swaps the whole chrome: the page being left floats away at once instead of flashing in the wrong layout
  let modeSk = false;
  if (snap && CH.mode && CH.mode !== (appmode ? 'app' : 'pub')) { ghost('m'); V.innerHTML = skel(kind, o); stageSync(V); modeSk = true; }
  setMode(appmode ? 'app' : 'pub', kind);
  paintActive(hash);
  updateBack(hash);

  // direction of the animation
  let type = 't';
  if (dir === 'b') type = 'b';
  else if (dir === 'f') type = depth > NAV.lastDepth ? 'f' : 't';
  if (keep || opts.first || tabSw || modeSk) type = ''; // (modeSk: the skeleton is already the new page; the content then replaces it)
  NAV.lastDepth = depth;

  if (appmode && !keep) {
    sb.from('notifications').select('*', { count: 'exact', head: true }).is('read_at', null)
      .then((x) => { UNREAD = x.count || 0; paintUnread(); }).catch(() => {});
  }

  ibkBusy(1);
  const slow = setTimeout(() => { if (tok === NAV.token) toast(tt('الاتصال بطيء… نكمّل التحميل', 'Slow connection… still loading')); }, 7000);

  // 1) back navigation paints from memory immediately
  let showed = false;
  const ck = NAV.cache.get(hash);
  if (!keep && ck && Date.now() - ck.ts < (dir === 'b' ? 600000 : 300000)) {
    if (tabSw) tabSwap(V, ck.html, sgn); else V.innerHTML = ck.html;
    delete V.dataset.pre;
    afterRender(V, { l, u, keep: true, hash });
    if (!tabSw) window.scrollTo({ top: wantY, behavior: 'instant' });
    const ct = dir === 'b' ? 'b' : type || 't';
    ghost(ct);
    animate(V, ct);
    showed = true;
  }
  // 2) otherwise a skeleton after 320 ms if the page is not ready yet (the old page stays until then: no blank flash)
  let skT = 0, skShown = false;
  if (tabSw && !showed) skT = setTimeout(() => { if (tok === NAV.token) V.classList.add('tab-busy'); }, 220);
  else if (!keep && !showed && !V.dataset.pre && !modeSk) {
    skT = setTimeout(() => {
      if (tok !== NAV.token) return;
      delete V.dataset.pre;
      V.innerHTML = skel(kind, o);
      skShown = true;
      stageSync(V);
      window.scrollTo({ top: 0, behavior: 'instant' });
      ghost(type);
      animate(V, type);
      type = ''; // already animated with the skeleton; the real content then just replaces it
    }, 320);
  }

  let f;
  try {
    const pre = !keep && NAV.pre && NAV.pre.hash === hash && Date.now() - NAV.pre.ts < 5000 ? NAV.pre.p : null;
    NAV.pre = null;
    f = await withTimeout(pre || Promise.resolve(routeView(l, u)), 20000, 'slow');
  } catch (e) {
    if (window.console) console.error(e);
    if (/ibk: chunk/.test(String(e && e.message)) && !sessionStorage.getItem('ibk_heal')) {
      sessionStorage.setItem('ibk_heal', '1');
      try { (await navigator.serviceWorker.getRegistrations()).forEach((x) => x.unregister()); (await caches.keys()).forEach((k) => caches.delete(k)); } catch (x) {}
      location.reload();
      return;
    }
    f = errorHTML(e);
  }
  clearTimeout(skT); clearTimeout(slow);
  V.classList.remove('tab-busy');
  ibkBusy(-1);
  if (tok !== NAV.token) return; // a newer navigation took over

  const html = String(f);
  if (showed) {
    // quiet refresh: only replace when something changed and the person is not in the middle of typing
    if (html !== ck.html && !typing(V)) {
      const sy = scrollY; V.innerHTML = html; afterRender(V, { l, u, keep: true, hash }); window.scrollTo({ top: sy, behavior: 'instant' });
    }
  } else {
    const hadPre = !!V.dataset.pre;
    delete V.dataset.pre;
    const sy = keep ? scrollY : 0;
    const sk = (skShown || modeSk) && !hadPre && !tabSw && !keep ? FX.snap(V, true) : null; // the skeleton as it is right now
    // the prerendered landing hero is kept as-is (no re-created nodes, so its animation does not restart)
    if (hadPre) swapIn(V, html); else if (tabSw) tabSwap(V, html, sgn); else V.innerHTML = html;
    afterRender(V, { l, u, keep: keep || hadPre || tabSw, hash });
    if (hadPre) { /* stay where the person already is */ }
    else if (keep) window.scrollTo({ top: sy, behavior: 'instant' });
    else if (tabSw) {
      const tb = V.querySelector(':scope>.tabs');
      if (tb && scrollY > tb.getBoundingClientRect().top + scrollY - 70) window.scrollTo({ top: Math.max(0, tb.getBoundingClientRect().top + scrollY - 70), behavior: 'instant' });
    }
    else {
      window.scrollTo({ top: wantY, behavior: 'instant' });
    }
    if (!hadPre && !tabSw) {
      ghost(type); animate(V, type);
      if (sk) dissolveSkeleton(V, sk);
      else if (appmode && !keep && !(skShown || modeSk)) buildIn(V);
    }
  }
  if (CACHEABLE(o)) { NAV.cache.set(hash, { html, ts: Date.now() }); if (NAV.cache.size > 14) NAV.cache.delete(NAV.cache.keys().next().value); }
  NAV.lastPath = o;
  return true;
}
function invalidateCache() { NAV.cache.clear(); }
/* While the person reads the first page, quietly fetch the pages they are most likely to open next (one at a time, read-only),
   so the first tap shows the page at once and refreshes it in the background instead of waiting on the network behind grey blocks. */
const WARM = { done: false };
async function warmPages() {
  if (WARM.done || !me || !prof || document.visibilityState !== 'visible') return;
  const c = navigator.connection; if (c && c.saveData) return;
  WARM.done = true;
  const list = isAdm() ? ['#/admin/sites', '#/admin/users'] : ['#/app/sites'];
  for (const h of list) {
    if (NAV.cache.has(h) || location.hash === h) continue;
    const { l, u, o } = routeOf(h);
    if (!CACHEABLE(o)) continue;
    try {
      const html = String(await withTimeout(Promise.resolve(routeView(l, u)), 15000, 'slow'));
      if (!NAV.cache.has(h) && html.length > 40) NAV.cache.set(h, { html, ts: Date.now() });
    } catch (e) {}
    await sleep(500);
  }
}
/* replace only what changed; used when the page was prerendered into index.html */
function swapIn(V, html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const next = [...tpl.content.children], cur = [...V.children];
  next.forEach((n, i) => {
    if (!cur[i]) V.append(n);
    else if (cur[i].outerHTML !== n.outerHTML) cur[i].replaceWith(n);
  });
  cur.slice(next.length).forEach((c) => c.remove());
}

/* ---------- history index + direction -------------------------------------------------------------------------------------- */
function onHash() {
  const st = history.state;
  let i, dir;
  if (NAV.replacing) { NAV.replacing = false; i = NAV.idx; dir = NAV.dirHint || 'r'; NAV.dirHint = ''; try { history.replaceState(Object.assign({}, st || {}, { i }), ''); } catch (e) {} }
  else if (st && typeof st.i === 'number') { i = st.i; dir = i < NAV.idx ? 'b' : i > NAV.idx ? 'f' : 'r'; }
  else { i = NAV.idx + 1; dir = 'f'; try { history.replaceState(Object.assign({}, st || {}, { i }), ''); } catch (e) {} }
  NAV.idx = i;
  closeDrawerNow();
  render({ dir });
}
function closeDrawerNow() { document.body.classList.remove('dr-open'); }
addEventListener('hashchange', onHash);
(function saveScroll() {
  let t = 0;
  addEventListener('scroll', () => { if (t) return; t = requestAnimationFrame(() => { t = 0; NAV.scroll[NAV.idx] = scrollY; document.body.classList.toggle('scrolled', scrollY > 4); }); }, { passive: true });
})();

/* ---------- link feedback + chunk prefetch ---------------------------------------------------------------------------------- */
document.addEventListener('pointerdown', (e) => {
  const a = e.target.closest && e.target.closest('a[href^="#/"]');
  if (!a) return;
  const m = /^#\/(app|admin)/.exec(a.getAttribute('href'));
  if (m) window.__ibkNeed(m[1] === 'admin' ? 'admin' : 'dash').catch(() => {});
}, { passive: true });
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-act="back"]');
  if (b) { e.preventDefault(); goBack(); return; }
  // tapping the page you are already on scrolls to the top (or refreshes when already at the top)
  const a = e.target.closest && e.target.closest('a[href^="#/"]');
  if (a && !e.defaultPrevented && !e.metaKey && !e.ctrlKey && a.getAttribute('href') === (location.hash || '#/')) {
    e.preventDefault();
    if (scrollY > 40) window.scrollTo({ top: 0, behavior: RM() ? 'auto' : 'smooth' }); else render({ keep: true });
  }
});

/* ---------- swipe from the edge to go back (touch devices) ------------------------------------------------------------------ */
(function swipeBack() {
  let sx = 0, sy = 0, dx = 0, on = false, drag = false, V = null, raf = 0;
  const EDGE = 24;
  const sign = () => (L === 'ar' ? -1 : 1); // RTL: the page moves to the left when you drag from the right edge
  addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1 || ovAny() || isRootRoute(location.hash) || RM()) return;
    const t = e.touches[0];
    const fromStart = L === 'ar' ? innerWidth - t.clientX <= EDGE : t.clientX <= EDGE;
    if (!fromStart) return;
    sx = t.clientX; sy = t.clientY; dx = 0; on = true; drag = false; V = document.getElementById('v');
  }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (!on) return;
    const t = e.touches[0];
    const mx = (L === 'ar' ? sx - t.clientX : t.clientX - sx), my = Math.abs(t.clientY - sy);
    if (!drag) { if (my > 14 && my > mx) { on = false; return; } if (mx > 10) { drag = true; V.style.willChange = 'transform'; V.style.transition = 'none'; } else return; }
    dx = Math.max(0, mx);
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; V.style.transform = `translate3d(${-sign() * -dx}px,0,0)`; V.style.opacity = String(1 - Math.min(dx / (innerWidth * 1.4), 0.4)); });
  }, { passive: true });
  const end = (cancel) => {
    if (!on) return;
    on = false;
    if (!drag) return;
    drag = false;
    const go = !cancel && dx > Math.min(110, innerWidth * 0.3);
    V.style.transition = 'transform .22s cubic-bezier(.22,1,.36,1), opacity .22s';
    V.style.transform = go ? `translate3d(${-sign() * -innerWidth}px,0,0)` : 'translate3d(0,0,0)';
    V.style.opacity = go ? '0' : '1';
    setTimeout(() => { V.style.cssText = ''; if (go) goBack(); }, go ? 200 : 230);
  };
  addEventListener('touchend', () => end(false), { passive: true });
  addEventListener('touchcancel', () => end(true), { passive: true });
})();

/* ---------- start loading a page the moment a finger (or mouse) lands on its link ------------------------------------------- *
   Only for navigation chrome, where a press nearly always becomes a tap (lists are skipped: a press there is often a scroll). */
const PREFETCH_SEL = '.bn-i[href],.dr-i[href],.tabs a[href],.qk-i,.plinks a[href],.hub-c[href],a.btn[href^="#/"],a.more[href]';
function prefetch(a) {
  const h = a.getAttribute('href');
  if (!h || h[0] !== '#' || h === location.hash || (NAV.pre && NAV.pre.hash === h)) return;
  const { l, u } = routeOf(h);
  if (!/^(app|admin|pricing|apps|help)$/.test(l) || /(^|\/)(notes|new|settings|support|billing|link|contracts)(\/|$)/.test(u)) return;
  if (/^(app|admin)$/.test(l) && !me) return;
  try { const p = Promise.resolve(routeView(l, u)); p.catch(() => {}); NAV.pre = { hash: h, p, ts: Date.now() }; } catch (e) {}
}
addEventListener('pointerdown', (e) => { const a = e.target.closest && e.target.closest(PREFETCH_SEL); if (a) prefetch(a); }, { passive: true });
