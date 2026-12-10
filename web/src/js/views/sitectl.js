/* ==========================================================================================================
   views/sitectl.js (dash chunk) — the control center of ONE site (#/app/site/:id/*):
     1. publishing in two steps. Edits (AI edits, a design refresh, a restored version, the details form) are saved as the DRAFT. The owner
        TESTS the draft (phone / desktop, draft or what is live today) and only then publishes it to everyone. Whether the draft differs from
        what is live is a fingerprint comparison: config.live_h (set whenever a publish succeeds, see ctlHash/ctlBase/ctlMarkLive in core.js).
     2. a search box for the site: sections, actions, items, orders, customers, bookings
     3. a start page (hub) with the few things people really do, a publishing card, shorter tab names
     4. "add anything": tiles that write the request for the AI chat (the chat, its price and its payment are unchanged)
     5. a filter box over long tables
   Own data-ctl* attributes: the big legacy handlers in core.js never see them.
   ========================================================================================================== */
Object.assign(ICP, { qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z' });
Object.assign(T.ar, {
  ctl_draft_saved: 'تم الحفظ كمسودة: اختبرها ثم انشرها للجميع',
  ctl_applied_draft: 'تم تطبيق التعديل كمسودة: اختبره ثم انشره للجميع'
});
Object.assign(T.en, {
  ctl_draft_saved: 'Saved as a draft: test it, then publish it to everyone',
  ctl_applied_draft: 'Edit applied as a draft: test it, then publish it to everyone'
});

const CTL = { id: '', tabs: [], items: [], data: null, dataAt: 0, sel: 0, rows: [], pf: null, t: null, openAdd: 0 };

/* ---------- tab names + order ----------------------------------------------------------------------------------------- */
const CTL_TAB = {
  overview: ['الرئيسية', 'Home', 'globe'],
  requests: ['عدّل موقعك', 'Edit', 'bolt'],
  items: ['الأصناف', 'Items', 'shop'],
  orders: ['الطلبات', 'Orders', 'card'],
  bookings: ['الحجوزات', 'Bookings', 'card'],
  biz: ['العملاء والعروض', 'Customers & offers', 'users'],
  qr: ['الباركود', 'QR code', 'qr'],
  analytics: ['الزيارات', 'Visits', 'chart'],
  details: ['بيانات الموقع', 'Site details', 'list'],
  versions: ['النسخ', 'Versions', 'pulse'],
  domains: ['النطاقات', 'Domains', 'server']
};
const ctlLabel = (k) => (CTL_TAB[k] ? tt(CTL_TAB[k][0], CTL_TAB[k][1]) : t('tab_' + k));
const ctlTabs = (id, tabs, cur) => {
  if (CTL.id !== id) { CTL.data = null; CTL.items = []; CTL.dataAt = 0; }
  CTL.id = id; CTL.tabs = tabs;
  return `<div class="tabs">${tabs.map((a) => `<a href="#/app/site/${id}/${a}" class="${a === cur ? 'on' : ''}">${esc(ctlLabel(a))}</a>`).join('')}</div>`;
};

/* ---------- text matching (Arabic-aware) ------------------------------------------------------------------------------ */
const ctlNorm = (s) => String(s == null ? '' : s).toLowerCase()
  .replace(/[ً-ٰٟـ]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6F0))
  .replace(/\s+/g, ' ').trim();
const ctlHit = (hay, q) => { const h = ctlNorm(hay); return q.split(' ').every((w) => h.includes(w)); };

/* ---------- header, banner ---------------------------------------------------------------------------------------------- */
const ctlTypeName = (ty) => (T[L] && T[L]['ty_' + ty]) || ty || '';
function ctlBannerHtml(id, hide) {
  return `<div class="ctl-b" id="ctlb" role="status"${hide ? ' hidden' : ''}><span class="ctl-bi">${ic('bolt')}</span><div class="ctl-bt"><b><span class="ctl-lg">${tt('عندك تعديلات لم تُنشر بعد', 'You have changes that are not published yet')}</span><span class="ctl-sh">${tt('تعديلات لم تُنشر', 'Unpublished changes')}</span></b><span>${tt('الزوار يرون النسخة المنشورة السابقة. اختبر التعديلات أولاً ثم انشرها للجميع.', 'Visitors still see the previously published version. Test the changes first, then publish them to everyone.')}</span></div><div class="ctl-ba"><button type="button" class="btn s sm" data-ctl="test" data-id="${id}">${tt('اختبرها', 'Test')}</button><button type="button" class="btn p sm" data-act="publish" data-id="${id}"><span class="ctl-lg">${tt('انشرها للجميع', 'Publish to everyone')}</span><span class="ctl-sh">${tt('انشرها', 'Publish')}</span></button></div></div>`;
}
/** after an edit that did not re-render the page: show or drop the banner in place */
async function ctlBanner(id) {
  try {
    const { data: s } = await sb.from('websites').select('id,status,config').eq('id', id).maybeSingle();
    const V = document.getElementById('v'); if (!V || !s || !V.querySelector('.tabs')) return;
    const cur = V.querySelector('#ctlb');
    if (!ctlDirty(s)) { if (cur) { cur.remove(); ctlFitSoon(); } return; }
    if (!cur) { V.insertAdjacentHTML('afterbegin', ctlBannerHtml(id)); ctlFitSoon(); }
  } catch (e) {}
}
/** banner + header + search + tab bar of a site page. Identical across the tabs of one site (the engine keeps those elements). */
function ctlTop(id, s, tabs, cur, o) {
  const pubd = s.status === 'published', live = pubd && s.url;
  const open = live ? `<a class="btn s" href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">${t('openlive')}</a>` : '';
  const test = `<button type="button" class="btn s" data-ctl="test" data-id="${id}">${ic('eye')}<span>${tt('اختبر', 'Test')}</span></button>`;
  const pub = !pubd || o.dirty
    ? `<button type="button" class="btn p" data-act="publish" data-id="${id}" ${o.canPub ? '' : 'disabled'} title="${esc(o.why || '')}">${pubd ? tt('انشر التعديلات', 'Publish changes') : t('publish')}</button>` : '';
  const bar = ctlTabs(id, tabs, cur); // first: it forgets what was kept for the previous site
  CTL.items = Array.isArray(o.items) ? o.items : [];
  return (o.dirty ? ctlBannerHtml(id, cur === 'overview') : '')
    + `<div class="ph"><div><h1>${esc(s.name)}</h1><p>${esc(ctlTypeName(s.site_type))}</p></div>${stChip(s.status)}<span class="sp"></span><div class="ctl-ha">${open}${test}${pub}</div></div>`
    + ctlSearchHtml(id)
    + bar;
}

/* ---------- start page: publishing card + the few things people do -------------------------------------------------------- */
function ctlHub(id, s, tabs, o) {
  const pubd = s.status === 'published', has = (k) => tabs.includes(k), go = (k) => `#/app/site/${id}/${k}`;
  const step = (n, label, st) => `<li class="${st}"><i>${st === 'done' ? ic('check') : n}</i><span>${label}</span></li>`;
  const st = !pubd ? ['done', 'on', ''] : o.dirty ? ['done', 'on', 'wait'] : ['done', 'done', 'done'];
  const msg = !pubd && o.fail ? tt('آخر محاولة نشر لم تكتمل. قد يكون موقعك ظاهراً للزوار مع ذلك؛ اضغط «انشر للجميع» لإعادة التحقق.', 'The last publish attempt did not finish. Your site may still be visible to visitors; press "Publish to everyone" to check again.')
    : !pubd ? tt('موقعك الآن مسودة لا يراها أحد. اختبره، وعندما يعجبك انشره ليراه الجميع.', 'Your site is a draft nobody can see yet. Test it, and when you like it publish it for everyone.')
    : o.dirty ? tt('عندك تعديلات لم تُنشر بعد. الزوار يرون النسخة المنشورة السابقة إلى أن تنشرها.', 'You have changes that are not published yet. Visitors see the previously published version until you publish them.')
    : tt('موقعك منشور ويطابق آخر نسخة عندك.', 'Your site is published and matches your latest version.');
  const btns = (pubd && s.url ? `<a class="btn s" href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">${t('openlive')}</a>` : '')
    + `<button type="button" class="btn ${pubd && !o.dirty ? 's' : 'p'}" data-ctl="test" data-id="${id}">${ic('eye')}<span>${o.dirty ? tt('اختبر التعديلات', 'Test the changes') : tt('اختبر الموقع', 'Test the site')}</span></button>`
    + (!pubd || o.dirty ? `<button type="button" class="btn p" data-act="publish" data-id="${id}" ${o.canPub ? '' : 'disabled'}>${tt('انشر للجميع', 'Publish to everyone')}</button>` : '')
    + (pubd ? `<button type="button" class="btn d sm ctl-un" data-act="unpublish" data-id="${id}">${t('unpublish')}</button>` : '');
  const why = !pubd || o.dirty ? (!o.canPub && o.why ? `<p class="ctl-pw">${esc(o.why)}</p>` : '') : '';
  const fail = o.fail ? `<div class="card ctl-fail" role="status" style="--i:0"><b>${tt('آخر محاولة نشر لم تكتمل', 'The last publish attempt did not finish')}</b><p>${pubd ? tt('موقعك المنشور لم يتغيّر. اضغط «انشر التعديلات» لإعادة المحاولة.', 'Your published site did not change. Press "Publish changes" to try again.') : tt('اضغط «انشر للجميع» لإعادة المحاولة.', 'Press "Publish to everyone" to try again.')}</p>${o.fail.log ? `<small dir="ltr">${esc(o.fail.log)}</small>` : ''}</div>` : '';
  const tile = (href, icon, title, sub, cls, n) => `<a class="ctl-tile ${cls || ''}" href="${href}" style="--i:${n}"><span class="ctl-ti">${ic(icon)}</span><b>${title}</b><small>${sub}</small></a>`;
  const act = (data, icon, title, sub, n) => `<button type="button" class="ctl-tile" ${data} style="--i:${n}"><span class="ctl-ti">${ic(icon)}</span><b>${title}</b><small>${sub}</small></button>`;
  const tiles = [
    tile(go('requests'), 'bolt', tt('عدّل موقعك', 'Edit your site'), tt('اكتب أو انطق أو أرفق صورة', 'Type, speak or attach a picture'), 'main', 2),
    act(`data-ctl="test" data-id="${id}"`, 'eye', tt('اختبر قبل النشر', 'Test before publishing'), tt('كجوال أو كمبيوتر', 'As phone or desktop'), 3),
    act(`data-ctl="addgo" data-id="${id}"`, 'plus', tt('أضف أي شيء', 'Add anything'), tt('صور، قسم، واتساب، خريطة…', 'Pictures, section, WhatsApp, map…'), 4),
    tile(go('items'), 'shop', tt('الأصناف والأسعار', 'Items & prices'), tt('أضف وعدّل بنفسك', 'Add and change them yourself'), '', 5),
    has('orders') ? tile(go('orders'), 'card', tt('الطلبات', 'Orders'), tt('تابع الطلبات والمخزون', 'Follow orders and stock'), '', 6) : '',
    has('bookings') ? tile(go('bookings'), 'card', tt('الحجوزات', 'Bookings'), tt('المواعيد والطلبات', 'Appointments and quotes'), '', 6) : '',
    tile(go('biz'), 'users', tt('العملاء والعروض', 'Customers & offers'), tt('أكواد خصم، فواتير، عملاء', 'Discount codes, invoices, customers'), '', 7),
    tile(go('qr'), 'qr', tt('الباركود', 'QR code'), tt('اطبعه وضعه في محلك', 'Print it for your shop'), '', 8),
    tile(go('analytics'), 'chart', tt('الزيارات', 'Visits'), tt('من يزور موقعك', 'Who visits your site'), '', 9),
    tile(go('details'), 'list', tt('بيانات الموقع', 'Site details'), tt('الاسم، الهاتف، الألوان', 'Name, phone, colours'), '', 10),
    tile(go('domains'), 'server', tt('نطاقك الخاص', 'Your own domain'), tt('اربط اسمك بموقعك', 'Use your own name'), '', 11)
  ].filter(Boolean).join('');
  return fail + `<div class="card ctl-pipe" style="--i:0"><ol class="ctl-steps" aria-label="${esc(tt('مراحل النشر', 'Publishing steps'))}">${step(1, tt('تعديل', 'Edit'), st[0])}${step(2, tt('اختبار', 'Test'), st[1])}${step(3, tt('نشر', 'Publish'), st[2])}</ol><p class="ctl-pt">${msg}</p>${why}<div class="row2 ctl-pa">${btns}</div></div>`
    + `<h3 class="ctl-h" style="--i:1">${tt('ماذا تريد أن تفعل؟', 'What do you want to do?')}</h3><div class="ctl-grid">${tiles}</div>`;
}

/* ---------- search ------------------------------------------------------------------------------------------------------ */
function ctlSearchHtml(id) {
  const ph = tt('ابحث: أقسام، أصناف، طلبات، عملاء…', 'Search: sections, items, orders…');
  return `<div class="ctl-s" role="search"><span class="ctl-si">${ic('search')}</span><input id="ctlq" type="search" enterkeyhint="search" autocomplete="off" spellcheck="false" placeholder="${esc(ph)}" aria-label="${esc(tt('بحث في الموقع', 'Search this site'))}" role="combobox" aria-expanded="false" aria-controls="ctlr" data-site="${id}"><button type="button" class="ctl-sx" data-ctl="sclear" aria-label="${esc(tt('مسح', 'Clear'))}" hidden>${ic('x')}</button><div class="ctl-sr" id="ctlr" role="listbox" hidden></div></div>`;
}
/** what can be found without any request: the sections and the things you can do, with the words people use for them */
function ctlStatic(id) {
  const has = (k) => CTL.tabs.includes(k), go = (k) => '#/app/site/' + id + '/' + k, G = tt('الأقسام والإعدادات', 'Sections & settings'), A = tt('إجراءات', 'Actions');
  const E = [
    [A, tt('عدّل موقعك بالذكاء الاصطناعي', 'Edit your site with AI'), 'bolt', go('requests'), 'تعديل غير بدل اضف الوان لون نص صورة شات ذكاء تصميم خط عنوان edit change chat ai color text'],
    [A, tt('اختبر الموقع قبل النشر', 'Test the site before publishing'), 'eye', 'do:test', 'اختبار معاينه تجربه جوال كمبيوتر مسوده test preview draft'],
    [A, tt('انشر الموقع للجميع', 'Publish to everyone'), 'globe', 'do:publish', 'نشر انشر publish live'],
    [A, tt('أضف أي شيء لموقعك', 'Add anything to your site'), 'plus', 'do:add', 'اضافه اضف قسم بانر صور معرض واتساب خريطه فيديو ساعات add section banner gallery map video whatsapp'],
    [G, ctlLabel('overview'), 'globe', go('overview'), 'الرئيسيه نظره عامه حاله رابط home overview status'],
    [G, ctlLabel('items'), 'shop', go('items'), 'اصناف منتجات اسعار قائمه منيو خدمات صنف سعر items products menu prices'],
    has('orders') ? [G, ctlLabel('orders'), 'card', go('orders'), 'طلبات طلب مخزون كميه شحن orders stock inventory'] : null,
    has('bookings') ? [G, ctlLabel('bookings'), 'card', go('bookings'), 'حجوزات حجز موعد مواعيد bookings appointments quotes'] : null,
    [G, ctlLabel('biz'), 'users', go('biz'), 'عملاء عميل كود خصم كوبون فاتوره فواتير طاولات فريق coupon discount invoice customers'],
    [G, tt('أكواد الخصم', 'Discount codes'), 'tag', go('biz'), 'كود خصم كوبون عرض ترحيب اول طلب مجاني coupon discount promo free first order', 'cp'],
    [G, tt('الفواتير', 'Invoices'), 'receipt', go('biz'), 'فاتوره فواتير دفعه دفع ضريبه سداد invoice invoices payment tax paid', 'inv'],
    [G, tt('الفريق والطاولات', 'Team & tables'), 'users', go('biz'), 'فريق موظف موظفين طاولات مقاعد دوام team staff tables seats', 'team'],
    [G, tt('إعدادات الفواتير والحسابات', 'Invoice & account settings'), 'gear', go('biz'), 'ضريبه بادئه رقم الفاتوره رابط دفع حسابات العملاء تعليمات الدفع tax prefix payment link accounts', 'set'],
    [G, ctlLabel('qr'), 'qr', go('qr'), 'باركود qr رمز طباعه بطاقه print'],
    [G, ctlLabel('analytics'), 'chart', go('analytics'), 'زيارات احصائيات تحليلات زوار visits analytics visitors'],
    [G, ctlLabel('details'), 'list', go('details'), 'بيانات اسم هاتف رقم واتساب عنوان ساعات انستغرام فيسبوك تيك توك الوان نمط phone whatsapp address hours social colors'],
    [G, ctlLabel('versions'), 'pulse', go('versions'), 'نسخ نسخه سابقه استرجاع رجوع versions restore undo history'],
    [G, ctlLabel('domains'), 'server', go('domains'), 'نطاق دومين نطاقات ربط domain dns'],
    [G, tt('دومين وإيميل احترافي (طلب)', 'Domain & business email (order)'), 'server', '#/app/services', 'دومين ايميل بريد احترافي شراء domain email mailbox']
  ];
  return E.filter(Boolean).map(([g, n, i, h, kw, s]) => ({ g, n, i, h, s, hay: n + ' ' + kw }));
}
async function ctlLoadData(id) {
  if (CTL.data && CTL.data.id === id && Date.now() - CTL.dataAt < 120000) return CTL.data;
  const q = (tb, cols) => sb.from(tb).select(cols).eq('website_id', id).order('created_at', { ascending: false }).limit(250);
  const [o, c, b] = await Promise.all([
    q('site_orders', 'id,order_no,customer_name,customer_phone,total,currency,status'),
    q('site_customers', 'id,name,phone'),
    q('site_bookings', 'id,booking_no,customer_name,customer_phone,service,slot_date')
  ].map((p) => p.then((r) => (r && r.data) || [], () => [])));
  CTL.data = { id, orders: o, customers: c, bookings: b }; CTL.dataAt = Date.now();
  return CTL.data;
}
function ctlResults(id, raw) {
  const q = ctlNorm(raw), out = [];
  const st = ctlStatic(id);
  if (!q) return st.slice(0, 6).map((r) => ({ ...r, g: tt('اقتراحات', 'Suggestions') }));
  const sm = st.filter((r) => ctlHit(r.hay, q)), byName = sm.filter((r) => ctlHit(r.n, q));
  byName.slice(0, 6).forEach((r) => out.push(r));
  const I = tt('الأصناف', 'Items'), O = tt('الطلبات', 'Orders'), C = tt('العملاء', 'Customers'), B = tt('الحجوزات', 'Bookings'), go = (k) => '#/app/site/' + id + '/' + k;
  (CTL.items || []).filter((x) => ctlHit((x.n || '') + ' ' + (x.d || '') + ' ' + (x.p || ''), q)).slice(0, 5)
    .forEach((x) => out.push({ g: I, n: String(x.n || ''), x: String(x.p || ''), i: 'shop', h: go('items'), q: raw }));
  const D = CTL.data && CTL.data.id === id ? CTL.data : null;
  if (D) {
    D.orders.filter((x) => ctlHit('#' + x.order_no + ' ' + x.order_no + ' ' + (x.customer_name || '') + ' ' + (x.customer_phone || '') + ' ' + (x.status || ''), q)).slice(0, 5)
      .forEach((x) => out.push({ g: O, n: '#' + x.order_no + ' · ' + (x.customer_name || '—'), x: [x.total != null ? x.total + ' ' + (x.currency || '') : '', x.customer_phone || ''].filter(Boolean).join(' · '), i: 'card', h: go('orders'), q: raw }));
    D.customers.filter((x) => ctlHit((x.name || '') + ' ' + (x.phone || ''), q)).slice(0, 4)
      .forEach((x) => out.push({ g: C, n: x.name || '—', x: x.phone || '', i: 'users', h: go('biz'), q: raw, s: 'cu' }));
    D.bookings.filter((x) => ctlHit('#' + x.booking_no + ' ' + (x.customer_name || '') + ' ' + (x.customer_phone || '') + ' ' + (x.service || '') + ' ' + (x.slot_date || ''), q)).slice(0, 4)
      .forEach((x) => out.push({ g: B, n: '#' + x.booking_no + ' · ' + (x.customer_name || '—'), x: [x.service === '__table' ? '' : x.service, x.slot_date].filter(Boolean).join(' · '), i: 'card', h: go('bookings'), q: raw }));
  }
  // a section that only matches through its hidden keywords (a customer called "منى" is not "منيو") is shown only when nothing else was found
  if (!out.length) sm.slice(0, 5).forEach((r) => out.push(r));
  return out;
}
function ctlPaint(id) {
  const inp = document.getElementById('ctlq'), box = document.getElementById('ctlr'); if (!inp || !box) return;
  const rows = ctlResults(id, inp.value);
  CTL.rows = rows; if (CTL.sel >= rows.length) CTL.sel = Math.max(0, rows.length - 1);
  let last = '';
  box.innerHTML = rows.length
    ? rows.map((r, n) => {
      const head = r.g !== last ? `<div class="ctl-rg" role="presentation">${esc(r.g)}</div>` : ''; last = r.g;
      return `${head}<div class="ctl-ri" role="option" id="ctlo${n}" data-n="${n}" aria-selected="${n === CTL.sel}"><span class="ctl-ric">${ic(r.i)}</span><span class="ctl-rt">${esc(r.n)}</span>${r.x ? `<small dir="auto">${esc(r.x)}</small>` : ''}</div>`;
    }).join('')
    : `<div class="ctl-re">${esc(tt('ما لقينا شيء بهذا الاسم. جرّب كلمة أبسط.', 'Nothing matches. Try a simpler word.'))}</div>`;
  box.hidden = false; inp.setAttribute('aria-expanded', 'true');
  inp.setAttribute('aria-activedescendant', rows.length ? 'ctlo' + CTL.sel : '');
  const on = box.querySelector('[aria-selected=true]'); on && on.scrollIntoView && on.scrollIntoView({ block: 'nearest' });
  const x = document.querySelector('.ctl-sx'); if (x) x.hidden = !inp.value;
}
function ctlShut() {
  const inp = document.getElementById('ctlq'), box = document.getElementById('ctlr');
  if (box) box.hidden = true; if (inp) inp.setAttribute('aria-expanded', 'false');
}
function ctlPick(id, r) {
  if (!r) return;
  ctlShut();
  const inp = document.getElementById('ctlq'); if (inp) inp.blur();
  if (r.h === 'do:test') return ctlTest(id);
  if (r.h === 'do:add') return ctlGoAdd(id);
  if (r.h === 'do:publish') { const b = document.querySelector('[data-act="publish"][data-id="' + id + '"]'); return b ? b.click() : ctlTest(id); }
  if (r.q && !r.s) CTL.pf = { to: r.h, q: r.q };
  if (r.s && typeof bizGoto === 'function') bizGoto(id, r.s, r.q);   // a result inside the Business tab opens on its own section, with the word typed in its search box
  if (location.hash === r.h) render({ keep: true }); else location.hash = r.h;
}
let ctlTm;
document.addEventListener('input', (e) => {
  const inp = e.target.closest && e.target.closest('#ctlq'); if (!inp) return;
  const id = inp.dataset.site; CTL.sel = 0;
  ctlPaint(id);
  clearTimeout(ctlTm);
  if (inp.value.trim().length >= 2) ctlTm = setTimeout(() => ctlLoadData(id).then(() => { if (document.getElementById('ctlq') === inp) ctlPaint(id); }), 180);
});
document.addEventListener('focusin', (e) => {
  const inp = e.target.closest && e.target.closest('#ctlq'); if (!inp) return;
  ctlPaint(inp.dataset.site);
  ctlLoadData(inp.dataset.site).then(() => { if (document.getElementById('ctlq') === inp && inp.value.trim().length >= 2) ctlPaint(inp.dataset.site); });
});
document.addEventListener('keydown', (e) => {
  const inp = e.target.closest && e.target.closest('#ctlq');
  if (!inp) {
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName || '')) && !e.target.isContentEditable) {
      const q = document.getElementById('ctlq'); if (q) { e.preventDefault(); q.focus(); }
    }
    return;
  }
  const box = document.getElementById('ctlr'), open = box && !box.hidden;
  if (e.key === 'Escape') { if (open) { e.preventDefault(); e.stopPropagation(); ctlShut(); } else if (inp.value) { inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); } return; }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); if (!open) { ctlPaint(inp.dataset.site); return; }
    const n = CTL.rows.length; if (!n) return;
    CTL.sel = (CTL.sel + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; ctlPaint(inp.dataset.site); return;
  }
  if (e.key === 'Enter') { e.preventDefault(); ctlPick(inp.dataset.site, CTL.rows[CTL.sel]); }
}, true);
document.addEventListener('pointerdown', (e) => {
  const row = e.target.closest && e.target.closest('#ctlr .ctl-ri');
  if (row) { e.preventDefault(); const inp = document.getElementById('ctlq'); ctlPick(inp ? inp.dataset.site : CTL.id, CTL.rows[+row.dataset.n]); return; }
  if (!(e.target.closest && e.target.closest('.ctl-s'))) ctlShut();
});

