/* ==========================================================================================================
   views/assistants.js (dash chunk) — "Smart assistants": Claude / ChatGPT linked to the account over MCP, to ask about the business.
     Customer page  #/app/assistants    one link per assistant (read only, or read + edit drafts; phone numbers hidden unless allowed),
                                        ready-made questions (tap to copy), the last calls (tool name + time only), how to connect.
     Admin page     #/admin/assistants  who linked what, usage, revoke.
   Every rule (paid plan, the switch public.svc_assistants, limits) lives in SQL: supabase/migrations/20261211000000_assistant_links.sql,
   and the server is supabase/functions/mcp. This file only shows and asks. The link is a secret: it is shown once, kept in this tab's
   memory only, and dropped when the page is left.
   ========================================================================================================== */
const AS = { fresh: {} };
addEventListener('hashchange', () => { if (!/^#\/app\/assistants/.test(location.hash)) AS.fresh = {}; });

const AS_TOOLS = {
  list_sites: ['عرض المواقع', 'List sites'], list_all_sites: ['كل المواقع', 'All sites'], account_overview: ['الباقة والحساب', 'Plan and account'],
  site_stats: ['رحلة الزوار', 'Visitor journey'], sales_summary: ['ملخص المبيعات', 'Sales summary'], list_orders: ['الطلبات', 'Orders'],
  list_bookings: ['الحجوزات', 'Bookings'], list_customers: ['العملاء', 'Customers'], list_invoices: ['الفواتير', 'Invoices'],
  list_coupons: ['أكواد الخصم', 'Discount codes'], stock_levels: ['المخزون', 'Stock'], get_site: ['قراءة صفحة', 'Read a page'],
  create_site: ['إنشاء صفحة (مسودة)', 'Create a page (draft)'], edit_site: ['تعديل صفحة (مسودة)', 'Edit a page (draft)'],
  update_site: ['استبدال صفحة (مسودة)', 'Replace a page (draft)']
};
/* the same questions the MCP server offers as prompts (supabase/functions/mcp/logic.ts); a test keeps the two lists identical */
const AS_Q = [
  { id: 'weekly_report', ar: 'أعطني تقريراً مختصراً عن نشاطي آخر 7 أيام: عدد الطلبات والمبيعات مقارنة بالأسبوع الذي قبله، وأكثر الأصناف مبيعاً، وأي شي يحتاج انتباهي.', en: 'Give me a short report on my business for the last 7 days: orders and sales compared with the week before, best-selling items, and anything that needs my attention.' },
  { id: 'sales_compare', ar: 'قارن مبيعاتي في آخر 30 يوماً بالـ30 يوماً التي قبلها، واشرح لي سبب الفرق إن وُجد.', en: 'Compare my sales over the last 30 days with the 30 days before and explain what changed.' },
  { id: 'where_customers_drop', ar: 'وين يخسر موقعي زواره؟ حلّل رحلة الزوار من الدخول إلى إرسال الطلب، وقل لي أضعف خطوة واقترح تحسيناً واحداً.', en: 'Where does my site lose visitors? Analyse the journey from visit to order, name the weakest step and suggest one fix.' },
  { id: 'best_sellers', ar: 'ما أكثر 5 أصناف مبيعاً عندي آخر 30 يوماً، وكم تمثّل من إجمالي المبيعات؟', en: 'What are my 5 best-selling items over the last 30 days and how much of my revenue do they make?' },
  { id: 'open_orders', ar: 'ما الطلبات الجديدة التي لم أعالجها بعد؟ لخّصها لي مع مجموع قيمتها.', en: 'Which new orders have I not handled yet? Summarise them with their total value.' },
  { id: 'bookings_today', ar: 'ما هي حجوزاتي اليوم وغداً؟ رتّبها بالوقت ونبّهني على غير المؤكَّد منها.', en: 'What bookings do I have today and tomorrow? Order them by time and flag the unconfirmed ones.' },
  { id: 'unpaid_invoices', ar: 'أي فواتير لسا غير مدفوعة أو مدفوعة جزئياً؟ كم المتبقي الإجمالي ومن المتأخر عن موعده؟', en: 'Which invoices are unpaid or partly paid? What is the total outstanding and which are overdue?' },
  { id: 'low_stock', ar: 'أي أصناف قاربت على النفاد أو نفدت؟ رتّبها من الأخطر.', en: 'Which items are low or out of stock? Order them by urgency.' },
  { id: 'new_customers', ar: 'كم عميل جديد سجّل عندي مؤخراً، ومن أكثر عملائي طلباً؟', en: 'How many new customers signed up recently, and who orders the most?' },
  { id: 'coupons_review', ar: 'راجع كوبونات الخصم عندي: أيها الأكثر استخداماً، وأيها يجب أن أوقفه؟', en: 'Review my discount codes: which are used the most and which should I stop?' },
  { id: 'plan_usage', ar: 'كم استهلكت من باقتي هذا الشهر (المواقع والتعديلات)؟ وهل عندي طلبات تنتظر الدفع؟', en: 'How much of my plan have I used this month (sites and edits)? Do I have anything waiting for payment?' },
  { id: 'improve_site', edit: 1, ar: 'اقرأ مسودة موقعي واقترح 3 تحسينات، ثم طبّق التي أختارها كمسودة فقط.', en: 'Read my site draft and suggest 3 improvements; then apply the one I choose as a draft only.' }
];

const asKind = (k) => (k === 'claude' ? { n: 'Claude', i: 'sparkle', c: 'cl' } : k === 'chatgpt' ? { n: 'ChatGPT', i: 'chat', c: 'gp' } : { n: tt('مساعد آخر', 'Another assistant'), i: 'link', c: 'ot' });
const asUrl = (tok) => `${SB_URL}/functions/v1/mcp?k=${tok}`;
const asTool = (n) => { const x = AS_TOOLS[n]; return x ? tt(x[0], x[1]) : String(n || ''); };
const asNum = (n) => Number(n || 0).toLocaleString(L === 'ar' ? 'ar-LY' : 'en-US');
const asAgo = (d) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));
  if (!isFinite(m)) return '';
  if (m < 1) return tt('الآن', 'just now');
  if (m < 60) return tt(`منذ ${m} د`, `${m}m ago`);
  if (m < 1440) return tt(`منذ ${Math.floor(m / 60)} س`, `${Math.floor(m / 60)}h ago`);
  return tt(`منذ ${Math.floor(m / 1440)} يوم`, `${Math.floor(m / 1440)}d ago`);
};
const AS_ERR = {
  assistants_soon: ['الخدمة مقفلة حالياً', 'The service is closed for now'],
  assistants_upgrade: ['تحتاج باقة مدفوعة لتفعيلها', 'You need a paid plan to switch it on'],
  assistants_inactive: ['الحساب غير نشط', 'The account is not active'],
  assistants_unavailable: ['الخدمة غير متاحة الآن', 'The service is not available now'],
  no_link: ['هذا الرابط لم يعد موجوداً', 'This link no longer exists'],
  not_authenticated: ['سجّل الدخول من جديد', 'Please sign in again']
};
const asErr = (x) => { const m = String((x && (x.message || x.code)) || x || ''); const k = Object.keys(AS_ERR).find((e) => m.includes(e)); return k ? tt(AS_ERR[k][0], AS_ERR[k][1]) : t('err'); };
const asMissing = (x) => /PGRST202|42883|schema cache|find the function/i.test(String((x && (x.code + ' ' + x.message)) || ''));
async function asCopy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
  try {
    const a = document.createElement('textarea');
    a.value = text; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;opacity:0;top:0';
    document.body.append(a); a.select(); a.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy'); a.remove(); return ok;
  } catch (e) { return false; }
}

