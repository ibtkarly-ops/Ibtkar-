/* ==========================================================================================================
   views/services.js (dash chunk) — extra services around a site:
     1. QR tab on every site: a QR code of the published address, a PNG card to download, a print-ready card
     2. "Domain & email": the customer asks for a domain (default 40) or a business mailbox (default 10) and PAYS THE
        PRICE OF THE REQUEST BY BANK TRANSFER before anything is arranged: he uploads the receipt, staff confirm the
        money arrived (#/admin/services), then the request moves to in progress and done. Prices come from
        platform_settings (public.price_domain, public.price_email) and are copied onto each request by the database.
        Requests live in public.service_requests (supabase/migrations/20261208000000_service_requests.sql).
   Forms/buttons here use their own data-sv* attributes so the big legacy handlers in core.js never see them.
   ========================================================================================================== */
Object.assign(T.ar, { tab_qr: 'الباركود' });
Object.assign(T.en, { tab_qr: 'QR code' });

/* ---------- 1. QR tab ------------------------------------------------------------------------------------------------- */
async function qrMake(url) {
  await loadJs('/assets/qrcode.js');
  const q = qrcode(0, 'M');
  q.addData(url);
  q.make();
  return q;
}
const qrLabel = (type) => (type === 'restaurant' ? tt('امسح لعرض القائمة', 'Scan to see the menu') : type === 'store' ? tt('امسح لزيارة المتجر', 'Scan to visit the shop') : tt('امسح لزيارة موقعنا', 'Scan to visit our site'));
async function qrTab(s) {
  const url = s.status === 'published' && s.url ? safeUrl(s.url) : '';
  if (!url) {
    return `<div class="empty"><div class="empty-i">${ic('qr')}</div><h3>${tt('انشر موقعك أولاً', 'Publish your site first')}</h3><p>${tt('رمز QR يشير إلى عنوان موقعك المنشور، فيظهر هنا بعد النشر.', 'The QR code points to your published address, so it appears here once the site is live.')}</p><a class="btn p" href="#/app/site/${s.id}/overview">${t('tab_overview')}</a></div>`;
  }
  const q = await qrMake(url);
  const svg = q.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
  return `<div class="qrx" data-qrx data-url="${esc(url)}" data-slug="${esc(s.slug || '')}" data-name="${esc(s.name)}" data-type="${esc(s.site_type || '')}">
    <div class="card qrx-c"><div class="qrx-box" aria-label="QR">${svg}</div>
      <p class="qrx-l">${qrLabel(s.site_type)}</p><p class="qrx-u" dir="ltr">${esc(url.replace(/^https?:\/\//, ''))}</p></div>
    <div class="qrx-s"><h3>${tt('بطاقة جاهزة للطباعة', 'A card ready to print')}</h3>
      <p class="mut">${tt('ضعها على الطاولات أو الكاونتر أو الواجهة: الزبون يمسح الرمز بكاميرا جواله ويفتح موقعك مباشرة، بدون تطبيق.', 'Put it on tables, the counter or the window: customers scan it with their phone camera and open your site, no app needed.')}</p>
      <div class="row2"><button class="btn p" data-sv-qr="print">${ic('print')}${tt('طباعة البطاقة', 'Print the card')}</button><button class="btn s" data-sv-qr="png">${ic('download')}${tt('تنزيل (PNG)', 'Download (PNG)')}</button><button class="btn s" data-sv-qr="copy">${ic('copy')}${tt('نسخ الرابط', 'Copy link')}</button></div></div></div>`;
}
/* the card is drawn on a canvas (works offline, and is the same image for download and print) */
async function qrCard(url, name, type) {
  const q = await qrMake(url);
  const W = 1080, H = 1500, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (e) {} }
  const font = '"Readex Pro",system-ui,sans-serif';
  const g = x.createLinearGradient(0, 0, W, 560);
  g.addColorStop(0, '#0a1030'); g.addColorStop(1, '#2d3fd6');
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  x.fillStyle = g; x.fillRect(0, 0, W, 520);
  x.textAlign = 'center'; x.direction = L === 'ar' ? 'rtl' : 'ltr';
  x.fillStyle = '#fff'; x.font = `800 84px ${font}`;
  let nm = String(name || ''); while (x.measureText(nm).width > W - 140 && nm.length > 4) nm = nm.slice(0, -2);
  x.fillText(nm === String(name || '') ? nm : nm + '…', W / 2, 270);
  x.fillStyle = 'rgba(220,228,255,.85)'; x.font = `500 46px ${font}`;
  x.fillText(qrLabel(type), W / 2, 372);
  const n = q.getModuleCount(), box = 700, cell = Math.floor(box / (n + 4)), size = cell * (n + 4), ox = (W - size) / 2, oy = 600;
  x.fillStyle = '#fff'; x.fillRect(ox - 30, oy - 30, size + 60, size + 60);
  x.strokeStyle = '#e4e6ef'; x.lineWidth = 4; x.strokeRect(ox - 30, oy - 30, size + 60, size + 60);
  x.fillStyle = '#0a0f24';
  for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect(ox + (k + 2) * cell, oy + (r + 2) * cell, cell, cell);
  x.fillStyle = '#0a0f24'; x.direction = 'ltr'; x.font = `600 44px ${font}`;
  x.fillText(url.replace(/^https?:\/\//, '').replace(/\/$/, ''), W / 2, oy + size + 120);
  x.fillStyle = '#8a92aa'; x.font = `500 32px ${font}`;
  x.fillText('ibtkar.ly', W / 2, H - 70);
  return c;
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest && e.target.closest('[data-sv-qr]');
  if (!b) return;
  const box = b.closest('[data-qrx]');
  if (!box) return;
  const { url, name, type, slug } = box.dataset, act = b.dataset.svQr;
  if (act === 'copy') {
    try { await navigator.clipboard.writeText(url); toast(tt('تم نسخ الرابط', 'Link copied')); } catch (x) { toast(tt('تعذر النسخ', 'Could not copy'), 1); }
    return;
  }
  b.disabled = true; b.classList.add('ld');
  try {
    const c = await qrCard(url, name, type);
    if (act === 'png') {
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      if (!blob) throw new Error('png');
      const href = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = href; a.download = (String(slug || 'site').replace(/[^a-z0-9-]+/gi, '-') || 'site') + '-qr.png';
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 8000);
      toast(tt('تم تنزيل البطاقة', 'Card downloaded'));
    } else {
      const data = c.toDataURL('image/png');
      const w = window.open('', '_blank');
      if (!w) { toast(tt('اسمح بالنوافذ المنبثقة للطباعة', 'Allow pop-ups to print'), 1); return; }
      w.document.write(`<!doctype html><title>QR</title><style>@page{size:A5;margin:0}html,body{margin:0;height:100%}img{width:100%;height:100%;object-fit:contain;display:block}</style><img src="${data}" onload="setTimeout(function(){print()},150)">`);
      w.document.close();
    }
  } catch (x) { toast(tt('تعذر إنشاء البطاقة', 'Could not make the card'), 1); }
  finally { b.disabled = false; b.classList.remove('ld'); }
});