/* ---------- test overlay: the draft as a phone or a desktop, or what is live today -------------------------------------------- */
const CTL_SANDBOX = 'allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms';
function ctlFrame() {
  const T_ = CTL.t, dev = document.getElementById('ctltd'); if (!T_ || !dev) return;
  dev.className = 'ctl-dev ' + T_.dev;
  const html = T_.src === 'live' ? T_.live : T_.draft;
  document.getElementById('ctltn').hidden = !!html;
  const f = document.getElementById('ctltf');
  if (!html) { if (f) f.remove(); }
  else if (!f || f.dataset.k !== T_.src) {
    // a NEW frame for each version: changing srcdoc on a frame that already loaded adds an entry to the browser history,
    // and the Back button would flip the preview between versions instead of closing the test screen
    const n = document.createElement('iframe');
    n.id = 'ctltf'; n.title = tt('معاينة الموقع', 'Site preview'); n.setAttribute('sandbox', CTL_SANDBOX); n.dataset.k = T_.src; n.srcdoc = html;
    f ? f.replaceWith(n) : dev.prepend(n);
  }
  document.querySelectorAll('#ctlt [data-ctl="tdev"],#ctlt [data-ctl="tsrc"]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.ctl === 'tdev' ? T_.dev : T_.src) === b.dataset.v)));
  const tag = document.getElementById('ctltag');
  if (tag) { tag.classList.toggle('live', T_.src === 'live'); tag.textContent = T_.src === 'live' ? tt('هذا ما يراه الزوار الآن', 'This is what visitors see now') : tt('نسخة الاختبار: لا يراها الزوار', 'Test version: visitors cannot see it'); }
}
async function ctlTest(id) {
  if (document.getElementById('ctlt')) return;
  const { data: s, error } = await sb.from('websites').select('id,name,slug,status,config').eq('id', id).maybeSingle();
  if (error || !s) { toast(t('err'), 1); return; }
  const pubd = s.status === 'published', dirty = ctlDirty(s);
  CTL.t = { id, draft: (s.config && s.config.html) || '', live: null, dev: window.innerWidth < 720 ? 'd' : 'm', src: 'draft', slug: s.slug, pubd };
  const o = document.createElement('div');
  o.id = 'ctlt'; o.className = 'ctl-tb'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', tt('اختبار الموقع', 'Test the site'));
  const seg = (k, items) => `<div class="ctl-seg" role="group">${items.map(([v, l]) => `<button type="button" data-ctl="${k}" data-v="${v}" aria-pressed="false">${l}</button>`).join('')}</div>`;
  o.innerHTML = `<div class="ctl-tbar"><b class="ctl-tn">${esc(s.name)}</b><span class="sp"></span>`
    + seg('tdev', [['m', tt('جوال', 'Phone')], ['d', tt('كمبيوتر', 'Desktop')]])
    + (pubd && s.slug ? seg('tsrc', [['draft', tt('الاختبار', 'Test')], ['live', tt('المنشور', 'Live')]]) : '')
    + (!pubd || dirty ? `<button type="button" class="btn p sm" data-ctl="tpub">${tt('انشر للجميع', 'Publish to everyone')}</button>` : '')
    + `<button type="button" class="btn s sm ctl-x" data-ctl="tclose" aria-label="${esc(tt('إغلاق', 'Close'))}">${ic('x')}<span>${tt('إغلاق', 'Close')}</span></button></div>`
    + `<div class="ctl-tag" id="ctltag" role="status"></div>`
    + `<div class="ctl-stage"><div class="ctl-dev m" id="ctltd"><div class="ctl-none" id="ctltn" hidden>${tt('ما فيه نسخة للاختبار بعد.', 'There is nothing to test yet.')}</div></div></div>`;
  document.body.appendChild(o);
  document.documentElement.classList.add('ctl-lock');
  CTL.t.prev = document.activeElement;
  ovOpen('ctlt', ctlGone); // the Back button closes the test instead of leaving the page
  ctlFrame();
  const c = o.querySelector('[data-ctl="tclose"]'); c && c.focus();
}
/** the visual part of closing (also what the Back button runs) */
function ctlGone() {
  const o = document.getElementById('ctlt'); if (!o) return;
  const prev = CTL.t && CTL.t.prev;
  o.classList.add('out');
  document.documentElement.classList.remove('ctl-lock');
  setTimeout(() => { o.remove(); try { prev && prev.isConnected && prev.focus && prev.focus(); } catch (e) {} }, 160);
  CTL.t = null;
}
function ctlClose(then) {
  if (!document.getElementById('ctlt')) { then && then(); return; }
  ovClose('ctlt', then);
}
async function ctlSwitchSrc(v) {
  const T_ = CTL.t; if (!T_) return;
  if (v === 'live' && T_.live == null) {
    const r = await sb.rpc('get_published_site', { p_slug: T_.slug });
    T_.live = (r && r.data && r.data[0] && r.data[0].html) || '';
  }
  T_.src = v; ctlFrame();
}
async function ctlPublishFromTest(btn) {
  const T_ = CTL.t; if (!T_) return;
  btn.disabled = true; btn.classList.add('ld'); toast(t('publishing'));
  const r = await autoPublish(T_.id);
  if (!r.ok) { btn.disabled = false; btn.classList.remove('ld'); toast(t('pubfail') + ': ' + errText(r.error), 1); return; }
  ctlClose(() => { toast(t('pubok')); render({ keep: true }); });
}
document.addEventListener('keydown', (e) => {
  if (!document.getElementById('ctlt')) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); ctlClose(); return; }
  if (e.key === 'Tab') {
    const f = [...document.querySelectorAll('#ctlt button:not([disabled])')]; if (!f.length) return;
    const a = document.activeElement, i = f.indexOf(a);
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
  }
}, true);

