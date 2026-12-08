/* ==========================================================================================================
   views/services.js (dash chunk) — extra services around a site:
     1. QR tab on every site: a QR code of the published address, a PNG card to download, a print-ready card
     2. "Domain & email": the customer asks for a domain (default 40) or a business mailbox (default 10) and follows the
        request; staff handle the queue in #/admin/services. Prices come from platform_settings (public.price_domain,
        public.price_email), so they can be changed without a deploy. Requests live in public.service_requests
        (supabase/migrations/20261208000000_service_requests.sql).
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
    (r.data || []).forEach((x) => { const n = parseFloat(x.value); if (isFinite(n) && n >= 0) o[x.key === 'public.price_domain' ? 'domain' : 'email'] = n; });
  } catch (e) {}
  return o;
}
const svMoney = (n) => `${Number(n).toLocaleString(L === 'ar' ? 'ar-LY' : 'en-US', { maximumFractionDigits: 2 })} ${tt('د.ل', 'LYD')}`;
const SV_ST = { new: ['wa', ['جديد', 'New']], in_progress: ['', ['قيد التنفيذ', 'In progress']], done: ['ok', ['تم', 'Done']], rejected: ['er', ['مرفوض', 'Declined']] };
const svChip = (s) => { const x = SV_ST[s] || SV_ST.new; return `<span class="chip ${x[0]}">${tt(x[1][0], x[1][1])}</span>`; };
const svKind = (k) => (k === 'domain' ? tt('دومين', 'Domain') : tt('إيميل', 'Email'));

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
  const html = `<div class="ph"><div><h1>${tt('دومين وإيميل', 'Domain & email')}</h1><p>${tt('اطلب اسم نطاق لموقعك أو بريداً احترافياً باسم نشاطك، ونتولى الترتيب ونتواصل معك.', 'Ask for a domain name for your site or a professional mailbox in your business name, and we arrange it and get in touch.')}</p></div></div>
  <div class="grid sv-g">
    ${card('domain', 'globe', tt('اسم نطاق (دومين)', 'Domain name'), tt('عنوان خاص بك مثل shop.ly يفتح موقعك.', 'Your own address like shop.ly that opens your site.'),
      `<form data-sv="domain"><label>${tt('الدومين المطلوب', 'Domain you want')}</label><input name="wanted" required maxlength="120" dir="ltr" placeholder="mybusiness.ly" autocomplete="off" inputmode="url">
      <label>${tt('الموقع المرتبط', 'Site to connect')}</label><select name="site"><option value="">${tt('بدون ربط الآن', 'Not now')}</option>${opts}</select>${notes}
      <div class="row2" style="margin-top:14px"><button class="btn p">${tt('اطلب الدومين', 'Request the domain')}</button></div></form>`)}
    ${card('email', 'mail', tt('بريد إلكتروني احترافي', 'Business email'), tt('عنوان مثل info@shop.ly بدل بريد عام.', 'An address like info@shop.ly instead of a free mailbox.'),
      `<form data-sv="email"><label>${tt('البريد المطلوب', 'Mailbox you want')}</label><input name="wanted" type="email" required maxlength="120" dir="ltr" placeholder="info@mybusiness.ly" autocomplete="off">
      <label>${tt('الموقع المرتبط', 'Site to connect')}</label><select name="site"><option value="">${tt('بدون ربط الآن', 'Not now')}</option>${opts}</select>${notes}
      <div class="row2" style="margin-top:14px"><button class="btn p">${tt('اطلب البريد', 'Request the mailbox')}</button></div></form>`)}
  </div>
  <h2 class="sv-t">${tt('طلباتي', 'My requests')}</h2>
  ${rows.length ? `<div class="sv-l">${rows.map((r) => `<div class="card sv-r"><span class="sv-i s">${ic(r.kind === 'domain' ? 'globe' : 'mail')}</span><div class="sv-m"><b dir="ltr">${esc(r.wanted)}</b><small>${svKind(r.kind)} · ${svMoney(r.price)} · ${fmtD(r.created_at)}</small>${r.admin_note ? `<p class="sv-n">${esc(r.admin_note)}</p>` : ''}</div>${svChip(r.status)}</div>`).join('')}</div>` : `<div class="empty">${tt('ما عندك طلبات بعد.', 'No requests yet.')}</div>`}`;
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
    toast(tt('وصل طلبك، نتواصل معك قريباً', 'Request received, we will contact you soon'));
    render({ keep: true });
  } catch (x) {
    const m = String((x && (x.code || x.message)) || '');
    toast(/42P01|PGRST205|relation/.test(m) ? tt('الخدمة غير مفعّلة بعد', 'This service is not switched on yet') : /rate_limited/.test(m) ? tt('طلبات كثيرة، حاول بعد قليل', 'Too many requests, try again shortly') : t('err'), 1);
    btn.disabled = false; btn.classList.remove('ld');
  }
});

/* ---------- staff queue ------------------------------------------------------------------------------------------------------- */
async function vAdServices() {
  const [pr, rq] = await Promise.all([svcPrices(), sb.from('service_requests').select('*').order('created_at', { ascending: false }).limit(300)]);
  const rows = rq.data || [];
  const ids = [...new Set(rows.map((r) => r.user_id))];
  const pf = ids.length ? (await sb.from('profiles').select('id,full_name,phone').in('id', ids)).data || [] : [];
  const who = (id) => pf.find((p) => p.id === id) || {};
  const order = { new: 0, in_progress: 1, done: 2, rejected: 3 };
  rows.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || (a.created_at < b.created_at ? 1 : -1));
  const open = rows.filter((r) => r.status === 'new' || r.status === 'in_progress').length;
  const sup = isSuper();
  const prices = `<form class="card sv-pf" data-sv-price><h3>${tt('الأسعار', 'Prices')}</h3><div class="row2"><label>${tt('الدومين', 'Domain')}<input type="number" name="domain" min="0" step="0.5" value="${pr.domain}" ${sup ? '' : 'disabled'}></label><label>${tt('البريد', 'Mailbox')}<input type="number" name="email" min="0" step="0.5" value="${pr.email}" ${sup ? '' : 'disabled'}></label>${sup ? `<button class="btn p">${t('save') || tt('حفظ', 'Save')}</button>` : ''}</div><p class="mut" style="font-size:13px;margin-top:8px">${tt('الأسعار بالدينار الليبي، وتُسجَّل على كل طلب لحظة إنشائه.', 'Prices are in Libyan dinar and are recorded on each request when it is made.')}</p></form>`;
  const body = rows.length ? tbl(
    [tt('الطلب', 'Request'), tt('العميل', 'Customer'), tt('السعر', 'Price'), tt('الحالة', 'Status'), tt('ملاحظة', 'Note')],
    rows.map((r) => {
      const p = who(r.user_id), ph = typeof intlNum === 'function' ? intlNum(p.phone || '') : '';
      return `<tr><td><b dir="ltr">${esc(r.wanted)}</b><br><small>${svKind(r.kind)} · ${fmtD(r.created_at)}</small>${r.notes ? `<br><small class="mut">${esc(r.notes)}</small>` : ''}</td>
      <td>${esc(p.full_name || '—')}${ph ? `<br><a class="more" href="https://wa.me/${esc(ph)}" target="_blank" rel="noopener" dir="ltr">${esc(p.phone)}</a>` : ''}</td>
      <td>${svMoney(r.price)}</td>
      <td><select data-sv-st="${esc(r.id)}">${Object.keys(SV_ST).map((k) => `<option value="${k}" ${k === r.status ? 'selected' : ''}>${tt(SV_ST[k][1][0], SV_ST[k][1][1])}</option>`).join('')}</select></td>
      <td><input data-sv-note="${esc(r.id)}" value="${esc(r.admin_note || '')}" maxlength="500" placeholder="${tt('يظهر للعميل', 'Shown to the customer')}"></td></tr>`;
    })
  ) : `<div class="empty">${tt('لا توجد طلبات.', 'No requests.')}</div>`;
  return `<div class="ph"><div><h1>${tt('دومين وإيميل', 'Domain & email')}</h1><p>${open ? tt(`${open} طلب بانتظار المعالجة`, `${open} request(s) to handle`) : tt('لا طلبات معلّقة', 'Nothing pending')}</p></div></div>${prices}<div style="margin-top:16px">${body}</div>`;
}
document.addEventListener('change', async (e) => {
  const s = e.target.closest && e.target.closest('[data-sv-st],[data-sv-note]');
  if (!s || !isAdm()) return;
  const id = s.dataset.svSt || s.dataset.svNote;
  const row = s.closest('tr');
  const upd = { status: row.querySelector('[data-sv-st]').value, admin_note: row.querySelector('[data-sv-note]').value.trim() || null };
  const r = await sb.from('service_requests').update(upd).eq('id', id);
  if (r.error) return toast(t('err'), 1);
  try { await audit('service_request.update', 'service_requests', { id, status: upd.status }); } catch (x) {}
  toast(t('saved'));
});
document.addEventListener('submit', async (e) => {
  const f = e.target.closest && e.target.closest('form[data-sv-price]');
  if (!f) return;
  e.preventDefault();
  if (!isSuper()) return;
  const fd = Object.fromEntries(new FormData(f)), btn = f.querySelector('button');
  const d = parseFloat(fd.domain), m = parseFloat(fd.email);
  if (!(d >= 0) || !(m >= 0)) return toast(t('err'), 1);
  btn.disabled = true; btn.classList.add('ld');
  const r = await sb.from('platform_settings').upsert([{ key: 'public.price_domain', value: String(d), updated_by: me.id }, { key: 'public.price_email', value: String(m), updated_by: me.id }]);
  btn.disabled = false; btn.classList.remove('ld');
  if (r.error) return toast(t('err'), 1);
  try { await audit('settings.service_prices', 'platform_settings', { domain: d, email: m }); } catch (x) {}
  toast(t('saved'));
});
