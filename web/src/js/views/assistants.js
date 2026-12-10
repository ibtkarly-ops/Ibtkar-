/* ==========================================================================================================
   views/assistants.js (dash chunk) — "Smart assistants": Claude / ChatGPT linked to the account over MCP, to ask about the business.
     Customer page  #/app/assistants    one link per assistant (read only, or read + edit drafts; phone numbers hidden unless allowed),
                                        ready-made questions (tap to copy), the last calls (tool name + time only), how to connect.
     Admin page     #/admin/assistants  who linked what, usage, revoke.
   Every rule (paid plan, the switch public.svc_assistants, limits) lives in SQL: supabase/migrations/20261211000000_assistant_links.sql,
   and the server is supabase/functions/mcp. This file only shows and asks.
   Connecting is one tap: the button opens Claude (its "add connector" box already filled in) or ChatGPT; the assistant then signs in
   through OAuth and lands on the Allow page below (#/oauth/authorize, vOauth). No secret link is ever shown or copied: the assistant
   receives its own key at the end of the flow (the server address, https://<platform>/mcp, contains no key).
   ========================================================================================================== */
const AS = { wait: null, poll: 0 };
addEventListener('hashchange', () => { if (!/^#\/app\/assistants/.test(location.hash)) asStop(); });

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
/* the public MCP address: no key in it. Claude opens its own "add custom connector" box with name and address filled in. */
const asMcp = () => location.origin + '/mcp';
const asClaudeLink = () => 'https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=' + encodeURIComponent('Ibtikar') + '&connectorUrl=' + encodeURIComponent(asMcp());
const asCmd = () => 'claude mcp add --transport http ibtikar ' + asMcp();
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
const asAddr = (txt) => `<div class="as-url"><code dir="ltr">${esc(txt)}</code><button type="button" class="btn s sm" data-as-copy>${ic('copy')}${tt('نسخ', 'Copy')}</button></div>`;
/* every value ChatGPT's "create connector" form asks for, each with its own copy button; no key is ever part of these values */
const asField = (label, value, copy) => `<div class="as-f"><span class="mut as-al">${label}</span>${copy === false ? `<div class="as-url"><code dir="auto">${esc(value)}</code></div>` : asAddr(value)}</div>`;
const asGptFields = () => [
  asField(tt('الاسم (Name)', 'Name'), 'Ibtikar'),
  asField(tt('الوصف (Description)', 'Description'), tt('بيانات موقعي في ابتكار: الطلبات والمبيعات والحجوزات والعملاء والفواتير والمخزون.', 'My IBTIKAR website data: orders, sales, bookings, customers, invoices and stock.')),
  asField(tt('عنوان الخادم (MCP Server URL)', 'MCP Server URL'), asMcp()),
  asField(tt('المصادقة (Authentication): اختر', 'Authentication: choose'), 'OAuth', false)
].join('');
function asGuide(k) {
  const S = {
    claude: [tt('اضغط «ربط Claude»: يفتح لك Claude نافذة إضافة موصل، والاسم والعنوان معبّيين.', 'Press “Connect Claude”: Claude opens its add-connector box with the name and address already filled in.'),
      tt('اضغط «إضافة»، ثم «اتصال» (Connect). لو سألك Claude عن الثقة بالعنوان، تأكد أنه ibtkar.ly.', 'Press Add, then Connect. If Claude asks whether you trust the address, check that it says ibtkar.ly.'),
      tt('سجّل الدخول بحسابك في ابتكار واضغط «السماح بالربط». خلاص، افتح محادثة واسأله.', 'Sign in to Ibtikar and press “Allow”. Done: open a chat and ask.')],
    chatgpt: [tt('افتح ChatGPT من المتصفح (chatgpt.com) بحسابك. تحتاج باقة عندهم تدعم «وضع المطوّر» (Plus أو Pro أو Business).', 'Open ChatGPT in a browser (chatgpt.com) and sign in. You need a plan on their side that supports Developer mode (Plus, Pro or Business).'),
      tt('اضغط صورتك ← الإعدادات (Settings) ← الموصلات (Connectors، وقد تسمّى Apps & Connectors) ← الإعدادات المتقدمة (Advanced) ← فعّل «وضع المطوّر» (Developer mode).', 'Tap your picture → Settings → Connectors (it may be called Apps & Connectors) → Advanced → turn on Developer mode.'),
      tt('اضغط «إنشاء» (Create) لإضافة موصل جديد.', 'Press Create to add a new connector.'),
      tt('عبّي الحقول الأربعة بالقيم أعلاه بالضبط (كل حقل له زر نسخ). اترك Client ID والسر والصلاحيات فارغة، فالتسجيل يتم تلقائياً.', 'Fill the four fields with the values above, exactly (each has a copy button). Leave Client ID, secret and scopes empty: registration is automatic.'),
      tt('علّم «أثق بهذا التطبيق» (I trust this application) ثم اضغط «إنشاء».', 'Tick “I trust this application” and press Create.'),
      tt('يفتح ChatGPT صفحة ابتكار: سجّل الدخول بحسابك واضغط «السماح بالربط». ترجع تلقائياً لـ ChatGPT والموصل صار «متصل».', 'ChatGPT opens the Ibtikar page: sign in and press “Allow”. You are sent back to ChatGPT and the connector shows as connected.'),
      tt('في محادثة جديدة: اضغط «+» ← «وضع المطوّر» (أو More) ← اختر «Ibtikar»، ثم اسأل مثلاً: «كم طلب وصلني هذا الأسبوع؟»', 'In a new chat: press “+” → Developer mode (or More) → choose “Ibtikar”, then ask, for example: “How many orders did I get this week?”')],
    other: [tt('في Claude Code: شغّل الأمر أعلاه، ثم افتح /mcp داخل الجلسة واختر ابتكار.', 'In Claude Code: run the command above, then open /mcp inside the session and pick Ibtikar.'),
      tt('في أي مساعد آخر يدعم خوادم MCP البعيدة: أضف خادماً بهذا العنوان واختر تسجيل الدخول (OAuth).', 'In any other assistant that supports remote MCP servers: add a server with this address and choose sign-in (OAuth).'),
      tt('سجّل الدخول بحسابك في ابتكار واضغط «السماح بالربط».', 'Sign in to Ibtikar and press “Allow”.')]
  }[k] || [];
  const note = k === 'chatgpt'
    ? tt('أسماء القوائم عند ChatGPT تتغيّر من وقت لآخر، فلو ما لقيت الاسم نفسه دوّر على أقرب واحد. لو ظهر خطأ عند الإنشاء، تأكد أن العنوان مكتوب كما هو: ' + asMcp() + ' وأن المصادقة OAuth.', 'ChatGPT renames its menus from time to time; if you do not see the same name, look for the closest one. If creating fails, check that the address is exactly ' + asMcp() + ' and that authentication is OAuth.')
    : tt('أسماء القوائم قد تختلف قليلاً بين نسخة وأخرى.', 'Menu names can differ slightly between versions.');
  return `<ol class="as-steps">${S.map((x) => `<li>${x}</li>`).join('')}</ol><p class="mut as-note">${note}</p>`;
}
/* the one-tap part: Claude gets a button that opens its own pre-filled box; ChatGPT has no such link, so its button copies the address and opens ChatGPT */
function asConnect(k) {
  const K = asKind(k), lab = (s) => `<span class="mut as-al">${s}</span>`;
  const go = k === 'claude'
    ? `<a class="btn p lg as-go" data-as-go="claude" href="${esc(asClaudeLink())}" target="_blank" rel="noopener">${ic('link')}${tt('ربط Claude', 'Connect Claude')}</a>`
    : k === 'chatgpt'
      ? `<a class="btn p lg as-go" data-as-go="chatgpt" href="https://chatgpt.com/" target="_blank" rel="noopener">${ic('link')}${tt('فتح ChatGPT (وننسخ العنوان)', 'Open ChatGPT (we copy the address)')}</a><div class="as-fl">${asGptFields()}</div>`
      : `${lab(tt('الأمر لـ Claude Code:', 'Command for Claude Code:'))}${asAddr(asCmd())}${lab(tt('أو عنوان الخادم لأي مساعد آخر (بدون أي مفتاح):', 'Or the server address for any other assistant (no key in it):'))}${asAddr(asMcp())}`;
  return `<div class="as-cn" data-as-cn="${k}">${go}${asGuide(k)}</div>`;
}
/* ChatGPT is «soon» for everyone (staff included) until the owner opens it, for all (svc_chatgpt) or for one user (user_service_access) */
const AS_WA = { href: 'https://wa.me/218930219883', num: '0930219883' };
const asGptSoon = () => typeof svcOpen === 'function' && !svcOpen('chatgpt');
function asSoonGpt(link) {
  const K = asKind('chatgpt');
  return `<section class="card as-c ${K.c} as-soon" data-as-kind="chatgpt" data-as-soon="1" data-as-linked="${link ? 1 : 0}">
    <div class="as-h"><span class="as-lg">${ic(K.i)}</span><div class="as-t"><h3>${esc(K.n)}</h3><small>${tt('قريباً', 'Coming soon')}</small></div><span class="chip wa">${tt('قريباً', 'Soon')}</span></div>
    <p class="mut">${tt('ربط ChatGPT قيد التجهيز. تريده الآن؟ راسلنا على واتساب ونفتحه لحسابك.', 'Linking ChatGPT is being prepared. Want it now? Message us on WhatsApp and we will open it for your account.')}</p>
    <div class="row2 as-bt"><a class="btn p as-wa" data-as-wa="1" href="${AS_WA.href}" target="_blank" rel="noopener noreferrer">${ic('wa')}${tt('تواصل واتساب', 'Contact on WhatsApp')} <bdi dir="ltr">${AS_WA.num}</bdi></a>${link ? `<button class="btn d sm" data-as="revoke">${ic('trash')}${tt('إلغاء الربط', 'Unlink')}</button>` : ''}</div></section>`;
}
function asCard(k, link, s) {
  if (k === 'chatgpt' && asGptSoon()) return asSoonGpt(link);
  const K = asKind(k), open = s.access === 'ok', edit = link ? link.scope === 'edit' : false;
  const chips = link ? `<div class="as-ch"><span class="chip ${edit ? 'wa' : 'ok'}">${edit ? tt('قراءة + مسودات', 'Read + drafts') : tt('قراءة فقط', 'Read only')}</span>
      <span class="chip">${link.show_phones ? tt('الأرقام ظاهرة', 'Numbers visible') : tt('الأرقام مخفية', 'Numbers hidden')}</span>
      <span class="chip">${asNum(link.calls)} ${tt('استعلام', 'calls')}</span><span class="chip">${link.last_used ? tt('آخر استخدام ', 'Last used ') + asAgo(link.last_used) : tt('لم يُستخدم بعد', 'Not used yet')}</span></div>` : '';
  const unlink = `<button class="btn d sm" data-as="revoke">${ic('trash')}${tt('إلغاء الربط', 'Unlink')}</button>`;
  const body = link
    ? (open
      ? `${asSeg(edit, false)}${asPhones(link.show_phones, false)}
         <details class="as-re"><summary>${tt('ربط من جديد (يستبدل الربط الحالي)', 'Connect again (replaces the current link)')}</summary>${asConnect(k)}</details>
         <div class="row2 as-bt">${unlink}</div>`
      : `<div class="row2 as-bt">${unlink}</div><p class="mut as-hint">${tt('الخدمة متوقفة حالياً، لكن يمكنك إلغاء الربط دائماً.', 'The service is paused now, but you can always unlink.')}</p>`)
    : (open ? asConnect(k) : '');
  const wait = AS.wait && AS.wait.kind === k ? asWaitNote(k) : '';
  return `<section class="card as-c ${K.c}" data-as-kind="${k}" data-as-linked="${link ? 1 : 0}" data-as-since="${link ? esc(String(link.created_at || '')) : ''}">
    <div class="as-h"><span class="as-lg">${ic(K.i)}</span><div class="as-t"><h3>${esc(K.n)}</h3><small>${link ? tt('مربوط بحسابك', 'Linked to your account') : tt('غير مربوط', 'Not linked')}</small></div>${link ? `<span class="chip ok as-on"><i></i>${tt('مفعّل', 'On')}</span>` : ''}</div>
    ${chips}${wait}${body}</section>`;
}
/* after pressing Connect we look every few seconds whether the assistant finished signing in, and say so (no need to refresh) */
const asWaitNote = (k) => `<p class="as-wt" role="status"><i></i>${tt('بانتظار أن تكمل الربط في ' + asKind(k).n + '…', 'Waiting for you to finish connecting in ' + asKind(k).n + '…')}</p>`;
function asPaintWait() {
  document.querySelectorAll('.as-wt').forEach((x) => x.remove());
  const h = AS.wait && document.querySelector(`[data-as-kind="${AS.wait.kind}"] .as-h`);
  if (h) h.insertAdjacentHTML('afterend', asWaitNote(AS.wait.kind));
}
function asStop() { clearInterval(AS.poll); AS.poll = 0; AS.wait = null; asPaintWait(); }
function asWatch(kind) {
  const before = (() => { const c = document.querySelector(`[data-as-kind="${kind}"]`); return c ? c.dataset.asSince || '' : ''; })();
  AS.wait = { kind, at: Date.now(), before };
  asPaintWait();
  clearInterval(AS.poll);
  AS.poll = setInterval(async () => {
    if (!AS.wait || !/^#\/app\/assistants/.test(location.hash) || Date.now() - AS.wait.at > 300000) return asStop();
    if (document.visibilityState !== 'visible') return;
    let r = null;
    try { r = await sb.rpc('assistant_status'); } catch (e) { return; }
    const w = AS.wait, l = r && r.data && Array.isArray(r.data.links) ? r.data.links.find((x) => x.kind === (w && w.kind)) : null;
    if (!w || !l || String(l.created_at) === w.before) return;
    const n = asKind(w.kind).n;
    asStop();
    toast(tt('تم ربط ' + n + ' بحسابك', n + ' is now linked to your account'));
    if (/^#\/app\/assistants/.test(location.hash)) render({ keep: true });
  }, 3000);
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
  const cards = `<div class="as-g asb">${['claude', 'chatgpt', 'other'].filter((k) => ok || by(k) || (k === 'chatgpt' && asGptSoon())).map((k) => asCard(k, by(k), s)).join('')}</div>`;
  const questions = `<section class="card as-qs asb"><h3>${tt('أسئلة جاهزة', 'Ready-made questions')}</h3><p class="mut">${live ? tt('اضغط على السؤال لنسخه، ثم الصقه في Claude أو ChatGPT بعد الربط.', 'Tap a question to copy it, then paste it into Claude or ChatGPT once linked.') : tt('أمثلة على ما تقدر تسأله بعد الربط. اضغط على أي سؤال لنسخه.', 'Examples of what you can ask once linked. Tap any question to copy it.')}</p><div class="as-ql">${qs}</div></section>`;
  const activity = `<section class="card as-ac asb"><h3>${tt('آخر الاستعلامات', 'Recent calls')}</h3>${rows ? `<div class="as-al">${rows}</div>` : `<p class="mut">${tt('لا توجد استعلامات بعد.', 'No calls yet.')}</p>`}
      <p class="mut as-note">${ic('lock')}${tt('نحفظ اسم الأداة والوقت فقط. لا نخزّن سؤالك ولا الإجابة، وتُحذف السجلات بعد 30 يوماً.', 'We keep only the tool name and the time. We do not store your question or the answer, and records are deleted after 30 days.')}</p></section>`;
  const safety = `<section class="card as-sf asb"><h3>${tt('كيف نحمي بياناتك', 'How your data is protected')}</h3><ul>
      <li>${tt('الربط بتسجيل دخول: لا يوجد رابط سري ولا كلمة سر تُنسخ. أنت توافق من حسابك، ونحفظ مفتاح المساعد كبصمة فقط.', 'Linking uses sign-in: there is no secret link or password to copy. You approve from your account, and we keep the assistant’s key only as a fingerprint.')}</li>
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
  const x = e.target.closest && e.target.closest('[data-as],[data-as-scope],[data-as-copy],[data-as-q],[data-as-go]');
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
  if (x.matches('[data-as-go]')) {
    // the link itself opens Claude / ChatGPT in a new tab; for ChatGPT the server address is copied first (there is no prefilled link there)
    const k = x.dataset.asGo;
    if (k !== 'claude') asCopy(asMcp()).then((ok) => toast(ok ? tt('تم نسخ العنوان. الصقه في ' + asKind(k).n, 'Address copied. Paste it into ' + asKind(k).n) : tt('انسخ العنوان من البطاقة', 'Copy the address from the card'), ok ? 0 : 1));
    asWatch(k);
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
  if (act === 'revoke') {
    if (!window.confirm(tt('إلغاء الربط؟ سيتوقف الوصول فوراً.', 'Unlink? Access stops immediately.'))) return;
    x.disabled = true; x.classList.add('ld');
    const r = await sb.rpc('assistant_link_revoke', { p_kind: kind });
    if (r.error) { x.disabled = false; x.classList.remove('ld'); return toast(asErr(r.error), 1); }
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

/* ---------- the Allow page ---------------------------------------------------------------------------------------------------- */
/* The assistant sends its person to https://<platform>/oauth/authorize?..., the edge redirects here (#/oauth/authorize?...). The owner signs in
   (if needed), picks what the assistant may do and presses Allow: oauth_approve returns a one-time code and the browser goes back to the
   assistant with it. Every rule (return addresses, PKCE, who may connect) is enforced by the database; this page only validates the shape
   so a broken link never navigates anywhere, and it goes ONLY to the exact address the database confirmed belongs to the assistant. */
function oaParams(u) {
  const m = /^authorize\?(.*)$/.exec(String(u || ''));
  if (!m) return null;
  const kv = {};
  m[1].split('&').forEach((x) => { const i = x.indexOf('='); if (i > 0 && !(x.slice(0, i) in kv)) kv[x.slice(0, i)] = x.slice(i + 1); });
  const dec = (v) => { try { return decodeURIComponent(String(v == null ? '' : v).replace(/\+/g, ' ')); } catch (e) { return null; } };
  const p = { client: dec(kv.client_id), uri: dec(kv.redirect_uri), ch: dec(kv.code_challenge), method: dec(kv.code_challenge_method), type: dec(kv.response_type), state: String(kv.state || '') };
  // "state" goes back exactly as it arrived (still encoded), or the assistant's own check of it would fail
  if (p.type !== 'code' || p.method !== 'S256' || !/^ibk_[0-9a-f]{32}$/.test(p.client || '') || !/^[A-Za-z0-9_-]{43}$/.test(p.ch || '')) return null;
  if (!p.uri || p.uri.length > 400 || p.state.length > 1024 || !/^[A-Za-z0-9._~%+\/=:@!$'()*,;-]*$/.test(p.state)) return null;
  return p;
}
const oaErr = (x) => {
  const m = String((x && (x.message || x.code)) || x || '');
  if (/rate_limited/.test(m)) return tt('محاولات كثيرة، انتظر قليلاً ثم حاول', 'Too many attempts, wait a little and try again');
  if (/invalid_request/.test(m)) return tt('الطلب غير صالح أو انتهت صلاحيته. ابدأ الربط من جديد من المساعد.', 'The request is not valid or has expired. Start again from the assistant.');
  return asErr(x);
};
const oaBack = (p, qs) => p.uri + (p.uri.indexOf('?') < 0 ? '?' : '&') + qs + (p.state ? '&state=' + p.state : '');
async function vOauth(u) {
  const wrap = (body) => `<div class="authw">${authBrand()}<div class="auth card oa">${body}</div></div>`;
  const bad = (msg) => wrap(`<div class="oa-ic er">${ic('x')}</div><h2>${tt('رابط الربط غير صالح', 'This connection link is not valid')}</h2>
    <p class="mut">${msg || tt('ارجع إلى المساعد وابدأ الربط من جديد، أو افتح «المساعدات الذكية» في حسابك.', 'Go back to the assistant and start again, or open “Smart assistants” in your account.')}</p>
    <div class="row2 c"><a class="btn p" href="#/app/assistants">${tt('المساعدات الذكية', 'Smart assistants')}</a></div>`);
  const p = oaParams(u);
  if (!p) return bad();
  const r = await sb.rpc('oauth_authorize_info', { p_client_id: p.client, p_redirect_uri: p.uri });
  if (asMissing(r.error)) return bad(tt('الخدمة قيد التجهيز، حاول بعد قليل.', 'The service is being prepared, try again shortly.'));
  if (r.error || !r.data) return bad(/not_authenticated/.test(String(r.error && r.error.message)) ? tt('سجّل الدخول من جديد ثم ابدأ الربط.', 'Sign in again, then start the connection.') : '');
  const info = r.data, kind = info.kind === 'claude' || info.kind === 'chatgpt' ? info.kind : 'other', K = asKind(kind);
  const name = kind === 'other' ? esc(String(info.name || 'Assistant')) : K.n, host = String(info.host || '');   // (name is inserted into HTML below: escaped here, once)
  const lg = `<div class="oa-lg"><span class="as-lg ${K.c}">${ic(K.i)}</span><i class="oa-ar">${ic('link')}</i><span class="as-lg oa-ib">${ic('bolt')}</span></div>`;
  if (info.access !== 'ok') {
    const g = { soon: ['خدمة المساعدات الذكية مقفلة حالياً. نُعلمك فور فتحها لحسابك.', 'The smart assistants service is closed for now. We will tell you when it opens for your account.'],
      upgrade: ['تحتاج باقة مدفوعة لربط المساعدات الذكية.', 'You need a paid plan to link smart assistants.'], inactive: ['الحساب غير نشط. تواصل مع الدعم لإعادة تفعيله.', 'The account is not active. Contact support to reactivate it.'] }[info.access] || ['الخدمة غير متاحة الآن.', 'The service is not available now.'];
    return wrap(`${lg}<h2>${tt('لا يمكن الربط الآن', 'Cannot connect right now')}</h2><p class="mut">${tt(g[0], g[1])}</p>
      <div class="row2 c">${info.access === 'upgrade' ? `<a class="btn p" href="#/app/billing">${tt('اختر باقة', 'Choose a plan')}</a>` : ''}<button type="button" class="btn s" data-oa="deny">${tt('رجوع إلى ' + name, 'Back to ' + name)}</button></div>`);
  }
  const who = (prof && (prof.full_name || prof.email)) || (me && me.email) || '';
  return wrap(`${lg}<h2>${tt('ربط ' + name + ' بحسابك', 'Connect ' + name + ' to your account')}</h2>
    <p class="mut oa-sub">${tt(name + ' يطلب إذنك ليجيب عن أسئلتك من بيانات نشاطك في ابتكار.', name + ' is asking for your permission to answer your questions from your Ibtikar data.')}</p>
    <div class="oa-who"><span>${ic('users')}<b dir="auto">${esc(who)}</b></span><button type="button" class="oa-sw" data-oa="switch">${tt('تبديل الحساب', 'Switch account')}</button></div>
    <div class="oa-b" data-as-kind="${kind}" data-as-linked="0"><h3>${tt('اختر ما يقدر يسويه', 'Choose what it can do')}</h3>${asSeg(false, false)}${asPhones(false, false)}</div>
    <ul class="oa-l"><li>${ic('check')}${tt('يقرأ مواقعك وطلباتك وحجوزاتك وعملاءك وفواتيرك ومخزونك.', 'Reads your sites, orders, bookings, customers, invoices and stock.')}</li>
      <li>${ic('shield')}${tt('لا ينشر ولا يحذف ولا يغيّر الأسعار، والتعديل (لو سمحت به) يكون مسودات فقط.', 'It cannot publish, delete or change prices; editing (if you allow it) is drafts only.')}</li>
      <li>${ic('lock')}${tt('لا يرى كلمة مرورك. تلغي الربط في أي وقت من «المساعدات الذكية».', 'It never sees your password. You can unlink any time from “Smart assistants”.')}</li></ul>
    <div class="row2 as-bt oa-bt"><button type="button" class="btn p lg" data-oa="allow">${ic('check')}${tt('السماح بالربط', 'Allow')}</button><button type="button" class="btn s lg" data-oa="deny">${tt('إلغاء', 'Cancel')}</button></div>
    <small class="mut oa-ft">${tt('بعد السماح نعيدك إلى ', 'After you allow, you go back to ')}<b dir="ltr">${esc(host)}</b></small>`);
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest && e.target.closest('[data-oa]');
  if (!b) return;
  const act = b.dataset.oa, box = b.closest('.oa');
  if (act === 'switch') {
    try { sessionStorage.setItem('ibk_next', location.hash); } catch (x) {}
    await sb.auth.signOut(); me = prof = null; invalidateCache(); go('#/login', { replace: true });
    return;
  }
  const m = /^#\/oauth\/(authorize\?.*)$/.exec(location.hash), p = m && oaParams(m[1]);
  if (!p || !box) return render({ keep: true });
  const leave = (url, title, text) => {
    box.innerHTML = `<div class="oa-ic ok">${ic('check')}</div><h2>${title}</h2><p class="mut">${text}</p><div class="row2 c"><a class="btn p" href="${esc(url)}">${tt('اضغط هنا لو ما انتقلت', 'Tap here if you were not taken back')}</a></div>`;
    setTimeout(() => location.assign(url), 60);
  };
  if (act === 'deny') return leave(oaBack(p, 'error=access_denied'), tt('تم الإلغاء', 'Cancelled'), tt('جارٍ إعادتك إلى المساعد…', 'Taking you back to the assistant…'));
  if (act !== 'allow') return;
  const o = asRead(box.querySelector('.oa-b'));
  b.disabled = true; b.classList.add('ld');
  const r = await sb.rpc('oauth_approve', { p_client_id: p.client, p_redirect_uri: p.uri, p_code_challenge: p.ch, p_scope: o.scope, p_show_phones: o.phones });
  if (r.error || typeof r.data !== 'string' || !/^[0-9a-f]{64}$/.test(r.data)) { b.disabled = false; b.classList.remove('ld'); return toast(oaErr(r.error), 1); }
  leave(oaBack(p, 'code=' + r.data), tt('تم السماح', 'Allowed'), tt('جارٍ إعادتك إلى المساعد لإكمال الربط…', 'Taking you back to the assistant to finish connecting…'));
});

/* ---------- compact card in Settings -------------------------------------------------------------------------------------------- */
function asSettingsCard() {
  if (typeof svcOpen !== 'function' || !svcOpen('assistants')) return '';
  return `<a class="card as-sc" href="#/app/assistants" style="grid-column:1/-1"><span class="as-gi">${ic('sparkle')}</span><div><h3>${tt('المساعدات الذكية', 'Smart assistants')}</h3>
    <p class="mut">${tt('اربط Claude أو ChatGPT بحسابك واسأله عن مبيعاتك وطلباتك. تتحكم بالصلاحيات وتلغي الربط متى شئت.', 'Link Claude or ChatGPT to your account and ask about your sales and orders. You control the permissions and can unlink any time.')}</p></div>${ic('arrow')}</a>`;
}

/* ---------- admin page ---------------------------------------------------------------------------------------------------------- */
/* An administrator whose session has not passed the two-step check yet is refused by the database ("forbidden") although the role is right:
   say so and let them finish the check here, instead of the dead end "no access". Anyone else still gets "no access". */
async function asStepUp() {
  let aal = null, f = null;
  try {
    aal = (await sb.auth.mfa.getAuthenticatorAssuranceLevel()).data;
    f = (((await sb.auth.mfa.listFactors()).data || {}).totp || []).find((x) => x.status === 'verified');
  } catch (e) { /* no MFA API: fall through to the plain message */ }
  if (!f || (aal && aal.currentLevel === 'aal2')) return `<div class="empty"><div class="empty-i er">${ic('lock')}</div><h3>${t('noaccess')}</h3></div>`;
  return `<div class="card as-step" style="max-width:480px;margin:24px auto"><span class="as-gi">${ic('lock')}</span><div><h3>${tt('أكمل التحقق بخطوتين', 'Finish the two-step check')}</h3>
    <p class="mut">${tt('حسابك إداري، لكن هذه الجلسة لم تُكمل رمز التحقق بعد. أدخل الرمز من تطبيق المصادقة لتفتح هذه الصفحة.', 'Your account is an administrator, but this session has not entered the verification code yet. Enter the code from your authenticator app to open this page.')}</p>
    <input id="asCode6" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="000000" dir="ltr" aria-label="${esc(tt('رمز التحقق', 'Verification code'))}" style="font-size:22px;letter-spacing:6px;text-align:center;margin:8px 0">
    <button class="btn" type="button" data-as-mfa data-f="${esc(f.id)}">${tt('تحقق', 'Verify')}</button></div></div>`;
}
async function vAdAssistants() {
  const r = await sb.rpc('admin_assistants_overview');
  const side = SIDE_A();
  if (r.error || !r.data) {
    return shell(side, '#/admin/assistants', asMissing(r.error)
      ? soonCard(tt('المساعدات الذكية', 'Smart assistants'), tt('ملف قاعدة البيانات (assistant_links) لم يُطبَّق بعد.', 'The database file (assistant_links) has not been applied yet.'))
      : /forbidden/.test(String(r.error && r.error.message)) ? await asStepUp() : `<div class="empty"><div class="empty-i er">${ic('bolt')}</div><h3>${t('err')}</h3></div>`);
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
  const m = e.target.closest && e.target.closest('[data-as-mfa]');
  if (m) {
    const code = String((document.getElementById('asCode6') || {}).value || '').replace(/\D/g, '');
    if (code.length !== 6) return toast(tt('أدخل الرمز المكوّن من 6 أرقام', 'Enter the 6-digit code'), 1);
    m.disabled = true; m.classList.add('ld');
    try {
      const c = await sb.auth.mfa.challenge({ factorId: m.dataset.f });
      if (c.error) throw c.error;
      const v = await sb.auth.mfa.verify({ factorId: m.dataset.f, challengeId: c.data.id, code });
      if (v.error) throw v.error;
      await loadMe(); invalidateCache(); render({ keep: true });
    } catch (err) { m.disabled = false; m.classList.remove('ld'); toast(tt('الرمز غير صحيح أو انتهت صلاحيته', 'The code is wrong or expired'), 1); }
    return;
  }
  const b = e.target.closest && e.target.closest('[data-as-arev]');
  if (!b || !isAdm()) return;
  if (!window.confirm(tt('إلغاء هذا الربط؟ سيتوقف وصول المساعد فوراً.', 'Unlink this? The assistant loses access immediately.'))) return;
  b.disabled = true; b.classList.add('ld');
  const r = await sb.rpc('admin_assistant_revoke', { p_user: b.dataset.u, p_kind: b.dataset.k });
  if (r.error) { b.disabled = false; b.classList.remove('ld'); if (/forbidden/.test(String(r.error.message))) return render({ keep: true }); return toast(t('err'), 1); }
  toast(tt('تم إلغاء الربط', 'Unlinked'));
  render({ keep: true });
});
