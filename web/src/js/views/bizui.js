/* ==========================================================================================================
   bizui.js — the "Business" tab of one site (#/app/site/:id/biz).
   Five sections behind a sliding switch (settings · team or tables · discount codes · invoices · customers) instead of one long
   form, with cards instead of tables. Every form keeps its old name and field names, so the handlers in core.js (biz_feat, biz_res,
   biz_cp, biz_pay, biz_inv and the restog / resdel / cptog / cpdel / invprint / invvoid actions) are untouched.
   The section switch is CSS only (hidden radio inputs + sibling selectors): nothing to rebuild, nothing to flash.
   ========================================================================================================== */
Object.assign(ICP, {
  tag: 'M3 12V4h8l10 10-8 8L3 12zM7.5 8.5h.01',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  call: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  print: 'M7 8V3h10v5M6 17H4v-7h16v7h-2M7 14h10v7H7z',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'
});

let BIZ_SEC = 'set', BIZ_SITE = '', BIZ_F = {}; // the section the owner is on and what they typed in the search boxes: kept while the tab is rebuilt (after a save) or painted from the page cache
const BZ_SECS = ['set', 'team', 'cp', 'inv', 'cu'];
// open the tab on a given section (search results and invoice links use this), optionally with a word already in its search box;
// another site starts on the first section again
function bizGoto(site, sec, q) {
  const same = BIZ_SITE === String(site);
  BIZ_SITE = String(site); BIZ_SEC = BZ_SECS.includes(sec) ? sec : 'set';
  BIZ_F = q ? { [BIZ_SEC === 'inv' ? 'bz-ivl' : 'bz-cl']: String(q) } : same ? BIZ_F : {};
}
function bzFilter(el) {
  const q = el.value.trim().toLowerCase(), w = el.closest('.bz'), box = w && w.querySelector('#' + el.dataset.for);
  box && box.querySelectorAll('[data-q]').forEach((x) => { x.hidden = !!q && !x.dataset.q.includes(q); });
}
// after every paint of the tab: a page painted from the cache carries the section it was left on, so the wanted one is applied here
// (it is the same task as the paint, so nothing flashes); filters that hold text are applied to their lists
function bizAfter(V) {
  const w = V && V.querySelector && V.querySelector('.bz');
  if (!w) return;
  const r = w.querySelector('.bz-r[value="' + BIZ_SEC + '"]');
  if (r && !r.checked) r.checked = true;
  w.querySelectorAll('input[data-bz=flt]').forEach((inp) => {
    const q = BIZ_F[inp.dataset.for];
    if (q && inp.value !== q) inp.value = q;
    if (inp.value) bzFilter(inp);
  });
}
const bzNum = (x) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number(money2(x)) || 0);
const bzEmpty = (icon, title, text) => `<div class="bz-em"><span class="bz-emi">${ic(icon)}</span><b>${title}</b><p>${text}</p></div>`;
const bzFld = (label, inner, cls) => `<label class="bz-fld${cls ? ' ' + cls : ''}"><span>${label}</span>${inner}</label>`;
const bzSwitch = (name, on, icon, title, hint) =>
  `<label class="bz-row"><span class="bz-ri">${ic(icon)}</span><span class="bz-rt"><b>${title}</b><small>${hint}</small></span><span class="bz-sw"><input type="checkbox" name="${name}" value="1"${on ? ' checked' : ''}><i></i></span></label>`;
const bzHead = (title, text, extra) => `<header class="bz-sh"><div><h3>${title}</h3><p>${text}</p></div>${extra || ''}</header>`;
// pause / resume: a real switch, but a button, because the change is saved the moment it is pressed
const bzToggle = (act, id, on) =>
  `<span class="bz-tl"><button type="button" class="bz-tg" role="switch" aria-checked="${on ? 'true' : 'false'}" aria-label="${esc(t(on ? 'biz_pause' : 'biz_resume'))}" title="${esc(t(on ? 'biz_pause' : 'biz_resume'))}" data-act="${act}" data-id="${esc(id)}" data-to="${on ? 0 : 1}"><i></i></button><b>${t(on ? 'biz_on' : 'biz_off')}</b></span>`;
