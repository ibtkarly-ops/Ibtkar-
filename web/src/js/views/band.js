/* ==========================================================================================================
   views/band.js — the dark "stage" band at the top of the dashboard: greeting, main action, the four numbers that
   matter (each one a link), and the plan meter. The app top bar turns dark above it (#app.on-stage), so the two read as
   one surface. Used by the customer dashboard (dash chunk); lives in core so the skeleton can match it.
   ========================================================================================================== */
function helloBand(o) {
  const h = new Date().getHours();
  const greet = h < 4 ? tt('مساء الخير', 'Good evening') : h < 12 ? tt('صباح الخير', 'Good morning') : h < 17 ? tt('نهارك سعيد', 'Good afternoon') : tt('مساء الخير', 'Good evening');
  const first = String(o.name || '').trim().split(/\s+/)[0] || '';
  const pct = o.limit ? Math.min(100, Math.round((o.used / o.limit) * 100)) : 0;
  const kpi = (o.kpi || []).map(([href, i, label, v, s], n) =>
    `<a class="kpi" href="${href}" style="--n:${n}"><span class="kpi-i">${ic(i)}</span><b data-count="${Math.round(v) || 0}">0</b><small>${esc(label)}</small>${s && s.length ? spark(s) : ''}</a>`).join('');
  return `<section class="hello"><div class="hl-head"><div class="hl-t"><span class="hl-k">${ic(h >= 6 && h < 18 ? 'sun' : 'moon')}${greet}</span><h1>${first ? esc(first) : t('hello')}</h1></div>
    <a class="btn glow" href="#/app/new">${ic('plus')}<span>${t('newsite')}</span></a></div>
    <div class="hl-kpi">${kpi}</div>
    ${o.plan ? `<a class="hl-plan" href="#/app/billing"><span>${esc(o.plan)}</span><i class="hl-m"><i style="width:${pct}%"></i></i><small dir="ltr">${o.used}/${o.limit || '∞'}</small></a>` : ''}</section>`;
}
const SK_HELLO = '<section class="hello sk-hello"><div class="hl-head"><div class="hl-t"><i class="sk"></i><i class="sk"></i></div></div><div class="hl-kpi">' + '<i class="kpi sk"></i>'.repeat(4) + '</div></section><div class="skp"><div class="sk-row2"><i class="sk"></i><i class="sk"></i></div></div>';
/* the top bar goes dark while the page starts with the band */
function stageSync(V) {
  const a = document.getElementById('app'), f = V && V.firstElementChild;
  if (!a) return;
  a.classList.toggle('on-stage', !!(f && f.classList.contains('hello')));
  // the phone's status bar matches whatever sits under it: the stage, or the canvas
  const m = document.querySelector('meta[name=theme-color]');
  const dk = isDark(), st = a.classList.contains('m-pub') || a.classList.contains('on-stage');
  if (m) m.content = st ? (dk ? '#03050c' : '#070b1c') : (dk ? '#05070f' : '#f3f4f9');
}