/* ---------- 2. domain & email requests -------------------------------------------------------------------------------------- */
const SV_DEF = { domain: 40, email: 10 };
async function svcPrices() {
  const o = { ...SV_DEF };
  try {
    const r = await sb.from('platform_settings').select('key,value').in('key', ['public.price_domain', 'public.price_email']);
    (r.data || []).forEach((x) => { const n = parseFloat(x.value); if (isFinite(n) && n > 0) o[x.key === 'public.price_domain' ? 'domain' : 'email'] = n; });
  } catch (e) {}
  return o;
}
const svMoney = (n) => `${Number(n).toLocaleString(L === 'ar' ? 'ar-LY' : 'en-US', { maximumFractionDigits: 2 })} ${tt('د.ل', 'LYD')}`;
/* nothing is arranged before it is paid: awaiting_payment -> receipt_sent -> in_progress -> done (see the migration) */
const SV_ST = {
  awaiting_payment: ['wa', ['بانتظار الدفع', 'Awaiting payment']],
  receipt_sent: ['wa', ['الواصل قيد المراجعة', 'Receipt under review']],
  in_progress: ['', ['تم الدفع · قيد التنفيذ', 'Paid · in progress']],
  done: ['ok', ['تم', 'Done']],
  rejected: ['er', ['مرفوض', 'Declined']],
  cancelled: ['', ['ملغي', 'Cancelled']]
};
const svChip = (s) => { const x = SV_ST[s] || SV_ST.awaiting_payment; return `<span class="chip ${x[0]}">${tt(x[1][0], x[1][1])}</span>`; };
const svKind = (k) => (k === 'domain' ? tt('دومين', 'Domain') : tt('إيميل', 'Email'));
Object.assign(T.ar, {
  service_receipt_new: 'واصل دفع جديد لطلب دومين أو إيميل',
  service_paid: 'تم تأكيد دفعك وبدأنا تنفيذ طلبك',
  service_receipt_bad: 'الواصل غير واضح، أعد رفعه من فضلك',
  service_done: 'تم تنفيذ طلبك',
  service_rejected: 'تعذّر تنفيذ طلبك'
});
Object.assign(T.en, {
  service_receipt_new: 'New payment receipt for a domain or email request',
  service_paid: 'Your payment is confirmed and we started your request',
  service_receipt_bad: 'The receipt is not clear, please upload it again',
  service_done: 'Your request is done',
  service_rejected: 'We could not fulfil your request'
});
const SV_ERR = {
  rate_limited: ['محاولات كثيرة، انتظر قليلاً', 'Too many attempts, wait a moment'],
  bad_path: ['تعذّر قبول الملف', 'The file was not accepted'],
  not_found: ['الطلب لم يعد متاحاً للتعديل', 'This request can not be changed any more'],
  no_receipt: ['لا يوجد واصل لتأكيده', 'There is no receipt to confirm'],
  bad_state: ['حالة الطلب تغيّرت، حدّث الصفحة', 'The request changed, refresh the page']
};
const svErr = (e) => { const m = SV_ERR[e]; return m ? tt(m[0], m[1]) : t('err'); };