const bzTrash = (act, id) => `<button type="button" class="bz-ib d" aria-label="${esc(t('del'))}" title="${esc(t('del'))}" data-act="${act}" data-id="${esc(id)}">${ic('trash')}</button>`;
const bzSearch = (target, n) =>
  n >= 8 ? `<div class="bz-fl"><span>${ic('search')}</span><input type="search" enterkeyhint="search" autocomplete="off" data-bz="flt" data-for="${target}" value="${esc(BIZ_F[target] || '')}" placeholder="${esc(tt('ابحث…', 'Search…'))}" aria-label="${esc(tt('بحث', 'Search'))}"></div>` : '';

function bizTab(e, i, s, n, c, d, l) {
  i = i || {};
  if (BIZ_SITE !== String(e)) bizGoto(e, 'set');
  const id = esc(e),
    cur = (l && l.cur) || '',
    cu = esc(cur),
    book = !!(l && l.book),
    tbm = !!(l && l.book && l.book.tbl),
    live = c.filter((a) => a.status !== 'void'),
    billed = live.reduce((a, g) => a + Number(g.total), 0),
    paid = live.reduce((a, g) => a + Number(g.paid), 0),
    due = billed - paid,
    pc = billed > 0 ? Math.max(0, Math.min(100, Math.round((paid / billed) * 100))) : 0,
    resOn = s.filter((a) => a.active).length,
    cpOn = n.filter((a) => a.active).length,
    sec = BZ_SECS.includes(BIZ_SEC) ? BIZ_SEC : 'set';

  /* ---- the summary band ---- */
  const hero = `<section class="bz-h" aria-label="${esc(t('biz_billed'))}">
    <div class="bz-h-t"><div><small>${t('biz_billed')}</small><b>${bzNum(billed)}<em>${cu}</em></b></div><span class="bz-h-pc" dir="ltr">${pc}%</span></div>
    <div class="bz-bar" role="img" aria-label="${pc}%"><i style="--p:${pc}%"></i></div>
    <div class="bz-h-g"><div><small><i class="ok"></i>${t('biz_paid')}</small><b>${bzNum(paid)}<em>${cu}</em></b></div><div><small><i class="wa"></i>${t('biz_due')}</small><b>${bzNum(due)}<em>${cu}</em></b></div><div><small><i></i>${t('biz_cust')}</small><b>${d.length}</b></div></div>
  </section>`;

  /* ---- section 1: settings ---- */
  const prefix = esc(i.inv_prefix || 'INV');
  const settings = `<form data-form="biz_feat" data-id="${id}" class="bz-form">
    <div class="bz-g">${bzSwitch('accounts', i.accounts, 'user', t('biz_acc'), t('biz_acc_h'))}${l && l.quote ? bzSwitch('quote_files', i.quote_files, 'receipt', t('biz_qf'), t('biz_qf_h')) : ''}</div>
    <div class="bz-g bz-pad bz-fg">
      ${bzFld(t('biz_tax'), `<span class="bz-in"><input type="number" name="tax_pct" min="0" max="100" step="0.01" inputmode="decimal" value="${esc(i.tax_pct == null ? 0 : i.tax_pct)}"><em>%</em></span>`)}
      ${bzFld(t('biz_prefix'), `<span class="bz-in"><input name="inv_prefix" maxlength="6" dir="ltr" pattern="[A-Za-z0-9]{1,6}" autocapitalize="characters" value="${prefix}"><em dir="ltr" data-bz="pfx">${prefix.toUpperCase()}-0001</em></span>`)}
    </div>
    <div class="bz-g bz-pad">
      ${bzFld(t('biz_paylink'), `<span class="bz-in"><input name="pay_link" maxlength="300" dir="ltr" inputmode="url" placeholder="https://pay.example.com/?amount={amount}&ref={ref}" value="${esc(i.pay_link || '')}"><em dir="ltr">${ic('link')}</em></span>`)}
      <div class="bz-vars"><span>${tt('أدرج:', 'Insert:')}</span>${['{amount}', '{ref}', '{currency}'].map((v) => `<button type="button" class="bz-chip" data-bz="ins" data-v="${v}" dir="ltr">${v}</button>`).join('')}</div>
      <small class="bz-hint">${t('biz_paylink_h')}</small>
      ${bzFld(t('biz_paynote'), `<textarea name="pay_note" maxlength="500" rows="3">${esc(i.pay_note || '')}</textarea>`)}
    </div>
    <div class="bz-sv"><button class="btn p">${t('save')}</button></div>
  </form>`;

  /* ---- section 2: team (or tables) ---- */
  const resCards = s
    .map((a) => {
      const days = a.days || [],
        dayTxt = days.length === 7 ? tt('كل الأيام', 'Every day') : days.map((g) => t('wd' + g)).join('، '),
        hrs = a.from_min == null ? tt('طوال اليوم', 'All day') : hmStr(a.from_min) + '–' + hmStr(a.to_min),
        svc = a.services && a.services.length ? `<small class="bz-sub">${esc(a.services.join('، '))}</small>` : '';
      return `<article class="bz-card bz-res" data-on="${a.active ? 1 : 0}">
        <span class="bz-av">${a.kind === 'table' ? ic('grid') : esc([...String(a.name || '?')][0] || '?')}</span>
        <div class="bz-main"><b>${esc(a.name)}</b>${a.kind === 'table' ? `<span class="bz-chip s">${esc(a.seats)} ${t('biz_seats')}</span>` : ''}${svc}
          <div class="bz-meta"><span>${ic('calendar')}${esc(dayTxt)}</span><span dir="ltr">${ic('clock')}${hrs}</span>${a.max_per_day ? `<span>${t('biz_maxday')}: ${esc(a.max_per_day)}</span>` : ''}</div></div>
        <div class="bz-act">${bzToggle('restog', a.id, a.active)}${bzTrash('resdel', a.id)}</div>
      </article>`;
    })
    .join('');
  const team = book
    ? `${bzHead(t(tbm ? 'biz_tables_t' : 'biz_team_t'), t(tbm ? 'biz_tables_d' : 'biz_team_d'))}
      ${s.length ? `<div class="bz-list">${resCards}</div>` : bzEmpty(tbm ? 'grid' : 'users', t(tbm ? 'biz_tables_t' : 'biz_team_t'), tt('ما أضفت أحداً بعد. أضف أول واحد من الأسفل.', 'Nobody added yet. Add the first one below.'))}
      <details class="bz-add"${s.length ? '' : ' open'}><summary class="btn p sm">${ic('plus')} ${t(tbm ? 'biz_add_table' : 'biz_add_member')}</summary>
      <form data-form="biz_res" data-id="${id}" data-kind="${tbm ? 'table' : 'staff'}" class="bz-fb">
        <div class="bz-fg">${bzFld(t('name'), '<input name="name" required maxlength="60">', 'w')}${tbm ? bzFld(t('biz_seats_l'), '<input type="number" name="seats" min="1" max="50" value="4" required inputmode="numeric">', 'w') : bzFld(t('biz_services'), `<input name="services" maxlength="400" placeholder="${esc(t('biz_services_h'))}">`, 'w')}
        ${bzFld(t('biz_from'), '<input type="time" name="from">')}${bzFld(t('biz_to'), '<input type="time" name="to">')}${tbm ? '' : bzFld(t('biz_maxday'), '<input type="number" name="maxd" min="1" max="200" placeholder="∞" inputmode="numeric">', 'w')}</div>
        <div class="bz-days" role="group" aria-label="${esc(t('bkc_days'))}">${[0, 1, 2, 3, 4, 5, 6].map((a) => `<label class="bz-day"><input type="checkbox" name="d${a}" value="1" checked><span>${t('wd' + a)}</span></label>`).join('')}</div>
        <div class="bz-sv"><button class="btn p">${t('add')}</button></div>
      </form></details>`
    : `${bzHead(t('biz_team_t'), t('biz_team_d'))}${bzEmpty('calendar', t('biz_team_t'), t('biz_need_book'))}`;

  /* ---- section 3: discount codes ---- */
  const cpCards = n
    .map((a) => {
      const val = a.kind === 'pct' ? esc(a.value) + '%' : esc(a.value),
        up = a.max_uses ? Math.max(0, Math.min(100, Math.round((Number(a.used) / Number(a.max_uses)) * 100))) : 0;
      return `<article class="bz-card bz-tk" data-on="${a.active ? 1 : 0}">
        <div class="bz-tkv"><b>${val}</b><small>${a.kind === 'pct' ? tt('خصم', 'OFF') : cu || t('biz_fixed')}</small></div>
        <div class="bz-main"><div class="bz-tkc"><code dir="ltr">${esc(a.code)}</code></div>
          <div class="bz-meta"><span>${t('biz_sc_' + a.scope)}</span>${Number(a.min_total) > 0 ? `<span>${t('biz_min')} ${esc(a.min_total)}</span>` : ''}${a.per_phone ? `<span>${t('biz_once')}</span>` : ''}${a.valid_from || a.valid_to ? `<span dir="ltr">${ic('calendar')}${esc(a.valid_from || '…')} → ${esc(a.valid_to || '…')}</span>` : ''}</div>
          ${a.max_uses ? `<div class="bz-use"><i style="--p:${up}%"></i></div>` : ''}
          <small class="bz-sub">${t('biz_uses')}: <span dir="ltr">${esc(a.used)}${a.max_uses ? ' / ' + esc(a.max_uses) : ''}</span></small></div>
        <div class="bz-act">${bzToggle('cptog', a.id, a.active)}${bzTrash('cpdel', a.id)}</div>
      </article>`;
    })
    .join('');
  const coupons = `${bzHead(t('biz_cp_t'), t('biz_cp_d'))}
    ${n.length ? `<div class="bz-list">${cpCards}</div>` : bzEmpty('tag', t('biz_cp_t'), tt('ما فيه أكواد بعد. ابدأ بأحد الأكواد الجاهزة من الأسفل.', 'No codes yet. Start from a ready-made code below.'))}
    <details class="bz-add"${n.length ? '' : ' open'}><summary class="btn p sm">${ic('plus')} ${t('biz_cp_add')}</summary>
    <form data-form="biz_cp" data-id="${id}" class="bz-fb">${ctlCouponPresets()}
      <div class="bz-fg">${bzFld(t('biz_code'), '<input name="code" required maxlength="20" dir="ltr" pattern="[A-Za-z0-9_\\-]{3,20}" style="text-transform:uppercase" placeholder="RAMADAN10" autocapitalize="characters">', 'w')}
      ${bzFld(t('biz_kind'), `<select name="kind"><option value="pct">${t('biz_pct')}</option><option value="fixed">${t('biz_fixed')}</option></select>`)}
      ${bzFld(t('biz_value'), '<input type="number" name="value" min="0.01" step="0.01" required inputmode="decimal">')}${bzFld(t('biz_min'), '<input type="number" name="min_total" min="0" step="0.01" value="0" inputmode="decimal">')}
      ${bzFld(t('biz_maxuses'), '<input type="number" name="max_uses" min="1" max="1000000" placeholder="∞" inputmode="numeric">')}
      ${bzFld(t('biz_scope'), `<select name="scope"><option value="all">${t('biz_sc_all')}</option><option value="orders">${t('biz_sc_orders')}</option><option value="bookings">${t('biz_sc_bookings')}</option></select>`, 'w')}
      ${bzFld(t('biz_vfrom'), '<input type="date" name="valid_from">')}${bzFld(t('biz_vto'), '<input type="date" name="valid_to">')}</div>
      <div class="bz-g bz-g1">${bzSwitch('per_phone', true, 'call', t('biz_per_phone'), tt('أول طلب لكل رقم هاتف يستفيد من الكود، وبعدها لا يتكرر.', 'Each phone number can use the code once.'))}</div>
      <div class="bz-sv"><button class="btn p">${t('add')}</button></div>
    </form></details>`;

  /* ---- section 4: invoices ---- */
  const invCards = c
    .map((a) => {
      const total = Number(a.total),
        pd = Number(a.paid),
        left = money2(total - pd),
        open = a.status === 'issued' || a.status === 'partial',
        pp = total > 0 ? Math.max(0, Math.min(100, Math.round((pd / total) * 100))) : 0,
        cr = esc(a.currency || cur);
      return `<article class="bz-card bz-iv" data-st="${esc(a.status)}" data-q="${esc((invCode(a) + ' ' + (a.customer_name || '') + ' ' + (a.customer_phone || '')).toLowerCase())}">
        <header><b dir="ltr">${invCode(a)}</b><span class="chip ${INV_ST[a.status] || 'wa'}">${t('biz_is_' + a.status)}</span></header>
        <div class="bz-ivc"><b>${esc(a.customer_name)}</b>${a.customer_phone ? `<small dir="ltr">${esc(a.customer_phone)}</small>` : ''}</div>
        <div class="bz-meta"><span>${t('biz_src_' + a.source)}</span><span>${fmtD(a.created_at)}</span>${a.due_date ? `<span dir="ltr">${ic('calendar')}${esc(a.due_date)}</span>` : ''}</div>
        <div class="bz-ivn"><div><small>${t('biz_total')}</small><b>${bzNum(total)} ${cr}</b>${Number(a.tax) > 0 ? `<small>${t('biz_tax_in')} ${bzNum(a.tax)}</small>` : ''}</div><div><small>${t('biz_paid_l')}</small><b>${bzNum(pd)}</b></div>${open ? `<div><small>${t('biz_due')}</small><b class="due">${bzNum(left)}</b></div>` : ''}</div>
        <div class="bz-bar2"><i style="--p:${pp}%"></i></div>
        <div class="bz-iva">
          ${open ? `<details class="bz-pay"><summary class="btn p sm">${t('biz_pay')}</summary><form data-form="biz_pay" data-inv="${esc(a.id)}" class="bz-pf">
            <input type="number" name="amount" min="0.01" max="${left}" step="0.01" value="${left}" required inputmode="decimal" aria-label="${esc(t('amount'))}">
            <select name="method" aria-label="${esc(t('biz_pay'))}">${['cash', 'bank', 'card', 'link', 'other'].map((q) => `<option value="${q}">${t('biz_m_' + q)}</option>`).join('')}</select>
            <input name="ref" maxlength="80" placeholder="${esc(t('biz_ref'))}" aria-label="${esc(t('biz_ref'))}"><button class="btn p sm">${t('biz_record')}</button></form></details>` : ''}
          <button type="button" class="btn s sm" data-act="invprint" data-id="${esc(a.id)}">${ic('print')} ${t('biz_print')}</button>
          ${a.status === 'issued' ? `<button type="button" class="btn d sm" data-act="invvoid" data-id="${esc(a.id)}">${t('biz_void')}</button>` : ''}
        </div></article>`;
    })
    .join('');
  const invoices = `${bzHead(t('biz_inv_t'), t('biz_inv_d'))}
    ${bzSearch('bz-ivl', c.length)}
    ${c.length ? `<div class="bz-list" id="bz-ivl">${invCards}</div>` : bzEmpty('receipt', t('biz_inv_t'), tt('ما فيه فواتير بعد. أنشئ أول فاتورة يدوية من الأسفل، أو من أي حجز أو طلب.', 'No invoices yet. Create the first one below, or from any booking or order.'))}
    <details class="bz-add"${c.length ? '' : ' open'}><summary class="btn p sm">${ic('plus')} ${t('biz_inv_add')}</summary>
    <form data-form="biz_inv" data-id="${id}" data-cur="${esc(cur)}" class="bz-fb">
      <div class="bz-fg">${bzFld(t('ord_cust'), '<input name="name" required maxlength="80" autocomplete="off">', 'w')}${bzFld(t('f_phone'), '<input name="phone" maxlength="30" dir="ltr" type="tel" autocomplete="off">', 'w')}
      ${bzFld(t('biz_discount'), '<input type="number" name="discount" min="0" step="0.01" value="0" inputmode="decimal">')}${bzFld(t('biz_due_date'), '<input type="date" name="due">')}</div>
      <div class="bz-li" data-bzli>
        ${bzLineRow(true)}
        <button type="button" class="bz-ad" data-bz="liadd">${ic('plus')} ${tt('إضافة بند', 'Add item')}</button>
        <textarea name="lines" hidden></textarea>
        <div class="bz-li-t"><span>${t('biz_subtotal')}</span><b data-bz="sub" dir="ltr">0</b></div>
      </div>
      ${bzFld(tt('ملاحظة', 'Note'), '<input name="note" maxlength="500">')}
      <div class="bz-sv"><button class="btn p">${t('biz_inv_make')}</button></div>
    </form></details>`;

  /* ---- section 5: customers ---- */
  const custRows = d
    .slice(0, 100)
    .map((a) => {
      const tel = String(a.phone || '').replace(/[^\d+]/g, '');
      return `<li data-q="${esc(((a.name || '') + ' ' + (a.phone || '')).toLowerCase())}"><span class="bz-av">${esc([...String(a.name || '?')][0] || '?')}</span>
        <div class="bz-main"><b>${esc(a.name)}</b><small dir="ltr">${esc(a.phone)}</small></div>
        <div class="bz-cm"><small>${t('biz_joined')}: ${fmtD(a.created_at)}</small><small>${t('biz_last')}: ${a.last_login ? fmtD(a.last_login) : '—'}</small></div>
        ${tel ? `<a class="bz-ib" href="tel:${esc(tel)}" aria-label="${esc(tt('اتصال', 'Call'))}">${ic('call')}</a>` : ''}</li>`;
    })
    .join('');
  const customers = `${bzHead(`${t('biz_cust_t')} (${d.length})`, t('biz_cust_d'))}
    ${bzSearch('bz-cl', d.length)}
    ${d.length ? `<ul class="bz-cl bz-card" id="bz-cl">${custRows}</ul>` : bzEmpty('user', t('biz_cust_t'), tt('لم يسجّل أحد بعد. فعّل «حسابات للعملاء» من الإعدادات.', 'Nobody has signed up yet. Turn on "Customer accounts" in Settings.'))}`;

  /* ---- the frame ---- */
  const segs = [
    ['set', 'gear', tt('الإعدادات', 'Settings'), 0],
    ['team', tbm ? 'grid' : 'users', tbm ? tt('الطاولات', 'Tables') : tt('الفريق', 'Team'), resOn],
    ['cp', 'tag', tt('الخصومات', 'Discounts'), cpOn],
    ['inv', 'receipt', tt('الفواتير', 'Invoices'), live.length],
    ['cu', 'user', tt('العملاء', 'Customers'), d.length]
  ];
  return `<div class="bz">
    ${segs.map(([k, , lab]) => `<input type="radio" class="bz-r" name="bz-sec" id="bzs-${k}" value="${k}" aria-label="${esc(lab)}"${k === sec ? ' checked' : ''}>`).join('')}
    ${hero}
    <nav class="bz-nav" aria-label="${esc(t('tab_biz'))}"><i class="bz-pill"></i>${segs.map(([k, icon, lab, cnt]) => `<label for="bzs-${k}">${ic(icon)}<span>${lab}</span>${cnt ? `<em>${cnt}</em>` : ''}</label>`).join('')}</nav>
    <div class="bz-ps"><section class="bz-p">${settings}</section><section class="bz-p">${team}</section><section class="bz-p">${coupons}</section><section class="bz-p">${invoices}</section><section class="bz-p">${customers}</section></div>
  </div>`;
}

