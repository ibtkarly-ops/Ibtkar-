/* ==========================================================================================================
   views/push.js (dash chunk) — background notifications (Web Push) card in Settings.
   The browser subscribes through the service worker (/sw.js handles `push` and `notificationclick`); the subscription is
   stored with the RPC push_subscribe; the edge function push-send sends to it whenever a row lands in public.notifications.
   The VAPID public key is read from platform_settings (public.vapid_key), so the admin switches it on without a rebuild.
   On iPhone this only works once the site is added to the Home Screen (iOS 16.4+): the card says so.
   ========================================================================================================== */
const PUSH = {
  api: () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
  ios: () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  app: () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true,
  u8: (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4), b = (s + p).replace(/-/g, '+').replace(/_/g, '/'), r = atob(b); return Uint8Array.from(r, (c) => c.charCodeAt(0)); },
  async key() { try { const r = await sb.from('platform_settings').select('value').eq('key', 'public.vapid_key').maybeSingle(); return (r.data && r.data.value) || ''; } catch (e) { return ''; } },
  async reg() { return Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error('no_sw')), 5000))]); }
};
function pushCard() {
  setTimeout(pushPaint, 0);
  return `<div class="card pushc" id="pushCard" style="grid-column:1/-1"><h3>${tt('الإشعارات في الخلفية', 'Background notifications')}</h3><p class="mut" id="pushMsg">…</p><div class="row2" id="pushAct" style="margin-top:10px;flex-wrap:wrap"></div></div>`;
}
async function pushPaint(tries) {
  const box = document.getElementById('pushCard');
  if (!box) { if ((tries || 0) < 20) setTimeout(() => pushPaint((tries || 0) + 1), 50); return; }
  const msg = document.getElementById('pushMsg'), act = document.getElementById('pushAct');
  const say = (m, a) => { msg.textContent = m; act.innerHTML = a || ''; };
  if (!PUSH.api()) {
    return say(PUSH.ios() && !PUSH.app()
      ? tt('على الآيفون: افتح قائمة المشاركة في سفاري ثم «إضافة إلى الشاشة الرئيسية»، وافتح الموقع من الأيقونة، ثم فعّل الإشعارات من هنا.', 'On iPhone: open Safari\'s share menu and choose "Add to Home Screen", open the site from its icon, then turn notifications on here.')
      : tt('هذا المتصفح لا يدعم الإشعارات في الخلفية.', 'This browser does not support background notifications.'));
  }
  if (Notification.permission === 'denied') return say(tt('الإشعارات محجوبة لهذا الموقع. فعّلها من إعدادات المتصفح ثم أعد تحميل الصفحة.', 'Notifications are blocked for this site. Allow them in the browser settings and reload.'));
  let sub = null;
  try { sub = await (await PUSH.reg()).pushManager.getSubscription(); } catch (e) {}
  if (sub && Notification.permission === 'granted') {
    return say(tt('مفعّلة على هذا الجهاز: يوصلك تنبيه حتى لو كان الموقع مغلقاً.', 'On for this device: you get an alert even when the site is closed.'),
      `<button class="btn s" data-push="test">${ic('bell')}${tt('جرّب إشعاراً', 'Send a test')}</button><button class="btn s" data-push="off">${tt('إيقاف', 'Turn off')}</button>`);
  }
  if (!(await PUSH.key())) return say(tt('هذه الخدمة غير مفعّلة من الإدارة بعد.', 'This service is not switched on by the administration yet.'));
  say(tt('فعّل الإشعارات لتوصلك تنبيهات الدفع والطلبات والرسائل على جوالك حتى لو الموقع مغلق.', 'Turn notifications on to get payment, order and message alerts on this phone even when the site is closed.'),
    `<button class="btn p" data-push="on">${ic('bell')}${tt('تفعيل الإشعارات', 'Turn on notifications')}</button>`);
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest && e.target.closest('[data-push]');
  if (!b) return;
  const act = b.dataset.push;
  b.disabled = true; b.classList.add('ld');
  try {
    const reg = await PUSH.reg();
    if (act === 'on') {
      const key = await PUSH.key();
      if (!key) throw new Error('no_key');
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { toast(tt('لم يتم السماح بالإشعارات', 'Notifications were not allowed'), 1); return; }
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: PUSH.u8(key) });
      const j = sub.toJSON(), k = j.keys || {};
      const r = await sb.rpc('push_subscribe', { p_endpoint: sub.endpoint, p_p256dh: k.p256dh, p_auth: k.auth, p_ua: navigator.userAgent.slice(0, 190) });
      if (r.error || !(r.data && r.data.ok)) { try { await sub.unsubscribe(); } catch (x) {} throw r.error || new Error(r.data && r.data.error); }
      toast(tt('تم تفعيل الإشعارات على هذا الجهاز', 'Notifications are on for this device'));
    } else if (act === 'off') {
      const sub = await reg.pushManager.getSubscription();
      if (sub) { try { await sb.rpc('push_unsubscribe', { p_endpoint: sub.endpoint }); } catch (x) {} await sub.unsubscribe(); }
      toast(tt('تم إيقاف الإشعارات', 'Notifications turned off'));
    } else if (act === 'test') {
      await reg.showNotification(tt('ابتكار', 'IBTIKAR'), { body: tt('الإشعارات تعمل على هذا الجهاز ✓', 'Notifications work on this device ✓'), icon: '/favicon.svg', tag: 'ibk-test', data: { url: '/#/app/settings' } });
    }
  } catch (x) {
    console.error(x);
    toast(tt('تعذّر إكمال العملية، حاول مرة أخرى', 'Could not finish, please try again'), 1);
  } finally {
    b.disabled = false; b.classList.remove('ld');
    pushPaint();
  }
});
