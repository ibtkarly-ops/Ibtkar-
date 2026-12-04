import { CFG, $, $$, rpc, esc, money, icon, getHome, scard, wireCards, reveal, waLink, countUp, num } from '../core.js';
const FEATS = [
  ['store', 'موقع كامل لمتجرك', 'واجهة احترافية باسمك وألوانك وشعارك، تُفتح من أي هاتف بلمسة.'],
  ['cart', 'طلبات تصلك على واتساب', 'الزبون يختار ويطلب، وتصلك التفاصيل جاهزة على واتساب بدون تعقيد.'],
  ['sliders', 'تصميم تختاره بنفسك', 'قوالب وأشكال أزرار وبطاقات وخطوط — غيّرها وشاهد النتيجة فورًا.'],
  ['chart', 'إحصائيات تفهمها', 'مبيعاتك وأكثر منتجاتك طلبًا وعملاؤك المتكررون في لوحة واحدة.'],
  ['search', 'بحث ذكي للزبائن', 'يفهم الأخطاء الإملائية واللهجة، ولا ينتهي أبدًا بصفحة فارغة.'],
  ['shield', 'أمان على مستوى المنصة', 'عزل كامل لبيانات كل متجر وحماية من الطلبات الوهمية والإغراق.'],
];
const STEPS = [['سجّل بقوقل', 'دخول بنقرة، وأضف رقمك مرة واحدة.'], ['افتح متجرك', 'اسم ورابط وقسم — ويصبح متجرك جاهزًا.'], ['أضف منتجاتك', 'بنفسك أو نضيفها لك، وبأول منتج يبدأ شهرك المجاني.'], ['استقبل الطلبات', 'تنبيه فوري وإدارة الحالة حتى التسليم.']];
const FAQ = [
  ['كم تكلفة المنصة؟', cfg => `${money(cfg.price)} شهريًا بدون عمولة على مبيعاتك. ${cfg.free_left > 0 ? `وأول ${cfg.free_slots} متجرًا يحصلون على ${cfg.free_days} يومًا مجانًا (متبقٍّ ${cfg.free_left}).` : ''}`],
  ['متى يبدأ الشهر المجاني؟', () => 'مع إضافة أول منتج لمتجرك، وليس عند التسجيل — لتأخذ وقتك في التجهيز.'],
  ['كيف تصلني الطلبات؟', () => 'يُحفظ الطلب في لوحتك مع تنبيه، ويُرسل نص جاهز للزبون ليبعثه لك عبر واتساب.'],
  ['هل يمكن أن تضيفوا المنتجات لي؟', () => 'نعم، يمكنك الإضافة بنفسك أو يضيفها فريق المنصة نيابة عنك، وبالطريقتين معًا.'],
  ['ماذا يحدث إذا انتهى اشتراكي؟', () => 'يختفي متجرك للزبائن مؤقتًا دون حذف أي شيء، ويعود فور التجديد.'],
];
export default async function (ctx) {
  const root = ctx.el; const login = '#/welcome';
  let home = null; try { home = await getHome(); } catch { }
  const cfg = home?.config || { price: 100, free_days: 30, free_slots: 20, free_left: 0 };
  let shown = []; try { shown = (await rpc('mt_list_stores', { p_limit: 6, p_offset: 0 })).stores || []; } catch { }
  const go = id => `<button data-go="${id}">`;
  root.innerHTML = `<div class="lp">
  <header class="lnav" id="lnav"><div class="wrap"><a class="lbrand" href="#/landing"><i><svg viewBox="0 0 24 24"><path d="M4 9l1-5h14l1 5M4 9a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0M5 11v9h14v-9"/></svg></i>متاجر</a>
    <nav class="llinks">${go('f')}المميزات</button>${go('h')}كيف تعمل</button>${go('p')}الأسعار</button>${go('q')}الأسئلة</button></nav><a class="btn" href="${login}">دخول</a></div></header>
  <section class="lhero"><i class="orb o1"></i><i class="orb o2"></i><i class="orb o3"></i><div class="wrap lgrid"><div>
    <span class="chip" style="background:rgba(255,255,255,.14);color:#fff;margin-bottom:16px">🇱🇾 منصة المتاجر الليبية</span>
    <h1>متجرك الخاص.<br><em>جاهز في دقائق.</em></h1><p class="lead">افتح موقعًا كاملًا لمتجرك، اعرض منتجاتك بتصميم يشبهك، واستقبل الطلبات على واتساب — بدون مبرمج وبدون عمولة.</p>
    <div class="lcta"><a class="btn w" href="${login}">ابدأ متجرك الآن</a>${go('s')}<span class="btn o">شاهد متاجر حقيقية</span></button></div>
    <div class="ltrust"><span>${icon('check')} بدون عمولة</span><span>${icon('check')} ${cfg.free_days} يومًا مجانًا</span><span>${icon('check')} يعمل كتطبيق على الهاتف</span></div></div>
    <div style="position:relative"><div class="phone3"><div class="scr"><div class="top"><b>ح</b></div><div class="bodyp"><h5>حلويات الأمل</h5><div class="muted" style="font-size:11px">كيك وحلويات طازجة كل يوم</div><div class="pp"><div class="pi"><i></i><span>كيكة شوكولاتة</span><s>45 د.ل</s></div><div class="pi"><i></i><span>تشيز كيك</span><s>60 د.ل</s></div><div class="pi"><i></i><span>كب كيك</span><s>12 د.ل</s></div><div class="pi"><i></i><span>بقلاوة</span><s>30 د.ل</s></div></div></div><div class="cb"><span>عرض السلة · 2</span><span>105 د.ل</span></div></div></div>
    <div class="fchip a">${icon('bell')} طلب جديد #128</div><div class="fchip b">${icon('cart')} وصل على واتساب ✓</div></div></div></section>
  <section class="lsec" id="s-f"><div class="wrap"><div class="lh rv"><small>لماذا متاجر</small><h2>كل ما يحتاجه متجرك في مكان واحد</h2><p>صُممت للتاجر الليبي: سريعة، بالعربية، وتعمل من الهاتف.</p></div>
    <div class="lfeat">${FEATS.map((f, i) => `<div class="lf rv" style="transition-delay:${i * 60}ms"><div class="ico">${icon(f[0])}</div><h3>${f[1]}</h3><p>${f[2]}</p></div>`).join('')}</div></div></section>
  ${shown.length ? `<section class="lsec alt" id="s-s"><div class="wrap"><div class="lh rv"><small>متاجر على المنصة</small><h2>تصفّح متاجر حقيقية</h2><p>كل متجر بتصميمه الخاص وهويته.</p></div><div class="grid" id="lshow">${shown.map((s, i) => scard(s, i)).join('')}</div></div></section>` : ''}
  <section class="lsec" id="s-h"><div class="wrap"><div class="lh rv"><small>كيف تعمل</small><h2>أربع خطوات وتبدأ البيع</h2></div><div class="lsteps">${STEPS.map((s, i) => `<div class="ls rv" style="transition-delay:${i * 70}ms"><h3>${s[0]}</h3><p>${s[1]}</p></div>`).join('')}</div></div></section>
  <section class="lsec alt" id="s-p"><div class="wrap"><div class="lh rv"><small>الأسعار</small><h2>باقة واحدة بسيطة</h2><p>بدون رسوم خفية وبدون عمولة على الطلبات.</p></div>
    <div class="lprice rv">${cfg.free_left > 0 ? `<span class="tg">🎁 ${cfg.free_days} يومًا مجانًا — باقي ${cfg.free_left} مكان</span>` : ''}<div class="pr"><span data-n="${num(cfg.price)}">0</span> <small>د.ل / شهر</small></div><p style="opacity:.85">كل شيء مشمول</p>
    <ul>${['موقع متجر كامل برابط خاص', 'منتجات وأقسام وصور', 'استقبال طلبات وإدارة حالاتها', 'تخصيص كامل لتصميم المتجر', 'إحصائيات ولوحة تحكم', 'دعم عبر واتساب'].map(x => `<li>${icon('check')}${x}</li>`).join('')}</ul><a class="btn" href="${login}">ابدأ الآن</a></div></div></section>
  <section class="lsec" id="s-q"><div class="wrap"><div class="lh rv"><small>الأسئلة الشائعة</small><h2>إجابات سريعة</h2></div><div class="lfaq">${FAQ.map(([q, a]) => `<details class="rv"><summary>${q}</summary><p>${esc(a(cfg))}</p></details>`).join('')}</div></div></section>
  <section class="lcta2"><div class="wrap"><h2>جاهز تفتح متجرك؟</h2><p>سجّل بقوقل الآن وابدأ بإضافة أول منتج.</p><a class="btn" href="${login}">ابدأ مجانًا</a>${CFG.support_phone ? `<p style="margin:18px 0 0;font-size:14px">أو <a style="text-decoration:underline" target="_blank" rel="noopener" href="${esc(waLink(CFG.support_phone, 'مرحبًا، أريد معرفة المزيد عن منصة متاجر'))}">تواصل معنا على واتساب</a></p>` : ''}</div></section>
  <footer class="lfoot"><div class="wrap"><span>© ${new Date().getFullYear()} متاجر — ليبيا</span><span>${CFG.support_phone ? `<a target="_blank" rel="noopener" href="${esc(waLink(CFG.support_phone, 'مرحبًا'))}">تواصل معنا</a>` : ''}</span></div></footer></div>`;
  wireCards(root); reveal(root);
  const nav = $('#lnav'); const orbs = $$('.orb', root);
  const onS = () => { nav.classList.toggle('sc2', scrollY > 30); const y = scrollY; if (y < 900) orbs.forEach((o, i) => o.style.translate = `0 ${y * (.12 + i * .06)}px`); };
  addEventListener('scroll', onS, { passive: true }); ctx.onLeave(() => removeEventListener('scroll', onS)); onS();
  root.onclick = e => { const g = e.target.closest('[data-go]'); if (g) { (document.getElementById('s-' + g.dataset.go) || $('#s-f'))?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } };
  const cn = $('[data-n]', root); if (cn) { const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { countUp(cn, num(cn.dataset.n)); io.disconnect(); } })); io.observe(cn); }
}