/* ---------- pieces ----------------------------------------------------------------------------------------------------------- */
const asScopeHint = (edit) => (edit
  ? tt('يقدر ينشئ ويعدّل مسودات صفحات موقعك فقط. النشر يبقى من لوحتك أنت.', 'It can create and edit page drafts only. Publishing always stays in your dashboard.')
  : tt('يقرأ بياناتك ولا يغيّر أي شي.', 'It reads your data and changes nothing.'));
function asSeg(edit, off) {
  const b = (v, on, label) => `<button type="button" role="radio" aria-checked="${on}" data-as-scope="${v}" ${off ? 'disabled' : ''}>${label}</button>`;
  return `<div class="as-seg" style="--i:${edit ? 1 : 0}" role="radiogroup" aria-label="${esc(tt('الصلاحية', 'Permission'))}">${b('read', !edit, tt('قراءة فقط', 'Read only'))}${b('edit', !!edit, tt('قراءة + مسودات', 'Read + drafts'))}</div>
    <p class="mut as-hint" data-as-hint>${asScopeHint(edit)}</p>`;
}
const asPhones = (on, off) => `<label class="as-sw"><input type="checkbox" data-as-phones ${on ? 'checked' : ''} ${off ? 'disabled' : ''}><i></i><span>${tt('إظهار أرقام هواتف العملاء كاملة', 'Show customers’ phone numbers in full')}</span></label>`;
function asSteps(k) {
  const L1 = tt('أنشئ الرابط من الأعلى وانسخه.', 'Create the link above and copy it.');
  const S = {
    claude: [L1, tt('في Claude: الإعدادات ← الموصلات (Connectors) ← إضافة موصل مخصص.', 'In Claude: Settings → Connectors → Add custom connector.'),
      tt('الصق الرابط وسمّه «ابتكار»، ثم اضغط إضافة وبعدها اتصال.', 'Paste the link, name it “Ibtikar”, then press Add and Connect.'),
      tt('افتح محادثة جديدة، فعّل أدوات ابتكار من قائمة الأدوات، واسأله.', 'Open a new chat, switch the Ibtikar tools on from the tools menu, and ask.')],
    chatgpt: [L1, tt('من موقع ChatGPT على الويب: الإعدادات ← فعّل وضع المطوّر (Developer mode) ← أضف خادم MCP مخصصاً.', 'On the ChatGPT website: Settings → turn on Developer mode → add a custom MCP server.'),
      tt('الصق الرابط واختر «بدون مصادقة» (No authentication).', 'Paste the link and choose “No authentication”.'),
      tt('فعّل الموصل داخل المحادثة واسأله.', 'Turn the connector on inside the chat and ask.')],
    other: [L1, tt('في أي مساعد يدعم خوادم MCP البعيدة (Streamable HTTP): أضف موصلاً مخصصاً بهذا الرابط وبدون مصادقة.', 'In any assistant that supports remote MCP servers (Streamable HTTP): add a custom connector with this link and no authentication.'),
      tt('اسأله عن مبيعاتك وطلباتك.', 'Ask it about your sales and orders.')]
  }[k] || [];
  const note = k === 'chatgpt'
    ? tt('ChatGPT يحتاج اشتراكاً مدفوعاً عندهم، وبعض باقاتهم لا تسمح بالتعديل.', 'ChatGPT needs a paid plan on their side, and some of their plans do not allow editing.')
    : tt('أسماء القوائم قد تختلف قليلاً بين نسخة وأخرى.', 'Menu names can differ slightly between versions.');
  return `<ol class="as-steps">${S.map((x) => `<li>${x}</li>`).join('')}</ol><p class="mut as-note">${note}</p>`;
}
function asCard(k, link, s) {
  const K = asKind(k), open = s.access === 'ok', fresh = AS.fresh[k], edit = link ? link.scope === 'edit' : false;
  const chips = link ? `<div class="as-ch"><span class="chip ${edit ? 'wa' : 'ok'}">${edit ? tt('قراءة + مسودات', 'Read + drafts') : tt('قراءة فقط', 'Read only')}</span>
      <span class="chip">${link.show_phones ? tt('الأرقام ظاهرة', 'Numbers visible') : tt('الأرقام مخفية', 'Numbers hidden')}</span>
      <span class="chip">${asNum(link.calls)} ${tt('استعلام', 'calls')}</span><span class="chip">${link.last_used ? tt('آخر استخدام ', 'Last used ') + asAgo(link.last_used) : tt('لم يُستخدم بعد', 'Not used yet')}</span></div>` : '';
  const controls = open
    ? `${asSeg(edit, false)}${asPhones(link ? link.show_phones : false, false)}
       <div class="row2 as-bt">${link
         ? `<button class="btn s sm" data-as="renew">${ic('refresh')}${tt('رابط جديد', 'New link')}</button><button class="btn d sm" data-as="revoke">${ic('trash')}${tt('إلغاء الربط', 'Unlink')}</button>`
         : `<button class="btn p" data-as="create">${ic('link')}${tt('إنشاء رابط الربط', 'Create the link')}</button>`}</div>`
    : link ? `<div class="row2 as-bt"><button class="btn d sm" data-as="revoke">${ic('trash')}${tt('إلغاء الربط', 'Unlink')}</button></div><p class="mut as-hint">${tt('الخدمة متوقفة حالياً، لكن يمكنك إلغاء الربط دائماً.', 'The service is paused now, but you can always unlink.')}</p>` : '';
  const box = fresh ? `<div class="as-new" data-as-new><b>${ic('lock')}${tt('رابطك الخاص: يظهر الآن فقط', 'Your private link: shown only now')}</b>
      <div class="as-url"><code dir="ltr">${esc(fresh)}</code><button type="button" class="btn p sm" data-as-copy>${ic('copy')}${tt('نسخ', 'Copy')}</button></div>
      <p class="mut">${tt('الرابط مثل كلمة السر: لا ترسله لأحد. لو ضاع أنشئ رابطاً جديداً (يوقف القديم).', 'The link is like a password: do not share it. If you lose it, make a new one (it stops the old one).')}</p>
      ${asSteps(k)}<div class="row2"><button type="button" class="btn s sm" data-as-done>${ic('check')}${tt('تم، نسخت الرابط', 'Done, I copied it')}</button></div></div>` : '';
  return `<section class="card as-c ${K.c}" data-as-kind="${k}" data-as-linked="${link ? 1 : 0}">
    <div class="as-h"><span class="as-lg">${ic(K.i)}</span><div class="as-t"><h3>${esc(K.n)}</h3><small>${link ? tt('مربوط بحسابك', 'Linked to your account') : tt('غير مربوط', 'Not linked')}</small></div>${link ? `<span class="chip ok as-on"><i></i>${tt('مفعّل', 'On')}</span>` : ''}</div>
    ${chips}${box}${controls}</section>`;
}
const AS_ACC = { ok: ['ok', 'مفعّلة', 'Active'], soon: ['wa', 'قريباً', 'Coming soon'], upgrade: ['wa', 'تحتاج باقة مدفوعة', 'Needs a paid plan'], inactive: ['er', 'الحساب غير نشط', 'Account not active'] };

