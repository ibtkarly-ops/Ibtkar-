/* IBTIKAR service worker — build a40d60abb2. Pages always come from the network when online;
   only the content-hashed files under /assets/ are served from the cache. Supabase and other origins are never touched. */
const C='ibk-d223b3c3b5',OFFLINE='<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ابتكار</title><body style="font:16px system-ui;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center;color:#171717"><div><h1 style="font-size:20px">لا يوجد اتصال بالإنترنت</h1><p>تحقق من الاتصال ثم أعد المحاولة.</p><button onclick="location.reload()" style="font:inherit;padding:10px 22px;border-radius:12px;border:0;background:#2433ff;color:#fff">إعادة المحاولة</button></div>';
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['/',"/assets/core.d223b3c3b5.js","/assets/supabase.8816af04d9.js"])).catch(()=>{}).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('ibk-')&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!=='GET')return;
  const u=new URL(r.url);if(u.origin!==location.origin)return;
  if(r.mode==='navigate'){
    e.respondWith(fetch(r).then(res=>{if(res.ok&&u.pathname==='/'){const cp=res.clone();caches.open(C).then(c=>c.put('/',cp))}return res})
      .catch(()=>caches.match('/').then(m=>m||new Response(OFFLINE,{headers:{'content-type':'text/html; charset=utf-8'}}))));
    return;
  }
  if(u.pathname.startsWith('/assets/')){
    e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{if(res.ok&&!/text\/html/.test(res.headers.get('content-type')||'')){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res})));
  }
});
