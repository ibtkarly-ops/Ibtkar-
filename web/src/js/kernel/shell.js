/* ==========================================================================================================
   kernel/shell.js — the persistent chrome around every page.
   The chrome is built once per mode and only has its "active" state updated when you navigate, so moving between
   pages never rebuilds the sidebar / top bar / tab bar (that rebuild was the old app's main source of lag + flicker).

   Modes:  pub  = public site (top nav, footer, 4 tabs on phones)
           app  = signed-in area (sidebar/drawer, top bar with Back, tab bar on phones)

   Views still call shell(side, cur, html) from the old code base. It now only tags the html (the sidebar comes from
   navItems() below), which keeps all existing views working unchanged.
   ========================================================================================================== */

/* extra icons used by the new chrome (stroke icons, 24px grid) */
Object.assign(ICP, {
  back: 'M15 5l-7 7 7 7',
  chev: 'M9 5l7 7-7 7',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z',
  wa: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12zM9 9c0 3 3 6 6 6l1-2-2-1-1 .7c-1-.4-2-1.4-2.4-2.4L11 9.5 10 7.5z',
  doc: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
  wallet: 'M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2zM16 14.5h.01',
  cpu: 'M7 7h10v10H7zM9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4',
  eyeoff: 'M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.6 7.6A16.6 16.6 0 0 0 2 12s3.5 6 10 6a9.5 9.5 0 0 0 4.1-.9M9.9 9.9a3 3 0 0 0 4.2 4.2',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  copy: 'M9 9h11v11H9zM5 15V4h11',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z',
  mail: 'M3 6h18v12H3zM3.5 7l8.5 6.5L20.5 7',
  print: 'M7 9V3h10v6M7 17H5a1 1 0 0 1-1-1v-5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-2M7 14h10v7H7z',
  book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19a2 2 0 0 1 2-2h13M9 7h6'
});
const tt = (ar, en) => (L === 'ar' ? ar : en);

