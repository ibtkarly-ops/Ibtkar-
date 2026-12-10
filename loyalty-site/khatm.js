/* ختم — إعدادات وأدوات مشتركة */
window.KHATM = {
  URL: 'https://ppegbmqkcdwopakewetl.supabase.co',
  KEY: 'sb_publishable_5Ch9XW29qSLTxPuqvVVBnA_jjHsHtu0',   // مفتاح عام (publishable) — آمن في المتصفح
  // بعد ما تفعّل R2 وتنشر worker/logo-worker.js حط رابطه هنا (مثال: https://khatm-logos.xxx.workers.dev)
  // لو فاضي، الشعارات تتخزّن في Supabase Storage (باكت khatm-logos).
  LOGO_WORKER: ''
};
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const sb = window.supabase ? supabase.createClient(KHATM.URL, KHATM.KEY) : null;

function toast(m) { let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.append(t) } t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600) }

const ERR = { shop_not_found: 'المحل هذا ما لقيناهوش', bad_phone: 'رقم الهاتف مش صحيح', not_authenticated: 'لازم تدخل بحسابك', no_shop: 'سوّي محلك أول', customer_not_found: 'الزبون هذا ما مسجّلش عندك', not_enough_stamps: 'ما كمّلش الأختام لسا', plan_limit: 'وصلت حد الباقة المجانية — رقّي لباقة «محلك» عشان زبائن بلا حدود', shop_suspended: 'المحل موقوف حاليًا، كلّم الإدارة', busy: 'الضغط عالي شوية، جرّب بعد دقيقة', forbidden: 'ما عندكش صلاحية الأدمن', card_full: 'البطاقة كاملة — اصرف الهدية', 'Invalid login credentials': 'الإيميل أو كلمة السر غلط', 'User already registered': 'الإيميل هذا مسجّل من قبل', 'Email not confirmed': 'أكّد إيميلك من الرسالة اللي وصلتك وبعدين ادخل' };
function fmtWait(min) { const u = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n <= 10 ? n + ' ' + few : n + ' ' + many; const h = Math.floor(min / 60), m = min % 60; const a = h ? u(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة') : '', b = m ? u(m, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة') : ''; return a && b ? a + ' و' + b : a || b || 'لحظات' }
function errText(e) { const m = (e && (e.message || e)) + ''; const t = m.match(/too_soon:(\d+)/); if (t) return 'لسا بدري! الزبون هذا ينختم بعد ' + fmtWait(+t[1]); for (const k in ERR) if (m.includes(k)) return ERR[k]; if (/duplicate key.*slug|khatm_shops_slug_key/.test(m)) return 'الرابط هذا مأخوذ، جرّب غيره'; if (/password/i.test(m) && /6/.test(m)) return 'كلمة السر لازم 6 حروف على الأقل'; return 'صار خطأ، جرّب مرة ثانية'; }

/* صوت + اهتزاز + قصاصات */
let _ac; function beep(f = 520, d = .12, type = 'triangle') { try { _ac = _ac || new (window.AudioContext || window.webkitAudioContext)(); const o = _ac.createOscillator(), g = _ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(.18, _ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, _ac.currentTime + d); o.connect(g); g.connect(_ac.destination); o.start(); o.stop(_ac.currentTime + d) } catch (e) { } }
function thud() { beep(120, .18, 'sine'); setTimeout(() => beep(520, .1), 90) }
function win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, .2), i * 110)) }
function buzz(p) { try { navigator.vibrate && navigator.vibrate(p) } catch (e) { } }
let _C = [], _cv, _cx;
function confetti(n = 140, color) {
  if (!_cv) { _cv = document.createElement('canvas'); _cv.id = 'fx'; document.body.append(_cv); _cx = _cv.getContext('2d'); const rs = () => { _cv.width = innerWidth; _cv.height = innerHeight }; rs(); addEventListener('resize', rs); (function loop() { _cx.clearRect(0, 0, _cv.width, _cv.height); _C = _C.filter(c => c.l > 0); _C.forEach(c => { c.vy += .45; c.x += c.vx; c.y += c.vy; c.r += c.vr; c.l -= .009; _cx.save(); _cx.globalAlpha = Math.max(c.l, 0); _cx.translate(c.x, c.y); _cx.rotate(c.r); _cx.fillStyle = c.c; _cx.fillRect(-c.s / 2, -c.s / 4, c.s, c.s / 2); _cx.restore() }); requestAnimationFrame(loop) })() }
  const cl = [color || '#0f9d6b', '#34d399', '#fbbf24', '#0f172a', '#fff'];
  for (let i = 0; i < n; i++)_C.push({ x: innerWidth / 2, y: innerHeight * .55, vx: (Math.random() - .5) * 18, vy: -Math.random() * 17 - 4, s: Math.random() * 9 + 4, c: cl[i % 5], r: Math.random() * 6, vr: (Math.random() - .5) * .4, l: 1 })
}

/* بطاقة: ترسم الأختام (DOM آمن — بدون innerHTML للبيانات) */
function drawCard(el, { name, emoji, color, logo, needed, stamps, reward }) {
  const mk = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n };
  emoji = emoji || '☕';
  el.style.setProperty('--c', /^#[0-9a-f]{6}$/i.test(color) ? color : '#0f9d6b');
  el.style.setProperty('--cols', ({3:3,4:4,5:5,6:3,7:4,8:4,9:5,10:5,11:4,12:4})[needed] || 5);
  el.textContent = '';
  const top = mk('div', 'top');
  if (logo && /^https:\/\//.test(logo)) { const im = mk('img'); im.alt = ''; im.src = logo; im.onerror = () => im.replaceWith(mk('span', 'e', emoji)); top.append(im) } else top.append(mk('span', 'e', emoji));
  top.append(mk('span', 'nm', name || ''));
  const gr = mk('div', 'gr'); for (let i = 0; i < needed; i++)gr.append(mk('span', i < stamps ? 'on' : '', emoji));
  const left = Math.max(needed - stamps, 0), bt = mk('div', 'bt');
  bt.append(mk('span', '', left ? `باقي ${left} للهدية` : '🎉 هديتك جاهزة!'), mk('span', '', '🎁 ' + (reward || 'هدية')));
  el.append(top, gr, bt);
}
function tilt(el) { el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; el.style.transform = `perspective(700px) rotateY(${(x - .5) * 24}deg) rotateX(${(.5 - y) * 24}deg)`; el.style.setProperty('--mx', x * 100) }); el.addEventListener('pointerleave', () => el.style.transform = '') }
function reveal() { const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }), { threshold: .12 }); $$('.rv').forEach(e => io.observe(e)) }
/* إعدادات عامة قابلة للتعديل من الأدمن (السعر، حد المجاني، واتساب التواصل) */
async function loadSettings() {
  const d = { price_pro: '25', free_limit: '50', contact_whatsapp: '', contact_text: '' };
  try { const r = await fetch(KHATM.URL + '/rest/v1/khatm_settings?select=key,value', { headers: { apikey: KHATM.KEY } }); if (r.ok) (await r.json()).forEach(x => d[x.key] = x.value) } catch (e) { }
  return d;
}
const COOLDOWNS = [[0, 'بلا انتظار'], [15, '15 دقيقة'], [30, '30 دقيقة'], [60, 'ساعة'], [180, '3 ساعات'], [300, '5 ساعات'], [720, '12 ساعة'], [1440, 'يوم كامل']];
const COLORS = ['#0f9d6b', '#0ea5e9', '#7c3aed', '#e11d48', '#ea580c', '#0f172a'];
