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

async function boot() {
  // customers' published sites are served by the same page (/<slug> or <slug>.ibtkar.ly): hand over to the site viewer
  const hosted = await resolveHosted();
  if (hosted) { await showSite(hosted); return; }
  if (PATH_SLUG) { await showSite(PATH_SLUG, true); return; }

  const D = document.documentElement;
  D.classList.remove('ibk-site');
  document.body.classList.toggle('dark', isDark());
  if (L === 'en') { await ibkNeed('en'); if (!T.en.home) L = 'ar'; }

  // history index (survives reloads: history.state is kept by the browser)
  const st = history.state;
  NAV.idx = st && typeof st.i === 'number' ? st.i : 0;
  try { history.replaceState(Object.assign({}, st || {}, { i: NAV.idx }), ''); } catch (e) {}

  const meP = loadMe().catch(() => {});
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
    document.getElementById('v').innerHTML = skel('app', r0.o);
  }
  // public pages do not wait for the session (at most a moment, so signed-in people do not see "Log in" flash)
  if (!appRoute) await Promise.race([meP, sleep(400)]); else await meP;
  const hadMe = !!me;

  await render({ first: true, dir: 'r' });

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
  idle(() => { banner().catch(() => {}); });
  idle(() => { uxInit().catch(() => {}); }, 4000);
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
    const reg = () => { try { navigator.serviceWorker.register('/sw.js').catch(() => {}); } catch (e) {} };
    if (document.readyState === 'complete') reg(); else addEventListener('load', reg, { once: true });
  } catch (e) {}
}

boot();