/* ---------- "add anything": the tile writes the request, the owner completes the blanks and sends it ------------------------ */
const CTL_ADD = [
  ['gallery', 'image', ['معرض صور', 'Photo gallery'], ['أضف قسم معرض صور لأعمالنا وضع الصور المرفقة فيه.', 'Add a photo gallery section with the attached pictures.'], true],
  ['banner', 'flag', ['بانر إعلاني', 'Promo banner'], ['أضف بانر إعلاني أعلى الصفحة بالنص: ____', 'Add a promo banner at the top of the page saying: ____']],
  ['section', 'plus', ['قسم جديد', 'New section'], ['أضف قسماً جديداً بعنوان ____ ويحتوي على ____', 'Add a new section titled ____ that contains ____']],
  ['wa', 'phone', ['زر واتساب', 'WhatsApp button'], ['أضف زر واتساب عائم برقم ____', 'Add a floating WhatsApp button with the number ____']],
  ['map', 'globe', ['العنوان والخريطة', 'Address & map'], ['أضف قسم الموقع والعنوان: ____ مع زر للاتجاهات', 'Add a location section with the address ____ and a directions button']],
  ['hours', 'pulse', ['ساعات العمل', 'Opening hours'], ['أضف قسم ساعات العمل: ____', 'Add an opening hours section: ____']],
  ['social', 'users', ['حسابات التواصل', 'Social links'], ['أضف روابط حساباتنا: إنستغرام ____ وفيسبوك ____', 'Add links to our accounts: Instagram ____ and Facebook ____']],
  ['video', 'eye', ['فيديو', 'Video'], ['أضف فيديو من الرابط ____ في قسم مناسب', 'Add the video at ____ in a suitable section']],
  ['reviews', 'chat', ['آراء العملاء', 'Reviews'], ['أضف قسم آراء العملاء بثلاثة آراء مناسبة لنشاطنا', 'Add a customer reviews section with three reviews that fit our business']],
  ['faq', 'list', ['أسئلة شائعة', 'FAQ'], ['أضف قسم أسئلة شائعة بخمسة أسئلة مناسبة لنشاطنا', 'Add an FAQ section with five questions that fit our business']],
  ['prices', 'price', ['الأسعار', 'Pricing'], ['أضف قسم أسعار بثلاث باقات: ____', 'Add a pricing section with three plans: ____']],
  ['colors', 'gear', ['الألوان والخط', 'Colours & font'], ['غيّر ألوان الموقع إلى ____ مع الحفاظ على باقي التصميم', 'Change the site colours to ____ and keep the rest of the design']]
];
function ctlAddHtml(id) {
  return `<details class="ctl-add" id="ctladd"><summary><span class="ctl-ai">${ic('plus')}</span><span><b>${tt('أضف أي شيء لموقعك', 'Add anything to your site')}</b><small>${tt('اختر ما تريد فنكتب لك الطلب، تكمله ثم ترسله', 'Pick one: we write the request, you complete it and send')}</small></span></summary><div class="ctl-ag">${CTL_ADD.map((a, n) => `<button type="button" class="ctl-at" data-ctl="add" data-k="${a[0]}" style="--i:${n}"><span>${ic(a[1])}</span>${tt(a[2][0], a[2][1])}</button>`).join('')}</div></details>`;
}
/** go to the edit chat with the "add anything" panel open */
function ctlGoAdd(id) {
  const to = '#/app/site/' + id + '/requests';
  CTL.openAdd = Date.now();
  if (location.hash === to) ctlOpenAdd(document.getElementById('v')); else location.hash = to;
}
function ctlOpenAdd(V) {
  if (!CTL.openAdd || !V) return;
  const d = V.querySelector('#ctladd'); if (!d) return;
  const fresh = Date.now() - CTL.openAdd < 10000;
  CTL.openAdd = 0;
  if (!fresh) return;
  d.open = true;
  d.scrollIntoView && d.scrollIntoView({ block: 'start', behavior: RM() ? 'auto' : 'smooth' });
}
function ctlAddTile(k) {
  const a = CTL_ADD.find((x) => x[0] === k), ta = document.querySelector('form[data-form="sitechat"] textarea[name="m"]');
  if (!a || !ta) return;
  const text = tt(a[3][0], a[3][1]);
  ta.value = text.slice(0, ta.maxLength > 0 ? ta.maxLength : 1500);
  ta.dispatchEvent(new Event('input', { bubbles: true }));
  const f = ta.closest('form'); f && f.scrollIntoView && f.scrollIntoView({ block: 'center', behavior: RM() ? 'auto' : 'smooth' });
  ta.focus({ preventScroll: true });
  const i = ta.value.indexOf('____');
  if (i >= 0) ta.setSelectionRange(i, i + 4); else ta.setSelectionRange(ta.value.length, ta.value.length);
  if (a[4]) { const at = document.querySelector('[data-chx="attach"]'); at && at.click(); }
}