/* ---------- navigation model ------------------------------------------------------------------------------ */
function navItems(kind) {
  const staff = typeof isAdm === 'function' && isAdm();
  if (kind === 'admin') {
    const sup = isSuper();
    const g = {
      ov: tt('نظرة عامة', 'Overview'), pe: tt('العملاء والمواقع', 'Customers & sites'), mo: tt('المال والعقود', 'Money & contracts'),
      op: tt('التشغيل', 'Operations'), ai: tt('الذكاء والنظام', 'AI & system'), se: tt('الأمان', 'Security')
    };
    const all = [
      ['#/admin', t('dashT'), 'grid', g.ov], ['#/admin/inbox', tt('صندوق الإدارة', 'Admin inbox'), 'bell', g.ov],
      ['#/admin/assistants', tt('المساعدات الذكية', 'Smart assistants'), 'bolt', g.ov], ['#/admin/analytics', t('navAnalytics'), 'chart', g.ov],
      ['#/admin/users', t('users'), 'users', g.pe], ['#/admin/sites', t('allsites'), 'globe', g.pe], ['#/admin/apps', t('apps'), 'phone', g.pe],
      ['#/admin/requests', t('requests'), 'list', g.pe], ['#/admin/services', tt('دومين وإيميل', 'Domain & email'), 'mail', g.pe], ['#/admin/tickets', t('tickets'), 'chat', g.pe],
      ['#/admin/invoices', t('invs'), 'receipt', g.mo], ['#/admin/contracts', t('contracts'), 'doc', g.mo], ['#/admin/payments', t('ct_pay_title'), 'wallet', g.mo],
      ['#/admin/subs', tt('الاشتراكات', 'Subscriptions'), 'card', g.mo], ['#/admin/plans', t('plans'), 'price', g.mo],
      ['#/admin/ops', t('ops_title'), 'server', g.op, 1], ['#/admin/monitor', t('monitor'), 'pulse', g.op], ['#/admin/wa', tt('رسائل واتساب', 'WhatsApp'), 'wa', g.op],
      ['#/admin/banners', t('banners'), 'flag', g.op],
      ['#/admin/engine', t('engine'), 'cpu', g.ai, 1], ['#/admin/prompts', t('prompts'), 'sparkle', g.ai, 1],
      ['#/admin/chat', tt('محادثة الموديلات', 'Model chat'), 'chat', g.ai, 1], ['#/admin/settings', t('settingsT'), 'gear', g.ai, 1],
      ['#/admin/security', t('sec_center'), 'shield', g.se, 1], ['#/admin/audit', t('audit'), 'list', g.se]
    ];
    const list = all.filter((x) => !x[4] || sup);
    const rows = staff ? list : [['#/admin/security', t('sec_center'), 'shield', g.se]];
    return rows.map(([h, l, i, gr]) => ({ h, l, i, g: gr }));
  }
  const g = { m: '', b: tt('إدارة موقعك', 'Manage'), a: tt('حسابي', 'Account') };
  const list = [
    ['#/app', t('dashT'), 'home', g.m], ['#/app/sites', t('mysites'), 'globe', g.m], ['#/app/new', t('newsite'), 'plus', g.m],
    ['#/app/assistants', tt('المساعدات الذكية', 'Smart assistants'), 'sparkle', g.m],
    ['#/app/link', tt('ربط موقعي', 'Link my site'), 'link', g.b], ['#/app/analytics', t('navAnalytics'), 'chart', g.b], ['#/app/requests', t('requests'), 'list', g.b],
    ['#/app/apps', t('apps'), 'phone', g.b], ['#/app/services', tt('دومين وإيميل', 'Domain & email'), 'mail', g.b]
  ];
  if (!svcOpen('link')) list.splice(list.findIndex((x) => x[0] === '#/app/link'), 1);
  if (!svcOpen('assistants')) list.splice(list.findIndex((x) => x[0] === '#/app/assistants'), 1);
  if (svcOpen('bot')) list.push(['#/app/bot', tt('بوت ابتكار', 'Ibtikar Bot'), 'chat', g.b]);
  list.push(
    ['#/app/support', tt('الدعم والشكاوى', 'Support'), 'chat', g.a], ['#/app/notes', t('notes'), 'bell', g.a],
    ['#/app/billing', tt('الاشتراك والفواتير', 'Plan & billing'), 'card', g.a], ['#/app/contracts', t('contracts'), 'doc', g.a], ['#/app/settings', t('profile'), 'gear', g.a]
  );
  return list.map(([h, l, i, gr]) => ({ h, l, i, g: gr }));
}
function tabItems(kind) {
  if (kind === 'admin') return [['#/admin', t('dashT'), 'grid'], ['#/admin/sites', t('allsites'), 'globe'], ['#/admin/users', t('users'), 'users'], ['#/admin/contracts', t('contracts'), 'doc']];
  if (kind === 'app') return [['#/app', tt('الرئيسية', 'Home'), 'home'], ['#/app/sites', t('mysites'), 'globe'], ['#/app/new', t('newsite'), 'plus', 'fab'], ['#/app/notes', t('notes'), 'bell', 'notes']];
  return [['#/', t('home'), 'home'], ['#/pricing', t('pricing'), 'price'], ['#/apps', t('apps'), 'phone'], me ? ['#/app', t('dash'), 'grid'] : ['#/login', t('login'), 'login']];
}
/* '#/app/' -> '#/app', '#/' stays '#/' */
const normHash = (h) => { h = (h || '#/').split('?')[0]; return h.length > 2 ? h.replace(/\/$/, '') : '#/'; };
/* which nav entry a route belongs to */
function activeHref(hash, hrefs) {
  let h = normHash(hash);
  if (/^#\/app\/site\//.test(h)) h = '#/app/sites';
  else if (/^#\/app\/new/.test(h)) h = '#/app/new';
  let best = '';
  hrefs.forEach((x) => { if ((h === x || h.startsWith(x + '/')) && x.length > best.length) best = x; });
  return best;
}
const ROOTS = ['#/', '#/app', '#/admin'];
function isRootRoute(h) {
  h = normHash(h);
  return ROOTS.includes(h) || (h === '#/admin/security' && !isAdm());
}
/* where "Back" goes when there is no in-app history (deep link, reload, new tab) */
function parentOf(h) {
  h = normHash(h);
  let m;
  if ((m = /^#\/app\/site\/[^/]+/.exec(h))) return '#/app/sites';
  if (/^#\/app\/new\/.+/.test(h)) return '#/app/new';
  if ((m = /^(#\/(?:app|admin)\/(?:support|contracts|apps|analytics|tickets|users|requests))\/.+/.exec(h))) return m[1];
  if (/^#\/admin\/security\/.+/.test(h)) return '#/admin/security';
  if (/^#\/admin\/.+/.test(h)) return '#/admin';
  if (/^#\/app\/.+/.test(h)) return '#/app';
  return '#/';
}
const roleLabel = (r) => (typeof ROLE === 'function' ? ROLE(r) : r);

/* ---------- builders ------------------------------------------------------------------------------------------ */
const bdg = (k) => `<em class="bdg" data-bdg="${k}"${k === 'notes' && UNREAD ? '' : ' hidden'}>${k === 'notes' && UNREAD ? UNREAD : ''}</em>`;
function logoHTML(href) { return `<a class="logo" href="${href}" aria-label="ابتكار IBTIKAR">${LOGO}<span>ابتكار<small>IBTIKAR</small></span></a>`; }

function sideHTML(kind) {
  // the staff menu depends on the role: until the profile is known draw no items (a short list that is then replaced by the real one looks like a redraw)
  const items = kind === 'admin' && !prof ? [] : navItems(kind);
  const name = esc((prof && prof.full_name) || (me && me.email) || '');
  const init = esc(((prof && prof.full_name) || (me && me.email) || '?').trim().charAt(0).toUpperCase());
  let body = '', last = null, k = 0;
  // --n = position from the top: the phone drawer draws its sections one under another in this order (see anim.css)
  items.forEach((it) => {
    if (it.g !== last) { last = it.g; if (it.g) body += `<div class="dr-g" style="--n:${k++}">${esc(it.g)}</div>`; }
    body += `<a class="dr-i" style="--n:${k++}" href="${it.h}" data-h="${it.h}">${ic(it.i)}<span>${esc(it.l)}</span>${it.h === '#/app/notes' ? bdg('notes') : ''}</a>`;
  });
  const sw = kind === 'admin' ? `<a class="dr-i" href="#/app" data-h="#/app">${ic('grid')}<span>${t('dash')}</span></a>`
    : (isAdm() || isSec()) ? `<a class="dr-i" href="${admHome()}" data-h="${admHome()}">${ic('shield')}<span>${t('admin')}</span></a>` : '';
  return `<div class="dr-top">${logoHTML(kind === 'admin' ? '#/admin' : '#/app')}<button class="ib dr-x" data-act="menu" aria-label="${tt('إغلاق', 'Close')}">${ic('x')}</button></div>
  <a class="dr-me" href="#/app/settings" data-h="#/app/settings"><span class="av">${init}</span><span class="dr-n"><b>${name}</b><small>${esc(roleLabel((prof && prof.role) || 'customer'))}</small></span></a>
  <nav class="dr-l" aria-label="${t('sections')}">${body}</nav>
  <div class="dr-f" style="--n:${k}">${sw}<div class="dr-tools"><button class="ib" data-act="theme" aria-label="${tt('المظهر', 'Theme')}">${ic(isDark() ? 'sun' : 'moon')}</button><button class="ib" data-act="lang" aria-label="${tt('اللغة', 'Language')}">${L === 'ar' ? 'EN' : 'ع'}</button><span class="sp"></span><button class="dr-out" data-act="logout">${ic('logout')}<span>${t('logout')}</span></button></div></div>`;
}
function tabsHTML(kind) {
  return tabItems(kind).map(([h, l, i, x]) =>
    `<a class="bn-i${x === 'fab' ? ' fab' : ''}" href="${h}" data-h="${h}">${x === 'fab' ? `<span class="fab-i">${ic(i)}</span>` : ic(i)}${x === 'notes' ? bdg('notes') : ''}<span>${l}</span></a>`
  ).join('') + (kind !== 'pub' ? `<button class="bn-i" data-act="menu" aria-label="${t('more')}">${ic('menu')}<span>${t('more')}</span></button>` : '');
}
function barHTML(kind) {
  const home = kind === 'admin' ? '#/admin' : '#/app';
  const staff = prof && (isAdm() || isSec());
  const init = esc(((prof && prof.full_name) || (me && me.email) || '?').trim().charAt(0).toUpperCase());
  return `<div class="tb-in">
    <button class="ib back" data-act="back" aria-label="${tt('رجوع', 'Back')}" hidden>${ic('back')}</button>
    <button class="ib menu-btn" data-act="menu" aria-label="${t('sections')}">${ic('menu')}</button>
    <a class="logo mini" href="${home}" aria-label="ابتكار">${LOGO}<span>${tt('ابتكار', 'IBTIKAR')}</span></a>
    <h1 class="tb-t" id="tbt"></h1>
    <div class="search"><span class="search-i">${ic('search')}</span><input id="gs" placeholder="${t('searchph')}" autocomplete="off" aria-label="${t('searchph')}"><kbd class="gk" data-act="palette" aria-hidden="true">Ctrl K</kbd><div id="sres" class="sres" hidden></div></div>
    <span class="sp"></span>
    ${staff ? `<a class="tb-role" href="${admHome()}">${ic('shield')}<span>${esc(roleLabel(prof.role))}</span></a>` : ''}
    <button class="ib srch-btn" data-act="palette" aria-label="${t('searchph')}">${ic('search')}</button>
    <a class="ib bell" href="#/app/notes" aria-label="${t('notes')}">${ic('bell')}${bdg('notes')}</a>
    <a class="tb-me" href="#/app/settings" aria-label="${t('profile')}"><span class="av">${init}</span></a>
  </div>`;
}
function publicTop() {
  const links = [['#/', t('home')], ['#/pricing', t('pricing')], ['#/apps', t('apps')]];
  document.getElementById('plinks').innerHTML = links.map(([h, l]) => `<a href="${h}" data-h="${h}">${l}</a>`).join('');
  document.getElementById('pauth').innerHTML = me
    ? `<a class="btn p sm" href="#/app">${t('dash')}</a>`
    : `<a class="btn s sm" href="#/login">${t('login')}</a><a class="btn p sm" href="#/signup">${t('signup')}</a>`;
  document.getElementById('ptheme').innerHTML = ic(isDark() ? 'sun' : 'moon');
  document.getElementById('langbtn').textContent = L === 'ar' ? 'EN' : 'ع';
}
function footHTML() {
  return `<div class="wrap fcols"><div class="f-brand">${logoHTML('#/')}<p>${t('svcD')}</p></div>
    <div><b>${t('colSite')}</b><a href="#/">${t('home')}</a><a href="#/pricing">${t('pricing')}</a><a href="#/apps">${t('apps')}</a></div>
    <div><b>${t('colAcc')}</b><a href="#/login">${t('login')}</a><a href="#/signup">${t('signup')}</a><a href="#/help">${tt('المساعدة', 'Help')}</a></div></div>
    <div class="wrap f-copy">© ${new Date().getFullYear()} ابتكار IBTIKAR — ${t('rights')}</div>`;
}

/* ---------- mode + chrome --------------------------------------------------------------------------------------- */
var CH = { mode: '', kind: '', sig: '' };
/* The frame (sidebar, top bar, tabs) is drawn as soon as a stored session is seen, then again when the profile arrives.
   Rebuilding it from scratch replayed its animations and reset the sliding highlight, so it looked drawn twice.
   Now identical HTML is not touched, and when only one part changed (e.g. the name appeared) only that part is replaced. */
function putPart(id, html) {
  const el = document.getElementById(id);
  if (!el || el.__h === html) return;
  const had = el.__h != null && el.children.length > 0;
  el.__h = html;
  if (!had || !html) { el.innerHTML = html; [...el.children].forEach((c) => { c.__h = c.outerHTML; }); return; }
  const tpl = document.createElement('template'); tpl.innerHTML = html;
  const next = [...tpl.content.children], cur = [...el.children];
  if (next.length !== cur.length) { el.innerHTML = html; [...el.children].forEach((c) => { c.__h = c.outerHTML; }); return; }
  next.forEach((n, i) => { if (cur[i].__h !== n.outerHTML) { n.__h = n.outerHTML; cur[i].replaceWith(n); } });
}
const $app = () => document.getElementById('app');
function setMode(mode, kind) {
  const app = $app();
  const sig = mode + ':' + kind + ':' + L + ':' + (me ? 1 : 0) + ':' + (prof ? prof.role : '') + ':' + (typeof SVC === 'object' ? SVC.bot : '') + ':' + isDark();
  if (CH.sig === sig) return;
  const modeChanged = CH.mode !== mode || CH.kind !== kind;
  CH.sig = sig; CH.mode = mode; CH.kind = kind;
  app.classList.toggle('m-app', mode === 'app');
  app.classList.toggle('m-pub', mode !== 'app');
  app.dataset.kind = kind;
  document.documentElement.classList.remove('k-auth');
  if (modeChanged && CH.entered) FX.enter(app);
  CH.entered = true;
  document.documentElement.lang = L;
  document.documentElement.dir = L === 'ar' ? 'rtl' : 'ltr';
  if (mode === 'app') {
    putPart('drawer', sideHTML(kind));
    putPart('tb', barHTML(kind));
    putPart('tabs', tabsHTML(kind));
    putPart('foot', '');
    // first time the app frame is drawn: the sidebar items arrive one by one (once, never replayed by later refreshes)
    if (!CH.sideDone) { CH.sideDone = 1; app.classList.add('k-side'); setTimeout(() => app.classList.remove('k-side'), 1500); }
  } else {
    putPart('drawer', '');
    putPart('tb', '');
    putPart('tabs', tabsHTML('pub'));
    putPart('foot', footHTML());
    publicTop();
  }
  if (modeChanged) document.body.classList.remove('dr-open');
  paintActive(location.hash);
  paintUnread();
}
/* legacy name: rebuilds everything that depends on language / session / theme */
function chrome() {
  CH.sig = '';
  const h = (location.hash || '#/').slice(2).split('/')[0];
  setMode(CH.mode || 'pub', CH.kind || (h === 'admin' ? 'admin' : 'app'));
}
function paintActive(hash) {
  const app = $app();
  if (!app) return;
  const set = (sel, hrefs) => {
    const act = activeHref(hash, hrefs);
    app.querySelectorAll(sel).forEach((a) => {
      const on = a.dataset.h === act;
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  };
  const all = [...app.querySelectorAll('[data-h]')].map((a) => a.dataset.h);
  set('.dr-i[data-h], .bn-i[data-h], .plinks a[data-h]', all);
  // the "More" tab lights up when the page is not one of the 4 tabs but belongs to the drawer
  movePill();
  FX.sidePill();
  FX.topPill();
}
function paintUnread() {
  document.querySelectorAll('[data-bdg="notes"]').forEach((e) => {
    e.textContent = UNREAD > 99 ? '99+' : UNREAD || '';
    e.hidden = !UNREAD;
  });
}

/* ---------- drawer (phones: slides in, Back closes it; desktop: always visible) ------------------------------------ */
function drawerOpen() { return document.body.classList.contains('dr-open'); }
function openDrawer() {
  if (drawerOpen()) return;
  document.body.classList.add('dr-open');
  ovOpen('dr', () => document.body.classList.remove('dr-open'));
}
function closeDrawer(then) { drawerOpen() ? ovClose('dr', then) : then && then(); }
function toggleDrawer() { drawerOpen() ? closeDrawer() : openDrawer(); }
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('#drawer a[href^="#/"]');
  if (!a || !drawerOpen() || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  if (DR_BUSY) return;
  const h = a.getAttribute('href');
  const go = () => { DR_BUSY = false; closeDrawer(() => { if (location.hash === h) render({ keep: true }); else location.hash = h; }); };
  const it = a.closest('.dr-l .dr-i');
  if (!it || it.classList.contains('on') || RM()) return go();
  DR_BUSY = true;
  document.querySelectorAll('#drawer .dr-i.on').forEach((x) => x.classList.remove('on'));
  it.classList.add('on');
  FX.sidePill();
  setTimeout(go, 300);
});
let DR_BUSY = false;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drawerOpen()) closeDrawer(); });

/* ---------- views hand their html to the shell ----------------------------------------------------------------------- */
function shell(side, cur, content) {
  const extra = SHEET_EXTRA; SHEET_EXTRA = null;
  const s = new String(content);
  s.shell = { side: side, cur: cur, extra: extra };
  return s;
}

/* the sliding highlight of the bottom bar */
function movePill() {
  const bn = document.getElementById('tabs');
  if (!bn || !bn.offsetWidth) return;
  let p = bn.querySelector('.bn-pill');
  if (!p) { p = document.createElement('i'); p.className = 'bn-pill'; bn.prepend(p); }
  const a = bn.querySelector('.bn-i.on:not(.fab)');
  if (!a) { p.style.opacity = '0'; return; }
  p.style.setProperty('--bw', a.offsetWidth - 10 + 'px');
  p.style.setProperty('--bx', a.offsetLeft + 5 + 'px');
  p.style.opacity = '1';
  if (!p.classList.contains('ready')) requestAnimationFrame(() => requestAnimationFrame(() => p.classList.add('ready')));
}
addEventListener('resize', () => movePill());
