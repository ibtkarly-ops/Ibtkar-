/* ==========================================================================================================
   fx.js — the motion layer. Everything here animates transform/opacity only, runs on a user action (never on a
   timer or on pointer-move), and removes what it created. The keyframes live in css/anim.css.
   ========================================================================================================== */
const FX = { last: null, lastAt: 0 };

/* ---------- press ripple: every tappable thing answers the finger from the exact point it was touched ------------------------ */
const RIPPLE_SEL = 'button,.btn,.tabs a,.qk-i,.dr-i,.plinks a,.hub-c,.scard,.li[href],.rg button,summary,.ib,.dr-me,.chip[data-act],a.more';
addEventListener('pointerdown', (e) => {
  if (e.button > 0 || !e.target.closest) return;
  const any = e.target.closest('a,button,[role=button],summary');
  if (any) { FX.last = any; FX.lastAt = performance.now(); }
  const el = e.target.closest(RIPPLE_SEL);
  if (!el || el.disabled || el.classList.contains('fab') || el.querySelector(':scope > .bdg')) return;
  if (RM()) return;
  const r = el.getBoundingClientRect();
  if (!r.width || r.width > 1100) return;
  const s = Math.min(Math.max(r.width, r.height) * 2.3, 640);
  const i = document.createElement('i');
  i.className = 'rpl';
  i.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
  el.classList.add(getComputedStyle(el).position === 'static' ? 'fx' : 'fx-c');
  el.append(i);
  i.addEventListener('animationend', () => i.remove(), { once: true });
  setTimeout(() => i.isConnected && i.remove(), 1000);
}, { passive: true });

/* ---------- feedback: a failed action shakes what the person just used, a successful one makes the button pop ------------------ */
FX.shake = function () {
  const f = document.querySelector('#v form[data-form]');
  const t = f || (FX.last && FX.last.isConnected && performance.now() - FX.lastAt < 6000 ? FX.last : null);
  if (!t || RM()) return;
  t.classList.remove('fx-shk'); void t.offsetWidth; t.classList.add('fx-shk');
  setTimeout(() => t.classList.remove('fx-shk'), 650);
};
FX.pop = function () {
  const t = FX.last;
  if (!t || !t.isConnected || performance.now() - FX.lastAt > 4000 || RM()) return;
  t.classList.remove('fx-pop'); void t.offsetWidth; t.classList.add('fx-pop');
  setTimeout(() => t.classList.remove('fx-pop'), 700);
};

/* ---------- page exit: the page being left is cloned and slides/fades out while the new one slides in ------------------------ */
FX.snap = function (V, skeletonToo) {
  try {
    if (RM() || !V.firstElementChild || V.dataset.pre || (!skeletonToo && V.querySelector('.sk,.sk3,.sk4,.skr'))) return null;
    const r = V.getBoundingClientRect(), cs = getComputedStyle(V);
    const c = V.cloneNode(true);
    c.removeAttribute('tabindex'); c.removeAttribute('data-pre'); c.className = '';
    c.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    c.querySelectorAll('iframe,video,canvas').forEach((n) => { const d = document.createElement('div'); d.className = n.className; d.style.cssText = n.getAttribute('style') || ''; n.replaceWith(d); });
    c.querySelectorAll('[data-count]').forEach((n) => { n.textContent = n.dataset.count; });
    if (skeletonToo) {
      // a skeleton that is being dissolved must look exactly as it does now: carry over the opacity/position of anything still animating
      // (the clone's own animations are switched off, see .fx-gd), and never start from the "late" (hidden) state
      const o = V.querySelectorAll('*'), k = c.querySelectorAll('*');
      for (let i = 0; i < o.length && i < k.length; i++) {
        if (!o[i].getAnimations || !o[i].getAnimations().length) continue;
        const st = getComputedStyle(o[i]);
        k[i].classList.remove('late'); k[i].style.opacity = st.opacity;
        if (st.transform !== 'none') k[i].style.transform = st.transform;
      }
    }
    c.setAttribute('aria-hidden', 'true'); c.inert = true;
    return { c, r, pad: cs.padding, mw: cs.maxWidth, mi: cs.marginInline };
  } catch (e) { return null; }
};
FX.ghost = function (s, type) {
  if (!s || RM()) return;
  const app = document.getElementById('app'); if (!app) return;
  const top = Math.max(0, s.r.top), w = document.createElement('div');
  w.className = 'ghost fx-g' + (type || 'f');
  w.style.cssText = `left:${s.r.left}px;top:${top}px;width:${s.r.width}px;height:${Math.max(0, innerHeight - top)}px`;
  s.c.id = 'v';
  s.c.style.cssText = `position:absolute;left:0;top:${s.r.top - top}px;width:${s.r.width}px;margin:0;padding:${s.pad};box-sizing:border-box`;
  w.append(s.c); app.append(w);
  const done = () => w.remove();
  w.addEventListener('animationend', done, { once: true });
  setTimeout(done, 800);
};

/* ---------- entrance choreography after signing in / out: the chrome arrives piece by piece -------------------------------------- */
FX.enter = function (app) {
  if (RM()) return;
  app.classList.remove('k-enter'); void app.offsetWidth; app.classList.add('k-enter');
  setTimeout(() => app.classList.remove('k-enter'), 1500);
};

/* ---------- sidebar highlight that glides between items ------------------------------------------------------------------- */
FX.sidePill = function () {
  const nav = document.querySelector('#drawer .dr-l');
  if (!nav) return;
  let p = nav.querySelector('.dr-pill');
  const a = nav.querySelector('.dr-i.on');
  if (!a) { if (p) p.style.opacity = '0'; return; }
  if (!p) { p = document.createElement('i'); p.className = 'dr-pill'; nav.prepend(p); nav.classList.add('has-pill'); }
  if (!a.offsetHeight) return;
  // a closed phone drawer is off-screen: move the highlight there without gliding, so it is already in place when the drawer opens
  const hidden = matchMedia('(max-width:1023px)').matches && !document.body.classList.contains('dr-open');
  if (hidden) p.classList.remove('ready');
  p.style.setProperty('--n', a.style.getPropertyValue('--n') || '0');
  p.style.height = a.offsetHeight + 'px';
  p.style.transform = `translate3d(0,${a.offsetTop}px,0)`;
  p.style.opacity = '1';
  if (!p.classList.contains('ready')) requestAnimationFrame(() => requestAnimationFrame(() => p.classList.add('ready')));
};

/* ---------- the public top bar: the active link's highlight glides like the bottom bar's ----------------------------------- */
FX.topPill = function () {
  const nav = document.getElementById('plinks');
  if (!nav || !nav.offsetWidth) return;
  let p = nav.querySelector('.pl-pill');
  const a = nav.querySelector('a.on');
  if (!a) { if (p) p.style.opacity = '0'; return; }
  if (!p) { p = document.createElement('i'); p.className = 'pl-pill'; nav.prepend(p); nav.classList.add('has-pill'); }
  p.style.width = a.offsetWidth + 'px';
  p.style.height = a.offsetHeight + 'px';
  p.style.transform = `translate3d(${a.offsetLeft}px,${a.offsetTop}px,0)`;
  p.style.opacity = '1';
  if (!p.classList.contains('ready')) requestAnimationFrame(() => requestAnimationFrame(() => p.classList.add('ready')));
};
addEventListener('resize', () => FX.topPill());
