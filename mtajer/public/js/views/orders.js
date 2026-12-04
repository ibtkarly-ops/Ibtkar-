import { S, $, $$, rpc, esc, money, ago, icon, ST, Cart, waLink, storeHref, fail, toast, skCards, haptic } from '../core.js';
const FLOW = [['new', 'استُلم'], ['confirmed', 'مؤكَّد'], ['preparing', 'يُجهَّز'], ['delivered', 'سُلِّم']];
export default async function (ctx) {
  ctx.ptr = true; const root = ctx.el;
  root.innerHTML = `<div class="bar"><div class="wrap"><h1>طلباتي</h1></div></div><div class="wrap col" style="padding-top:12px" id="l">${skCards(2, 170)}</div>`;
  if (!S.user) { $('#l').innerHTML = `<div class="empty"><div class="em">🧾</div><b>سجّل الدخول لمتابعة طلباتك</b><a class="btn" style="margin-top:12px" href="#/welcome">دخول</a></div>`; return; }
  let rows = [];
  const paint = () => {
    $('#l').innerHTML = rows.length ? rows.map((o, k) => { const i = FLOW.findIndex(f => f[0] === o.status);
      return `<div class="card ord" style="animation-delay:${k * 50}ms" data-id="${o.id}"><div class="row"><div class="lg" style="width:46px;height:46px;border-radius:15px;font-size:18px;--c:${esc(o.store.color)}">${esc([...o.store.name][0])}</div><div class="grow"><b>${esc(o.store.name)}</b><div class="muted xs">طلب #${o.order_no} · ${ago(o.created_at)}</div></div><span class="chip ${ST[o.status][1]}">${ST[o.status][0]}</span></div>
      ${o.status === 'cancelled' ? '' : `<div class="tl">${FLOW.map((f, n) => `<div class="s ${n <= i ? 'on' : ''} ${n === i && o.status !== 'delivered' ? 'now' : ''}"><i>${n <= i ? '✓' : n + 1}</i>${f[1]}</div>`).join('')}</div>`}
      <div class="sm muted">${o.items.map(x => `${x.q} × ${esc(x.name)}`).join('، ')}</div>
      <div class="row"><b class="grow">${money(o.total)}</b><button class="btn sm ghost" data-again>أعد الطلب</button><a class="btn sm wa" target="_blank" rel="noopener" href="${esc(waLink(o.store.phone, `مرحبًا، بخصوص طلبي رقم #${o.order_no}`))}">واتساب المتجر</a></div></div>`; }).join('')
      : `<div class="empty"><div class="em">🛍️</div><b>لا توجد طلبات بعد</b>أول طلب لك سيظهر هنا مع حالته لحظة بلحظة.<br><a class="btn" style="margin-top:14px" href="#/">ابدأ التسوّق</a></div>`;
  };
  const load = async silent => { try { rows = await rpc('mta_my_orders', { p_limit: 50 }); paint(); } catch (e) { if (!silent) fail(e); } };
  root.onclick = async e => { const b = e.target.closest('[data-again]'); if (!b) return; const o = rows.find(x => x.id === b.closest('[data-id]').dataset.id); haptic(14);
    try { const pg = await rpc('mt_store_page', { p_slug: o.store.slug }); if (!pg.store) return toast('المتجر غير متاح الآن', 'er'); const byId = Object.fromEntries(pg.products.map(p => [p.id, p])); Cart.clear(); let n = 0;
      o.items.forEach(it => { const p = byId[it.id]; if (p && p.available) { Cart.set(o.store.slug, pg.store, p, it.q); n++; } }); toast(n ? `أضفنا ${n} منتج للسلة` : 'هذه المنتجات لم تعد متاحة', n ? 'ok' : 'er'); if (n) location.hash = storeHref(o.store.slug); } catch (er) { fail(er); } };
  await load(false); const t = setInterval(() => load(true), 20000); ctx.onLeave(() => clearInterval(t));
}