/* one line of a manual invoice: item, quantity, unit price (the three become one "name | qty | price" line in the hidden field) */
function bzLineRow(first) {
  const lf = (cls, lab, inner) => `<label class="bz-lf${cls}"><small>${lab}</small>${inner}</label>`;
  return `<div class="bz-li-r">${lf(' n', tt('البند', 'Item'), `<input data-li="n" maxlength="120"${first ? ' required' : ''} placeholder="${esc(tt('مثال: تنظيف شقة', 'e.g. Cleaning'))}">`)}${lf('', tt('الكمية', 'Qty'), '<input data-li="q" type="number" min="1" max="100000" step="1" value="1" inputmode="numeric">')}${lf('', tt('السعر', 'Price'), '<input data-li="p" type="number" min="0" step="0.01" placeholder="0" inputmode="decimal">')}<button type="button" class="bz-ib d" data-bz="lirm" aria-label="${esc(t('del'))}">${ic('x')}</button></div>`;
}
function bzLines(w) {
  let sub = 0;
  const out = [];
  w.querySelectorAll('.bz-li-r').forEach((r) => {
    const n = r.querySelector('[data-li=n]').value.trim(),
      q = Math.max(1, parseInt(r.querySelector('[data-li=q]').value, 10) || 1),
      p = r.querySelector('[data-li=p]').value.trim();
    if (!n && !p) return;
    out.push(n.replace(/\|/g, '/') + ' | ' + q + ' | ' + (p || '0'));
    sub += q * (Number(p) || 0);
  });
  w.querySelector('textarea[name=lines]').value = out.join('\n');
  const b = w.querySelector('[data-bz=sub]');
  if (b) b.textContent = bzNum(sub);
}