/* ---------- discount codes: ready-made starts (they only fill the form; the owner still presses Add and the same checks apply) ------ */
const CTL_CP = [
  ['first', ['أول طلب مجاني', 'First order free'], { code: 'FIRST', kind: 'pct', value: '100', max_uses: '' }],
  ['welcome', ['ترحيب 10%', 'Welcome 10%'], { code: 'WELCOME10', kind: 'pct', value: '10', max_uses: '' }],
  ['first50', ['أول 50 عميل: 15%', 'First 50 customers: 15%'], { code: 'FIRST50', kind: 'pct', value: '15', max_uses: '50' }],
  ['flat', ['خصم ثابت 5', 'Flat 5 off'], { code: 'SAVE5', kind: 'fixed', value: '5', max_uses: '' }]
];
function ctlCouponPresets() {
  return `<div class="ctl-cp" role="group" aria-label="${esc(tt('أكواد جاهزة', 'Ready-made codes'))}"><span>${tt('جاهز بضغطة:', 'One tap:')}</span>${CTL_CP.map((c) => `<button type="button" class="ctl-chip" data-ctl="cpp" data-k="${c[0]}">${tt(c[1][0], c[1][1])}</button>`).join('')}</div>`;
}
function ctlCouponFill(btn) {
  const c = CTL_CP.find((x) => x[0] === btn.dataset.k), f = btn.closest('form[data-form="biz_cp"]'); if (!c || !f) return;
  const set = (n, v) => { const el = f.querySelector('[name="' + n + '"]'); if (el) el.value = v; };
  set('code', c[2].code); set('kind', c[2].kind); set('value', c[2].value); set('max_uses', c[2].max_uses);
  set('min_total', '0'); set('scope', 'all'); set('valid_from', ''); set('valid_to', '');
  const pp = f.querySelector('[name="per_phone"]'); if (pp) pp.checked = true; // one use per phone number: this is what makes "first order" mean the first
  f.querySelectorAll('.ctl-chip').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
  const code = f.querySelector('[name="code"]'); code && code.focus({ preventScroll: true });
  f.scrollIntoView && f.scrollIntoView({ block: 'center', behavior: RM() ? 'auto' : 'smooth' });
}

