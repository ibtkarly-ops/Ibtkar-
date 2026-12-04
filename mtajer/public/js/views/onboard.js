// Step 2 after Google: we need the customer's phone number (orders and WhatsApp are built on it).
import { S, $, $$, rpc, loadMe, esc, avatar, firstName, normPhone, prettyPhone, confetti, haptic, toast, fail } from '../core.js';
const CITIES = ['طرابلس', 'بنغازي', 'مصراتة', 'الزاوية', 'زليتن', 'البيضاء', 'سبها', 'غريان', 'طبرق', 'الخمس', 'صبراتة', 'أجدابيا'];
export default async function (ctx) {
  const p = S.profile || {};
  ctx.el.innerHTML = `<section class="ob"><div class="obc page"><div class="steps"><i class="on"></i><i class="on"></i></div>
    <div class="row" style="margin-bottom:18px">${avatar()}<div><div class="muted sm">تم الدخول بنجاح ✓</div><h1 style="font-size:23px;line-height:1.3">أهلًا ${esc(firstName())} 👋</h1></div></div>
    <h2 style="font-size:20px;margin-bottom:4px">خطوة أخيرة: رقم هاتفك</h2><p class="muted" style="margin-bottom:18px">نستخدمه ليتواصل معك المتجر بخصوص طلبك ويعرفك على واتساب. لن نشاركه مع أحد غير المتجر الذي تطلب منه.</p>
    <form id="of" class="col"><label class="f" style="margin:0"><span>الاسم</span><input class="inp" name="name" required minlength="2" maxlength="80" value="${esc(p.full_name || '')}" autocomplete="name"></label>
    <label class="f" style="margin:0"><span>رقم الهاتف (واتساب)</span><div class="phone"><div class="cc">🇱🇾 +218</div><input class="inp" name="phone" type="tel" inputmode="tel" required placeholder="91 234 5678" autocomplete="tel-national" autofocus></div><small class="muted xs" id="pv" style="display:block;margin-top:6px;min-height:18px"></small></label>
    <div class="f" style="margin:0"><span class="muted sm" style="display:block;margin-bottom:6px">مدينتك</span><div class="row" id="cc" style="gap:7px">${CITIES.map(c => `<button type="button" class="chip n" data-c="${c}">${c}</button>`).join('')}</div><input class="inp" name="city" maxlength="40" placeholder="أو اكتب مدينتك" style="margin-top:10px" value="${esc(p.city || '')}"></div>
    <button class="btn lg block" id="go" disabled>ابدأ التسوّق</button></form></div></section>`;
  const f = $('#of'), btn = $('#go'), pv = $('#pv');
  const check = () => { const n = normPhone(f.phone.value); pv.textContent = f.phone.value ? (n ? '✓ ' + prettyPhone(n) : 'الرقم غير مكتمل') : ''; pv.style.color = n ? 'var(--ok)' : 'var(--tx2)'; btn.disabled = !(n && f.name.value.trim().length >= 2); return n; };
  f.addEventListener('input', check); check();
  $('#cc').onclick = e => { const c = e.target.closest('[data-c]'); if (!c) return; haptic(8); f.city.value = c.dataset.c; $$('[data-c]').forEach(x => x.classList.toggle('n', x !== c)); };
  f.onsubmit = async e => {
    e.preventDefault(); const n = check(); if (!n) return; btn.disabled = true; btn.innerHTML = '<i class="spinner"></i> جارٍ الحفظ…';
    try {
      const r = await rpc('mta_save_profile', { p_name: f.name.value, p_phone: f.phone.value, p_city: f.city.value, p_address: p.address || '' });
      if (!r.ok) { btn.disabled = false; btn.textContent = 'ابدأ التسوّق'; return toast({ bad_phone: 'رقم الهاتف غير صحيح.', bad_name: 'اكتب اسمك.', too_long: 'النص طويل.' }[r.error] || 'تعذّر الحفظ.', 'er'); }
      confetti(60); haptic(30); await loadMe(); const next = sessionStorage.mt_next; sessionStorage.removeItem('mt_next');
      setTimeout(() => { const target = next && !/welcome|onboard/.test(next) ? next : '#/'; if ((location.hash || '#/') === target) ctx.refresh(); else location.hash = target; }, 700);
    } catch (er) { btn.disabled = false; btn.textContent = 'ابدأ التسوّق'; fail(er); }
  };
}