async function vAssistants() {
  const [st, ac] = await Promise.all([sb.rpc('assistant_status'), sb.rpc('assistant_activity', { p_limit: 12 })]);
  const side = SIDE_C();
  if (st.error || !st.data) {
    return shell(side, '#/app/assistants', asMissing(st.error)
      ? soonCard(tt('المساعدات الذكية', 'Smart assistants'), tt('الخدمة قيد التجهيز. سنُعلمك فور إطلاقها.', 'The service is being prepared. We will tell you when it launches.'))
      : `<div class="empty"><div class="empty-i er">${ic('bolt')}</div><h3>${t('err')}</h3><div class="row2 c"><button class="btn p" data-act="retry">${t('retry')}</button></div></div>`);
  }
  const s = st.data, acc = AS_ACC[s.access] || AS_ACC.soon, links = Array.isArray(s.links) ? s.links : [], by = (k) => links.find((l) => l.kind === k);
  const items = (ac.data && Array.isArray(ac.data.items)) ? ac.data.items : [];
  const gate = s.access === 'ok' ? ''
    : s.access === 'upgrade'
      ? `<div class="card as-gate asb"><span class="as-gi">${ic('wallet')}</span><div><h3>${tt('متاحة للباقات المدفوعة', 'Available on paid plans')}</h3><p class="mut">${tt('اشترك في باقة لتفعيل الربط، ويمكنك بعدها ربط Claude أو ChatGPT بحسابك.', 'Subscribe to a plan to switch linking on, then link Claude or ChatGPT to your account.')}</p></div><a class="btn p" href="#/app/billing">${tt('اختر باقة', 'Choose a plan')}</a></div>`
      : s.access === 'inactive'
        ? `<div class="card as-gate asb"><span class="as-gi">${ic('lock')}</span><div><h3>${tt('الحساب غير نشط', 'Your account is not active')}</h3><p class="mut">${tt('تواصل مع الدعم لإعادة تفعيله.', 'Contact support to get it back.')}</p></div><a class="btn p" href="#/app/support">${tt('الدعم', 'Support')}</a></div>`
        : `<div class="card as-gate asb"><span class="as-gi">${ic('sparkle')}</span><div><h3>${tt('قريباً', 'Coming soon')}</h3><p class="mut">${tt('الخدمة مقفلة حالياً. نُعلمك فور فتحها لحسابك.', 'The service is closed for now. We will tell you as soon as it opens for you.')}</p></div></div>`;
  const demo = `<div class="as-demo" aria-hidden="true"><small class="as-ex">${tt('مثال توضيحي', 'Illustrative example')}</small>
      <div class="as-b u">${tt('كم كانت مبيعاتي هالأسبوع؟', 'How were my sales this week?')}</div>
      <div class="as-tool">${ic('bolt')}<span>sales_summary</span></div>
      <div class="as-b a">${tt('مبيعاتك <b>1,240 د.ل</b> من <b>31 طلباً</b>، بزيادة <b>12%</b> عن الأسبوع الماضي. أكثر صنف مبيعاً: كابتشينو.', 'Your sales are <b>1,240 LYD</b> from <b>31 orders</b>, <b>12%</b> up on last week. Best seller: cappuccino.')}</div></div>`;
  const hero = `<div class="as-hero asb"><div><h1>${tt('المساعدات الذكية', 'Smart assistants')} <span class="chip ${acc[0]}">${tt(acc[1], acc[2])}</span></h1>
      <p>${tt('اربط Claude أو ChatGPT بحسابك في ابتكار، واسألهما بالعربي عن مبيعاتك وطلباتك وحجوزاتك وعملائك. الإجابة من بياناتك أنت.', 'Link Claude or ChatGPT to your IBTIKAR account and ask about your sales, orders, bookings and customers in plain words. Answers come from your own data.')}</p>
      <div class="as-pills"><span>${ic('shield')}${tt('قراءة فقط افتراضياً', 'Read only by default')}</span><span>${ic('eyeoff')}${tt('الأرقام مخفية', 'Numbers hidden')}</span><span>${ic('x')}${tt('إلغاء في ثانية', 'Unlink in a second')}</span></div></div>${demo}</div>`;
  const stats = `<div class="as-st asb"><div class="card"><b>${asNum(links.length)}</b><span>${tt('روابط مفعّلة', 'Active links')}</span></div><div class="card"><b>${asNum(s.calls_30d)}</b><span>${tt('استعلامات آخر 30 يوماً', 'Calls in 30 days')}</span></div><div class="card"><b>${asNum(s.limit && s.limit.calls || 120)}</b><span>${tt('الحد لكل', 'Limit per')} ${asNum(s.limit && s.limit.window_min || 10)} ${tt('دقائق', 'min')}</span></div></div>`;
  const qs = AS_Q.map((q) => `<button type="button" class="as-q" data-as-q="${q.id}"><span>${esc(L === 'ar' ? q.ar : q.en)}</span><em>${ic('copy')}${tt('نسخ', 'Copy')}</em>${q.edit ? `<small class="chip wa">${tt('يحتاج صلاحية تعديل', 'Needs edit permission')}</small>` : ''}</button>`).join('');
  const rows = items.map((a) => `<div class="as-a"><span class="chip ${a.ok ? '' : 'er'}">${esc(asKind(a.kind).n)}</span><b>${esc(asTool(a.tool))}</b><small>${asAgo(a.created_at)}</small><i class="${a.ok ? 'ok' : 'er'}" title="${a.ok ? '' : esc(tt('فشل', 'Failed'))}">${ic(a.ok ? 'check' : 'x')}</i></div>`).join('');
  const ok = s.access === 'ok', live = ok || links.length > 0;
  const cards = `<div class="as-g asb">${['claude', 'chatgpt', 'other'].filter((k) => ok || by(k)).map((k) => asCard(k, by(k), s)).join('')}</div>`;
  const questions = `<section class="card as-qs asb"><h3>${tt('أسئلة جاهزة', 'Ready-made questions')}</h3><p class="mut">${live ? tt('اضغط على السؤال لنسخه، ثم الصقه في Claude أو ChatGPT بعد الربط.', 'Tap a question to copy it, then paste it into Claude or ChatGPT once linked.') : tt('أمثلة على ما تقدر تسأله بعد الربط. اضغط على أي سؤال لنسخه.', 'Examples of what you can ask once linked. Tap any question to copy it.')}</p><div class="as-ql">${qs}</div></section>`;
  const activity = `<section class="card as-ac asb"><h3>${tt('آخر الاستعلامات', 'Recent calls')}</h3>${rows ? `<div class="as-al">${rows}</div>` : `<p class="mut">${tt('لا توجد استعلامات بعد.', 'No calls yet.')}</p>`}
      <p class="mut as-note">${ic('lock')}${tt('نحفظ اسم الأداة والوقت فقط. لا نخزّن سؤالك ولا الإجابة، وتُحذف السجلات بعد 30 يوماً.', 'We keep only the tool name and the time. We do not store your question or the answer, and records are deleted after 30 days.')}</p></section>`;
  const safety = `<section class="card as-sf asb"><h3>${tt('كيف نحمي بياناتك', 'How your data is protected')}</h3><ul>
      <li>${tt('الرابط سري: يظهر مرة واحدة، ونحفظ منه بصمة فقط.', 'The link is secret: shown once, and we keep only a fingerprint of it.')}</li>
      <li>${tt('الافتراضي قراءة فقط. التعديل (لو فعّلته) يطال المسودات فقط، والنشر من لوحتك.', 'Read only by default. Editing (if you allow it) touches drafts only, and publishing stays in your dashboard.')}</li>
      <li>${tt('أرقام هواتف العملاء تظهر مخفية (مثل 09•••••567) إلا لو سمحت بها.', 'Customers’ phone numbers are masked (like 09•••••567) unless you allow them.')}</li>
      <li>${tt('إلغاء الربط يوقف الوصول فوراً.', 'Unlinking stops access immediately.')}</li></ul></section>`;
  return shell(side, '#/app/assistants', [hero, ok ? '' : gate, live ? stats : '', live ? cards : '', questions, live ? activity : '', safety].join(''));
}

