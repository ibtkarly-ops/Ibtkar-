/* ==========================================================================================================
   kernel/boot.js — start-up sequence (runs last in the core chunk).

   What the old app did: wait for session + settings + plans over the network, THEN draw. On a slow connection that
   looked like a frozen white page.
   What this does:
     1. draw immediately (the landing hero is already in index.html; app routes draw the app frame + a skeleton)
     2. confirm the session in the background and fill the page in as soon as it is known
     3. everything optional (banner, palette, chunks, service worker) waits for idle time
   ========================================================================================================== */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* the single reveal (see boot-inline.js): the splash steps aside and the page's opening choreography plays once, with
   everything already in place. Called after the first real render, or by the time cap below. */
let READY = false;
function ibkReady() {
  if (READY) return;
  READY = true;
  const D = document.documentElement;
  const show = () => {
    const sp = document.getElementById('splash');
    let op = 0;
    try { op = sp ? +getComputedStyle(sp).opacity : 0; } catch (e) {}
    D.classList.remove('k-wait');
    try { movePill(); FX.sidePill(); countUp(document.getElementById('v')); } catch (e) {}
    if (sp) {
      if (op > 0.05 && sp.animate && !RM()) {
        sp.style.opacity = op;
        const a = sp.animate([{ opacity: op, transform: 'none' }, { opacity: 0, transform: 'scale(1.18)' }], { duration: 480, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
        a.onfinish = () => sp.remove();
      } else sp.remove();
    }
    if (D.classList.contains('k-first')) setTimeout(() => D.classList.remove('k-first'), 2400);
  };
  if (!D.classList.contains('k-wait')) { show(); return; }
  // text must not jump right after the reveal: give the web font a short moment
  const f = document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, sleep(450)]) : Promise.resolve();
  f.then(() => requestAnimationFrame(show));
}

