import { S, rpc, esc, icon, scard, wireCards, reveal, skCards, fail, $ } from '../core.js';
export default async function (ctx) {
  ctx.ptr = true; const root = ctx.el;
  root.innerHTML = `<div class="bar"><div class="wrap"><h1>المفضلة</h1></div></div><div class="wrap" style="padding-top:12px"><div class="grid" id="g">${skCards(3)}</div></div>`; wireCards(root);
  if (!S.user) { $('#g').outerHTML = `<div class="empty"><div class="em">♡</div><b>سجّل الدخول لحفظ متاجرك المفضلة</b><a class="btn" style="margin-top:12px" href="#/welcome">دخول</a></div>`; return; }
  try { const l = await rpc('mta_my_favs'); $('#g').innerHTML = l.length ? l.map((s, i) => scard(s, i)).join('') : `<div class="empty" style="grid-column:1/-1"><div class="em">💚</div><b>لا توجد متاجر مفضلة بعد</b>اضغط على القلب في أي متجر ليظهر هنا.<br><a class="btn" style="margin-top:14px" href="#/">تصفّح المتاجر</a></div>`; reveal(root); } catch (e) { fail(e); }
}
