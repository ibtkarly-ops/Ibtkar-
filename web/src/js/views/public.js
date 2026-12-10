/* ==========================================================================================================
   views/public.js — the public landing page.
   It never waits for the network: the page paints immediately and the price plans fill their slot when they arrive.
   (The old page awaited the plans query before showing anything, which looked like a hang on slow connections.)
   ========================================================================================================== */

/* the hero is also written into index.html (prerendered). Keep the two in sync. */
function heroCopyHTML() {
  const go = me ? '#/app/new' : '#/login';
  const ex = tt(
    ['متجر ورد بسيط مع صفحة تواصل', 'مطعم مشويات مع قائمة وأسعار', 'عيادة أسنان مع حجز مواعيد', 'شركة صيانة وخدماتها'],
    ['A small flower shop with a contact page', 'A grill restaurant with menu and prices', 'A dental clinic with booking', 'A repair company and its services']
  );
  return `<span class="kicker">${ic('sparkle')}${t('topsvc')}</span>
    <h1>${t('h1a')} <em>${t('h1b')}</em></h1>
    <p class="lead">${t('sub')}</p>
    <a class="prompt" href="${go}" aria-label="${t('start')}"><span class="prompt-t">${ex.map((x, i) => `<b style="--n:${i}">${x}</b>`).join('')}</span><span class="prompt-go">${t('start')}${ic('arrow')}</span></a>
    <div class="hero-cta"><a class="btn s lg" href="#/pricing">${t('see')}</a></div>
    <ul class="trust">${[['bolt', 1], ['pulse', 2], ['chat', 3], ['grid', 4]].map(([i, n]) => `<li>${ic(i)}${t('pill' + n)}</li>`).join('')}</ul>`;
}
function heroArtHTML() {
  return `<div class="hero-art" aria-hidden="true"><div class="mock"><div class="mock-top"><i></i><i></i><i></i><em>flowers.ibtkar.ly</em></div>
    <div class="mock-bd"><div class="m-chat">${tt('متجر ورد بسيط مع صفحة تواصل', 'A small flower shop with a contact page')}</div>
    <div class="m-site"><div class="m-hero"><b></b><b></b><span></span></div><div class="m-cards"><i></i><i></i><i></i></div><div class="m-bar"><i></i><i></i></div></div></div>
    <span class="m-badge">${ic('check')}${t('mk_pub')}</span></div></div>`;
}
const SITE_TYPES = [['company', 'build'], ['store', 'shop'], ['restaurant', 'food'], ['landing', 'bolt']];
/* "جرّب الآن": the real site generator running in the page. Nothing is saved or sent. It needs the gen chunk (≈130 KB), so it is
   fetched only when the section is about to be seen. Two stacked frames swap once the new page has loaded: no white flash, no redraw. */
