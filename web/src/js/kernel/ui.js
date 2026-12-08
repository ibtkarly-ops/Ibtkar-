/* ==========================================================================================================
   kernel/ui.js — the small runtime everything else stands on. Loaded first, no dependencies.
   - ibkBusy / progress bar (appears only when something takes longer than 250 ms, so quick taps never flash it)
   - chunk loader (__ibkNeed / __ibkSync / __ibkOK): lazy scripts that share the global scope
   - toast, overlays that close with the Back button (drawer, sheets), theme helper
   ========================================================================================================== */

/* ---------- progress bar -------------------------------------------------------------------------------- */
var __busy = 0, __busyT = 0, __progEl = null, __progHide = 0;
function progEl() {
  if (!__progEl) __progEl = document.getElementById('prog');
  return __progEl;
}
function ibkBusy(d) {
  __busy = Math.max(0, __busy + d);
  var el = progEl();
  if (!el) return;
  if (__busy > 0) {
    if (__busyT || el.className === 'on') return;
    __busyT = setTimeout(function () {
      __busyT = 0;
      clearTimeout(__progHide);
      if (__busy > 0) { el.className = ''; void el.offsetWidth; el.className = 'on'; }
    }, 60);
  } else {
    clearTimeout(__busyT); __busyT = 0;
    if (el.className === 'on') {
      el.className = 'done';
      __progHide = setTimeout(function () { if (!__busy && el.className === 'done') el.className = ''; }, 400);
    }
  }
}
window.__ibkBusy = ibkBusy;

/* ---------- lazy chunks ----------------------------------------------------------------------------------- */
var CHUNK_MANIFEST = __CHUNKS__; /* the build replaces __CHUNKS__ with the real chunk table */
var __ok = {}, __loading = {};
window.__ibkOK = function (n) { __ok[n] = 1; };
function chunkErr(n) {
  // most often: the page is from an old deploy and the chunk it asks for no longer exists. One reload fixes it.
  try {
    if (!sessionStorage.getItem('ibk-reload')) { sessionStorage.setItem('ibk-reload', '1'); location.reload(); }
  } catch (e) {}
  return new Error('ibk: chunk ' + n + ' missing');
}
addEventListener('load', function () { setTimeout(function () { try { sessionStorage.removeItem('ibk-reload'); } catch (e) {} }, 5000); });
function chunkOrder(list) {
  var out = [], seen = {};
  (function walk(a) {
    a.forEach(function (n) {
      if (!n || seen[n] || !CHUNK_MANIFEST[n]) return;
      seen[n] = 1; walk(CHUNK_MANIFEST[n].d); out.push(n);
    });
  })(list);
  return out.filter(function (n) { return !__ok[n]; });
}
window.__ibkNeed = function () {
  var order = chunkOrder([].slice.call(arguments));
  if (!order.length) return Promise.resolve();
  // scripts are inserted in dependency order with async=false: they download in parallel but run in order
  return Promise.all(order.map(function (n) {
    if (__loading[n]) return __loading[n];
    return (__loading[n] = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = CHUNK_MANIFEST[n].u; s.async = false;
      s.onload = function () { if (__ok[n]) res(); else { delete __loading[n]; rej(chunkErr(n)); } };
      s.onerror = function () { delete __loading[n]; rej(chunkErr(n)); };
      document.head.appendChild(s);
    }));
  })).then(function () {});
};
// last-resort synchronous load (only used if code calls a lazy function before its chunk arrived)
window.__ibkSync = function (n) {
  chunkOrder([n]).forEach(function (m) {
    var x = new XMLHttpRequest();
    x.open('GET', CHUNK_MANIFEST[m].u, false); x.send();
    if (x.status !== 200 || /text\/html/i.test(x.getResponseHeader('content-type') || '')) throw chunkErr(m);
    var s = document.createElement('script');
    s.text = x.responseText + '\n//# sourceURL=' + location.origin + CHUNK_MANIFEST[m].u;
    document.head.appendChild(s); s.remove();
    if (!__ok[m]) throw chunkErr(m);
  });
};
/* warm chunks while the browser is idle so the first tap on a section never waits for the network */
function ibkWarm() {
  var list = [].slice.call(arguments);
  var go = function () { window.__ibkNeed.apply(null, list).catch(function () {}); };
  if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 2500 }); else setTimeout(go, 800);
}