/* what the customer sees under a request that still has to be paid: the exact amount, the bank details, the receipt upload */
function svPay(r) {
  const row = (k, v, c) => `<div class="pay-r"><span>${t(k)}</span><b dir="ltr">${esc(v)}</b>${c ? `<button type="button" class="btn s sm" data-copy="${esc(v)}" aria-label="${esc(t('pay_copy'))}" title="${esc(t('pay_copy'))}">${ic('copy')}</button>` : ''}</div>`;
  return `<div class="payb sv-pay"><div class="sv-due"><span>${tt('المبلغ المطلوب', 'Amount to pay')}</span><b>${svMoney(r.price)}</b></div>
    <h4>${t('pay_t')}</h4><div class="pay-l">${row('pay_bank', PAY_BANK.bank)}${row('pay_holder', PAY_BANK.holder)}${row('pay_acc', PAY_BANK.acc, 1)}${row('pay_iban', PAY_BANK.iban, 1)}</div>
    <p class="mut">${tt('حوّل المبلغ المذكور بالضبط، ثم ارفع صورة الواصل. نبدأ التنفيذ بعد تأكيد وصول الحوالة.', 'Transfer exactly this amount, then upload a photo of the receipt. We start once the transfer is confirmed.')}</p>
    <div class="row2" style="margin-top:10px;flex-wrap:wrap"><input class="pay-ref" maxlength="120" placeholder="${esc(t('pay_ref'))}"><label class="btn p">${t('pay_up')}<input type="file" hidden accept="image/jpeg,image/png,image/webp,application/pdf" data-sv-rcpt="${esc(r.id)}"></label></div></div>`;
}
function svRow(r) {
  const st = r.status;
  const body = st === 'awaiting_payment' ? svPay(r)
    : st === 'receipt_sent' ? `<p class="sv-w">${ic('receipt')}${tt('وصلنا الواصل، نراجعه ونبدأ التنفيذ فور تأكيد الحوالة.', 'We got your receipt and will start as soon as the transfer is confirmed.')}</p>`
    : '';
  const cancel = st === 'awaiting_payment' || st === 'receipt_sent' ? `<button class="btn s sm" data-sv-cancel="${esc(r.id)}">${tt('إلغاء الطلب', 'Cancel request')}</button>` : '';
  return `<div class="card sv-q" data-svr="${esc(r.id)}" data-st="${esc(st)}"><div class="sv-r"><span class="sv-i s">${ic(r.kind === 'domain' ? 'globe' : 'mail')}</span><div class="sv-m"><b dir="ltr">${esc(r.wanted)}</b><small>${svKind(r.kind)} · ${svMoney(r.price)} · ${fmtD(r.created_at)}</small></div>${svChip(st)}</div>${r.admin_note ? `<p class="sv-n">${esc(r.admin_note)}</p>` : ''}${body}${cancel ? `<div class="row2" style="margin-top:10px">${cancel}</div>` : ''}</div>`;
}

