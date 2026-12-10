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
const demoMock = (k) => {
  const c = { store: ['#2f54ff', '#7c5cff'], restaurant: ['#f59e0b', '#ef4444'], company: ['#0ea5a4', '#2f54ff'] }[k];
  return `<a class="demo" href="${me ? '#/app/new' : '#/login'}" data-rv><div class="demo-fr" style="--a:${c[0]};--b:${c[1]}">
    <div class="d-top"><i></i><i></i><i></i></div><div class="d-hero"><b></b><b></b><span></span></div>
    <div class="d-cards"><i></i><i></i><i></i></div></div><div class="dm"><b>${t('ty_' + k)}</b><span>${t('demo_cta')}${ic('arrow')}</span></div></a>`;
};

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
  <section class="lp-sec"><div class="wrap"><div class="sec-h" data-rv><h2>${t('demoT')}</h2><p class="sub">${t('demoD')}</p></div><div class="demos">${['store', 'restaurant', 'company'].map(demoMock).join('')}</div></div></section>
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
