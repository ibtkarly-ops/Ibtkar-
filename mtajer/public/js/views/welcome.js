// First screen: sign in with Google (the primary path). Email/password stays as a quiet fallback.
import { CFG, $, sb, GOOGLE, fail, toast, icon } from '../core.js';
const LOGO = '<svg viewBox="0 0 24 24"><path d="M4 9l1-5h14l1 5M4 9a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0M5 11v9h14v-9"/></svg>';
export default async function (ctx) {
  ctx.el.innerHTML = `<section class="welcome"><div class="mesh"><i></i><i></i><i></i></div><div class="wc">
    <div class="wlogo">${LOGO}</div><h1>متاجر</h1><p class="lead">كل متاجر ليبيا في تطبيق واحد. اختر، اطلب، وتصلك التفاصيل على واتساب.</p>
    <div class="fl"><span style="--i:0">🍰 حلويات</span><span style="--i:1">🍔 مطاعم</span><span style="--i:2">🛒 بقالة</span><span style="--i:3">👗 أزياء</span></div>
    <button class="gbtn" id="g">${GOOGLE}<span>المتابعة بقوقل</span></button>
    ${CFG.require_login === false ? '<a class="wl" href="#/" id="skip">تصفّح بدون حساب</a>' : ''}
    <details><summary>الدخول بالبريد وكلمة المرور</summary><form id="ef"><input class="inp" name="email" type="email" placeholder="البريد الإلكتروني" required dir="ltr" autocomplete="email"><input class="inp" name="pw" type="password" placeholder="كلمة المرور (8 أحرف على الأقل)" minlength="8" required dir="ltr" autocomplete="current-password"><div class="two keep"><button class="btn ghost" data-m="in">دخول</button><button class="btn ghost" data-m="up" type="button">حساب جديد</button></div></form></details>
    <small>بالمتابعة فأنت توافق على شروط الاستخدام وسياسة الخصوصية.</small></div></section>`;
  const g = $('#g');
  g.onclick = async () => {
    if (!sb) return toast('التطبيق غير موصول بقاعدة البيانات بعد.', 'er');
    g.disabled = true; g.querySelector('span').textContent = 'جارٍ التحويل إلى قوقل…';
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } });
    if (error) { g.disabled = false; g.querySelector('span').textContent = 'المتابعة بقوقل'; toast(/provider.*not enabled|unsupported/i.test(error.message) ? 'دخول قوقل غير مفعّل بعد في إعدادات المشروع.' : error.message, 'er'); }
  };
  const ef = $('#ef'); let mode = 'in';
  ef.querySelector('[data-m=up]').onclick = () => { mode = 'up'; ef.requestSubmit(); };
  ef.onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    try {
      if (mode === 'up') { const { data, error } = await sb.auth.signUp({ email: f.email.value, password: f.pw.value }); if (error) throw error; if (!data.session) { mode = 'in'; return toast('أرسلنا رسالة تأكيد إلى بريدك. فعّل الحساب ثم ادخل.', 'ok'); } }
      else { const { error } = await sb.auth.signInWithPassword({ email: f.email.value, password: f.pw.value }); if (error) throw error; }
    } catch (er) { toast(/invalid|credentials/i.test(er.message || '') ? 'البريد أو كلمة المرور غير صحيحة.' : /confirm/i.test(er.message || '') ? 'فعّل حسابك من رسالة البريد أولًا.' : (er.message || 'تعذّر الدخول.'), 'er'); }
    mode = 'in';
  };
}