/* ---------- filter box over long tables ---------------------------------------------------------------------------------------- */
function ctlFilters(V, ctx) {
  if (!ctx || ctx.l !== 'app' || !/^site\//.test(ctx.u || '')) return;
  V.querySelectorAll('.tw').forEach((w) => {
    if (w.previousElementSibling && w.previousElementSibling.classList.contains('ctl-f')) return;
    const rows = w.querySelectorAll('tbody tr'); if (rows.length < 5) return;
    const bar = document.createElement('div');
    bar.className = 'ctl-f';
    bar.innerHTML = `<span class="ctl-fi">${ic('search')}</span><input type="search" enterkeyhint="search" autocomplete="off" placeholder="${esc(tt('ابحث في هذا الجدول…', 'Search this table…'))}" aria-label="${esc(tt('ابحث في هذا الجدول', 'Search this table'))}"><small></small>`;
    w.before(bar);
    const inp = bar.querySelector('input'), cnt = bar.querySelector('small');
    const run = () => {
      const q = ctlNorm(inp.value); let n = 0;
      rows.forEach((r) => { const ok = !q || ctlHit(r.textContent, q); r.hidden = !ok; if (ok) n++; });
      cnt.textContent = q ? tt(`${n} من ${rows.length}`, `${n} of ${rows.length}`) : '';
      let none = w.querySelector('.ctl-none-r');
      if (q && !n) { if (!none) { none = document.createElement('div'); none.className = 'ctl-none-r'; none.textContent = tt('لا نتائج.', 'No results.'); w.append(none); } } else if (none) none.remove();
    };
    inp.addEventListener('input', run);
    const pf = CTL.pf;
    if (pf && pf.to === location.hash) { inp.value = pf.q; CTL.pf = null; run(); }
  });
}
/* On a phone the site's edit chat takes exactly the visible height (messages scroll inside it, the box stays above the bottom bar).
   Its height is measured from where it really starts, because the search box, the "changes waiting" banner, the quota card and the
   "add anything" panel above it differ from one site to the next. Layout offsets are summed (not getBoundingClientRect) so that an
   entrance animation that is still moving never skews the number. */
function ctlFit() {
  const c = document.querySelector('.sitechat .ac-chat'); if (!c) return;
  let y = 0; for (let n = c; n; n = n.offsetParent) y += n.offsetTop;
  const v = Math.round(y) + 'px';
  if (c.style.getPropertyValue('--sc-top') !== v) c.style.setProperty('--sc-top', v);
}
let ctlFitT = 0;
function ctlFitSoon() { if (!ctlFitT) ctlFitT = requestAnimationFrame(() => { ctlFitT = 0; ctlFit(); }); }
addEventListener('resize', ctlFitSoon);
addEventListener('orientationchange', ctlFitSoon);
document.addEventListener('toggle', (e) => { if (e.target && e.target.id === 'ctladd') ctlFitSoon(); }, true);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(ctlFitSoon);

function ctlAfter(V, ctx) {
  if (!ctx || ctx.l !== 'app' || !/^site\//.test(ctx.u || '')) return;
  try { ctlFit(); } catch (e) {}
  try { ctlFilters(V, ctx); } catch (e) {}
  try { bizAfter(V); } catch (e) {}
  try { ctlOpenAdd(V); } catch (e) {}
  const m = /^site\/([^/]+)/.exec(ctx.u), q = document.getElementById('ctlq');
  if (m && q && q.value) ctlPaint(m[1]);
}

/* ---------- clicks -------------------------------------------------------------------------------------------------------------- */
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-ctl]'); if (!b) return;
  const k = b.dataset.ctl;
  if (k === 'test') { e.preventDefault(); ctlTest(b.dataset.id); return; }
  if (k === 'tclose') { e.preventDefault(); ctlClose(); return; }
  if (k === 'tdev') { e.preventDefault(); if (CTL.t) { CTL.t.dev = b.dataset.v; ctlFrame(); } return; }
  if (k === 'tsrc') { e.preventDefault(); ctlSwitchSrc(b.dataset.v); return; }
  if (k === 'tpub') { e.preventDefault(); ctlPublishFromTest(b); return; }
  if (k === 'add') { e.preventDefault(); ctlAddTile(b.dataset.k); return; }
  if (k === 'addgo') { e.preventDefault(); ctlGoAdd(b.dataset.id); return; }
  if (k === 'cpp') { e.preventDefault(); ctlCouponFill(b); return; }
  if (k === 'sclear') { e.preventDefault(); const i = document.getElementById('ctlq'); if (i) { i.value = ''; i.focus(); ctlPaint(i.dataset.site); } }
});
