import { S, $, $$, rpc, getHome, esc, money, safeUrl, icon, scard, wireCards, reveal, skCards, avatar, firstName, fail, haptic, Cart, storeHref, ini } from '../core.js';
export default async function (ctx) {
  ctx.ptr = true; const root = ctx.el; const st = { cat: ctx.r.cat || '', city: '', off: 0, total: 0 };
  root.innerHTML = `<div class="wrap"><div class="hello"><a href="#/me" aria-label="حسابي">${avatar()}</a><div class="grow"><div class="muted sm">أهلًا ${esc(firstName())} 👋</div><h1>شنو تبي اليوم؟</h1></div><a class="ib" id="cartBtn" href="#/" hidden aria-label="السلة">${icon('cart')}<span class="badge" id="cartN">0</span></a></div>
    <a class="pill" href="#/search">${icon('search')}<span>ابحث عن متجر أو منتج…</span></a>
    <div class="cats" id="cats">${Array.from({ length: 6 }, () => '<div class="sk" style="width:62px;height:84px;flex:none;border-radius:22px"></div>').join('')}</div>
    <div id="again"></div><div class="h2"><span id="lt">كل المتاجر</span><small id="cnt"></small></div>
    <div class="hs" id="cities" hidden></div><div class="grid" id="stores">${skCards(4)}</div><div class="c" style="margin-top:18px"><button class="btn line" id="more" hidden>عرض المزيد</button></div><div id="band"></div></div>`;
  wireCards(root);
  const cartPaint = () => { const b = $('#cartBtn'); if (!b) return; const n = Cart.count(); b.hidden = !n; $('#cartN').textContent = n; b.href = n ? storeHref(Cart.d.slug) : '#/'; }; cartPaint(); Cart.listeners.add(cartPaint); ctx.onLeave(() => Cart.listeners.delete(cartPaint));
  const load = async reset => {
    if (reset) { st.off = 0; $('#stores').innerHTML = skCards(4); }
    try {
      const d = await rpc('mt_list_stores', { p_cat: st.cat || null, p_city: st.city || null, p_limit: 12, p_offset: st.off });
      st.total = d.total; st.off += d.stores.length; const g = $('#stores'); if (reset) g.innerHTML = '';
      $('#cnt').textContent = d.total ? d.total + ' متجر' : '';
      if (!d.stores.length && reset) g.innerHTML = `<div class="empty" style="grid-column:1/-1"><div class="em">🏪</div><b>لا توجد متاجر هنا حتى الآن</b>جرّب قسمًا أو مدينة أخرى، أو <a class="b" style="color:var(--ac)" href="#/me">افتح متجرك أنت</a>.</div>`;
      g.insertAdjacentHTML('beforeend', d.stores.map((s, i) => scard(s, i)).join('')); reveal(g); $('#more').hidden = st.off >= st.total;
    } catch (e) { fail(e); }
  };
  try {
    const home = await getHome();
    $('#cats').innerHTML = `<button class="cat ${st.cat ? '' : 'on'}" data-cat=""><i>✨</i>الكل</button>` + home.categories.filter(c => c.count > 0 || c.slug === st.cat).map(c => `<button class="cat ${st.cat === c.slug ? 'on' : ''}" data-cat="${esc(c.slug)}"><i>${esc(c.icon)}</i>${esc(c.name)}</button>`).join('');
    if (home.cities.length > 1) { const cs = $('#cities'); cs.hidden = false; cs.innerHTML = `<button class="chip" data-city="">كل المدن</button>` + home.cities.map(c => `<button class="chip n" data-city="${esc(c)}">${esc(c)}</button>`).join(''); }
    const cfg = home.config;
    if (!S.profile?.owns_store && !S.staff) $('#band').innerHTML = `<div class="band"><div class="grow"><h2>عندك متجر؟ افتح موقعك الخاص</h2><p style="opacity:.92;margin-top:4px">${cfg.free_left > 0 ? `أول ${cfg.free_days} يوم مجانًا (باقي ${cfg.free_left} مكان).` : 'موقع كامل بسلة وطلبات تصلك على واتساب.'} بعدها ${money(cfg.price)} شهريًا.</p></div><a class="btn" href="#/merchant">ابدأ الآن</a></div>`;
  } catch (e) { fail(e); }
  // "ordered before": quick re-entry to the stores this customer already uses
  rpc('mta_my_orders', { p_limit: 20 }).then(os => { const seen = new Map(); os.forEach(o => seen.has(o.store.slug) || seen.set(o.store.slug, o.store)); if (!seen.size || !$('#again')) return;
    $('#again').innerHTML = `<div class="h2"><span>طلبت منها مسبقًا</span></div><div class="hs">${[...seen.values()].slice(0, 8).map(s => `<a class="mini" href="${storeHref(esc(s.slug))}" style="--c:${esc(s.color)}"><div class="lg">${safeUrl(s.logo_url) ? `<img src="${esc(s.logo_url)}" alt="">` : ini(s.name)}</div><span>${esc(s.name)}</span></a>`).join('')}</div>`; }).catch(() => { });
  root.onclick = e => {
    const c = e.target.closest('[data-cat]'); if (c) { haptic(8); st.cat = c.dataset.cat; $$('.cat').forEach(x => x.classList.toggle('on', x === c)); history.replaceState(null, '', st.cat ? '#/c/' + st.cat : '#/'); $('#lt').textContent = st.cat ? c.textContent.trim() : 'كل المتاجر'; load(true); }
    const ct = e.target.closest('[data-city]'); if (ct) { haptic(8); st.city = ct.dataset.city; $$('[data-city]').forEach(x => x.classList.toggle('n', x !== ct)); load(true); }
    if (e.target.id === 'more') load(false);
  };
  load(true);
}
