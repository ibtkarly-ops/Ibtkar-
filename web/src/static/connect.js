/* IBTIKAR connect: <script src=".../connect.js" data-site="SITE_ID" defer></script>
   Sends anonymous journey events only. Never reads form fields. Honours Do Not Track. */
(function () {
  var s = document.currentScript, site = s && s.getAttribute('data-site');
  if (!site || !/^[0-9a-f-]{36}$/i.test(site) || navigator.doNotTrack === '1' || window.__ibkLinked) return;
  window.__ibkLinked = 1;
  var API = 'https://ppegbmqkcdwopakewetl.supabase.co/functions/v1/track', sid = '';
  try { sid = sessionStorage.getItem('ibk-sid') || '' } catch (e) {}
  if (!/^[a-z0-9]{8,32}$/.test(sid)) { sid = (Math.random().toString(36).slice(2, 10) + Date.now().toString(36)).slice(0, 24); try { sessionStorage.setItem('ibk-sid', sid) } catch (e) {} }
  function send(ev, item, value) {
    try { fetch(API, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ site: site, ev: ev, item: item || null, value: value == null ? null : value, sid: sid, path: location.pathname, ref: ev === 'view' ? document.referrer.split('?')[0] : null }) }).catch(function () {}) } catch (e) {}
  }
  window.ibtkar = send;
  function product() {
    var tags = document.querySelectorAll('script[type="application/ld+json"]');
    for (var i = 0; i < tags.length; i++) {
      try { var d = JSON.parse(tags[i].textContent), l = [].concat(d['@graph'] || d); for (var j = 0; j < l.length; j++) if (l[j] && l[j]['@type'] === 'Product' && l[j].name) return String(l[j].name) } catch (e) {}
    }
    var t = document.querySelector('meta[property="og:type"]'), n = document.querySelector('meta[property="og:title"]');
    if ((t && /product/i.test(t.content)) || /\/products?\/[^/]+/.test(location.pathname)) return (n && n.content) || document.title;
    return null;
  }
  var last = '';
  function page() {
    if (location.pathname === last) return; last = location.pathname;
    send('view');
    if (/thank[-_]?you|order[-_](received|confirm|success)/i.test(last)) send('order_sent');
    else if (/\/checkouts?(\/|$)/i.test(last)) send('checkout_start');
    setTimeout(function () { var p = product(); if (p) send('item_view', p) }, 600);
  }
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest && e.target.closest('button,a,input[type=submit],[role=button]');
    if (!el) return;
    var text = (el.innerText || el.value || '').trim().slice(0, 40), mark = (el.getAttribute('name') || '') + ' ' + el.className + ' ' + el.id;
    if (/add[-_ ]?to[-_ ]?cart/i.test(mark + ' ' + text) || el.getAttribute('name') === 'add' || /(أضف|اضف|إضافة|اضافة)\s*(إلى|الى|الي|ل)?\s*(ال)?سل/.test(text)) send('add_to_cart', product());
    else if (/(^|[\s_-])checkout([\s_-]|$)/i.test(mark + ' ' + text) || /(إتمام|اتمام|أكمل|اكمل)\s*(ال)?(طلب|شراء)/.test(text)) send('checkout_start');
  }, true);
  ['pushState', 'replaceState'].forEach(function (k) { var f = history[k]; history[k] = function () { var r = f.apply(this, arguments); setTimeout(page, 0); return r } });
  addEventListener('popstate', page);
  page();
})();
