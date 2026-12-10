// Smart assistants: customer page #/app/assistants (one link per assistant, scopes, copy-once secret, questions, log) and the
// admin page #/admin/assistants, plus every place the feature is wired in (menu, hub, settings, quick action, service switch).
// The rules themselves (plan gate, switch, limits, masking) are proven in SQL: tests/sql/local/assistants.test.sql.
const { start, context, reporter } = require('./support/run.cjs');
const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
const TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
const SB = 'https://ppegbmqkcdwopakewetl.supabase.co';
const SW = (v) => [{ key: 'public.svc_assistants', value: v }, { key: 'public.maintenance', value: 'off' }];
const LINK = (kind, scope, ph, extra) => ({ kind, scope, show_phones: ph, created_at: ago(600), last_used: null, calls: 0, ...extra });
const STATUS = (access, links) => ({ access, plan: 'pro', links: links || [], calls_30d: 42, limit: { calls: 120, window_min: 10 } });
const ACT = { retention_days: 30, items: [
  { id: 3, kind: 'claude', tool: 'sales_summary', ok: true, created_at: ago(12) },
  { id: 2, kind: 'claude', tool: 'list_orders', ok: true, created_at: ago(15) },
  { id: 1, kind: 'chatgpt', tool: 'edit_site', ok: false, created_at: ago(200) }] };
const NOACT = { retention_days: 30, items: [] };

/* a tiny stateful server for the customer flows: records every call, answers like the SQL does */
function flow(initial, opts = {}) {
  const st = { links: initial.map((l) => ({ ...l })), calls: [] };
  return {
    st,
    rpc: {
      assistant_status: () => STATUS('ok', st.links),
      assistant_activity: () => opts.activity || NOACT,
      assistant_link_create: (b) => { st.calls.push(['create', b]); if (opts.createBad) return opts.createBad; st.links = st.links.filter((l) => l.kind !== b.p_kind).concat(LINK(b.p_kind, b.p_scope, b.p_show_phones)); return TOKEN; },
      assistant_link_update: (b) => { st.calls.push(['update', b]); if (opts.updateErr) return { __err: opts.updateErr }; const l = st.links.find((x) => x.kind === b.p_kind); if (l) { l.scope = b.p_scope; l.show_phones = b.p_show_phones; } return null; },
      assistant_link_revoke: (b) => { st.calls.push(['revoke', b]); st.links = st.links.filter((l) => b.p_kind && l.kind !== b.p_kind); return null; }
    }
  };
}
const open = async (c, hash, sel) => {
  const p = await c.newPage();
  await p.goto(c.base + '/' + hash, { waitUntil: 'load' });
  await p.waitForSelector(sel || '.as-hero', { timeout: 9000 });
  await p.waitForTimeout(700);
  return p;
};
const card = (k) => `[data-as-kind="${k}"]`;
const info = (p, k) => p.evaluate((sel) => {
  const c = document.querySelector(sel); if (!c) return null;
  const on = c.querySelector('.as-seg [aria-checked="true"]');
  const seg = c.querySelector('.as-seg');
  const m = seg ? /matrix\(([^)]*)\)/.exec(getComputedStyle(seg, '::before').transform) : null;
  return {
    linked: c.dataset.asLinked, scope: on ? on.dataset.asScope : null, i: seg ? seg.style.getPropertyValue('--i') : null, tx: m ? +m[1].split(',')[4] : 0,
    phones: !!(c.querySelector('[data-as-phones]') || {}).checked, text: c.innerText.replace(/\s+/g, ' '), hasNew: !!c.querySelector('[data-as-new]'),
    create: !!c.querySelector('[data-as="create"]'), renew: !!c.querySelector('[data-as="renew"]'), revoke: !!c.querySelector('[data-as="revoke"]')
  };
}, card(k));
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const sawText = (p, re) => p.evaluate((s) => new RegExp(s).test(document.body.innerText), re.source);