/* ---------- customer actions ------------------------------------------------------------------------------------------------- */
const asCardOf = (el) => el.closest && el.closest('[data-as-kind]');
const asRead = (card) => ({
  scope: (card.querySelector('.as-seg [aria-checked="true"]') || {}).dataset && card.querySelector('.as-seg [aria-checked="true"]').dataset.asScope || 'read',
  phones: !!(card.querySelector('[data-as-phones]') || {}).checked
});
document.addEventListener('click', async (e) => {
  const x = e.target.closest && e.target.closest('[data-as],[data-as-scope],[data-as-copy],[data-as-q],[data-as-done]');
  if (!x) return;
  const card = asCardOf(x);
  if (x.matches('[data-as-q]')) {
    const q = AS_Q.find((r) => r.id === x.dataset.asQ);
    if (q && (await asCopy(L === 'ar' ? q.ar : q.en))) {
      const em = x.querySelector('em'), was = em && em.innerHTML;
      toast(tt('تم نسخ السؤال', 'Question copied')); x.classList.add('cp');
      if (em) em.innerHTML = ic('check') + tt('تم النسخ', 'Copied');
      setTimeout(() => { x.classList.remove('cp'); if (em) em.innerHTML = was; }, 1400);
    } else toast(tt('تعذر النسخ', 'Could not copy'), 1);
    return;
  }
  if (x.matches('[data-as-copy]')) {
    const code = x.closest('.as-url').querySelector('code');
    if (await asCopy(code.textContent)) { toast(tt('تم نسخ الرابط', 'Link copied')); x.classList.add('cp'); setTimeout(() => x.classList.remove('cp'), 1400); }
    else { const r = document.createRange(); r.selectNodeContents(code); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); toast(tt('حدّد الرابط وانسخه يدوياً', 'Select the link and copy it by hand'), 1); }
    return;
  }
  if (!card) return;
  const kind = card.dataset.asKind;
  if (x.matches('[data-as-done]')) { delete AS.fresh[kind]; return render({ keep: true }); }
  if (x.matches('[data-as-scope]')) {
    if (x.disabled || x.getAttribute('aria-checked') === 'true') return;
    const seg = x.closest('.as-seg'), edit = x.dataset.asScope === 'edit', before = seg.querySelector('[aria-checked="true"]');
    const paint = (el, ed) => { seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b === el))); seg.style.setProperty('--i', ed ? 1 : 0); const h = card.querySelector('[data-as-hint]'); if (h) h.textContent = asScopeHint(ed); };
    paint(x, edit);
    if (card.dataset.asLinked === '1') {
      const r = await sb.rpc('assistant_link_update', { p_kind: kind, p_scope: edit ? 'edit' : 'read', p_show_phones: asRead(card).phones });
      if (r.error) { paint(before, !edit); return toast(asErr(r.error), 1); }
      toast(t('saved')); render({ keep: true });
    }
    return;
  }
  const act = x.dataset.as;
  if (act === 'create' || act === 'renew') {
    if (act === 'renew' && !window.confirm(tt('إنشاء رابط جديد يوقف الرابط القديم فوراً. متابعة؟', 'A new link stops the old one at once. Continue?'))) return;
    const o = asRead(card);
    x.disabled = true; x.classList.add('ld');
    const r = await sb.rpc('assistant_link_create', { p_kind: kind, p_scope: o.scope, p_show_phones: o.phones });
    if (r.error || typeof r.data !== 'string' || !/^[0-9a-f]{64}$/.test(r.data)) { x.disabled = false; x.classList.remove('ld'); return toast(asErr(r.error), 1); }
    AS.fresh[kind] = asUrl(r.data);
    await render({ keep: true });
    const n = document.querySelector(`[data-as-kind="${kind}"] [data-as-new]`);
    if (n && n.scrollIntoView) n.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  if (act === 'revoke') {
    if (!window.confirm(tt('إلغاء الربط؟ سيتوقف الوصول فوراً.', 'Unlink? Access stops immediately.'))) return;
    x.disabled = true; x.classList.add('ld');
    const r = await sb.rpc('assistant_link_revoke', { p_kind: kind });
    if (r.error) { x.disabled = false; x.classList.remove('ld'); return toast(asErr(r.error), 1); }
    delete AS.fresh[kind];
    toast(tt('تم إلغاء الربط', 'Unlinked'));
    render({ keep: true });
  }
});
document.addEventListener('change', async (e) => {
  const c = e.target;
  if (!c.matches || !c.matches('input[data-as-phones]')) return;
  const card = asCardOf(c);
  if (!card || card.dataset.asLinked !== '1') return;
  const o = asRead(card);
  const r = await sb.rpc('assistant_link_update', { p_kind: card.dataset.asKind, p_scope: o.scope, p_show_phones: o.phones });
  if (r.error) { c.checked = !c.checked; return toast(asErr(r.error), 1); }
  toast(t('saved')); render({ keep: true });
});

