/* ==========================================================================================================
   views/inbox.js (dash chunk) — the admin inbox (#/admin/inbox): everything that is waiting for staff, in one place.
   It only READS and links: every confirmation still happens on its own page (subscriptions, payments, domain & email,
   change requests), where the checked database functions are. If one source cannot be read the page says so instead of
   pretending it is empty.
   Needs your action  = a receipt was uploaded and nobody confirmed it yet, or the AI left an edit for you to price.
   Waiting for the customer = the customer has not paid yet (nothing to do, shown so you can chase them).
   ========================================================================================================== */
const IB_AGO = (d) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));
  if (!isFinite(m)) return '';
  if (m < 60) return tt(`منذ ${m || 1} د`, `${m || 1}m ago`);
  if (m < 1440) return tt(`منذ ${Math.floor(m / 60)} س`, `${Math.floor(m / 60)}h ago`);
  return tt(`منذ ${Math.floor(m / 1440)} يوم`, `${Math.floor(m / 1440)}d ago`);
};
/** how many things wait for staff right now (the dashboard tile); null when it could not be counted */
async function inboxCount() {
  try {
    const n = (q) => q.then((r) => (r.error ? Promise.reject(r.error) : r.count || 0));
    const c = (t, f) => n(f(sb.from(t).select('id', { count: 'exact', head: true })));
    const [a, b, d, e] = await Promise.all([
      c('subscription_orders', (q) => q.eq('status', 'pending').not('receipt_path', 'is', null)),
      c('site_payments', (q) => q.eq('status', 'pending')),
      c('service_requests', (q) => q.eq('status', 'receipt_sent')),
      c('modification_requests', (q) => q.eq('kind', 'ai').eq('status', 'analyzing'))
    ]);
    return a + b + d + e;
  } catch (e) { return null; }
}
async function vAdInbox() {
  const bad = [];
  const get = async (name, p) => { try { const r = await p; if (r.error) throw r.error; return r.data || []; } catch (e) { bad.push(name); return []; } };
  const [orders, pays, svcs, edits, tickets, plans] = await Promise.all([
    get(tt('الاشتراكات', 'Subscriptions'), sb.from('subscription_orders').select('*,profiles(full_name)').eq('status', 'pending').order('created_at', { ascending: true }).limit(100)),
    get(tt('حوالات المواقع', 'Site payments'), sb.from('site_payments').select('*').eq('status', 'pending').order('created_at', { ascending: true }).limit(100)),
    get(tt('دومين وإيميل', 'Domain & email'), sb.from('service_requests').select('*').in('status', ['receipt_sent', 'awaiting_payment']).order('created_at', { ascending: true }).limit(100)),
    get(tt('طلبات التعديل', 'Change requests'), sb.from('modification_requests').select('id,description,status,final_price,estimated_price,website_id,user_id,created_at,kind').eq('kind', 'ai').in('status', ['analyzing', 'approved']).order('created_at', { ascending: true }).limit(100)),
    get(tt('التذاكر', 'Tickets'), sb.from('support_tickets').select('id').neq('status', 'closed').limit(500)),
    get('plans', sb.from('plans').select('*'))
  ]);
  const uids = [...new Set([...pays.map((p) => p.customer_id), ...svcs.map((s) => s.user_id), ...edits.map((e) => e.user_id)].filter(Boolean))];
  const sids = [...new Set([...pays.map((p) => p.website_id), ...edits.map((e) => e.website_id)].filter(Boolean))];
  const [pf, ws] = await Promise.all([
    uids.length ? get('profiles', sb.from('profiles').select('id,full_name').in('id', uids)) : [],
    sids.length ? get('websites', sb.from('websites').select('id,name').in('id', sids)) : []
  ]);
  const who = (id) => ((pf.find((p) => p.id === id) || {}).full_name) || '—';
  const site = (id) => ((ws.find((w) => w.id === id) || {}).name) || '';
  const plan = (id) => { const p = plans.find((x) => x.id === id); return p && typeof planName === 'function' ? planName(p) : ''; };
  const money = (n, cur) => (!cur || cur === 'LYD' ? fmtLYD(n) : `${Number(n)} ${esc(cur)}`);

  const act = [], wait = [];
  orders.forEach((o) => {
    const row = { k: tt('اشتراك', 'Plan'), who: o.profiles && o.profiles.full_name || '—', what: [plan(o.plan_id), o.kind === 'switch' ? tt('تغيير باقة', 'switch') : ''].filter(Boolean).join(' · '), amt: money(o.total), at: o.created_at, href: '#/admin/subs' };
    (o.receipt_path ? act : wait).push(row);
  });
  pays.forEach((p) => act.push({ k: p.modification_id ? tt('دفع تعديل', 'Edit payment') : tt('حوالة موقع', 'Site payment'), who: who(p.customer_id), what: site(p.website_id), amt: money(p.amount_received, p.currency), at: p.created_at, href: '#/admin/payments' }));
  svcs.forEach((s) => {
    const row = { k: s.kind === 'email' ? tt('إيميل', 'Email') : tt('دومين', 'Domain'), who: who(s.user_id), what: s.wanted || '', amt: money(s.price), at: s.created_at, href: '#/admin/services' };
    (s.status === 'receipt_sent' ? act : wait).push(row);
  });
  edits.forEach((e) => {
    const row = { k: tt('تعديل', 'Edit'), who: who(e.user_id), what: `${site(e.website_id)}${site(e.website_id) ? ' — ' : ''}${String(e.description || '').replace(/\n\n\[صور مرفقة[^\]]*\]\s*$/, '').slice(0, 70)}`, amt: Number(e.final_price) > 0 ? money(e.final_price) : '', at: e.created_at, href: '#/admin/requests' };
    if (e.status === 'analyzing') { row.k = tt('تعديل يحتاج تسعيرك', 'Edit to price'); act.push(row); }
    else if (Number(e.final_price) > 0) wait.push(row);
  });

  const li = (r, hot) => `<a class="ib-r${hot ? ' hot' : ''}" href="${r.href}"><span class="chip ${hot ? 'wa' : ''}">${esc(r.k)}</span><span class="ib-w"><b>${esc(r.who)}</b><small>${esc(r.what)}</small></span><span class="ib-a">${r.amt || ''}</span><small class="ib-t">${IB_AGO(r.at)}</small>${ic('chev')}</a>`;
  const sect = (title, rows, hot, empty) => `<section class="card ib-s"><h3>${title}${rows.length ? ` <span class="chip ${hot ? 'wa' : ''}">${rows.length}</span>` : ''}</h3>${rows.length ? `<div class="ib-l">${rows.map((r) => li(r, hot)).join('')}</div>` : `<p class="ib-e">${empty}</p>`}</section>`;
  const tiles = [
    [act.length, tt('تنتظر قرارك', 'Need your action'), '#/admin/inbox', 'bell'],
    [wait.length, tt('بانتظار دفع العميل', 'Waiting for payment'), '#/admin/inbox', 'wallet'],
    [tickets.length, tt('تذاكر مفتوحة', 'Open tickets'), '#/admin/tickets', 'chat']
  ].map(([n, l, h, i]) => `<a class="${n && h === '#/admin/inbox' && i === 'bell' ? 'hot' : ''}" href="${h}"><b>${n}</b><span>${l}</span>${ic(i)}</a>`).join('');
  const warn = bad.length ? `<div class="card ib-warn" role="alert">${tt('تعذّر تحميل:', 'Could not load:')} <b>${bad.map(esc).join('، ')}</b> — ${tt('الأرقام أدناه ناقصة.', 'the numbers below are incomplete.')}</div>` : '';
  return shell(SIDE_A(), '#/admin/inbox',
    `<div class="ph"><h1>${tt('صندوق الإدارة', 'Admin inbox')}</h1><p style="color:var(--tx2);margin:6px 0 0">${tt('كل ما ينتظر قرارك في مكان واحد. الأقدم أولاً، والتأكيد يتم من صفحة كل بند.', 'Everything waiting for you in one place. Oldest first; each item is confirmed on its own page.')}</p></div>
    ${warn}<div class="att" style="grid-template-columns:repeat(3,minmax(0,1fr))">${tiles}</div>
    ${sect(tt('تنتظر قرارك', 'Needs your action'), act.sort((a, b) => (a.at < b.at ? -1 : 1)), true, bad.length ? tt('لا شيء ظاهر (وبعض المصادر لم تُحمَّل).', 'Nothing shown (some sources did not load).') : tt('لا شيء ينتظرك الآن ✓', 'Nothing is waiting for you ✓'))}
    ${sect(tt('بانتظار دفع العميل', 'Waiting for the customer to pay'), wait.sort((a, b) => (a.at < b.at ? -1 : 1)), false, tt('لا طلبات غير مدفوعة.', 'No unpaid requests.'))}`);
}