async function vServices() {
  const [pr, mine, sites] = await Promise.all([
    svcPrices(),
    sb.from('service_requests').select('*').order('created_at', { ascending: false }).limit(50),
    sb.from('websites').select('id,name').neq('site_type', 'app').order('name')
  ]);
  const rows = mine.data || [];
  const opts = (sites.data || []).map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
  const card = (kind, icon, title, desc, form) => `<div class="card sv-c"><div class="sv-h"><span class="sv-i">${ic(icon)}</span><div><h3>${title}</h3><p class="mut">${desc}</p></div><b class="sv-p">${svMoney(pr[kind])}</b></div>${form}</div>`;
  const notes = `<label>${tt('ملاحظات (اختياري)', 'Notes (optional)')}</label><textarea name="notes" maxlength="500" rows="2"></textarea>`;
  const html = `<div class="ph"><div><h1>${tt('دومين وإيميل', 'Domain & email')}</h1><p>${tt('اطلب اسم نطاق لموقعك أو بريداً احترافياً باسم نشاطك. تدفع سعر الطلب فقط بتحويل مصرفي، ونبدأ التنفيذ بعد تأكيد الحوالة.', 'Ask for a domain name for your site or a professional mailbox in your business name. You pay only the price of the request by bank transfer, and we start once the transfer is confirmed.')}</p></div></div>
  <div class="grid sv-g">
    ${card('domain', 'globe', tt('اسم نطاق (دومين)', 'Domain name'), tt('عنوان خاص بك مثل shop.ly يفتح موقعك.', 'Your own address like shop.ly that opens your site.'),
      `<form data-sv="domain"><label>${tt('الدومين المطلوب', 'Domain you want')}</label><input name="wanted" required maxlength="120" dir="ltr" placeholder="mybusiness.ly" autocomplete="off" inputmode="url">
      <label>${tt('الموقع المرتبط', 'Site to connect')}</label><select name="site"><option value="">${tt('بدون ربط الآن', 'Not now')}</option>${opts}</select>${notes}
      <div class="row2" style="margin-top:14px"><button class="btn p">${tt('اطلب الدومين', 'Request the domain')} · ${svMoney(pr.domain)}</button></div></form>`)}
    ${card('email', 'mail', tt('بريد إلكتروني احترافي', 'Business email'), tt('عنوان مثل info@shop.ly بدل بريد عام.', 'An address like info@shop.ly instead of a free mailbox.'),
      `<form data-sv="email"><label>${tt('البريد المطلوب', 'Mailbox you want')}</label><input name="wanted" type="email" required maxlength="120" dir="ltr" placeholder="info@mybusiness.ly" autocomplete="off">
      <label>${tt('الموقع المرتبط', 'Site to connect')}</label><select name="site"><option value="">${tt('بدون ربط الآن', 'Not now')}</option>${opts}</select>${notes}
      <div class="row2" style="margin-top:14px"><button class="btn p">${tt('اطلب البريد', 'Request the mailbox')} · ${svMoney(pr.email)}</button></div></form>`)}
  </div>
  <h2 class="sv-t">${tt('طلباتي', 'My requests')}</h2>
  ${rows.length ? `<div class="sv-l">${rows.map(svRow).join('')}</div>` : `<div class="empty">${tt('ما عندك طلبات بعد.', 'No requests yet.')}</div>`}`;
  return shell(SIDE_C(), '#/app/services', html);
}