// the section is remembered while the tab is rebuilt (after a save, a switch or a delete)
document.addEventListener('change', (ev) => {
  const r = ev.target;
  if (r && r.classList && r.classList.contains('bz-r')) {
    BIZ_SEC = r.value;
    const w = r.closest('.bz');
    w && w.classList.add('bz-go');
  }
});
// a native label click focuses the hidden radio, which sits at the top of the tab, and the browser then scrolls to centre it:
// tapping a pill while the page was scrolled threw it back to the top. The pill is activated by hand instead (no focus, no scroll).
document.addEventListener('click', (ev) => {
  const l = ev.target && ev.target.closest && ev.target.closest('.bz-nav label[for]');
  const r = l && document.getElementById(l.getAttribute('for'));
  if (!r || !r.classList.contains('bz-r')) return;
  ev.preventDefault();
  if (!r.checked) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
});
document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (!el || !el.closest) return;
  const w = el.closest('[data-bzli]');
  if (w) return bzLines(w);
  if (el.name === 'inv_prefix') {
    const p = el.closest('form') && el.closest('form').querySelector('[data-bz=pfx]');
    if (p) p.textContent = (el.value.trim() || 'INV').toUpperCase() + '-0001';
  } else if (el.dataset && el.dataset.bz === 'flt') {
    BIZ_F[el.dataset.for] = el.value;
    bzFilter(el);
  }
});
document.addEventListener('click', (ev) => {
  const a = ev.target && ev.target.closest && ev.target.closest('a[data-bzs]');   // a link that opens the tab on one section (e.g. an invoice's number)
  if (a) { const m = /#\/app\/site\/([^/?#]+)\/biz/.exec(a.getAttribute('href') || ''); if (m) bizGoto(decodeURIComponent(m[1]), a.dataset.bzs); }
  const b = ev.target && ev.target.closest && ev.target.closest('[data-bz]');
  if (!b) return;
  const k = b.dataset.bz;
  if (k === 'ins') {
    const f = b.closest('.bz-g').querySelector('[name=pay_link]');
    if (!f) return;
    const at = f.selectionStart == null ? f.value.length : f.selectionStart;
    f.setRangeText(b.dataset.v, at, f.selectionEnd == null ? at : f.selectionEnd, 'end');
    f.focus();
  } else if (k === 'liadd' || k === 'lirm') {
    const w = b.closest('[data-bzli]');
    if (!w) return;
    if (k === 'liadd') {
      b.insertAdjacentHTML('beforebegin', bzLineRow(false));
      const rows = w.querySelectorAll('.bz-li-r');
      rows[rows.length - 1].querySelector('[data-li=n]').focus();
    } else {
      const rows = w.querySelectorAll('.bz-li-r');
      if (rows.length > 1) b.closest('.bz-li-r').remove();
      else b.closest('.bz-li-r').querySelectorAll('input').forEach((x) => { x.value = x.dataset.li === 'q' ? '1' : ''; });
    }
    bzLines(w);
  }
});