/* ---------- toast ----------------------------------------------------------------------------------------- */
function toast(msg, err) {
  var host = document.getElementById('toast');
  if (!host) return;
  var el = document.createElement('div');
  el.className = 'tst' + (err ? ' e' : '');
  try { err ? FX.shake() : FX.pop(); } catch (e) {}
  el.setAttribute('role', err ? 'alert' : 'status');
  var ic = document.createElement('i');
  ic.innerHTML = err
    ? '<svg viewBox="0 0 24 24"><path d="M12 8v5M12 16.5v.01M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>'
    : '<svg viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"/></svg>';
  var tx = document.createElement('span');
  tx.textContent = msg;
  el.append(ic, tx);
  host.append(el);
  while (host.children.length > 3) host.firstChild.remove();
  var gone = function () {
    if (!el.isConnected) return;
    el.classList.add('out');
    setTimeout(function () { el.remove(); }, 260);
  };
  el.onclick = gone;
  setTimeout(gone, err ? 4800 : 3000);
}

/* ---------- overlays that the Back button closes ----------------------------------------------------------- */
var __ov = [];
function ovOpen(id, onClose) {
  if (__ov.some(function (o) { return o.id === id; })) return;
  __ov.push({ id: id, onClose: onClose });
  try { history.pushState(Object.assign({}, history.state || {}, { ov: id }), '', location.href); } catch (e) {}
}
function ovClose(id, then) {
  var i = __ov.findIndex(function (o) { return o.id === id; });
  if (i < 0) { then && then(); return; }
  var o = __ov.splice(i, 1)[0];
  o.onClose();
  var st = history.state;
  if (st && st.ov === id) {
    // remove the extra history entry the overlay added; run `then` once the browser has settled on the real page
    var done = function () { removeEventListener('popstate', done); clearTimeout(t); then && then(); };
    var t = setTimeout(done, 160);
    addEventListener('popstate', done);
    history.back();
  } else then && then();
}
addEventListener('popstate', function () {
  // the Back button landed on an entry without an overlay: close whatever overlay is still open (no history change needed)
  var st = history.state || {};
  while (__ov.length && st.ov !== __ov[__ov.length - 1].id) __ov.pop().onClose();
});
function ovAny() { return __ov.length > 0; }

/* ---------- theme ------------------------------------------------------------------------------------------- */
function setTheme(dark) {
  document.documentElement.classList.toggle('dark', !!dark);
  if (document.body) document.body.classList.toggle('dark', !!dark);
  try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch (e) {}
  var m = document.querySelector('meta[name=theme-color]');
  if (m) m.content = dark ? '#0b0f1e' : '#f5f6fb';
}
function isDark() { return document.documentElement.classList.contains('dark'); }

/* ---------- bottom sheet / dialog helper ------------------------------------------------------------------------ */
// sheet(html, {id, cls, onClose}) -> {el, close()}   tapping the dim area, Esc, or the Back button all close it
function sheet(html, o) {
  o = o || {};
  var id = o.id || 'sh' + Date.now();
  var wrap = document.createElement('div');
  wrap.className = 'sheet-w';
  wrap.innerHTML = '<div class="sheet-bg"></div><div class="sheet ' + (o.cls || '') + '" role="dialog" aria-modal="true"><i class="sheet-h"></i>' + html + '</div>';
  document.body.append(wrap);
  requestAnimationFrame(function () { wrap.classList.add('on'); });
  var closed = false;
  var close = function (then) {
    if (closed) return;
    closed = true;
    ovClose(id, then);
  };
  var kill = function () {
    wrap.classList.remove('on');
    setTimeout(function () { wrap.remove(); }, 300);
    document.removeEventListener('keydown', esc);
    o.onClose && o.onClose();
  };
  var esc = function (e) { if (e.key === 'Escape') close(); };
  ovOpen(id, kill);
  wrap.querySelector('.sheet-bg').addEventListener('click', function () { close(); });
  document.addEventListener('keydown', esc);
  return { el: wrap.querySelector('.sheet'), close: close };
}