document.addEventListener('submit', async (e) => {
  const f = e.target.closest && e.target.closest('form[data-sv]');
  if (!f) return;
  e.preventDefault();
  const kind = f.dataset.sv, fd = Object.fromEntries(new FormData(f));
  let wanted = String(fd.wanted || '').trim().toLowerCase();
  if (kind === 'domain') wanted = wanted.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
  const ok = kind === 'domain' ? /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(wanted) : /^[^\s@]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(wanted);
  if (!ok) { toast(kind === 'domain' ? tt('اكتب دومين صحيح مثل mybusiness.ly', 'Enter a valid domain like mybusiness.ly') : tt('اكتب بريداً صحيحاً مثل info@mybusiness.ly', 'Enter a valid address like info@mybusiness.ly'), 1); return; }
  const btn = f.querySelector('button');
  btn.disabled = true; btn.classList.add('ld');
  try {
    const r = await sb.from('service_requests').insert({ kind, wanted, notes: String(fd.notes || '').trim() || null, website_id: fd.site || null });
    if (r.error) throw r.error;
    toast(tt('تم إنشاء الطلب. حوّل المبلغ وارفع الواصل ليبدأ التنفيذ.', 'Request created. Transfer the amount and upload the receipt so we can start.'));
    await render({ keep: true });
    const first = document.querySelector('.sv-q[data-st="awaiting_payment"]');
    if (first && first.scrollIntoView) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch (x) {
    const m = String((x && (x.code || x.message)) || '');
    toast(/42P01|PGRST205|relation/.test(m) ? tt('الخدمة غير مفعّلة بعد', 'This service is not switched on yet') : /rate_limited/.test(m) ? tt('طلبات كثيرة، حاول بعد قليل', 'Too many requests, try again shortly') : t('err'), 1);
    btn.disabled = false; btn.classList.remove('ld');
  }
});

/* receipt upload for a request (own data-sv-rcpt attribute: the legacy receipt handler is for plan orders) */
document.addEventListener('change', async (e) => {
  const i = e.target;
  if (!i.matches || !i.matches('input[data-sv-rcpt]')) return;
  const f = i.files && i.files[0], id = i.dataset.svRcpt, box = i.closest('.payb'), lab = i.closest('label');
  i.value = '';
  if (!f) return;
  if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(f.type) || f.size > 5 * 1024 * 1024 || f.size < 500) return toast(t('pay_bad'), 1);
  lab && lab.classList.add('busy');
  try {
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }[f.type];
    const path = me.id + '/svc-' + id + '-' + Date.now() + '.' + ext;
    const up = await sb.storage.from('payment-receipts').upload(path, f, { contentType: f.type, upsert: false });
    if (up.error) throw up.error;
    const ref = ((box && box.querySelector('.pay-ref')) || {}).value || null;
    const r = await sb.rpc('service_request_receipt', { p_id: id, p_path: path, p_ref: ref });
    if (r.error || !(r.data && r.data.ok)) throw r.error || new Error(r.data && r.data.error);
    toast(t('pay_ok'));
    render({ keep: true });
  } catch (x) {
    console.error(x);
    toast(x && SV_ERR[x.message] ? svErr(x.message) : t('pay_fail'), 1);
  } finally { lab && lab.classList.remove('busy'); }
});
document.addEventListener('click', async (e) => {
  const b = e.target.closest && e.target.closest('[data-sv-cancel]');
  if (!b) return;
  if (!window.confirm(tt('إلغاء هذا الطلب؟', 'Cancel this request?'))) return;
  b.disabled = true;
  const r = await sb.rpc('service_request_cancel', { p_id: b.dataset.svCancel });
  if (r.error || !(r.data && r.data.ok)) { b.disabled = false; return toast(svErr(r.data && r.data.error), 1); }
  toast(tt('تم إلغاء الطلب', 'Request cancelled'));
  render({ keep: true });
});