async function boot() {
  // customers' published sites are served by the same page (/<slug> or <slug>.ibtkar.ly): hand over to the site viewer
  const hosted = await resolveHosted();
  if (hosted) { ibkReady(); await showSite(hosted); return; }
  if (PATH_SLUG) { ibkReady(); await showSite(PATH_SLUG, true); return; }
  const D = document.documentElement;
  // How long the splash may wait. Public pages draw from code and need nothing from the network: a short cap is enough.
  // Signed-in pages need the session and their data. Revealing them earlier shows the frame with grey blocks and fills it in a
  // moment later, which is exactly what "the platform draws twice" looks like on a slow connection (measured: 900 ms per call).
  // So they stay behind the splash until the real page exists, with a long fallback so nobody waits forever.
  const needsNet = D.classList.contains('k-auth') || D.classList.contains('k-sess');
  const cap = setTimeout(ibkReady, needsNet ? 12000 : 2600);
  if (needsNet) setTimeout(() => {
    const s = document.getElementById('splash');
    if (!s || READY) return;
    const m = s.querySelector('.sp-sl');
    if (m) m.textContent = tt('الاتصال بطيء… لحظات', 'Slow connection… one moment');
    s.classList.add('slow');
  }, 4500);
  D.classList.remove('ibk-site');
  document.body.classList.toggle('dark', isDark());
  if (L === 'en') { await ibkNeed('en'); if (!T.en.home) L = 'ar'; }

  // history index (survives reloads: history.state is kept by the browser)
  const st = history.state;
  NAV.idx = st && typeof st.i === 'number' ? st.i : 0;
  try { history.replaceState(Object.assign({}, st || {}, { i: NAV.idx }), ''); } catch (e) {}

  const meP = loadMe().catch(() => {});
  // the app code is downloaded while the session and profile are being confirmed, not after them
  if (D.classList.contains('k-auth')) { const hh = location.hash || ''; try { window.__ibkNeed('dash', /^#\/admin/.test(hh) ? 'admin' : null).catch(() => {}); } catch (e) {} }
  // the announcement bar is fetched now (not later) so it is in place before the reveal instead of pushing the page down
  const barP = banner().catch(() => {});
  const returning = OAUTH_RET || sessionStorage.getItem('ibk_oauth');
  let h = location.hash || '#/';

  if (returning) {
    // coming back from Google/Apple sign-in: the URL hash holds tokens, not a route
    await meP;
    sessionStorage.removeItem('ibk_oauth');
    if (me) { OAUTH_RET = false; h = '#/app'; try { history.replaceState(Object.assign({}, history.state || {}, { i: NAV.idx }), '', location.pathname + location.search + h); } catch (e) {} }
    else if (OAUTH_RET) { OAUTH_RET = false; h = '#/login'; try { history.replaceState({ i: NAV.idx }, '', location.pathname + location.search + h); } catch (e) {} }
  }

  const r0 = routeOf(h);
  const appRoute = /^(app|admin)$/.test(r0.l);
  if (appRoute && !me && D.classList.contains('k-auth')) {
    // a session is stored on this device: draw the frame right now, the page appears once it is confirmed
    setMode('app', r0.l === 'admin' ? 'admin' : 'app');
    updateBack(h);
    // "late": invisible for the first 300 ms, so a quick load shows the page once instead of grey blocks then the page
    document.getElementById('v').innerHTML = skel(r0.l, r0.o).replace('class="skp"', 'class="skp late"');
    stageSync(document.getElementById('v'));
  }
  // public pages wait for the session only when one is stored on this device (so signed-in people do not see the page
  // redraw itself with "Dashboard" instead of "Log in" a moment later)
  if (!appRoute && r0.l !== 'oauth') await Promise.race([meP, sleep(D.classList.contains('k-sess') ? 4000 : 350)]); else await meP;
  const hadMe = !!me;

  await render({ first: true, dir: 'r' });
  if (!READY) await Promise.race([barP, sleep(250)]);
  clearTimeout(cap);
  ibkReady();

  // the session answered after the first paint and changed who the visitor is: refresh frame + page once
  if (!appRoute && !hadMe) meP.then(() => { if (me) { chrome(); invalidateCache(); render({ keep: true }); } });

  sb.auth.onAuthStateChange((e, i) => {
    const uid = (i && i.user && i.user.id) || null;
    if (e === 'PASSWORD_RECOVERY') { setTimeout(() => go('#/reset', { replace: true }), 0); return; }
    if (e === 'TOKEN_REFRESHED' || e === 'INITIAL_SESSION' || (e === 'SIGNED_IN' && uid && me && uid === me.id)) return;
    setTimeout(() => {
      loadMe().then(() => {
        invalidateCache();
        chrome();
        if (e === 'SIGNED_OUT') render({ keep: true });
        if (e === 'SIGNED_IN' && OAUTH_RET && me) { OAUTH_RET = false; go('#/app', { replace: true }); }
      });
    }, 0);
  });

  // ---- optional work: only when the browser is idle, never in the way of a tap -----------------------------------
  const idle = (fn, ms) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: ms || 3000 }) : setTimeout(fn, 1200));
  idle(() => { uxInit().catch(() => {}); }, 4000);
  if (appRoute) idle(() => { warmPages().catch(() => {}); }, 2500);
  idle(() => {
    const c = navigator.connection;
    if (c && c.saveData) return;
    // the next thing a visitor does is usually sign in and open the dashboard: have it ready
    ibkWarm('dash');
    if (me && (isAdm() || isSec())) ibkWarm('admin');
  }, 5000);
  registerSW();

  addEventListener('offline', () => toast(tt('لا يوجد اتصال بالإنترنت', 'You are offline'), 1));
  addEventListener('online', () => toast(tt('عاد الاتصال', 'Back online')));
}

function registerSW() {
  try {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    // a tapped background notification asks the open page to go to its route
    navigator.serviceWorker.addEventListener('message', (e) => {
      const d = e.data;
      if (d && d.type === 'ibk-nav' && typeof d.url === 'string') { const h = d.url.indexOf('#'); if (h >= 0) location.hash = d.url.slice(h); }
    });
    const reg = () => { try { navigator.serviceWorker.register('/sw.js').catch(() => {}); } catch (e) {} };
    if (document.readyState === 'complete') reg(); else addEventListener('load', reg, { once: true });
  } catch (e) {}
}

boot();