/* ---------- compact card in Settings -------------------------------------------------------------------------------------------- */
function asSettingsCard() {
  if (typeof svcOpen !== 'function' || !svcOpen('assistants')) return '';
  return `<a class="card as-sc" href="#/app/assistants" style="grid-column:1/-1"><span class="as-gi">${ic('sparkle')}</span><div><h3>${tt('المساعدات الذكية', 'Smart assistants')}</h3>
    <p class="mut">${tt('اربط Claude أو ChatGPT بحسابك واسأله عن مبيعاتك وطلباتك. تتحكم بالصلاحيات وتلغي الربط متى شئت.', 'Link Claude or ChatGPT to your account and ask about your sales and orders. You control the permissions and can unlink any time.')}</p></div>${ic('arrow')}</a>`;
}

/* ---------- admin page ---------------------------------------------------------------------------------------------------------- */
async function vAdAssistants() {
  const r = await sb.rpc('admin_assistants_overview');
  const side = SIDE_A();
  if (r.error || !r.data) {
    return shell(side, '#/admin/assistants', asMissing(r.error)
      ? soonCard(tt('المساعدات الذكية', 'Smart assistants'), tt('ملف قاعدة البيانات (assistant_links) لم يُطبَّق بعد.', 'The database file (assistant_links) has not been applied yet.'))
      : `<div class="empty"><div class="empty-i er">${ic('bolt')}</div><h3>${/forbidden/.test(String(r.error && r.error.message)) ? t('noaccess') : t('err')}</h3></div>`);
  }
  const o = r.data, links = Array.isArray(o.links) ? o.links : [], tools = Object.entries(o.by_tool || {}).sort((a, b) => b[1] - a[1]), top = tools.length ? tools[0][1] : 1;
  const open = o.switch === 'open';
  const tiles = [[links.length, tt('روابط مفعّلة', 'Active links'), 'link'], [o.active_7d || 0, tt('حسابات نشطة (7 أيام)', 'Active accounts (7 days)'), 'users'], [o.calls_30d || 0, tt('استعلامات (30 يوماً)', 'Calls (30 days)'), 'bolt'], [o.failed_30d || 0, tt('فاشلة', 'Failed'), 'x']]
    .map(([n, l, i]) => `<div class="card as-tl"><b>${asNum(n)}</b><span>${l}</span>${ic(i)}</div>`).join('');
  const row = (l) => { const K = asKind(l.kind); return `<div class="as-lr"><span class="chip ${l.scope === 'edit' ? 'wa' : 'ok'}">${l.scope === 'edit' ? tt('قراءة + مسودات', 'Read + drafts') : tt('قراءة فقط', 'Read only')}</span>
      <span class="as-lw"><b>${esc(l.name || '—')}</b><small>${esc(K.n)} · ${l.show_phones ? tt('الأرقام ظاهرة', 'numbers visible') : tt('الأرقام مخفية', 'numbers hidden')}</small></span>
      <span class="as-ln">${asNum(l.calls)} <small>${tt('استعلام', 'calls')}</small></span><span class="as-lt">${l.last_used ? asAgo(l.last_used) : tt('لم يُستخدم', 'unused')}</span>
      <button class="btn d sm" data-as-arev data-u="${esc(l.user_id)}" data-k="${esc(l.kind)}" aria-label="${esc(tt('إلغاء الربط', 'Unlink'))}">${ic('trash')}</button></div>`; };
  const html = `<div class="ph"><div><h1>${tt('المساعدات الذكية', 'Smart assistants')}</h1><p>${tt('الحسابات التي ربطت Claude أو ChatGPT، واستخدامها. لا يظهر هنا أي سؤال أو إجابة.', 'The accounts that linked Claude or ChatGPT, and how they use it. No question or answer is ever shown here.')}</p></div>
    <span class="chip ${open ? 'ok' : 'wa'}">${open ? tt('مفتوحة للعملاء', 'Open to customers') : tt('قريباً (مقفلة للعملاء)', 'Coming soon (locked for customers)')}</span></div>
    ${open ? '' : `<div class="card as-gate asb"><span class="as-gi">${ic('lock')}</span><div><h3>${tt('الخدمة مقفلة للعملاء', 'The service is locked for customers')}</h3><p class="mut">${tt('الإدارة تراها دائماً. لفتحها للعملاء ذوي الباقات المدفوعة غيّر الحالة إلى «مفتوحة للجميع» من الإعدادات ← الخدمات.', 'Staff always see it. To open it to customers on paid plans, set it to “Open to everyone” in Settings → Services.')}</p></div>${isSuper() ? `<a class="btn p" href="#/admin/settings">${t('settingsT')}</a>` : ''}</div>`}
    <div class="as-tls asb">${tiles}</div>
    <section class="card as-ls asb"><h3>${tt('الروابط', 'Links')}${links.length ? ` <span class="chip">${links.length}</span>` : ''}</h3>${links.length ? `<div class="as-ll">${links.map(row).join('')}</div>` : `<p class="mut">${tt('لا توجد روابط بعد.', 'No links yet.')}</p>`}</section>
    <section class="card as-tp asb"><h3>${tt('الأدوات الأكثر استخداماً (30 يوماً)', 'Most used tools (30 days)')}</h3>${tools.length ? tools.map(([n, c]) => `<div class="as-tb"><span>${esc(asTool(n))}</span><i style="--w:${Math.max(4, Math.round((c / top) * 100))}%"></i><b>${asNum(c)}</b></div>`).join('') : `<p class="mut">${tt('لا استخدام بعد.', 'No usage yet.')}</p>`}</section>`;
  return shell(side, '#/admin/assistants', html);
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest && e.target.closest('[data-as-arev]');
  if (!b || !isAdm()) return;
  if (!window.confirm(tt('إلغاء هذا الربط؟ سيتوقف وصول المساعد فوراً.', 'Unlink this? The assistant loses access immediately.'))) return;
  b.disabled = true; b.classList.add('ld');
  const r = await sb.rpc('admin_assistant_revoke', { p_user: b.dataset.u, p_kind: b.dataset.k });
  if (r.error) { b.disabled = false; b.classList.remove('ld'); return toast(/forbidden/.test(String(r.error.message)) ? t('noaccess') : t('err'), 1); }
  toast(tt('تم إلغاء الربط', 'Unlinked'));
  render({ keep: true });
});
