/* IBTIKAR service worker.
   - /assets/* files are content-hashed: cache-first, forever.
   - The page itself (index.html) is stale-while-revalidate: the app opens instantly from cache, and the fresh copy is
     fetched for the next visit. (An old copy is safe: its script names still exist in the cache, and if a chunk is ever
     missing the app reloads itself once.)
   - Supabase and every other origin are never touched. */
const C = '__VERSION__';
const PRE = __PRECACHE__;
const OFFLINE = '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ابتكار</title><body style="font:16px system-ui;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center;color:#171717"><div><h1 style="font-size:20px">لا يوجد اتصال بالإنترنت</h1><p>تحقق من الاتصال ثم أعد المحاولة.</p><button onclick="location.reload()" style="font:inherit;padding:10px 22px;border-radius:12px;border:0;background:#2433ff;color:#fff">إعادة المحاولة</button></div>';

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(C)
      .then((c) => Promise.all(['/'].concat(PRE).map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('ibk-') && k !== C).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;

  if (r.mode === 'navigate') {
    // only the SPA entry is cached; published sites (/<slug>), /c/ pages etc. always go to the network
    const isShell = u.pathname === '/' || u.pathname === '/index.html';
    if (!isShell) {
      e.respondWith(fetch(r).catch(() => caches.match('/').then((m) => m || new Response(OFFLINE, { headers: { 'content-type': 'text/html; charset=utf-8' } }))));
      return;
    }
    e.respondWith(
      caches.open(C).then(async (c) => {
        const hit = await c.match('/');
        const net = fetch(r).then((res) => { if (res.ok) c.put('/', res.clone()); return res; });
        if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
        return net.catch(() => new Response(OFFLINE, { headers: { 'content-type': 'text/html; charset=utf-8' } }));
      })
    );
    return;
  }
  if (u.pathname.startsWith('/assets/')) {
    e.respondWith(
      caches.match(r).then((m) => m || fetch(r).then((res) => {
        if (res.ok && !/text\/html/.test(res.headers.get('content-type') || '')) { const cp = res.clone(); caches.open(C).then((c) => c.put(r, cp)); }
        return res;
      }))
    );
  }
});