(async () => {
  const env = await start(); const R = reporter('assistants');
  const base = (c) => { c.base = env.base; return c; };
  const ctxs = [];
  const mk = async (o) => { const c = base(await context(env, o)); await c.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: env.base }).catch(() => {}); ctxs.push(c); return c; };

  /* ================= live page with two links ================= */
  const F1 = flow([LINK('claude', 'read', false, { calls: 42, last_used: ago(12) }), LINK('chatgpt', 'edit', true)], { activity: ACT });
  const c1 = await mk({ tables: { platform_settings: SW('open') }, rpc: F1.rpc }); const p1 = await open(c1, '#/app/assistants');
  const s1 = await p1.evaluate(() => ({
    h1: document.querySelector('.as-hero h1').innerText, chip: document.querySelector('.as-hero h1 .chip').innerText, cards: [...document.querySelectorAll('[data-as-kind]')].map((c) => c.dataset.asKind + ':' + c.dataset.asLinked),
    stats: [...document.querySelectorAll('.as-st b')].map((b) => b.textContent), demo: /مثال توضيحي/.test(document.querySelector('.as-demo').innerText), logos: document.querySelectorAll('.as-c img, .as-c svg image').length
  }));
  R.ok('the page opens with its title and an "active" chip', /المساعدات الذكية/.test(s1.h1) && /مفعّلة/.test(s1.chip), s1.h1 + ' / ' + s1.chip);
  R.ok('Claude and ChatGPT cards are linked, a third "other assistant" card is not', s1.cards.join(',') === 'claude:1,chatgpt:1,other:0', s1.cards.join(','));
  R.ok('summary numbers: 2 links, 42 calls, limit 120', s1.stats[0] === '2' && /42/.test(s1.stats[1]) && /120/.test(s1.stats[2]), s1.stats.join('|'));
  R.ok('the chat sample is labelled as an example and no vendor logo images are used', s1.demo && s1.logos === 0);
  const cl = await info(p1, 'claude'), gp = await info(p1, 'chatgpt');
  R.ok('Claude: read only, numbers hidden', cl.scope === 'read' && cl.i === '0' && cl.phones === false && /قراءة فقط/.test(cl.text) && /الأرقام مخفية/.test(cl.text), cl.text.slice(0, 110));
  R.ok('ChatGPT: read + drafts, numbers visible', gp.scope === 'edit' && gp.i === '1' && gp.phones === true && /قراءة \+ مسودات/.test(gp.text) && /الأرقام ظاهرة/.test(gp.text), gp.text.slice(0, 110));
  R.ok('the sliding pill sits on the chosen side (Arabic: second choice slides to the left)', cl.tx === 0 && gp.tx < -20, cl.tx + ' / ' + gp.tx);
  R.ok('a linked card offers "new link" and "unlink", not "create"', cl.renew && cl.revoke && !cl.create && !cl.hasNew);

  // change scope in place
  await p1.click(card('chatgpt') + ' [data-as-scope="read"]'); await p1.waitForTimeout(700);
  const gp2 = await info(p1, 'chatgpt');
  R.ok('choosing "read only" saves at once with the current phone setting', JSON.stringify(F1.st.calls.at(-1)) === JSON.stringify(['update', { p_kind: 'chatgpt', p_scope: 'read', p_show_phones: true }]), JSON.stringify(F1.st.calls.at(-1)));
  R.ok('and the card shows it after the refresh', gp2.scope === 'read' && gp2.i === '0' && gp2.tx === 0 && /قراءة فقط/.test(gp2.text));
  await p1.click(card('claude') + ' .as-sw'); await p1.waitForTimeout(700);
  R.ok('the phone-numbers switch saves with the current scope', JSON.stringify(F1.st.calls.at(-1)) === JSON.stringify(['update', { p_kind: 'claude', p_scope: 'read', p_show_phones: true }]) && (await info(p1, 'claude')).phones === true, JSON.stringify(F1.st.calls.at(-1)));

  // questions and the log
  const q1 = await p1.evaluate(() => ({ n: document.querySelectorAll('.as-q').length, edit: [...document.querySelectorAll('.as-q')].filter((q) => q.querySelector('small')).length, rows: [...document.querySelectorAll('.as-a')].map((r) => r.innerText.replace(/\s+/g, ' ')), note: /30 يوماً/.test(document.querySelector('.as-ac').innerText) && /لا نخزّن/.test(document.querySelector('.as-ac').innerText), safety: document.querySelectorAll('.as-sf li').length }));
  R.ok('twelve ready-made questions, exactly one flagged "needs edit permission"', q1.n === 12 && q1.edit === 1, q1.n + '/' + q1.edit);
  R.ok('recent calls show tool name, assistant, age and a failed mark; the privacy note is there', q1.rows.length === 3 && /ملخص المبيعات/.test(q1.rows[0]) && /Claude/.test(q1.rows[0]) && /منذ/.test(q1.rows[0]) && /تعديل صفحة/.test(q1.rows[2]) && q1.note, q1.rows.join(' || '));
  R.ok('a safety list is shown', q1.safety === 4);
  await p1.click('.as-q[data-as-q="weekly_report"]'); await p1.waitForTimeout(300);
  const cp = await p1.evaluate(async () => { let txt = null; try { txt = await navigator.clipboard.readText(); } catch (e) {} const q = document.querySelector('.as-q[data-as-q="weekly_report"]'); return { txt, cp: q.classList.contains('cp'), label: q.querySelector('em').innerText.trim() }; });
  R.ok('tapping a question copies it and says so', cp.cp && /تم النسخ/.test(cp.label) && (cp.txt === null || /تقريراً مختصراً عن نشاطي/.test(cp.txt)), JSON.stringify(cp).slice(0, 150));
  R.ok('phone: no sideways scroll', (await over(p1)) <= 1, String(await over(p1)));

  // the loaded page is drawn once (no rebuild after it settled)
  await p1.evaluate(() => { window.__ins = 0; new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1 && (n.matches('.as-hero') || n.querySelector('.as-hero'))) window.__ins++; }))).observe(document.getElementById('v'), { childList: true, subtree: true }); });
  await p1.waitForTimeout(2600);
  R.ok('the page is not rebuilt after it has settled (drawn once)', (await p1.evaluate(() => window.__ins)) === 0);

  /* ================= update fails: the control goes back ================= */
  const F2 = flow([LINK('chatgpt', 'edit', false)], { updateErr: 'assistants_unavailable' });
  const c2 = await mk({ tables: { platform_settings: SW('open') }, rpc: F2.rpc }); const p2 = await open(c2, '#/app/assistants');
  await p2.click(card('chatgpt') + ' [data-as-scope="read"]'); await p2.waitForTimeout(500);
  const f2 = await info(p2, 'chatgpt');
  R.ok('a failed save puts the switch back and tells why', f2.scope === 'edit' && f2.i === '1' && (await sawText(p2, /الخدمة غير متاحة الآن/)), JSON.stringify({ s: f2.scope, i: f2.i }));

  /* ================= creating a link: shown once, never kept ================= */
  const F3 = flow([]);
  const c3 = await mk({ tables: { platform_settings: SW('open') }, rpc: F3.rpc }); const p3 = await open(c3, '#/app/assistants');
  const u0 = await info(p3, 'claude');
  R.ok('an unlinked card has a create button and no new-link/unlink', u0.linked === '0' && u0.create && !u0.renew && !u0.revoke && /غير مربوط/.test(u0.text));
  await p3.click(card('claude') + ' [data-as-scope="edit"]'); await p3.click(card('claude') + ' .as-sw'); await p3.waitForTimeout(500);
  const u1 = await info(p3, 'claude');
  R.ok('before linking the choices only change the screen (nothing is sent)', u1.scope === 'edit' && u1.i === '1' && u1.phones && F3.st.calls.length === 0 && /مسودات صفحات موقعك فقط/.test(u1.text), JSON.stringify(F3.st.calls));
  await p3.click(card('claude') + ' [data-as="create"]'); await p3.waitForSelector(card('claude') + ' [data-as-new]', { timeout: 6000 }); await p3.waitForTimeout(500);
  const made = await p3.evaluate(() => { const n = document.querySelector('[data-as-kind="claude"] [data-as-new]'); const code = n.querySelector('code'); return { url: code.textContent, dir: code.getAttribute('dir'), steps: [...n.querySelectorAll('.as-steps li')].map((l) => l.innerText), warn: /لا ترسله لأحد/.test(n.innerText), others: document.querySelectorAll('[data-as-new]').length }; });
  R.ok('creating sends kind, scope and phones as chosen', JSON.stringify(F3.st.calls[0]) === JSON.stringify(['create', { p_kind: 'claude', p_scope: 'edit', p_show_phones: true }]), JSON.stringify(F3.st.calls[0]));
  R.ok('the link is shown once, left-to-right, with the right address', made.url === `${SB}/functions/v1/mcp?k=${TOKEN}` && made.dir === 'ltr' && made.others === 1 && made.warn, made.url);
  R.ok('Claude steps: add a custom connector, paste, connect, enable the tools', made.steps.length === 4 && /Connectors/.test(made.steps[1]) && /الصق الرابط/.test(made.steps[2]) && /فعّل أدوات/.test(made.steps[3]), made.steps.join(' | '));
  await p3.click('[data-as-copy]'); await p3.waitForTimeout(400);
  const cc = await p3.evaluate(async () => { let txt = null; try { txt = await navigator.clipboard.readText(); } catch (e) {} return { txt, cp: document.querySelector('[data-as-copy]').classList.contains('cp') }; });
  R.ok('the copy button copies the full link', cc.cp && (cc.txt === null || cc.txt === `${SB}/functions/v1/mcp?k=${TOKEN}`), JSON.stringify(cc).slice(0, 120));
  const keep = await p3.evaluate((t) => ({ ls: JSON.stringify(localStorage).includes(t), ss: JSON.stringify(sessionStorage).includes(t), href: location.href.includes(t) }), TOKEN);
  R.ok('the link is not stored in the browser (storage or address)', !keep.ls && !keep.ss && !keep.href, JSON.stringify(keep));
  await p3.click('[data-as-done]'); await p3.waitForTimeout(800);
  const done = await p3.evaluate((t) => ({ box: !!document.querySelector('[data-as-new]'), inDom: document.body.innerHTML.includes(t) }), TOKEN);
  const l3 = await info(p3, 'claude');
  R.ok('"done" removes the link from the page; the card is now linked with what was chosen', !done.box && !done.inDom && l3.linked === '1' && l3.scope === 'edit' && l3.phones && /قراءة \+ مسودات/.test(l3.text), JSON.stringify(done));
  // leave and come back: the secret is gone for good
  await p3.click(card('claude') + ' [data-as="renew"]').catch(() => {}); // (dialog not handled yet → auto-dismissed by Playwright)
  await p3.waitForTimeout(300);
  R.ok('"new link" asks first; if you cancel nothing is created', F3.st.calls.filter((x) => x[0] === 'create').length === 1);
  p3.once('dialog', (d) => d.accept()); await p3.click(card('claude') + ' [data-as="renew"]'); await p3.waitForSelector('[data-as-new]', { timeout: 6000 });
  R.ok('accepting makes a second link and shows it', F3.st.calls.filter((x) => x[0] === 'create').length === 2 && (await info(p3, 'claude')).hasNew);
  await p3.evaluate(() => { location.hash = '#/app/sites'; }); await p3.waitForTimeout(900);
  // watch every change of the page while it comes back: the secret must not appear even for a moment (an old saved copy of the page would show it)
  await p3.evaluate((tok) => {
    window.__saw = { box: false, tok: false, linkedAtFirst: null };
    new MutationObserver(() => {
      if (document.querySelector('[data-as-new]')) window.__saw.box = true;
      if (document.body.innerHTML.includes(tok)) window.__saw.tok = true;
      const c = document.querySelector('[data-as-kind="claude"]'); if (c && window.__saw.linkedAtFirst === null) window.__saw.linkedAtFirst = c.dataset.asLinked;
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
    location.hash = '#/app/assistants';
  }, TOKEN);
  await p3.waitForSelector('.as-hero', { timeout: 6000 }); await p3.waitForTimeout(900);
  const back = await p3.evaluate(() => ({ ...window.__saw, now: ((document.querySelector('[data-as-kind="claude"]') || { dataset: {} }).dataset || {}).asLinked }));
  R.ok('after leaving the page and coming back the link never shows again, not even for a moment, and the first thing drawn is current (not an old saved copy)', !back.box && !back.tok && back.linkedAtFirst === '1' && back.now === '1', JSON.stringify(back));
  // unlink
  p3.once('dialog', (d) => d.dismiss()); await p3.click(card('claude') + ' [data-as="revoke"]'); await p3.waitForTimeout(300);
  R.ok('"unlink" asks first; cancelling changes nothing', !F3.st.calls.some((x) => x[0] === 'revoke'));
  p3.once('dialog', (d) => d.accept()); await p3.click(card('claude') + ' [data-as="revoke"]'); await p3.waitForTimeout(900);
  const rv = await info(p3, 'claude');
  R.ok('confirming unlinks: the card goes back to "not linked"', JSON.stringify(F3.st.calls.at(-1)) === JSON.stringify(['revoke', { p_kind: 'claude' }]) && rv.linked === '0' && rv.create, JSON.stringify(F3.st.calls.at(-1)));

  /* ================= a bad answer is never shown as a link ================= */
  const F4 = flow([], { createBad: true });
  const c4 = await mk({ tables: { platform_settings: SW('open') }, rpc: F4.rpc }); const p4 = await open(c4, '#/app/assistants');
  await p4.click(card('chatgpt') + ' [data-as="create"]'); await p4.waitForTimeout(800);
  const b4 = await p4.evaluate(() => ({ box: document.querySelectorAll('[data-as-new]').length, dis: document.querySelector('[data-as-kind="chatgpt"] [data-as="create"]').disabled }));
  R.ok('if the server does not return a real link, nothing is shown and the button works again', b4.box === 0 && b4.dis === false, JSON.stringify(b4));

  /* ================= gates ================= */
  const gate = async (access, links, rpcExtra) => {
    const c = await mk({ tables: { platform_settings: SW('open') }, rpc: { assistant_status: STATUS(access, links), assistant_activity: NOACT, ...(rpcExtra || {}) } });
    const p = await open(c, '#/app/assistants', '.as-hero, .empty, .soon'); return p;
  };
  const g1 = await gate('soon', []);
  const gs = await g1.evaluate(() => ({ gate: (document.querySelector('.as-gate') || {}).innerText || '', cards: document.querySelectorAll('[data-as-kind]').length, create: document.querySelectorAll('[data-as="create"]').length, stats: document.querySelectorAll('.as-st').length, q: document.querySelectorAll('.as-q').length, chip: document.querySelector('.as-hero h1 .chip').innerText }));
  R.ok('closed ("soon"): coming-soon notice, no cards, no create, but the sample questions are shown', /قريباً/.test(gs.gate) && gs.cards === 0 && gs.create === 0 && gs.stats === 0 && gs.q === 12 && /قريباً/.test(gs.chip), JSON.stringify(gs).slice(0, 160));
  const g2 = await gate('upgrade', []);
  const gu = await g2.evaluate(() => ({ href: (document.querySelector('.as-gate a') || {}).getAttribute && document.querySelector('.as-gate a').getAttribute('href'), create: document.querySelectorAll('[data-as="create"]').length, t: document.querySelector('.as-gate').innerText }));
  R.ok('free plan: points to the plans page, nothing can be created', gu.href === '#/app/billing' && gu.create === 0 && /باقات المدفوعة/.test(gu.t), JSON.stringify(gu));
  const g3 = await gate('inactive', []);
  R.ok('inactive account: points to support', (await g3.evaluate(() => (document.querySelector('.as-gate a') || {}).getAttribute('href'))) === '#/app/support');
  const g4 = await gate('soon', [LINK('claude', 'read', false)]);
  const gl = await g4.evaluate(() => ({ cards: [...document.querySelectorAll('[data-as-kind]')].map((c) => c.dataset.asKind), revoke: document.querySelectorAll('[data-as="revoke"]').length, create: document.querySelectorAll('[data-as="create"]').length, seg: document.querySelectorAll('.as-seg').length }));
  R.ok('closed but a link exists: only that card is shown and it can only be unlinked (no scope, no create)', gl.cards.join() === 'claude' && gl.revoke === 1 && gl.create === 0 && gl.seg === 0, JSON.stringify(gl));
  const c5 = await mk({ tables: { platform_settings: SW('open') }, rpc: { assistant_status: { __err: 'Could not find the function public.assistant_status', code: 'PGRST202' }, assistant_activity: NOACT } }); const g5 = await open(c5, '#/app/assistants', '#v .soon, #v .empty, #v .card');
  R.ok('the database file not applied yet: a friendly "being prepared" card, no error', (await sawText(g5, /قيد التجهيز/)) && c5.errors.length === 0, c5.errors.slice(0, 1).join());
  const c6 = await mk({ tables: { platform_settings: SW('open') }, rpc: { assistant_status: { __err: 'boom', code: 'XX000' }, assistant_activity: NOACT } }); const g6 = await open(c6, '#/app/assistants', '#v .empty');
  R.ok('any other failure: an error with a retry button', await g6.evaluate(() => !!document.querySelector('#v [data-act="retry"]')));

  /* ================= English, desktop, dark ================= */
  const F7 = flow([LINK('claude', 'read', false), LINK('chatgpt', 'edit', true)], { activity: ACT });
  const c7 = await mk({ lang: 'en', dark: true, viewport: { width: 1280, height: 900 }, tables: { platform_settings: SW('open') }, rpc: F7.rpc }); const p7 = await open(c7, '#/app/assistants');
  const e7 = await p7.evaluate(() => ({ dir: document.documentElement.dir, h1: document.querySelector('.as-hero h1').innerText, q: document.querySelector('.as-q span').innerText, steps: !!document.querySelector('.as-g'), cols: getComputedStyle(document.querySelector('.as-g')).gridTemplateColumns.split(' ').length, rows: [...document.querySelectorAll('.as-a')].map((r) => r.innerText.replace(/\s+/g, ' ')) }));
  const g7 = await info(p7, 'chatgpt');
  R.ok('English: titles, questions and the log are in English, left-to-right, two columns', e7.dir === 'ltr' && /Smart assistants/.test(e7.h1) && /^Give me a short report/.test(e7.q) && e7.cols === 2 && /Sales summary/.test(e7.rows[0]) && /ago/.test(e7.rows[0]), JSON.stringify(e7).slice(0, 200));
  R.ok('English: the sliding pill slides to the right for the second choice', g7.i === '1' && g7.tx > 20, String(g7.tx));
  R.ok('desktop/dark: no sideways scroll', (await over(p7)) <= 1);

  /* ================= admin page ================= */
  const OV = (extra) => ({ switch: 'open', calls_30d: 310, failed_30d: 6, active_7d: 4, by_tool: { sales_summary: 120, list_orders: 90, stock_levels: 40, list_customers: 22, edit_site: 8 },
    links: [{ user_id: 'u1', name: 'سالم', role: 'customer', kind: 'claude', scope: 'read', show_phones: false, created_at: ago(900), last_used: ago(30), calls: 120 },
            { user_id: 'u2', name: '<img src=x onerror="window.__x=1">Mona', role: 'customer', kind: 'chatgpt', scope: 'edit', show_phones: true, created_at: ago(800), last_used: null, calls: 0 }], ...extra });
  const A = { links: OV().links.map((l) => ({ ...l })), calls: [] };
  const ca = await mk({ role: 'super_admin', viewport: { width: 1280, height: 900 }, rpc: { admin_assistants_overview: () => OV({ links: A.links }), admin_assistant_revoke: (b) => { A.calls.push(b); A.links = A.links.filter((l) => !(l.user_id === b.p_user && l.kind === b.p_kind)); return null; } } });
  const pa = await open(ca, '#/admin/assistants', '.as-tls');
  const ad = await pa.evaluate(() => ({ tiles: [...document.querySelectorAll('.as-tl b')].map((b) => b.textContent), rows: [...document.querySelectorAll('.as-lr')].map((r) => r.innerText.replace(/\s+/g, ' ')), bars: [...document.querySelectorAll('.as-tb')].map((r) => r.innerText.replace(/\s+/g, ' ') + '@' + r.querySelector('i').style.getPropertyValue('--w')), gate: !!document.querySelector('.as-gate'), x: window.__x, imgs: document.querySelectorAll('.as-lr img').length, chip: document.querySelector('.ph .chip').innerText, nav: !!document.querySelector('#drawer a[href="#/admin/assistants"], .side a[href="#/admin/assistants"]'), over: document.documentElement.scrollWidth - innerWidth }));
  R.ok('admin: four tiles (links, active accounts, calls, failed)', ad.tiles.map((x) => x.replace(/[٬,]/g, '')).join(',') === '2,4,310,6', ad.tiles.join(' | '));
  R.ok('admin: each link shows who, which assistant, permission, numbers visibility, calls and last use', ad.rows.length === 2 && /سالم/.test(ad.rows[0]) && /Claude/.test(ad.rows[0]) && /قراءة فقط/.test(ad.rows[0]) && /الأرقام مخفية/.test(ad.rows[0]) && /120/.test(ad.rows[0]) && /منذ/.test(ad.rows[0]) && /قراءة \+ مسودات/.test(ad.rows[1]) && /الأرقام ظاهرة/.test(ad.rows[1]) && /لم يُستخدم/.test(ad.rows[1]), ad.rows.join(' || '));
  R.ok('admin: a customer name with markup is shown as text, nothing runs', ad.x === undefined && ad.imgs === 0 && /<img/.test(ad.rows[1]), String(ad.x));
  R.ok('admin: most-used tools come in order with the longest bar first', /ملخص المبيعات/.test(ad.bars[0]) && /@100%/.test(ad.bars[0]) && ad.bars.length === 5 && /@7%/.test(ad.bars[4]), ad.bars.join(' | '));
  R.ok('admin: open switch → "open to customers" and no lock notice; menu entry present; no sideways scroll', /مفتوحة للعملاء/.test(ad.chip) && !ad.gate && ad.nav && ad.over <= 1, ad.chip);
  const adNav = await pa.evaluate(() => { const menu = document.querySelector('#drawer') || document.querySelector('.side'); const a = [...menu.querySelectorAll('a.dr-i[data-h]')]; const i = a.findIndex((x) => x.getAttribute('data-h') === '#/admin/assistants'); return { at: i, order: a.slice(0, 5).map((x) => x.getAttribute('data-h')), on: i >= 0 && a[i].classList.contains('on') && a[i].getAttribute('aria-current') === 'page', lastGroupHas: [...menu.querySelectorAll('.dr-g')].pop() ? /الذكاء|AI/.test([...menu.querySelectorAll('.dr-g')].pop().textContent) : null }; });
  R.ok('admin menu: the entry is 3rd (after dashboard and the admin inbox), highlighted on its own page', adNav.at === 2 && adNav.order[1] === '#/admin/inbox' && adNav.order[3] === '#/admin/analytics' && adNav.on, JSON.stringify(adNav));
  pa.once('dialog', (d) => d.dismiss()); await pa.click('.as-lr:first-child [data-as-arev]'); await pa.waitForTimeout(300);
  R.ok('admin: unlink asks first', A.calls.length === 0);
  pa.once('dialog', (d) => d.accept()); await pa.click('.as-lr:first-child [data-as-arev]'); await pa.waitForTimeout(900);
  R.ok('admin: confirming unlinks that customer\'s assistant only', JSON.stringify(A.calls[0]) === JSON.stringify({ p_user: 'u1', p_kind: 'claude' }) && (await pa.evaluate(() => document.querySelectorAll('.as-lr').length)) === 1, JSON.stringify(A.calls[0]));
  const cb = await mk({ role: 'super_admin', rpc: { admin_assistants_overview: OV({ switch: 'soon', links: [], by_tool: {} }) } }); const pb = await open(cb, '#/admin/assistants', '.as-tls');
  const bs = await pb.evaluate(() => ({ gate: (document.querySelector('.as-gate') || {}).innerText || '', empty: document.querySelectorAll('.as-lr').length, text: document.getElementById('v').innerText, over: document.documentElement.scrollWidth - innerWidth }));
  R.ok('admin, locked and empty: says it is locked for customers, points to settings, "no links yet"', /مقفلة للعملاء/.test(bs.gate) && /الإعدادات/.test(bs.gate) && bs.empty === 0 && /لا توجد روابط/.test(bs.text) && bs.over <= 1, bs.gate.slice(0, 80));
  const cf = await mk({ role: 'super_admin', rpc: { admin_assistants_overview: { __err: 'forbidden' } } }); const pf = await open(cf, '#/admin/assistants', '#v .empty, #v .wrap');
  R.ok('admin: "forbidden" shows no data, only the no-access message', (await pf.evaluate(() => document.querySelectorAll('.as-tl').length)) === 0 && (await sawText(pf, /صلاحية|غير مصرح|ليس لديك/)));
  const cm = await mk({ role: 'super_admin', rpc: { admin_assistants_overview: { __err: 'Could not find the function public.admin_assistants_overview', code: 'PGRST202' } } }); const pm = await open(cm, '#/admin/assistants', '#v .soon, #v .card');
  R.ok('admin: database file not applied yet → says so instead of failing', await sawText(pm, /assistant_links/));
  const cu = await mk({ rpc: { admin_assistants_overview: OV() } }); const pu = await open(cu, '#/admin/assistants', '#v'); await pu.waitForTimeout(900);
  R.ok('a customer opening the admin address sees no admin data', await pu.evaluate(() => document.querySelectorAll('.as-tl, .as-lr').length === 0 && !/Mona/.test(document.getElementById('v').innerText)));

  /* ================= wired into the rest of the app ================= */
  const wire = async (sw, role) => {
    const c = await mk({ role, tables: { platform_settings: SW(sw) }, rpc: { assistant_status: STATUS('ok', []), assistant_activity: NOACT } });
    const p = await c.newPage(); await p.goto(env.base + '/#/app', { waitUntil: 'load' }); await p.waitForSelector('.qk, .hub, #v .card', { timeout: 9000 }); await p.waitForTimeout(900);
    const dash = await p.evaluate(() => {
      const menu = document.querySelector('#drawer') || document.querySelector('.side');
      const items = menu ? [...menu.querySelectorAll('a.dr-i[data-h]')].map((a) => a.getAttribute('data-h')) : [];
      const qk = [...document.querySelectorAll('.qk a.qk-i')].map((a) => a.getAttribute('href'));
      return { nav: !!document.querySelector('#drawer a[href="#/app/assistants"], .side a[href="#/app/assistants"]'), qk: !!document.querySelector('.qk a[href="#/app/assistants"]'), at: items.indexOf('#/app/assistants'), items: items.slice(0, 6), qat: qk.indexOf('#/app/assistants'), qks: qk.slice(0, 4) };
    });
    await p.goto(env.base + '/#/', { waitUntil: 'load' }); await p.waitForSelector('.hub', { timeout: 9000 }); await p.waitForTimeout(500);
    const hub = await p.evaluate(() => { const h = [...document.querySelectorAll('.hub-c')].find((x) => /المساعدات الذكية/.test(x.textContent)); return h ? { soon: h.classList.contains('soon'), href: h.getAttribute('href') } : null; });
    await p.goto(env.base + '/#/app/settings', { waitUntil: 'load' }); await p.waitForSelector('#acctSec', { timeout: 9000 }); await p.waitForTimeout(600);
    const set = await p.evaluate(() => { const a = document.querySelector('a.as-sc'); return a ? a.getAttribute('href') : null; });
    return { dash, hub, set };
  };
  const wo = await wire('open', 'customer'), wc = await wire('soon', 'customer'), wa = await wire('soon', 'super_admin');
  R.ok('switch open: menu entry, quick action, home card (a link) and the settings card are there', wo.dash.nav && wo.dash.qk && wo.hub && !wo.hub.soon && wo.hub.href === '#/app/assistants' && wo.set === '#/app/assistants', JSON.stringify(wo));
  R.ok('switch closed: a customer gets no menu entry, no quick action, no settings card; the home card says "soon"', !wc.dash.nav && !wc.dash.qk && wc.hub && wc.hub.soon && wc.set === null, JSON.stringify(wc));
  R.ok('switch closed: staff still see everything', wa.dash.nav && wa.dash.qk && wa.hub && !wa.hub.soon && wa.set === '#/app/assistants', JSON.stringify(wa));
  R.ok('menu: the assistants entry is 4th, right after dashboard, my sites and new site (customer with the switch open, and staff with it closed)', wo.dash.at === 3 && wa.dash.at === 3 && JSON.stringify(wo.dash.items.slice(0, 3)) === JSON.stringify(['#/app', '#/app/sites', '#/app/new']), JSON.stringify([wo.dash.items, wa.dash.items]));
  R.ok('quick actions: it is the 2nd one, right after "new site" (also when the link-your-site service is open for staff)', wo.dash.qat === 1 && wa.dash.qat === 1 && wo.dash.qks[0] === '#/app/new' && wa.dash.qks[0] === '#/app/new', JSON.stringify([wo.dash.qks, wa.dash.qks]));
  R.ok('menu: for staff "link your site" stays below it, so the assistants never slide down behind the other service', wa.dash.items.indexOf('#/app/link') > wa.dash.at, JSON.stringify(wa.dash.items));
  const cs = await mk({ role: 'super_admin', viewport: { width: 1280, height: 900 }, tables: { platform_settings: SW('soon') } }); const ps = await cs.newPage();
  const sent = []; ps.on('request', (r) => { if (r.method() === 'POST' && /platform_settings/.test(r.url())) { try { sent.push(r.postDataJSON()); } catch (e) {} } });
  await ps.goto(env.base + '/#/admin/settings', { waitUntil: 'load' }); await ps.waitForSelector('select[data-svc="svc_assistants"]', { timeout: 9000 });
  const sel = await ps.evaluate(() => { const s = document.querySelector('select[data-svc="svc_assistants"]'); return { v: s.value, label: s.closest('label').innerText.split('\n')[0] }; });
  await ps.selectOption('select[data-svc="svc_assistants"]', 'open'); await ps.waitForTimeout(700);
  const body = [].concat(...sent.map((x) => (Array.isArray(x) ? x : [x]))).find((x) => x && x.key === 'public.svc_assistants');
  R.ok('admin settings has the switch (default "soon") and changing it saves public.svc_assistants', sel.v === 'soon' && /المساعدات الذكية/.test(sel.label) && !!body && body.value === 'open', JSON.stringify({ sel, body }));

  for (const c of ctxs) if (c.errors.length) R.ok('console clean', false, c.errors.slice(0, 2).join(' | '));
  R.ok(`no console errors in any of the ${ctxs.length} sessions`, ctxs.every((c) => c.errors.length === 0));
  await env.stop(); R.done();
})();
