// Smart assistants: customer page #/app/assistants (one-tap connect for Claude / ChatGPT, no secret link, scopes, questions, log) and the
// admin page #/admin/assistants, plus every place the feature is wired in (menu, hub, settings, quick action, service switch).
// The rules themselves (plan gate, switch, limits, masking) are proven in SQL: tests/sql/local/assistants.test.sql.
const { start, context, reporter } = require('./support/run.cjs');
const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
const TOKEN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
const SB = 'https://ppegbmqkcdwopakewetl.supabase.co';
const SW = (v, gpt = 'open') => [{ key: 'public.svc_assistants', value: v }, { key: 'public.svc_chatgpt', value: gpt }, { key: 'public.maintenance', value: 'off' }];
const UID = '11111111-2222-3333-4444-555555555555';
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
    phones: !!(c.querySelector('[data-as-phones]') || {}).checked, text: c.innerText.replace(/\s+/g, ' '),
    go: !!c.querySelector(':scope > .as-cn > [data-as-go]'), re: !!c.querySelector(':scope > .as-re'), seg: !!seg, revoke: !!c.querySelector('[data-as="revoke"]'), secret: !!c.querySelector('[data-as-new]') || /\?k=|functions\/v1\/mcp/.test(c.innerHTML)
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
  R.ok('a linked card offers "connect again" (folded) and "unlink"; no connect button open, no secret anywhere', cl.re && cl.revoke && !cl.go && !cl.secret);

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

  /* ================= connecting: one tap, no secret link ================= */
  const F3 = flow([]);   // assistant_link_create is still answered by the mock, but the page must never call it
  const c3 = await mk({ tables: { platform_settings: SW('open') }, rpc: F3.rpc }); const p3 = await open(c3, '#/app/assistants');
  const u0 = await info(p3, 'claude');
  R.ok('an unlinked card has a Connect button, no scope switch, no unlink', u0.linked === '0' && u0.go && !u0.seg && !u0.revoke && /غير مربوط/.test(u0.text));
  const ch = await p3.evaluate(() => { const a = document.querySelector('[data-as-kind="claude"] [data-as-go]'); return { href: a.getAttribute('href'), target: a.target, rel: a.rel, label: a.innerText.trim(), steps: [...document.querySelectorAll('[data-as-kind="claude"] .as-steps li')].map((l) => l.innerText) }; });
  const CU = new URL(ch.href);
  R.ok('Claude: the button opens claude.ai\'s add-connector box with the name and the key-less server address filled in', CU.origin + CU.pathname === 'https://claude.ai/customize/connectors' && CU.searchParams.get('modal') === 'add-custom-connector' && CU.searchParams.get('connectorName') === 'Ibtikar' && CU.searchParams.get('connectorUrl') === env.base + '/mcp', ch.href);
  R.ok('…in a new tab that cannot reach back (noopener), labelled "Connect Claude"', ch.target === '_blank' && /noopener/.test(ch.rel) && /ربط Claude/.test(ch.label), JSON.stringify({ t: ch.target, r: ch.rel, l: ch.label }));
  R.ok('Claude steps: press Connect → add and connect → sign in and press Allow (3 steps)', ch.steps.length === 3 && /ربط Claude/.test(ch.steps[0]) && /اتصال/.test(ch.steps[1]) && /السماح بالربط/.test(ch.steps[2]), ch.steps.join(' | '));
  const gh = await p3.evaluate(() => {
    const c = document.querySelector('[data-as-kind="chatgpt"]'), a = c.querySelector('[data-as-go]');
    const fields = [...c.querySelectorAll('.as-f')].map((f) => ({ l: f.querySelector('.as-al').textContent, v: f.querySelector('code').textContent, dir: f.querySelector('code').getAttribute('dir'), copy: !!f.querySelector('[data-as-copy]') }));
    return { href: a.getAttribute('href'), target: a.target, fields, steps: [...c.querySelectorAll('.as-steps li')].map((l) => l.innerText), note: c.querySelector('.as-note').innerText };
  });
  R.ok('ChatGPT: the button opens chatgpt.com in a new tab', gh.href === 'https://chatgpt.com/' && gh.target === '_blank', JSON.stringify({ h: gh.href, t: gh.target }));
  R.ok('ChatGPT: the four values the form asks for are all there — name, description, MCP server URL, authentication', gh.fields.length === 4 && gh.fields[0].v === 'Ibtikar' && gh.fields[1].v.length > 20 && gh.fields[2].v === env.base + '/mcp' && gh.fields[3].v === 'OAuth', JSON.stringify(gh.fields).slice(0, 300));
  R.ok('…each typed value has its own copy button, the choice (OAuth) does not, and the address reads left-to-right', gh.fields[0].copy && gh.fields[1].copy && gh.fields[2].copy && !gh.fields[3].copy && gh.fields[2].dir === 'ltr', JSON.stringify(gh.fields.map((f) => f.copy)));
  R.ok('…and no secret rides in any of them (no ?k=, no key-looking string)', gh.fields.every((f) => !/\?k=|[0-9a-f]{32}/.test(f.v)));
  R.ok('ChatGPT steps: open → Developer mode → Create → fill the four fields → trust + Create → Allow → use it (7 steps)', gh.steps.length === 7 && /chatgpt\.com/.test(gh.steps[0]) && /Developer mode/.test(gh.steps[1]) && /Create/.test(gh.steps[2]) && /الحقول الأربعة/.test(gh.steps[3]) && /trust|أثق/.test(gh.steps[4]) && /السماح بالربط/.test(gh.steps[5]) && /Ibtikar/.test(gh.steps[6]), gh.steps.map((x) => x.slice(0, 40)).join(' | '));
  R.ok('…with an honest note that ChatGPT\'s menu names change, and the exact address to check', /تتغيّر/.test(gh.note) && gh.note.includes(env.base + '/mcp'), gh.note.slice(0, 120));
  const ot = await p3.evaluate(() => { const c = document.querySelector('[data-as-kind="other"]'); return { codes: [...c.querySelectorAll('.as-url code')].map((x) => x.textContent), go: !!c.querySelector('[data-as-go]') }; });
  R.ok('"another assistant": the Claude Code command and the plain address, no button', !ot.go && ot.codes[0] === 'claude mcp add --transport http ibtikar ' + env.base + '/mcp' && ot.codes[1] === env.base + '/mcp', JSON.stringify(ot));
  const all = await p3.evaluate(() => ({ html: document.getElementById('v').innerHTML, mk: !!document.querySelector('[data-as="create"], [data-as-new], [data-as-done]') }));
  R.ok('no secret link is shown or offered anywhere on the page (no ?k=, no create/copy-once box)', !/\?k=/.test(all.html) && !/functions\/v1\/mcp/.test(all.html) && !all.mk && !/(0123456789abcdef){4}/.test(all.html));
  // copy buttons copy the address only
  for (const [i, want] of [[0, 'Ibtikar'], [2, env.base + '/mcp']]) {
    await p3.click(`[data-as-kind="chatgpt"] .as-f:nth-child(${i + 1}) [data-as-copy]`); await p3.waitForTimeout(400);
    const cc = await p3.evaluate(async (i) => { let txt = null; try { txt = await navigator.clipboard.readText(); } catch (e) {} return { txt, cp: document.querySelectorAll('[data-as-kind="chatgpt"] .as-f')[i].querySelector('[data-as-copy]').classList.contains('cp') }; }, i);
    R.ok('the copy button of ChatGPT field ' + (i + 1) + ' copies exactly its value', cc.cp && (cc.txt === null || cc.txt === want), JSON.stringify(cc));
  }
  // pressing Connect: the tab opens, the page starts waiting, and notices when the assistant has finished signing in
  const [pop] = await Promise.all([c3.waitForEvent('page', { timeout: 6000 }), p3.click('[data-as-kind="claude"] [data-as-go]')]);
  await pop.close().catch(() => {});
  await p3.waitForSelector('[data-as-kind="claude"] .as-wt', { timeout: 3000 });
  R.ok('after pressing Connect the card says it is waiting for the connection', /بانتظار/.test(await p3.innerText('[data-as-kind="claude"] .as-wt')));
  R.ok('…and nothing was created from this page', F3.st.calls.filter((x) => x[0] === 'create').length === 0);
  F3.st.links = [LINK('claude', 'read', false)];   // the assistant finished: oauth_token_exchange made the link
  await p3.waitForSelector('[data-as-kind="claude"][data-as-linked="1"]', { timeout: 9000 });
  await p3.waitForTimeout(500);
  const done = await info(p3, 'claude');
  R.ok('the page notices by itself: the card turns "linked" and the waiting note is gone', done.linked === '1' && !(await p3.$('.as-wt')) && /مربوط بحسابك/.test(done.text) && (await sawText(p3, /تم ربط Claude/)), done.text.slice(0, 80));
  R.ok('the secret never lands in the browser (storage or address)', await p3.evaluate(() => !/[0-9a-f]{64}/.test(JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + location.href)));

  // ChatGPT: pressing the button copies the address first
  const [pop2] = await Promise.all([c3.waitForEvent('page', { timeout: 6000 }), p3.click('[data-as-kind="chatgpt"] [data-as-go]')]);
  await pop2.close().catch(() => {});
  await p3.waitForTimeout(500);
  const cg = await p3.evaluate(async () => { let txt = null; try { txt = await navigator.clipboard.readText(); } catch (e) {} return txt; });
  R.ok('ChatGPT: the Connect button copies the server address for pasting', cg === null || cg === env.base + '/mcp', String(cg));
  await p3.evaluate(() => { location.hash = '#/app/sites'; }); await p3.waitForTimeout(900);
  R.ok('leaving the page stops the waiting (no background polling)', await p3.evaluate(() => !document.querySelector('.as-wt')));

  /* ================= connecting again (a linked card) and unlinking ================= */
  const F5 = flow([LINK('claude', 'edit', true)]);
  const c5b = await mk({ tables: { platform_settings: SW('open') }, rpc: F5.rpc }); const p5 = await open(c5b, '#/app/assistants');
  const r0 = await p5.evaluate(() => { const d = document.querySelector('[data-as-kind="claude"] .as-re'); return { open: d.open, has: !!d.querySelector('[data-as-go]') }; });
  R.ok('a linked card keeps "connect again" folded away until asked', r0.open === false && r0.has, JSON.stringify(r0));
  await p5.click('[data-as-kind="claude"] .as-re > summary'); await p5.waitForTimeout(400);
  const r1 = await p5.evaluate(() => { const d = document.querySelector('[data-as-kind="claude"] .as-re'); return { open: d.open, h: d.querySelector('[data-as-go]').getBoundingClientRect().height }; });
  R.ok('opening it shows the same one-tap button', r1.open === true && r1.h > 30, JSON.stringify(r1));
  const [pop3] = await Promise.all([c5b.waitForEvent('page', { timeout: 6000 }), p5.click('[data-as-kind="claude"] .as-re [data-as-go]')]);
  await pop3.close().catch(() => {});
  await p5.waitForTimeout(400);
  F5.st.links = [LINK('claude', 'edit', true, { created_at: new Date().toISOString() })];   // replaced by the new connection (new creation time)
  await p5.waitForSelector('[data-as-kind="claude"] .as-wt', { state: 'detached', timeout: 9000 });
  R.ok('reconnecting is noticed by the new creation time, not only by "was absent"', await sawText(p5, /تم ربط Claude/));
  // unlink
  p5.once('dialog', (d) => d.dismiss()); await p5.click(card('claude') + ' [data-as="revoke"]'); await p5.waitForTimeout(300);
  R.ok('"unlink" asks first; cancelling changes nothing', !F5.st.calls.some((x) => x[0] === 'revoke'));
  p5.once('dialog', (d) => d.accept()); await p5.click(card('claude') + ' [data-as="revoke"]'); await p5.waitForTimeout(900);
  const rv = await info(p5, 'claude');
  R.ok('confirming unlinks: the card goes back to "not linked" with the Connect button', JSON.stringify(F5.st.calls.at(-1)) === JSON.stringify(['revoke', { p_kind: 'claude' }]) && rv.linked === '0' && rv.go, JSON.stringify(F5.st.calls.at(-1)));

  /* ================= gates ================= */
  const gate = async (access, links, rpcExtra) => {
    const c = await mk({ tables: { platform_settings: SW('open') }, rpc: { assistant_status: STATUS(access, links), assistant_activity: NOACT, ...(rpcExtra || {}) } });
    const p = await open(c, '#/app/assistants', '.as-hero, .empty, .soon'); return p;
  };
  const g1 = await gate('soon', []);
  const gs = await g1.evaluate(() => ({ gate: (document.querySelector('.as-gate') || {}).innerText || '', cards: document.querySelectorAll('[data-as-kind]').length, create: document.querySelectorAll('[data-as-go]').length, stats: document.querySelectorAll('.as-st').length, q: document.querySelectorAll('.as-q').length, chip: document.querySelector('.as-hero h1 .chip').innerText }));
  R.ok('closed ("soon"): coming-soon notice, no cards, no create, but the sample questions are shown', /قريباً/.test(gs.gate) && gs.cards === 0 && gs.create === 0 && gs.stats === 0 && gs.q === 12 && /قريباً/.test(gs.chip), JSON.stringify(gs).slice(0, 160));
  const g2 = await gate('upgrade', []);
  const gu = await g2.evaluate(() => ({ href: (document.querySelector('.as-gate a') || {}).getAttribute && document.querySelector('.as-gate a').getAttribute('href'), create: document.querySelectorAll('[data-as-go]').length, t: document.querySelector('.as-gate').innerText }));
  R.ok('free plan: points to the plans page, nothing can be created', gu.href === '#/app/billing' && gu.create === 0 && /باقات المدفوعة/.test(gu.t), JSON.stringify(gu));
  const g3 = await gate('inactive', []);
  R.ok('inactive account: points to support', (await g3.evaluate(() => (document.querySelector('.as-gate a') || {}).getAttribute('href'))) === '#/app/support');
  const g4 = await gate('soon', [LINK('claude', 'read', false)]);
  const gl = await g4.evaluate(() => ({ cards: [...document.querySelectorAll('[data-as-kind]')].map((c) => c.dataset.asKind), revoke: document.querySelectorAll('[data-as="revoke"]').length, create: document.querySelectorAll('[data-as-go]').length, seg: document.querySelectorAll('.as-seg').length }));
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
  // an administrator who has an authenticator but whose session never entered the code: the database answers "forbidden" (is_admin() needs the
  // second step). The page must not stop at "no access": it offers the code box, refuses a wrong code, and opens once the right one is entered.
  {
    let verified = false; const verifyBodies = [];
    const cs = await mk({ role: 'super_admin', rpc: { admin_assistants_overview: () => (verified ? OV({ switch: 'soon', links: [], by_tool: {} }) : { __err: 'forbidden' }) } });
    const JS = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
    await cs.route('**/auth/v1/user', (r) => r.fulfill({ status: 200, headers: JS, body: JSON.stringify({ id: '11111111-2222-3333-4444-555555555555', aud: 'authenticated', role: 'authenticated', email: 'admin@test.ly', factors: [{ id: 'f1', factor_type: 'totp', status: 'verified', friendly_name: 'x', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }] }) }));
    await cs.route('**/auth/v1/factors/f1/challenge', (r) => r.fulfill({ status: 200, headers: JS, body: JSON.stringify({ id: 'ch1', type: 'totp', expires_at: 4102444800 }) }));
    await cs.route('**/auth/v1/factors/f1/verify', (r) => {
      const b = JSON.parse(r.request().postData() || '{}'); verifyBodies.push(b);
      if (b.code !== '123456') return r.fulfill({ status: 400, headers: JS, body: JSON.stringify({ code: 'mfa_verification_failed', error_code: 'mfa_verification_failed', message: 'Invalid TOTP code entered' }) });
      verified = true; const e64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), t = Math.floor(Date.now() / 1000);
      return r.fulfill({ status: 200, headers: JS, body: JSON.stringify({ access_token: `${e64({ alg: 'HS256', typ: 'JWT' })}.${e64({ sub: '11111111-2222-3333-4444-555555555555', role: 'authenticated', aal: 'aal2', exp: t + 3600 })}.sig`, token_type: 'bearer', expires_in: 3600, refresh_token: 'rt-2', user: { id: '11111111-2222-3333-4444-555555555555', aud: 'authenticated', role: 'authenticated', email: 'admin@test.ly' } }) });
    });
    const ps = await open(cs, '#/admin/assistants', '.as-step, .as-tls, #v .empty');
    const st = await ps.evaluate(() => ({ card: !!document.querySelector('.as-step'), input: !!document.getElementById('asCode6'), tiles: document.querySelectorAll('.as-tl').length, text: document.getElementById('v').innerText }));
    R.ok('admin with an authenticator but no second step: the page offers the code box, not a dead end', st.card && st.input && st.tiles === 0 && /التحقق بخطوتين/.test(st.text) && !/لا تملك صلاحية/.test(st.text), st.text.slice(0, 100));
    await ps.fill('#asCode6', '12'); await ps.click('[data-as-mfa]'); await ps.waitForTimeout(300);
    R.ok('a short code is refused before anything is sent', verifyBodies.length === 0);
    await ps.fill('#asCode6', '111111'); await ps.click('[data-as-mfa]'); await ps.waitForTimeout(900);
    R.ok('a wrong code is sent once, refused, and the box stays (button usable again)', verifyBodies.length === 1 && (await ps.evaluate(() => !!document.querySelector('.as-step') && !document.querySelector('[data-as-mfa]').disabled)));
    await ps.fill('#asCode6', '123456'); await ps.click('[data-as-mfa]'); await ps.waitForSelector('.as-tl', { timeout: 6000 });
    R.ok('the right code opens the page with its numbers, without a manual reload', verifyBodies.length === 2 && (await ps.evaluate(() => document.querySelectorAll('.as-tl').length)) === 4 && !(await ps.evaluate(() => !!document.querySelector('.as-step'))));
  }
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

  // ---- ChatGPT is «soon» for everyone (staff too) until the owner opens it for all, or for one user; the soon card offers WhatsApp ----
  {
    const probe = async (o, linked) => {
      const F = flow(linked ? [LINK('chatgpt', 'read', false)] : []);
      const c = await mk({ rpc: F.rpc, ...o }); const p = await open(c, '#/app/assistants');
      return p.evaluate(() => {
        const g = document.querySelector('[data-as-kind="chatgpt"]'), cl = document.querySelector('[data-as-kind="claude"]');
        const wa = g && g.querySelector('a[data-as-wa]');
        return { has: !!g, soon: !!(g && g.dataset.asSoon), go: !!(g && g.querySelector('[data-as-go]')), steps: g ? g.querySelectorAll('.as-steps li').length : 0, fields: g ? g.querySelectorAll('.as-f').length : 0,
          text: g ? g.innerText.replace(/\s+/g, ' ') : '', wa: wa ? { href: wa.href, target: wa.target, rel: wa.rel, num: (wa.querySelector('bdi') || {}).textContent } : null,
          revoke: !!(g && g.querySelector('[data-as="revoke"]')), claudeGo: !!(cl && cl.querySelector('[data-as-go]')), over: document.documentElement.scrollWidth - innerWidth };
      });
    };
    const soon = await probe({ tables: { platform_settings: SW('open', 'soon') } });
    R.ok('ChatGPT is «soon» by default: the card says so, with no connect button, no steps and no fields', soon.has && soon.soon && !soon.go && soon.steps === 0 && soon.fields === 0 && /قريباً/.test(soon.text), JSON.stringify(soon));
    R.ok('...and Claude is still connectable next to it', soon.claudeGo);
    R.ok('...with a WhatsApp contact button to the owner\'s number, opening safely in a new tab', !!soon.wa && soon.wa.href === 'https://wa.me/218930219883' && soon.wa.num === '0930219883' && soon.wa.target === '_blank' && /noopener/.test(soon.wa.rel) && /تواصل واتساب/.test(soon.text), JSON.stringify(soon.wa));
    R.ok('...and the card fits the phone', soon.over <= 0, String(soon.over));
    const admin = await probe({ role: 'super_admin', tables: { platform_settings: SW('open', 'soon') } });
    R.ok('staff do not skip it: «soon for everyone» includes the admin', admin.soon && !admin.go && admin.steps === 0, JSON.stringify(admin));
    const unset = await probe({ tables: { platform_settings: [{ key: 'public.svc_assistants', value: 'open' }, { key: 'public.maintenance', value: 'off' }] } });
    R.ok('no svc_chatgpt row at all means soon (a missing setting never opens it)', unset.soon && !unset.go, JSON.stringify(unset));
    const all = await probe({ tables: { platform_settings: SW('open', 'open') } });
    R.ok('opened for everyone: the real guide is back (button, 4 fields, 7 steps)', !all.soon && all.go && all.fields === 4 && all.steps === 7, JSON.stringify(all));
    const one = await probe({ tables: { platform_settings: SW('open', 'soon'), user_service_access: [{ user_id: UID, service: 'chatgpt' }] } });
    R.ok('opened for this user only: he gets the guide while the switch stays «soon»', !one.soon && one.go && one.steps === 7, JSON.stringify(one));
    const other = await probe({ tables: { platform_settings: SW('open', 'soon'), user_service_access: [{ user_id: 'someone-else', service: 'chatgpt' }, { user_id: UID, service: 'assistants' }] } });
    R.ok('another user\'s opening, or another service\'s, does not open it', other.soon && !other.go, JSON.stringify(other));
    const had = await probe({ tables: { platform_settings: SW('open', 'soon') } }, true);
    R.ok('a link made earlier can still be removed while it is «soon»', had.soon && had.revoke && !had.go, JSON.stringify(had));
  }

  // ---- the owner opens a service for ONE user from the users table (rpc admin_set_service_access, audited by the server) ----
  {
    const calls = [];
    const PROFILES = (role) => [{ id: UID, full_name: 'المالك', role, lang: 'ar', status: 'active', created_at: ago(9000) },
      { id: 'u-1', full_name: 'منى', role: 'customer', status: 'active', created_at: ago(800), apps_access: false },
      { id: 'u-2', full_name: 'سالم', role: 'customer', status: 'active', created_at: ago(700), apps_access: false }];
    const users = async (role) => {
      const c = await mk({ role, viewport: { width: 1280, height: 900 }, tables: { platform_settings: SW('soon', 'soon'), profiles: PROFILES(role), user_service_access: [{ user_id: 'u-1', service: 'chatgpt' }] },
        rpc: { admin_set_service_access: (b) => { calls.push(b); return b.p_service === 'link' ? { __err: 'forbidden' } : null; } } });
      const p = await c.newPage(); await p.goto(env.base + '/#/admin/users', { waitUntil: 'load' }); await p.waitForSelector('.usv', { timeout: 9000 }); await p.waitForTimeout(500);
      return p;
    };
    const rowOf = (id) => `.usv:has([data-id="${id}"])`;
    const p = await users('super_admin');
    const shape = await p.evaluate(() => [...document.querySelectorAll('.usv')].map((d) => ({ n: d.querySelector('summary b').textContent, boxes: [...d.querySelectorAll('input[data-chg="usvc"]')].map((i) => i.dataset.svc + ':' + (i.checked ? 1 : 0) + ':' + (i.disabled ? 1 : 0)).join(',') })));
    R.ok('the users table has a «services» control on every row, showing how many are open for him', shape.length >= 2 && shape.some((x) => x.n === '1') && shape.some((x) => x.n === ''), JSON.stringify(shape));
    R.ok('six services, in this order, with the one opened for Mona already ticked', shape.some((x) => x.boxes === 'chatgpt:1:0,assistants:0:0,link:0:0,bot:0:0,apps:0:0,khatm:0:0'), JSON.stringify(shape));
    await p.click(rowOf('u-1') + ' summary'); await p.click(rowOf('u-1') + ' input[data-svc="assistants"]'); await p.waitForTimeout(500);
    R.ok('ticking a service calls the server for that user and service', JSON.stringify(calls.at(-1)) === JSON.stringify({ p_user: 'u-1', p_service: 'assistants', p_on: true }), JSON.stringify(calls));
    R.ok('...and the count on the button follows (2)', (await p.textContent(rowOf('u-1') + ' summary b')).trim() === '2');
    await p.click(rowOf('u-1') + ' input[data-svc="chatgpt"]'); await p.waitForTimeout(500);
    R.ok('unticking closes it for him (p_on false) and the count drops', JSON.stringify(calls.at(-1)) === JSON.stringify({ p_user: 'u-1', p_service: 'chatgpt', p_on: false }) && (await p.textContent(rowOf('u-1') + ' summary b')).trim() === '1', JSON.stringify(calls.at(-1)));
    await p.click(rowOf('u-1') + ' input[data-svc="link"]'); await p.waitForTimeout(600);
    R.ok('a refusal from the server un-ticks the box again (nothing is shown as open when it is not)', (await p.evaluate(() => document.querySelector('input[data-svc="link"][data-id="u-1"]').checked)) === false && (await p.textContent(rowOf('u-1') + ' summary b')).trim() === '1');
    R.ok('the panel says the paid-plan rule stays, and fits the screen', /شرط الباقة المدفوعة/.test(await p.textContent(rowOf('u-1'))) && (await over(p)) <= 0);
    // opened for this one customer: the menu entry and the quick action appear for him, and not for another customer
    const menu = async (rows) => { const c = await mk({ viewport: { width: 1280, height: 900 }, tables: { platform_settings: SW('soon', 'soon'), user_service_access: rows }, rpc: { assistant_status: STATUS('ok', []), assistant_activity: NOACT } });
      const q = await c.newPage(); await q.goto(env.base + '/#/app', { waitUntil: 'load' }); await q.waitForSelector('.qk, .hub, #v .card', { timeout: 9000 }); await q.waitForTimeout(900);
      return q.evaluate(() => ({ nav: !!document.querySelector('a.dr-i[data-h="#/app/assistants"]') })); };
    const mine = await menu([{ user_id: UID, service: 'assistants' }]), none = await menu([{ user_id: 'u-1', service: 'assistants' }]);
    R.ok('opened for this customer: the assistants entry shows in his menu; opened for someone else: it does not', mine.nav === true && none.nav === false, JSON.stringify({ mine, none }));
    const pa = await users('admin');
    const dis = await pa.evaluate(() => [...document.querySelectorAll('input[data-chg="usvc"]')].every((i) => i.disabled));
    R.ok('an admin who is not the super admin sees the choices but cannot change them', dis);
    const mp = await (async () => { const c = await mk({ role: 'super_admin', lang: 'en', viewport: { width: 390, height: 844 }, tables: { platform_settings: SW('soon', 'soon'), profiles: PROFILES('super_admin') } }); const q = await c.newPage(); await q.goto(env.base + '/#/admin/users', { waitUntil: 'load' }); await q.waitForSelector('.usv', { timeout: 9000 }); await q.waitForTimeout(400); await q.click('.usv summary'); return { over: await over(q), txt: await q.textContent('.usv-b') }; })();
    R.ok('English on a phone: the open panel fits and is in English', mp.over <= 0 && /Smart assistants/.test(mp.txt) && /paid-plan/.test(mp.txt), JSON.stringify(mp));
  }

  for (const c of ctxs) if (c.errors.length) R.ok('console clean', false, c.errors.slice(0, 2).join(' | '));
  R.ok(`no console errors in any of the ${ctxs.length} sessions`, ctxs.every((c) => c.errors.length === 0));
  await env.stop(); R.done();
})();
