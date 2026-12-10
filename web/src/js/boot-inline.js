/* Runs inline in <head>, before the first paint. Keep it tiny and dependency-free.
   1. theme (no flash)   2. which prerendered block to keep   3. signed-in hint   4. published-site mode (/<slug>) */
(function () {
  var d = document.documentElement, ls = null;
  try { ls = window.localStorage; } catch (e) {}
  var get = function (k) { try { return ls && ls.getItem(k); } catch (e) { return null; } };

  var th = get('theme');
  if (th === 'dark') d.classList.add('dark');

  var lang = get('lang') === 'en' ? 'en' : 'ar';
  var h = location.hash;
  // the prerendered landing hero is only valid for the Arabic home route
  if ((h && h !== '#' && h !== '#/') || lang === 'en') d.classList.add('ibk-nopre');

  // a stored Supabase session means the visitor is (probably) signed in: the app shell can paint straight away
  var sess = !!get('sb-ppegbmqkcdwopakewetl-auth-token');
  if (sess) d.classList.add('k-sess');
  if (sess && /^#\/(app|admin)(\/|$)/.test(h)) {
    d.classList.add('k-auth');
    // the signed-in code is needed the moment the session is confirmed: download it alongside the main script instead of after it
    var pre = function (u) { try { var l = document.createElement('link'); l.rel = 'preload'; l.as = 'script'; l.href = u; l.setAttribute('fetchpriority', 'low'); document.head.appendChild(l); } catch (e) {} };
    pre('{{PRE_UX}}'); pre('{{PRE_DASH}}');
    if (/^#\/admin/.test(h)) pre('{{PRE_ADMIN}}');
  }

  // first visit of this browser session: the whole page plays its opening choreography
  try { if (!sessionStorage.getItem('ibk-seen')) { d.classList.add('k-first'); sessionStorage.setItem('ibk-seen', '1'); } } catch (e) {}

  // one reveal: the page stays behind the brand splash until the app has drawn the real page once (chrome, content,
  // fonts, session), then everything enters together. Without this the prerendered hero appeared, then the bars and the
  // rest of the page popped in a moment later, which looked like the site drawing itself twice.
  // Not on customers' published sites (path /<slug> or a sub-domain): they must never show the IBTIKAR brand.
  var hn = location.hostname, hosted = hn.split('.').length > 2 && !/^(app|www|admin)\./.test(hn) && !/\.(pages|workers)\.dev$/.test(hn) && !/^\d+(\.\d+){3}$/.test(hn);
  var slugPath = /^\/([a-z0-9][a-z0-9-]{1,38}[a-z0-9])\/?$/.exec(location.pathname);
  if (!hosted && !(slugPath && ['app', 'admin', 'vendor', 'assets', 's', 'c', 'mcp', 'oauth'].indexOf(slugPath[1]) < 0)) {
    d.classList.add('k-wait');
    // safety net: if the app script never arrives, show the prerendered page anyway
    setTimeout(function () { d.classList.remove('k-wait'); }, 6000);
  }

  // saved-data / slow devices: skip purely decorative motion (press + page transitions always stay)
  try {
    var c = navigator.connection;
    if (c && c.saveData) d.dataset.perf = 'lite';
  } catch (e) {}

  // A published customer site served by the SPA, at /<slug> or on its own sub-domain (<slug>.ibtkar.ly): the platform must not paint at
  // all while the site is fetched (html.ibk-site hides it), and the site's data starts downloading before any script is loaded.
  // Normally the edge answers these requests with the site itself and none of this runs.
  var e = location.pathname, m = e.match(/^\/([a-z0-9][a-z0-9-]{1,38}[a-z0-9])\/?$/), key = 'sb_publishable_5Ch9XW29qSLTxPuqvVVBnA_jjHsHtu0';
  var pathSite = m && ['app', 'admin', 'vendor', 'assets', 's', 'c', 'mcp', 'oauth'].indexOf(m[1]) < 0 ? m[1] : null;
  var sub = !pathSite && hosted ? hn.split('.')[0] : null;
  if (sub && !/^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$/.test(sub)) sub = null;
  var slug = pathSite || sub;
  if (slug) {
    if (pathSite && e.slice(-1) === '/') try { history.replaceState(history.state, '', '/' + slug + location.search + location.hash); } catch (x) {}
    d.classList.add('ibk-site');
    if (sub) try { document.title = sub; } catch (x) {}
    try {
      window.__ibkPre = {
        slug: slug,
        p: fetch('https://ppegbmqkcdwopakewetl.supabase.co/rest/v1/rpc/get_published_site', {
          method: 'POST',
          headers: { apikey: key, authorization: 'Bearer ' + key, 'content-type': 'application/json' },
          body: JSON.stringify({ p_slug: slug })
        }).then(function (a) { return a.ok ? a.json() : null; }).catch(function () { return null; })
      };
    } catch (x) {}
  }
})();