const STU_COLORS = ['#2f54ff', '#0ea5a4', '#f59e0b', '#ef4444', '#8b5cf6', '#16a34a'];
const STU_NAMES = {
  company: ['شركة النور للخدمات', 'Al Noor Services'], store: ['متجر الورد', 'Rose Shop'],
  restaurant: ['مطعم السراج', 'Al Siraj Grill'], landing: ['استوديو الخطوة', 'Step Studio']
};
Object.assign(T.ar, {
  stuT: 'جرّب الآن، وشوف موقعك قبل ما تسجّل', stuD: 'اكتب اسم نشاطك واختر نوعه ولونه، وشاهد موقعاً حقيقياً يُبنى أمامك بنفس محرّك ابتكار.',
  stuName: 'اسم نشاطك', stuDesc: 'وصف قصير (اختياري)', stuDescPh: 'مثلاً: نخدمك بجودة وسرعة', stuType: 'نوع الموقع', stuCol: 'اللون',
  stuShuf: 'تصميم آخر', stuGo: 'ابنِ موقعي بهذا الشكل', stuNote: 'معاينة تجريبية بأصناف نموذجية. لا يُحفظ ولا يُرسل أي شيء.',
  stuFr: 'معاينة حيّة لموقعك', stuErr: 'تعذّر تحميل المعاينة. حدّث الصفحة وجرّب مرة ثانية.'
});
Object.assign(T.en, {
  stuT: 'Try it now, and see your site before you sign up', stuD: 'Type your business name, pick a type and a colour, and watch a real site build itself in front of you with the same engine.',
  stuName: 'Your business name', stuDesc: 'Short description (optional)', stuDescPh: 'e.g. Quality service, delivered fast', stuType: 'Site type', stuCol: 'Colour',
  stuShuf: 'Another design', stuGo: 'Build my site like this', stuNote: 'A demo preview with sample items. Nothing is saved or sent.',
  stuFr: 'Live preview of your site', stuErr: 'The preview could not load. Refresh the page and try again.'
});
function studioHTML() {
  const ty = 'store';
  return `<section class="lp-sec studio" id="studio"><div class="wrap">
    <div class="sec-h" data-rv><h2>${t('stuT')}</h2><p class="sub">${t('stuD')}</p></div>
    <div class="stu" data-rv>
      <div class="card stu-ctl">
        <label for="stuName">${t('stuName')}</label>
        <input id="stuName" maxlength="40" autocomplete="off" placeholder="${esc(tt(STU_NAMES[ty][0], STU_NAMES[ty][1]))}">
        <label for="stuDesc">${t('stuDesc')}</label>
        <input id="stuDesc" maxlength="90" autocomplete="off" placeholder="${esc(t('stuDescPh'))}">
        <span class="stu-l">${t('stuType')}</span>
        <div class="stu-ty" role="radiogroup" aria-label="${esc(t('stuType'))}">${SITE_TYPES.map(([k, i]) => `<button type="button" role="radio" aria-checked="${k === ty}" data-ty="${k}">${ic(i)}${t('ty_' + k)}</button>`).join('')}</div>
        <span class="stu-l">${t('stuCol')}</span>
        <div class="stu-co" role="radiogroup" aria-label="${esc(t('stuCol'))}">${STU_COLORS.map((c, i) => `<button type="button" role="radio" aria-checked="${i === 0}" data-c="${c}" style="--c:${c}" aria-label="${c}"></button>`).join('')}</div>
        <div class="stu-act"><button type="button" class="btn s" id="stuShuf">${ic('refresh')}${t('stuShuf')}</button><a class="btn p" id="stuGo" href="${me ? '#/app/new' : '#/signup'}">${ic('sparkle')}${t('stuGo')}</a></div>
        <p class="stu-note">${t('stuNote')}</p>
      </div>
      <div class="stu-ph"><div class="stu-dev"><i class="stu-sk" aria-hidden="true"></i>
        <iframe class="stu-f" title="${esc(t('stuFr'))}" sandbox="allow-scripts"></iframe>
        <iframe class="stu-f" title="${esc(t('stuFr'))}" sandbox="allow-scripts" inert></iframe>
        <p class="stu-err" role="alert" hidden>${t('stuErr')}</p></div></div>
    </div></div></section>`;
}
function studioWire(V) {
  const box = V.querySelector('#studio');
  if (!box || box._on) return;
  box._on = 1;
  const st = { ty: 'store', col: STU_COLORS[0], seed: 0, tok: 0, front: 0, ready: false, tm: 0 };
  const fr = [...box.querySelectorAll('.stu-f')], dev = box.querySelector('.stu-dev'), err = box.querySelector('.stu-err');
  const nm = box.querySelector('#stuName'), ds = box.querySelector('#stuDesc');
  const fail = (on) => { err.hidden = !on; dev.classList.toggle('err', on); };
  const run = async () => {
    if (!st.ready) return;
    const tok = ++st.tok;
    try { await window.__ibkNeed('gen'); } catch (e) { if (tok === st.tok) fail(true); return; }
    if (tok !== st.tok || !box.isConnected) return;
    const en = L === 'en', nmv = nm.value.trim() || STU_NAMES[st.ty][en ? 1 : 0];
    const brief = {
      type: st.ty, lang: en ? 'en' : 'ar', name: nmv, color: st.col, desc: ds.value.trim(), phone: '0900000000', cur: en ? 'LYD' : 'د.ل',
      addr: tt('طرابلس، ليبيا', 'Tripoli, Libya'), hours: tt('يومياً 9 ص - 9 م', 'Daily 9am - 9pm'), dna: window.newDNA(st.ty, 'studio' + st.seed)
    };
    let html;
    try { html = window.genSite({ ...brief, _data: window.siteItems(brief) }); } catch (e) { fail(true); return; }
    fail(false);
    const back = fr[1 - st.front], cur = fr[st.front];
    back.onload = () => {
      back.onload = null;
      if (tok !== st.tok) return;
      back.inert = false; back.classList.add('on'); cur.classList.remove('on'); cur.inert = true;
      st.front = 1 - st.front; dev.classList.add('ok');
    };
    back.srcdoc = html;
  };
  const pick = (grp, attr, val) => grp.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset[attr] === val)));
  box.querySelector('.stu-ty').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-ty]');
    if (!b || b.dataset.ty === st.ty) return;
    st.ty = b.dataset.ty; pick(b.parentNode, 'ty', st.ty);
    nm.placeholder = STU_NAMES[st.ty][L === 'en' ? 1 : 0];
    run();
  });
  box.querySelector('.stu-co').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-c]');
    if (!b || b.dataset.c === st.col) return;
    st.col = b.dataset.c; pick(b.parentNode, 'c', st.col); run();
  });
  box.querySelector('#stuShuf').addEventListener('click', () => { st.seed++; run(); });
  const typed = () => { clearTimeout(st.tm); st.tm = setTimeout(run, 280); };
  nm.addEventListener('input', typed); ds.addEventListener('input', typed);
  box.querySelector('#stuGo').addEventListener('click', () => {
    try { sessionStorage.setItem('ibk.studio', JSON.stringify({ ty: st.ty, name: nm.value.trim(), desc: ds.value.trim(), t: Date.now() })); } catch (e) {}
  });
  const go = () => { st.ready = true; run(); };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '500px 0px' });
    io.observe(box);
  } else go();
}
/* what the visitor tried on the landing page seeds the new-site page once: the AI chat gets a first message, the form gets type, name and idea */
function studioPrefill(V) {
  const wz = V.querySelector('form[data-form="wizard"]'), ch = V.querySelector('form[data-form="nsmsg"] textarea[name="m"]');
  if (!wz && !ch) return;
  let p = null;
  try { p = JSON.parse(sessionStorage.getItem('ibk.studio') || 'null'); sessionStorage.removeItem('ibk.studio'); } catch (e) { p = null; }
  if (!p || !(Date.now() - p.t < 6 * 36e5) || !STU_NAMES[p.ty]) return;
  if (wz) {
    const r = wz.querySelector(`input[name="type"][value="${p.ty}"]`);
    if (r) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); }
    const n = wz.querySelector('input[name="name"]');
    if (n && p.name) { n.value = p.name; n.dispatchEvent(new Event('input', { bubbles: true })); }
    const d = wz.querySelector('textarea[name="desc"]');
    if (d && p.desc) d.value = p.desc;
  }
  if (ch && !ch.value) {
    const ty = t('ty_' + p.ty);
    ch.value = tt(`أريد موقع ${ty}${p.name ? ` باسم «${p.name}»` : ''}${p.desc ? `. ${p.desc}` : ''}`, `I want a ${ty} site${p.name ? ` called "${p.name}"` : ''}${p.desc ? `. ${p.desc}` : ''}`);
    ch.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

/* the three service cards (also used at the top of the customer dashboard) */
Object.assign(T.ar, {
  hub_dom: 'دومين وإيميل', hub_dom_d: 'اطلب اسم نطاق لموقعك وبريداً احترافياً باسم نشاطك، ونتولى الترتيب.',
  hub_link: 'ربط موقعك الحالي', hub_link_d: 'موقعك على منصة ثانية؟ اربطه وتابع زواره ورحلة زبائنه، ونبهك إذا توقف.',
  link_soon_t: 'ربط موقعي', link_soon_d: 'ربط موقعك الحالي قادم قريباً. أنشئ موقعك الجديد الآن، وسنُعلمك فور إطلاقه.',
  hub_khatm: 'ختمات', hub_khatm_d: 'بطاقات ولاء رقمية بالأختام: زبائنك يجمعون ختماً مع كل زيارة ويستلمون مكافأتهم.',
  hub_assistants: 'المساعدات الذكية', hub_assistants_d: 'اربط Claude أو ChatGPT بحسابك واسأله بالعربي عن مبيعاتك وطلباتك وعملائك.'
});
Object.assign(T.en, {
  hub_dom: 'Domain & email', hub_dom_d: 'Ask for a domain name and a professional mailbox in your business name. We arrange it.',
  hub_link: 'Link your current site', hub_link_d: 'Built elsewhere? Link it to follow visitors and the customer journey, and get alerted if it goes down.',
  link_soon_t: 'Link my site', link_soon_d: 'Linking your existing site is coming soon. Build your new site now, and we will tell you when it launches.',
  hub_khatm: 'Khatmat', hub_khatm_d: 'Digital stamp loyalty cards: your customers collect a stamp on every visit and earn a reward.',
  hub_assistants: 'Smart assistants', hub_assistants_d: 'Link Claude or ChatGPT to your account and ask about your sales, orders and customers in plain words.'
});
function hubCards() {
  const go = me ? '#/app/new' : '#/signup';
  const hubSoon = (k, i) => `<div class="hub-c soon" aria-disabled="true"><span class="hub-b">${ic('lock')}${t('hub_soon')}</span><div class="hub-i">${ic(i)}</div><h3>${t('hub_' + k)}</h3><p>${t('hub_' + k + '_d')}</p></div>`;
  const hubOpen = (href, k, i, extra) => `<a class="hub-c${extra || ''}" href="${href}"><span class="hub-b ok"><i></i>${t('hub_avail')}</span><div class="hub-i">${ic(i)}</div><h3>${t('hub_' + k)}</h3><p>${t('hub_' + k + '_d')}</p><span class="hub-go">${t('hub_open')}${ic('arrow')}</span></a>`;
  return `<div class="hub">${hubOpen(go, 'site', 'globe', ' main')}${me && svcOpen('bot') ? hubOpen('#/app/bot', 'bot', 'chat') : hubSoon('bot', 'chat')}${me && svcOpen('apps') ? hubOpen(canApps() ? '#/app/apps' : '#/app/billing', 'apps', 'phone') : hubSoon('apps', 'phone')}
    ${me && svcOpen('link') ? hubOpen('#/app/link', 'link', 'link') : hubSoon('link', 'link')}
    ${me && svcOpen('assistants') ? hubOpen('#/app/assistants', 'assistants', 'sparkle') : hubSoon('assistants', 'sparkle')}
    ${hubOpen(me ? '#/app/services' : '#/signup', 'dom', 'mail')}
    ${svcOpen('khatm') ? `<a class="hub-c" href="https://khatm.ibtkar.ly" target="_blank" rel="noopener"><span class="hub-b ok"><i></i>${t('hub_avail')}</span><div class="hub-i">${ic('card')}</div><h3>${t('hub_khatm')}</h3><p>${t('hub_khatm_d')}</p><span class="hub-go">${t('hub_open')}${ic('external')}</span></a>` : ''}</div>`;
}

async function vHome() {
  const html = `<section class="hero" id="hero"><div class="hero-bg" aria-hidden="true"><i class="orb a"></i><i class="orb b"></i></div>
    <div class="wrap hero-in"><div class="hero-copy">${heroCopyHTML()}</div>${heroArtHTML()}</div></section>
  <div class="marq" aria-hidden="true"><div>${[0, 1].flatMap(() => ['company', 'store', 'restaurant', 'landing']).map((x) => `<span>${t('ty_' + x)}</span>`).join('')}</div></div>
  <section class="lp-sec"><div class="wrap"><div class="sec-h" data-rv><h2>${t('hub_t')}</h2><p class="sub">${t('hub_d')}</p></div>${hubCards()}</div></section>
  <section class="lp-sec alt"><div class="wrap"><div class="sec-h" data-rv><h2>${t('featT')}</h2><p class="sub">${t('svcD')}</p></div>
    <div class="lp-grid">${[['bolt', 1], ['pulse', 2], ['chat', 3]].map(([i, n]) => `<div class="card lp-card" data-rv><div class="ico">${ic(i)}</div><h3>${t('sv' + n)}</h3><p>${t('sv' + n + 'd')}</p></div>`).join('')}</div>
    <div class="lp-why" data-rv>${[1, 2, 3, 4].map((n) => `<div>${ic('check')}<span>${t('cp' + n)}</span></div>`).join('')}</div></div></section>
  ${studioHTML()}
  <section class="lp-sec alt"><div class="wrap"><div class="sec-h" data-rv><h2>${t('howT')}</h2></div><div class="steps">${[1, 2, 3].map((n) => `<div class="card step" data-rv><b class="step-n">${n}</b><h3>${t('s' + n)}</h3><p>${t('s' + n + 'd')}</p></div>`).join('')}</div></div></section>
  <section class="lp-sec lp-app"><div class="wrap lp-apin"><div data-rv><span class="kicker">${t('hap_tag')}</span><h2>${t('hap_t')}</h2><p class="lead">${t('hap_d')}</p>
    <ol class="lp-apst">${[1, 2, 3].map((n) => `<li><b>${n}</b><div><h3>${t('ap_how' + n)}</h3><p>${t('hap_s' + n)}</p></div></li>`).join('')}</ol><span class="chip wa">${ic('lock')}${t('hub_soon')}</span></div>
    <div class="lp-phone" aria-hidden="true" data-rv><div class="ph-scr"><div class="ph-bar"><span>9:41</span><span>●●●</span></div><div class="ph-msg u">${tt('تطبيق لحجز مواعيد صالون', 'A salon booking app')}</div><div class="ph-msg a">${tt('خطة: 4 شاشات · ألوان وردية · حجز وتذكير', 'Plan: 4 screens · pink theme · booking & reminders')}</div><div class="ph-card"><i></i><div><b></b><b style="width:60%"></b></div></div><div class="ph-card"><i style="background:#f59e0b"></i><div><b></b><b style="width:45%"></b></div></div><div class="ph-tabs"><i></i><i></i><i></i><i></i></div></div></div></div></section>
  <section class="lp-sec"><div class="wrap"><div class="sec-h" data-rv><h2>${t('typesT')}</h2><p class="sub">${t('typesD')}</p></div>
    <div class="lp-types">${SITE_TYPES.map(([r, c]) => `<div class="card lp-card" data-rv><div class="ico">${ic(c)}</div><h3>${t('ty_' + r)}</h3><p>${t('tyd_' + r)}</p></div>`).join('')}<a class="card lp-card" href="#/apps" data-rv><span class="chip wa">${t('soon')}</span><div class="ico">${ic('phone')}</div><h3>${t('apps')}</h3><p>${t('appsD')}</p></a></div></div></section>
  <section class="lp-sec alt" id="plans"><div class="wrap"><div class="sec-h" data-rv><h2>${t('plansT')}</h2><p class="sub">${t('plansD')}</p></div>${plansHTML()}</div></section>
  <section class="lp-sec faq"><div class="wrap narrow"><div class="sec-h" data-rv><h2>${t('faqT')}</h2></div><div data-rv>${[1, 2, 3, 4].map((n) => `<details><summary>${t('q' + n)}${ic('chev')}</summary><p>${t('a' + n)}</p></details>`).join('')}</div></div></section>
  <div class="wrap"><section class="cta" data-rv><h2>${t('ctaT')}</h2><p>${t('ctaD')}</p><a class="btn lg" href="${me ? '#/app/new' : '#/signup'}">${t('start')}</a></section></div>`;
  return html;
}
/* Plans are fetched once and kept. When they are already known they are printed straight into the page: no placeholder and
   no second paint. Otherwise placeholders are shown and the slot belonging to THIS render is filled when they arrive.
   The slot is found by a per-render token, not by id: the landing page and the pricing page both have a plan slot, and
   while the new page was still being returned the old one was in the document, so the plans were written into the old
   (about to be removed) slot and the new page stayed on grey placeholders for good. */
let planTok = 0;
const PLAN_SK = `<div class="grid pcs">${'<div class="card plan sk-card"><i class="sk"></i><i class="sk"></i><i class="sk"></i></div>'.repeat(3)}</div>`;
function plansHTML() {
  const tok = ++planTok;
  if (!fillPlans.cache) fillPlans(tok);
  return `<div id="planslot" class="planslot" data-pt="${tok}">${fillPlans.cache ? planCards(fillPlans.cache) : PLAN_SK}</div>`;
}
/* the slot only exists once the html being returned has been put on the page, so wait for it (up to 10 s) */
function planSlot(tok) {
  return new Promise((res) => {
    let n = 0;
    (function f() {
      const s = document.querySelector('.planslot[data-pt="' + tok + '"]');
      if (s || n++ > 250) res(s); else setTimeout(f, 40);
    })();
  });
}
function loadPlans() {
  return fillPlans.p || (fillPlans.p = withTimeout(sb.from('plans').select('*').eq('active', true).order('sort'), 12000, 'slow')
    .then((r) => (fillPlans.cache = r.data || []))
    .catch((e) => { fillPlans.p = null; throw e; }));
}
async function fillPlans(tok) {
  try {
    const plans = await loadPlans();
    const slot = await planSlot(tok);
    if (slot) { slot.innerHTML = planCards(plans); slot.classList.add('in'); }
  } catch (e) {
    const slot = await planSlot(tok);
    if (slot) slot.innerHTML = `<div class="empty">${t('slow')}<br><br><button class="btn s" data-act="retry">${t('retry')}</button></div>`;
  }
}
async function vPricing() {
  const html = `<div class="wrap sec"><div class="ph c"><h1>${t('pricing')}</h1><p class="mut">${t('plansD')}</p></div>${plansHTML()}</div>`;
  return html;
}
