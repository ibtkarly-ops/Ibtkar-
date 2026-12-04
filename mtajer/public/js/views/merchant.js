import { themeOf, loadFont, THEME_PRE, S, CFG, $, $$, rpc, q, sb, esc, num, money, safeUrl, icon, sheet, confirmBox, toast, fail, ago, fdate, ST, subState, waLink, normPhone, slugify, countUp, confetti, haptic, setBadge, getHome, shareUrl, copy, ini, reveal } from '../core.js';

/* image upload: resize in the browser, store in the public bucket under <store id>/ */
async function toBlob(file, max = 960) {
  const bmp = await createImageBitmap(file); const k = Math.min(1, max / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise(r => c.toBlob(b => b && b.type === 'image/webp' ? r(b) : c.toBlob(r, 'image/jpeg', .85), 'image/webp', .82));
}
async function uploadImage(storeId, file, max) {
  if (!file || !/^image\//.test(file.type)) throw new Error('bad_file'); const blob = await toBlob(file, max);
  const path = `${storeId}/${crypto.randomUUID()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`;
  const { error } = await sb.storage.from('mtajer-media').upload(path, blob, { contentType: blob.type, cacheControl: '31536000' }); if (error) throw error;
  return sb.storage.from('mtajer-media').getPublicUrl(path).data.publicUrl;
}
const picker = (id, url) => `<label class="up" id="${id}" tabindex="0">${safeUrl(url) ? `<img src="${esc(url)}" alt="">` : `<span>${icon('image')} اختر صورة</span>`}<input type="file" accept="image/*" hidden></label>`;
function bindPicker(el, storeId, max, onUrl) { el.querySelector('input').onchange = async e => { const f = e.target.files[0]; if (!f) return; el.style.opacity = .5; try { const u = await uploadImage(storeId, f, max); el.innerHTML = `<img src="${esc(u)}" alt=""><input type="file" accept="image/*" hidden>`; bindPicker(el, storeId, max, onUrl); onUrl(u); } catch (er) { toast(er.message === 'bad_file' ? 'اختر ملف صورة.' : 'تعذّر رفع الصورة.', 'er'); } el.style.opacity = 1; }; }
const COLORS = ['#0B737A', '#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#0f172a'];

export default async function (ctx) {
  const root = ctx.el, tab = ctx.r.tab || 'orders';
  root.innerHTML = `<div class="dash"><div class="sk" style="height:90px;border-radius:22px"></div><div class="sk" style="height:220px;border-radius:22px"></div></div>`;
  let store = null;
  try { const rows = await q(ctx.r.id ? sb.from('mt_stores').select('*').eq('id', ctx.r.id) : sb.from('mt_stores').select('*').eq('owner_id', S.user.id).order('created_at').limit(1)); store = rows[0] || null; } catch (e) { return fail(e); }
  if (!store) return create(root, ctx);
  const sub = subState(store); const base = `#/merchant/${ctx.r.id ? ctx.r.id + '/' : ''}`;
  root.innerHTML = `<div class="dash"><div class="card pad row" style="--c:${esc(store.color)}"><div class="lg" style="width:54px;height:54px;border-radius:18px">${safeUrl(store.logo_url) ? `<img src="${esc(store.logo_url)}" alt="">` : ini(store.name)}</div><div class="grow"><b style="font-size:17px">${esc(store.name)}</b><div class="row" style="margin-top:4px"><span class="chip ${sub.cls}">${esc(sub.label)}</span></div></div><a class="btn sm ghost" href="#/s/${esc(store.slug)}">${icon('store')} متجري</a></div><div id="pane"></div></div>`;
  const pane = $('#pane');
  const views = { orders, products, stats, store: settings, plan };
  (views[tab] || orders)(pane, store, ctx, base);
}

/* ── first-time: create the store ── */
async function create(root, ctx) {
  const home = await getHome().catch(() => ({ categories: [], config: {} })); const cfg = home.config || {};
  root.innerHTML = `<div class="wrap col" style="padding-top:calc(var(--sat) + 22px)"><div class="band" style="margin:0"><div><h2>افتح متجرك في دقيقة</h2><p style="opacity:.92;margin-top:4px">موقع كامل بسلة وطلبات تصلك على واتساب. ${cfg.free_left > 0 ? `أول ${cfg.free_days} يوم مجانًا (باقي ${cfg.free_left} مكان) وتبدأ مع أول منتج.` : `${money(cfg.price)} شهريًا.`}</p></div></div>
    <form class="card pad col" id="cf"><label class="f" style="margin:0"><span>اسم المتجر</span><input class="inp" name="name" required minlength="2" maxlength="60"></label><label class="f" style="margin:0"><span>الرابط</span><input class="inp" name="slug" dir="ltr" required pattern="[a-z0-9][a-z0-9-]{1,38}[a-z0-9]" style="text-align:right"><small class="muted xs" id="sl"></small></label>
    <div class="two"><label class="f" style="margin:0"><span>واتساب المتجر</span><input class="inp" name="phone" type="tel" dir="ltr" required value="${esc(S.profile?.phone || '')}" style="text-align:right"></label><label class="f" style="margin:0"><span>المدينة</span><input class="inp" name="city" maxlength="40" value="${esc(S.profile?.city || '')}"></label></div>
    <div><span class="muted sm">الأقسام (حتى 5)</span><div class="row" style="flex-wrap:wrap;margin-top:8px">${home.categories.map(c => `<label class="chip n" style="cursor:pointer"><input type="checkbox" value="${c.id}" hidden> ${esc(c.icon)} ${esc(c.name)}</label>`).join('')}</div></div><button class="btn">إنشاء المتجر</button></form></div>`;
  const f = $('#cf'); f.name.oninput = () => { if (!f.slug.dataset.m) f.slug.value = slugify(f.name.value); $('#sl').textContent = f.slug.value ? shareUrl(f.slug.value) : ''; }; f.slug.oninput = () => { f.slug.dataset.m = 1; };
  f.onchange = e => { if (e.target.type === 'checkbox') { const n = $$('input:checked', f).length; if (n > 5) e.target.checked = false; $$('.chip', f).forEach(c => { const i = $('input', c); if (i) c.classList.toggle('n', !i.checked); }); } };
  f.onsubmit = async e => { e.preventDefault(); try { const x = await rpc('mt_create_store', { p_name: f.name.value, p_slug: f.slug.value, p_phone: f.phone.value, p_city: f.city.value, p_cats: $$('input:checked', f).map(i => i.value) });
    if (x.ok) { confetti(); toast('تم إنشاء متجرك 🎉 أضف أول منتج لتبدأ', 'ok'); ctx.refresh(); } else toast({ slug_taken: 'هذا الرابط مستخدم.', bad_slug: 'الرابط غير صالح.', bad_phone: 'رقم الواتساب غير صحيح.', bad_name: 'اسم غير صالح.', closed: 'التسجيل مغلق مؤقتًا.', limit: 'وصلت للحد الأقصى من المتاجر.' }[x.error] || 'تعذّر الإنشاء.', 'er'); } catch (er) { fail(er); } };
}

/* ── orders (live) ── */
function orders(el, store, ctx) {
  let rows = [], filter = 'open', seen = null;
  el.innerHTML = `<div class="tbs" id="fl">${[['open', 'مفتوحة'], ['all', 'الكل'], ['delivered', 'مُسلَّمة'], ['cancelled', 'ملغاة']].map(([k, n]) => `<button class="tbb ${k === filter ? 'on' : ''}" data-f="${k}">${n}</button>`).join('')}</div><div class="col" id="ol"><div class="sk" style="height:140px;border-radius:22px"></div></div>`;
  const paint = () => { const l = rows.filter(o => filter === 'all' || (filter === 'open' ? ['new', 'confirmed', 'preparing'].includes(o.status) : o.status === filter));
    $('#ol').innerHTML = l.length ? l.map(o => `<div class="card pad col ord ${o.status === 'new' ? 'new' : ''}" data-id="${o.id}"><div class="row"><b class="grow">#${o.order_no} · ${esc(o.customer_name)}</b><span class="chip ${ST[o.status][1]}">${ST[o.status][0]}</span></div><div class="muted xs">${ago(o.created_at)} · <span dir="ltr">+${esc(o.phone)}</span>${o.address ? ' · ' + esc(o.address) : ''}</div>
      <div class="sm">${o.items.map(i => `${i.q} × ${esc(i.name)}`).join('، ')}</div>${o.note ? `<div class="sm muted">📝 ${esc(o.note)}</div>` : ''}<div class="row"><b class="grow">${money(o.total)}</b>${o.flag ? '<span class="chip y">قيمة عالية</span>' : ''}</div>
      <div class="row" style="flex-wrap:wrap">${o.status === 'new' ? '<button class="btn sm" data-s="confirmed">تأكيد</button>' : ''}${o.status === 'confirmed' ? '<button class="btn sm" data-s="preparing">بدء التجهيز</button>' : ''}${o.status === 'preparing' ? '<button class="btn sm" data-s="delivered">تم التسليم</button>' : ''}${['new', 'confirmed', 'preparing'].includes(o.status) ? '<button class="btn sm line" data-s="cancelled">إلغاء</button>' : ''}<a class="btn sm wa" target="_blank" rel="noopener" href="${esc(waLink(o.phone, `مرحبًا ${o.customer_name}، بخصوص طلبك #${o.order_no} من ${store.name}`))}">واتساب</a></div></div>`).join('')
      : `<div class="empty"><div class="em">📭</div><b>لا توجد طلبات هنا</b>عند وصول طلب جديد يظهر فورًا وتصلك إشارة.</div>`;
    setBadge('orders', rows.filter(o => o.status === 'new').length); };
  const load = async silent => { try { const r = await q(sb.from('mt_orders').select('*').eq('store_id', store.id).order('created_at', { ascending: false }).limit(150)); const n = r.filter(o => o.status === 'new').length; if (seen !== null && n > seen) { toast('🔔 وصل طلب جديد', 'ok'); haptic([40, 60, 40]); } seen = n; rows = r; paint(); } catch (e) { if (!silent) fail(e); } };
  el.onclick = async e => { const f = e.target.closest('[data-f]'); if (f) { filter = f.dataset.f; $$('#fl .tbb').forEach(b => b.classList.toggle('on', b === f)); paint(); return; }
    const s = e.target.closest('[data-s]'); if (!s) return; const o = rows.find(x => x.id === s.closest('[data-id]').dataset.id); if (s.dataset.s === 'cancelled' && !await confirmBox('إلغاء هذا الطلب؟ سيعود المخزون.', 'إلغاء الطلب', true)) return;
    try { await q(sb.from('mt_orders').update({ status: s.dataset.s }).eq('id', o.id)); haptic(15); load(true); } catch (er) { fail(er); } };
  load(false); const t = setInterval(() => load(true), 15000); ctx.onLeave(() => clearInterval(t));
}

/* ── products ── */
async function products(el, store, ctx) {
  let prods = [], secs = [];
  el.innerHTML = `<div class="card pad col"><b>إضافة سريعة</b><form class="row" id="qa"><input class="inp grow" name="n" placeholder="اسم المنتج" required maxlength="80"><input class="inp" name="p" type="number" step="0.01" min="0" placeholder="السعر" required style="width:110px" inputmode="decimal"><button class="btn">${icon('plus')}</button></form></div><div class="row"><b class="grow" id="pc"></b><button class="btn sm ghost" id="sc">الأقسام</button><button class="btn sm" id="np">منتج كامل</button></div><div class="col" id="pl"><div class="sk" style="height:90px;border-radius:20px"></div></div>`;
  const paint = () => { $('#pc').textContent = prods.length + ' منتج'; $('#pl').innerHTML = prods.length ? prods.map(p => `<div class="card pad row" data-id="${p.id}" style="${p.active ? '' : 'opacity:.55'}"><div class="lg" style="width:56px;height:56px;border-radius:16px;font-size:20px">${safeUrl(p.image_url) ? `<img src="${esc(p.image_url)}" alt="">` : ini(p.name)}</div><div class="grow"><b>${esc(p.name)}</b><div class="muted xs">${money(p.price)} · ${p.stock == null ? 'مخزون غير محدود' : p.stock === 0 ? 'نفد' : 'المخزون ' + p.stock}</div></div><button class="ib" data-ed aria-label="تعديل">${icon('edit')}</button></div>`).join('') : `<div class="empty"><div class="em">📦</div><b>لا توجد منتجات</b>أضف أول منتج — وبه يبدأ شهرك المجاني.</div>`; };
  const load = async () => { try { [prods, secs] = await Promise.all([q(sb.from('mt_products').select('*').eq('store_id', store.id).order('sort').order('created_at', { ascending: false })), q(sb.from('mt_sections').select('*').eq('store_id', store.id).order('sort'))]); paint(); } catch (e) { fail(e); } };
  const form = (p = {}) => { const m = sheet(`<h3>${p.id ? 'تعديل المنتج' : 'منتج جديد'}</h3><form class="col" id="pf">${picker('pim', p.image_url)}<label class="f" style="margin:0"><span>الاسم</span><input class="inp" name="n" required maxlength="80" value="${esc(p.name || '')}"></label><label class="f" style="margin:0"><span>الوصف</span><input class="inp" name="d" maxlength="500" value="${esc(p.description || '')}"></label>
    <div class="two"><label class="f" style="margin:0"><span>السعر</span><input class="inp" name="p" type="number" step="0.01" min="0" required value="${p.price ?? ''}" inputmode="decimal"></label><label class="f" style="margin:0"><span>المخزون (فارغ = غير محدود)</span><input class="inp" name="s" type="number" min="0" value="${p.stock ?? ''}" inputmode="numeric"></label></div>
    <label class="f" style="margin:0"><span>القسم</span><select class="inp" name="c"><option value="">بدون</option>${secs.map(s => `<option value="${s.id}" ${p.section_id === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label><label class="row" style="gap:8px"><input type="checkbox" name="a" ${p.active === false ? '' : 'checked'}> ظاهر في المتجر</label><div class="row"><button class="btn grow">حفظ</button>${p.id ? '<button type="button" class="btn er" id="dl">حذف</button>' : ''}</div></form>`);
    let img = p.image_url || null; bindPicker($('#pim', m), store.id, 960, u => img = u);
    $('#pf', m).onsubmit = async e => { e.preventDefault(); const f = e.target; const row = { name: f.n.value.trim(), description: f.d.value.trim() || null, price: num(f.p.value), stock: f.s.value === '' ? null : parseInt(f.s.value, 10), section_id: f.c.value || null, active: f.a.checked, image_url: img };
      try { if (p.id) await q(sb.from('mt_products').update(row).eq('id', p.id)); else await q(sb.from('mt_products').insert({ ...row, store_id: store.id })); toast('تم الحفظ ✓', 'ok'); m.close(); await refreshStore(); load(); } catch (er) { fail(er); } };
    const d = $('#dl', m); if (d) d.onclick = async () => { if (!await confirmBox('حذف المنتج نهائيًا؟', 'حذف', true)) return; try { await q(sb.from('mt_products').delete().eq('id', p.id)); m.close(); load(); } catch (er) { fail(er); } }; };
  const refreshStore = async () => { try { const r = await q(sb.from('mt_stores').select('*').eq('id', store.id)); const was = store.status; Object.assign(store, r[0]); if (was === 'pending' && store.status === 'trial') { confetti(); toast('بدأ شهرك المجاني 🎉', 'ok'); } } catch { } };
  $('#qa').onsubmit = async e => { e.preventDefault(); const f = e.target; try { await q(sb.from('mt_products').insert({ store_id: store.id, name: f.n.value.trim(), price: num(f.p.value) })); f.reset(); f.n.focus(); haptic(12); await refreshStore(); load(); } catch (er) { fail(er); } };
  $('#np').onclick = () => form(); $('#sc').onclick = () => secForm();
  const secForm = () => { const m = sheet(`<h3>الأقسام</h3><div id="sl" class="col"></div><form class="row" id="sf" style="margin-top:12px"><input class="inp grow" name="n" placeholder="اسم قسم جديد" required maxlength="40"><button class="btn">إضافة</button></form>`); const draw = () => { $('#sl', m).innerHTML = secs.length ? secs.map(s => `<div class="row" data-id="${s.id}"><span class="grow">${esc(s.name)}</span><button class="ib" data-del aria-label="حذف">${icon('trash')}</button></div>`).join('') : '<p class="muted">لا توجد أقسام بعد.</p>'; }; draw();
    $('#sf', m).onsubmit = async e => { e.preventDefault(); try { await q(sb.from('mt_sections').insert({ store_id: store.id, name: e.target.n.value.trim(), sort: secs.length * 10 + 10 })); e.target.reset(); await load(); draw(); } catch (er) { fail(er); } };
    $('#sl', m).onclick = async e => { const b = e.target.closest('[data-del]'); if (!b) return; try { await q(sb.from('mt_sections').delete().eq('id', b.closest('[data-id]').dataset.id)); await load(); draw(); } catch (er) { fail(er); } }; };
  el.onclick = e => { const b = e.target.closest('[data-ed]'); if (b) form(prods.find(x => x.id === b.closest('[data-id]').dataset.id)); };
  load();
}

/* ── stats ── */
async function stats(el, store) {
  let days = 30;
  const draw = async () => { el.innerHTML = `<div class="tbs">${[7, 30, 90].map(d => `<button class="tbb ${d === days ? 'on' : ''}" data-d="${d}">${d} يوم</button>`).join('')}</div><div class="kpi"><div class="sk" style="height:76px;border-radius:20px"></div><div class="sk" style="height:76px;border-radius:20px"></div></div>`;
    try { const s = await rpc('mta_store_stats', { p_store: store.id, p_days: days }); const mx = Math.max(1, ...s.by_day.map(d => num(d.orders)));
      el.innerHTML = `<div class="tbs">${[7, 30, 90].map(d => `<button class="tbb ${d === days ? 'on' : ''}" data-d="${d}">${d} يوم</button>`).join('')}</div>
      <div class="kpi"><div class="card"><b data-n="${s.orders}">0</b><span>الطلبات</span></div><div class="card"><b data-n="${s.revenue}" data-m>0</b><span>الإيراد</span></div><div class="card"><b data-n="${s.customers}">0</b><span>عملاء</span></div><div class="card"><b data-n="${s.repeat_customers}">0</b><span>عملاء متكرّرون</span></div><div class="card"><b data-n="${s.favorites}">0</b><span>أضافوك للمفضلة</span></div><div class="card"><b data-n="${s.cancelled}">0</b><span>ملغاة</span></div></div>
      <div class="card pad"><b>الطلبات يوميًا</b><div class="bars" style="margin-top:12px">${s.by_day.map((d, i) => `<i style="height:${Math.max(3, num(d.orders) / mx * 100)}%;--i:${i}" title="${d.d}: ${d.orders}"></i>`).join('')}</div><div class="lbl"><span>${s.by_day[0]?.d || ''}</span><span>${s.by_day.at(-1)?.d || ''}</span></div></div>
      <div class="card pad"><b>الأكثر مبيعًا</b>${s.top.length ? s.top.map((t, i) => `<div class="li"><b style="width:24px">${i + 1}</b><div class="t"><b>${esc(t.name)}</b></div><span class="muted">${t.qty} قطعة · ${money(t.revenue)}</span></div>`).join('') : '<p class="muted" style="margin-top:8px">ستظهر هنا بعد أول الطلبات.</p>'}</div>`;
      $$('[data-n]', el).forEach(n => countUp(n, num(n.dataset.n), n.hasAttribute('data-m') ? { fmt: v => money(v) } : {})); } catch (e) { fail(e); } };
  el.onclick = e => { const b = e.target.closest('[data-d]'); if (b) { days = +b.dataset.d; draw(); } }; draw();
}

/* ── store settings ── */
async function settings(el, store, ctx) {
  const home = await getHome().catch(() => ({ categories: [] })); let cats = []; try { cats = (await q(sb.from('mt_store_categories').select('category_id').eq('store_id', store.id))).map(x => x.category_id); } catch { }
  let logo = store.logo_url, cover = store.cover_url, color = store.color; let thm = { ...(store.theme || {}) };
  el.innerHTML = `<form class="card pad col" id="sf"><h3>هوية المتجر</h3><div><span class="muted sm">الغلاف</span>${picker('pc', cover)}</div><div class="row"><div style="width:96px">${picker('pl', logo)}</div><div class="grow"><span class="muted sm">الشعار</span></div></div>
    <div class="row" style="flex-wrap:wrap" id="cl">${COLORS.map(c => `<button type="button" class="swatch ${c.toLowerCase() === color.toLowerCase() ? 'on' : ''}" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>
    <label class="f" style="margin:0"><span>الاسم</span><input class="inp" name="name" required maxlength="60" value="${esc(store.name)}"></label><label class="f" style="margin:0"><span>الوصف</span><textarea class="inp" name="d" rows="3" maxlength="400">${esc(store.description || '')}</textarea></label>
    <div class="two"><label class="f" style="margin:0"><span>واتساب</span><input class="inp" name="p" type="tel" dir="ltr" required value="${esc(store.phone)}" style="text-align:right"></label><label class="f" style="margin:0"><span>المدينة</span><input class="inp" name="c" maxlength="40" value="${esc(store.city || '')}"></label></div>
    <h3>تصميم المتجر</h3><div class="col" id="thm">
    ${[['preset', 'القالب', [['classic', 'كلاسيكي'], ['soft', 'ناعم'], ['sharp', 'حاد'], ['bold', 'داكن جريء']]], ['btn', 'شكل الأزرار', [['round', 'مستدير'], ['pill', 'كبسولة'], ['square', 'حاد']]], ['card', 'البطاقات', [['shadow', 'ظل'], ['outline', 'إطار'], ['flat', 'مسطّح']]], ['layout', 'عرض المنتجات', [['grid', 'شبكة'], ['list', 'قائمة']]], ['hero', 'رأس المتجر', [['cover', 'غلاف'], ['banner', 'بانر كبير']]], ['font', 'الخط', [['readex', 'Readex'], ['tajawal', 'تجوال'], ['amiri', 'أميري']]]].map(([k, n, o]) => `<div><span class="muted sm">${n}</span><div class="tp" data-k="${k}" style="margin-top:6px">${o.map(([v, t]) => `<button type="button" data-v="${v}"><i></i>${t}</button>`).join('')}</div></div>`).join('')}
    <label class="f" style="margin:0"><span>شعار قصير يظهر في الرأس (اختياري)</span><input class="inp" name="tag" maxlength="90" value="${esc(store.theme?.tagline || '')}"></label>
    <div><span class="muted sm">معاينة حيّة</span><div class="livep" style="margin-top:6px"><div class="site" id="lv"><div class="pg"><div class="pc"><div class="im">${ini(store.name)}</div><div class="bd"><h4>منتج تجريبي</h4><div class="ft"><span class="price">45 د.ل</span><span class="add">${icon('plus')}</span></div></div></div><div class="pc"><div class="im">${ini(store.name)}</div><div class="bd"><h4>منتج آخر</h4><div class="ft"><span class="price">60 د.ل</span><span class="add">${icon('plus')}</span></div></div></div></div></div></div></div></div>
    <h3>الطلبات والتوصيل</h3><div class="two"><label class="f" style="margin:0"><span>رسوم التوصيل</span><input class="inp" name="fee" type="number" min="0" step="0.5" value="${num(store.delivery_fee)}"></label><label class="f" style="margin:0"><span>توصيل مجاني فوق (اختياري)</span><input class="inp" name="free" type="number" min="0" step="1" value="${store.free_delivery_min ?? ''}"></label></div>
    <label class="f" style="margin:0"><span>الحد الأدنى للطلب</span><input class="inp" name="min" type="number" min="0" step="1" value="${num(store.min_order)}"></label><label class="row" style="gap:8px"><input type="checkbox" name="open" ${store.accepts_orders ? 'checked' : ''}> أستقبل الطلبات الآن</label>
    <div><span class="muted sm">الأقسام</span><div class="row" style="flex-wrap:wrap;margin-top:8px">${home.categories.map(c => `<label class="chip ${cats.includes(c.id) ? '' : 'n'}" style="cursor:pointer"><input type="checkbox" value="${c.id}" ${cats.includes(c.id) ? 'checked' : ''} hidden> ${esc(c.icon)} ${esc(c.name)}</label>`).join('')}</div></div>
    <button class="btn">حفظ التغييرات</button><div class="row"><span class="muted sm grow" dir="ltr" style="text-align:right">${esc(shareUrl(store.slug))}</span><button type="button" class="btn sm ghost" id="cp">نسخ</button></div></form>`;
  const lv = $('#lv', el); const paintTheme = () => { const t = themeOf(thm); Object.entries({ preset: t.preset, btn: t.btn, card: t.card, font: t.font, layout: t.layout, hero: t.hero }).forEach(([k, v]) => { lv.dataset[k] = v; $$(`.tp[data-k="${k}"] button`, el).forEach(b => b.classList.toggle('on', b.dataset.v === v)); }); loadFont(t.font); };
  $('#thm').onclick = e => { const b = e.target.closest('.tp button'); if (!b) return; const k = b.parentElement.dataset.k; if (k === 'preset') thm = { preset: b.dataset.v }; else thm = { ...thm, [k]: b.dataset.v }; haptic(8); paintTheme(); };
  paintTheme();
  const f = $('#sf'); bindPicker($('#pc', el), store.id, 1400, u => cover = u); bindPicker($('#pl', el), store.id, 400, u => logo = u);
  $('#cp').onclick = () => copy(shareUrl(store.slug));
  $('#cl').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; color = b.dataset.c; $$('.swatch').forEach(x => x.classList.toggle('on', x === b)); document.documentElement.style.setProperty('--ac', color); };
  f.onchange = e => { if (e.target.type === 'checkbox' && e.target.hidden) { const n = $$('input[type=checkbox][hidden]:checked', f).length; if (n > 5) e.target.checked = false; $$('label.chip', f).forEach(c => c.classList.toggle('n', !$('input', c).checked)); } };
  f.onsubmit = async e => { e.preventDefault(); if (!normPhone(f.p.value)) return toast('رقم الواتساب غير صحيح.', 'er');
    try { await q(sb.from('mt_stores').update({ name: f.name.value.trim(), description: f.d.value.trim() || null, phone: normPhone(f.p.value), city: f.c.value.trim() || null, logo_url: logo, cover_url: cover, color, delivery_fee: num(f.fee.value), free_delivery_min: f.free.value === '' ? null : num(f.free.value), min_order: num(f.min.value), accepts_orders: f.open.checked, theme: { ...thm, ...(f.tag.value.trim() ? { tagline: f.tag.value.trim() } : {}) } }).eq('id', store.id));
      const want = $$('input[type=checkbox][hidden]:checked', f).map(i => i.value); const del = cats.filter(c => !want.includes(c)), add = want.filter(c => !cats.includes(c));
      if (del.length) await q(sb.from('mt_store_categories').delete().eq('store_id', store.id).in('category_id', del)); if (add.length) await q(sb.from('mt_store_categories').insert(add.map(c => ({ store_id: store.id, category_id: c }))));
      toast('تم الحفظ ✓', 'ok'); haptic(15); } catch (er) { fail(er); } };
}

/* ── plan ── */
async function plan(el, store) {
  const home = await getHome().catch(() => ({ config: {} })); const cfg = home.config || {}; const sub = subState(store); let pays = []; try { pays = await q(sb.from('mt_payments').select('*').eq('store_id', store.id).order('created_at', { ascending: false }).limit(12)); } catch { }
  const msg = `مرحبًا، أرغب بتجديد اشتراك متجر «${store.name}» (${store.slug}).`;
  el.innerHTML = `<div class="card pad col"><div class="row"><b class="grow" style="font-size:18px">اشتراكك</b><span class="chip ${sub.cls}">${esc(sub.label)}</span></div><div class="kv"><span>السعر</span><span>${money(cfg.price)} / شهر</span></div>${store.trial_ends_at ? `<div class="kv"><span>انتهاء التجربة</span><span>${fdate(store.trial_ends_at)}</span></div>` : ''}${store.paid_until ? `<div class="kv"><span>مدفوع حتى</span><span>${fdate(store.paid_until)}</span></div>` : ''}
    <p class="muted sm">الدفع يتم مع فريق المنصة، وبعد تسجيله يمتد اشتراكك فورًا. إن انتهى الاشتراك يختفي متجرك للزبائن دون حذف أي شيء.</p>${CFG.support_phone ? `<a class="btn wa" target="_blank" rel="noopener" href="${esc(waLink(CFG.support_phone, msg))}">تجديد عبر واتساب</a>` : ''}</div>
    <div class="card pad"><b>سجل الدفعات</b>${pays.length ? pays.map(p => `<div class="li"><div class="t"><b>${money(p.amount)} · ${p.months} شهر</b><span class="muted xs">${fdate(p.created_at)}</span></div><span class="chip n">${esc(p.method)}</span></div>`).join('') : '<p class="muted" style="margin-top:8px">لا توجد دفعات بعد.</p>'}</div>`;
}
