import { $, rpc, esc, money, safeUrl, icon, scard, wireCards, reveal, debounce, storeHref, ini, jsNorm } from '../core.js';
const RK = 'mt_recent';
const recent = () => { try { return JSON.parse(localStorage.getItem(RK) || '[]'); } catch { return []; } };
const remember = v => { const l = [v, ...recent().filter(x => x !== v)].slice(0, 8); localStorage.setItem(RK, JSON.stringify(l)); };
export default async function (ctx) {
  const q0 = ctx.r.q || '';
  ctx.el.innerHTML = `<div class="bar"><div class="wrap"><div class="pill" style="box-shadow:none">${icon('search')}<input id="qi" type="search" enterkeyhint="search" placeholder="ابحث عن متجر أو منتج…" autocomplete="off" style="border:0;background:none;outline:0;flex:1;min-width:0" value="${esc(q0)}"></div></div></div>
    <div class="wrap" id="res" style="padding-top:8px"></div>`;
  const i = $('#qi'), res = $('#res'); wireCards(ctx.el); if (!q0) i.focus();
  const home = async () => {
    const r = recent(); let pop = []; try { pop = (await rpc('mt_search', { p_q: '' })).stores; } catch { }
    res.innerHTML = `${r.length ? `<div class="h2"><span>عمليات بحث سابقة</span><small><button id="clr">مسح</button></small></div><div class="row">${r.map(x => `<button class="chip n" data-q="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
      <div class="h2"><span>الأكثر نشاطًا</span></div><div class="grid">${pop.map((s, k) => scard(s, k)).join('')}</div>`; reveal(res);
  };
  const run = async v => {
    v = v.trim(); if (v.length < 2) return home();
    res.innerHTML = `<div class="grid">${Array.from({ length: 3 }, () => '<div class="sk" style="height:120px"></div>').join('')}</div>`;
    try {
      const d = await rpc('mt_search', { p_q: v }); if (i.value.trim() !== v) return; const near = d.mode === 'popular'; remember(v); history.replaceState(null, '', '#/search/' + encodeURIComponent(v));
      res.innerHTML = `<div class="stagger">${near ? `<div class="empty" style="padding:22px 10px"><div class="em">🔎</div><b>ما لقينا «${esc(v)}» بالضبط</b>بس هذي متاجر نشطة ممكن تعجبك — أو جرّب كلمة ثانية.</div>` : ''}
        ${d.stores.length ? `<div class="h2"><span>${near ? 'متاجر مقترحة' : 'المتاجر'}</span></div><div class="grid">${d.stores.map((s, k) => scard(s, k)).join('')}</div>` : ''}
        ${d.products.length ? `<div class="h2"><span>المنتجات</span></div><div class="pg">${d.products.map(p => `<a class="pc rv" href="${storeHref(esc(p.store_slug))}" style="--ac:${esc(p.store_color)}"><div class="im">${safeUrl(p.image_url) ? `<img loading="lazy" src="${esc(p.image_url)}" alt="">` : ini(p.name)}</div><div class="bd"><h4>${esc(p.name)}</h4><p>${esc(p.store_name)}</p><div class="ft"><span class="price">${money(p.price)}</span></div></div></a>`).join('')}</div>` : ''}</div>`; reveal(res);
    } catch { res.innerHTML = '<div class="empty"><b>تعذّر البحث الآن</b>تحقق من الاتصال وحاول ثانية.</div>'; }
  };
  const d = debounce(() => run(i.value), 260); i.addEventListener('input', d); i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); run(i.value); i.blur(); } });
  res.onclick = e => { const c = e.target.closest('[data-q]'); if (c) { i.value = c.dataset.q; run(c.dataset.q); } if (e.target.id === 'clr') { localStorage.removeItem(RK); home(); } };
  q0 ? run(q0) : home();
}