/* ---------- staff queue ------------------------------------------------------------------------------------------------------- */
const SV_ORDER = { receipt_sent: 0, in_progress: 1, awaiting_payment: 2, done: 3, rejected: 4, cancelled: 5 };
async function vAdServices() {
  const [pr, rq] = await Promise.all([svcPrices(), sb.from('service_requests').select('*').order('created_at', { ascending: false }).limit(300)]);
  const rows = rq.data || [];
  const ids = [...new Set(rows.map((r) => r.user_id))];
  const pf = ids.length ? (await sb.from('profiles').select('id,full_name,phone').in('id', ids)).data || [] : [];
  const who = (id) => pf.find((p) => p.id === id) || {};
  rows.sort((a, b) => (SV_ORDER[a.status] ?? 9) - (SV_ORDER[b.status] ?? 9) || (a.created_at < b.created_at ? 1 : -1));
  const review = rows.filter((r) => r.status === 'receipt_sent').length, doing = rows.filter((r) => r.status === 'in_progress').length;
  const sup = isSuper();
  const prices = `<form class="card sv-pf" data-sv-price><h3>${tt('الأسعار', 'Prices')}</h3><div class="row2"><label>${tt('الدومين', 'Domain')}<input type="number" name="domain" min="1" step="0.5" value="${pr.domain}" ${sup ? '' : 'disabled'}></label><label>${tt('البريد', 'Mailbox')}<input type="number" name="email" min="1" step="0.5" value="${pr.email}" ${sup ? '' : 'disabled'}></label>${sup ? `<button class="btn p">${t('save') || tt('حفظ', 'Save')}</button>` : ''}</div><p class="mut" style="font-size:13px;margin-top:8px">${tt('الأسعار بالدينار الليبي، وتُسجَّل على كل طلب لحظة إنشائه، والعميل يدفع هذا السعر فقط.', 'Prices are in Libyan dinar and are recorded on each request when it is made; the customer pays exactly that.')}</p></form>`;
  const act = (a, cls, label) => `<button class="btn ${cls} sm" data-sv-act="${a}">${label}</button>`;
  const card = (r) => {
    const p = who(r.user_id), ph = typeof intlNum === 'function' ? intlNum(p.phone || '') : '', st = r.status;
    const btns = st === 'receipt_sent' ? act('confirm', 'p', tt('تأكيد استلام', 'Confirm receipt of') + ' ' + svMoney(r.price)) + act('bad_receipt', 's', tt('الواصل غير واضح', 'Receipt unclear')) + act('reject', 's', tt('رفض', 'Decline'))
      : st === 'in_progress' ? act('done', 'p', tt('تم التنفيذ', 'Mark as done')) + act('reject', 's', tt('رفض (استرجاع يدوي)', 'Decline (refund by hand)'))
      : st === 'awaiting_payment' ? act('reject', 's', tt('رفض', 'Decline')) : '';
    const rc = r.receipt_path ? `<button class="btn s sm" data-rcview="${esc(r.receipt_path)}">${ic('receipt')}${t('pay_view')}</button>${r.pay_ref ? `<small dir="ltr" class="mut">${esc(r.pay_ref)}</small>` : ''}` : '';
    return `<div class="card sv-q" data-svr="${esc(r.id)}" data-st="${esc(st)}"><div class="sv-r"><span class="sv-i s">${ic(r.kind === 'domain' ? 'globe' : 'mail')}</span><div class="sv-m"><b dir="ltr">${esc(r.wanted)}</b><small>${svKind(r.kind)} · ${fmtD(r.created_at)}</small></div><b class="sv-p">${svMoney(r.price)}</b>${svChip(st)}</div>
      <div class="sv-who">${esc(p.full_name || '—')}${ph ? ` · <a class="more" href="https://wa.me/${esc(ph)}" target="_blank" rel="noopener" dir="ltr">${esc(p.phone)}</a>` : ''}${r.paid_at ? ` · <span class="mut">${tt('دُفع', 'Paid')} ${fmtD(r.paid_at)}</span>` : ''}</div>
      ${r.notes ? `<p class="sv-n">${esc(r.notes)}</p>` : ''}${rc ? `<div class="row2" style="margin-top:8px">${rc}</div>` : ''}
      ${['done', 'rejected', 'cancelled'].includes(st) ? (r.admin_note ? `<p class="sv-n">${esc(r.admin_note)}</p>` : '') : `<input data-sv-note maxlength="500" value="${esc(r.admin_note || '')}" placeholder="${tt('ملاحظة تظهر للعميل', 'Note shown to the customer')}" style="margin-top:10px"><div class="row2" style="margin-top:10px;flex-wrap:wrap">${btns}</div>`}</div>`;
  };
  const body = rows.length ? `<div class="sv-l">${rows.map(card).join('')}</div>` : `<div class="empty">${tt('لا توجد طلبات.', 'No requests.')}</div>`;
  return `<div class="ph"><div><h1>${tt('دومين وإيميل', 'Domain & email')}</h1><p>${review || doing ? tt(`${review} واصل بانتظار المراجعة · ${doing} قيد التنفيذ`, `${review} receipt(s) to review · ${doing} in progress`) : tt('لا طلبات معلّقة', 'Nothing pending')}</p></div></div>${prices}<div style="margin-top:16px">${body}</div>`;
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest && e.target.closest('[data-sv-act]');
  if (!b || !isAdm()) return;
  const box = b.closest('[data-svr]'), act = b.dataset.svAct, note = (box.querySelector('[data-sv-note]') || {}).value || '';
  if (act === 'reject' && !window.confirm(box.dataset.st === 'in_progress' ? tt('رفض طلب مدفوع؟ استرجاع المبلغ للعميل يتم يدوياً.', 'Decline a paid request? Any refund is made by hand.') : tt('رفض هذا الطلب؟', 'Decline this request?'))) return;
  if (act === 'bad_receipt' && !note.trim()) { toast(tt('اكتب للعميل سبب عدم قبول الواصل', 'Tell the customer why the receipt was not accepted'), 1); return; }
  b.disabled = true; b.classList.add('ld');
  const r = await sb.rpc('service_request_review', { p_id: box.dataset.svr, p_action: act, p_note: note.trim() || null });
  if (r.error || !(r.data && r.data.ok)) { b.disabled = false; b.classList.remove('ld'); return toast(svErr(r.data && r.data.error), 1); }
  toast(t('saved'));
  render({ keep: true });
});
document.addEventListener('submit', async (e) => {
  const f = e.target.closest && e.target.closest('form[data-sv-price]');
  if (!f) return;
  e.preventDefault();
  if (!isSuper()) return;
  const fd = Object.fromEntries(new FormData(f)), btn = f.querySelector('button');
  const d = parseFloat(fd.domain), m = parseFloat(fd.email);
  if (!(d > 0) || !(m > 0)) return toast(t('err'), 1);
  btn.disabled = true; btn.classList.add('ld');
  const r = await sb.from('platform_settings').upsert([{ key: 'public.price_domain', value: String(d), updated_by: me.id }, { key: 'public.price_email', value: String(m), updated_by: me.id }]);
  btn.disabled = false; btn.classList.remove('ld');
  if (r.error) return toast(t('err'), 1);
  try { await audit('settings.service_prices', 'platform_settings', { domain: d, email: m }); } catch (x) {}
  toast(t('saved'));
});
