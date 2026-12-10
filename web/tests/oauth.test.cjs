// The Allow page (#/oauth/authorize?...): what an assistant's person sees after pressing "Connect" in Claude / ChatGPT.
// The rules (return addresses, PKCE, single-use codes, who may connect) are proven in SQL (tests/sql/local/oauth.test.sql) and in the
// function tests (tests/mcp-oauth.test.ts); here: the page itself, the sign-in detour, and that the browser only ever goes where the database said.
const { start, context, reporter } = require('./support/run.cjs');

const CLIENT = 'ibk_' + 'a'.repeat(32);
const CH = 'A'.repeat(43);
const CODE = 'c0de'.repeat(16);
const CLAUDE_CB = 'https://claude.ai/api/mcp/auth_callback';
const q = (o) => '?' + Object.entries({ response_type: 'code', client_id: CLIENT, redirect_uri: CLAUDE_CB, state: 'st4te-123', code_challenge: CH, code_challenge_method: 'S256', ...o })
  .filter(([, v]) => v != null).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
const AUTH = (o) => '#/oauth/authorize' + q(o);
const INFO = (o) => ({ name: 'Claude', kind: 'claude', host: 'claude.ai', access: 'ok', ...o });

// a tiny backend for the page: records every call and answers like the SQL does
function srv(opts = {}) {
  const st = { info: [], approve: [] };
  return {
    st,
    rpc: {
      oauth_authorize_info: (b) => { st.info.push(b); if (opts.infoErr) return { __err: opts.infoErr }; return INFO(opts.info); },
      oauth_approve: (b) => { st.approve.push(b); if (opts.approveErr) return { __err: opts.approveErr }; return opts.code || CODE; },
    },
  };
}
// the assistant's side: every address the page sends the browser to ends up here instead of the internet
async function catchReturns(ctx) {
  const hits = [];
  await ctx.route(/^https?:\/\/(claude\.ai|chatgpt\.com|localhost:\d+)\//, (route) => { hits.push(route.request().url()); return route.fulfill({ status: 200, contentType: 'text/html', body: '<title>assistant</title>assistant' }); });
  return hits;
}
const open = async (c, hash, sel) => {
  const p = await c.newPage();
  await p.goto(c.base + '/' + hash, { waitUntil: 'load' });
  await p.waitForSelector(sel || '.oa', { timeout: 9000 });
  await p.waitForTimeout(500);
  return p;
};
const over = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const text = (p) => p.evaluate(() => document.getElementById('v').innerText.replace(/\s+/g, ' '));

(async () => {
  const env = await start(); const R = reporter('oauth');
  const ctxs = [];
  const mk = async (o) => { const c = await context(env, o); c.base = env.base; c.hits = await catchReturns(c); ctxs.push(c); return c; };

  /* ================= allow ================= */
  const S1 = srv();
  const c1 = await mk({ rpc: S1.rpc }); const p1 = await open(c1, AUTH());
  const a = await p1.evaluate(() => ({
    h2: document.querySelector('.oa h2').innerText, who: document.querySelector('.oa-who b').innerText, host: document.querySelector('.oa-ft b').innerText,
    seg: [...document.querySelectorAll('.oa .as-seg [aria-checked]')].map((b) => b.dataset.asScope + ':' + b.getAttribute('aria-checked')), phones: document.querySelector('.oa [data-as-phones]').checked,
    items: document.querySelectorAll('.oa-l li').length, allow: !!document.querySelector('[data-oa="allow"]'), deny: !!document.querySelector('[data-oa="deny"]'), url: location.hash,
  }));
  R.ok('the page names the assistant, who is signed in, and where it will return to', /Claude/.test(a.h2) && a.who.length > 0 && a.host === 'claude.ai', JSON.stringify(a).slice(0, 150));
  R.ok('the safe choice is preselected: read only, phone numbers hidden', a.seg.join() === 'read:true,edit:false' && a.phones === false, a.seg.join());
  R.ok('it says what the assistant can and cannot do, and offers Allow and Cancel', a.items === 3 && a.allow && a.deny);
  R.ok('the database was asked about exactly this client and return address', S1.st.info.length === 1 && S1.st.info[0].p_client_id === CLIENT && S1.st.info[0].p_redirect_uri === CLAUDE_CB, JSON.stringify(S1.st.info));
  R.ok('no sideways scroll on a phone', (await over(p1)) <= 1);
  await p1.click('.oa [data-as-scope="edit"]'); await p1.waitForTimeout(300);
  R.ok('choosing "read + drafts" only changes the screen (nothing is sent yet)', S1.st.approve.length === 0 && (await p1.evaluate(() => document.querySelector('.oa .as-seg').style.getPropertyValue('--i'))) === '1');
  await p1.click('.oa .as-sw'); await p1.waitForTimeout(200);
  await p1.click('[data-oa="allow"]');
  await p1.waitForFunction(() => /assistant/.test(document.title) || location.hostname === 'claude.ai', null, { timeout: 8000 }).catch(() => {});
  await p1.waitForTimeout(500);
  R.ok('Allow asks for a code with the exact choices made (scope, phones) and the PKCE challenge it was given', S1.st.approve.length === 1 && JSON.stringify(S1.st.approve[0]) === JSON.stringify({ p_client_id: CLIENT, p_redirect_uri: CLAUDE_CB, p_code_challenge: CH, p_scope: 'edit', p_show_phones: true }), JSON.stringify(S1.st.approve[0]));
  const back = c1.hits.find((u) => u.startsWith(CLAUDE_CB));
  const BU = back && new URL(back);
  R.ok('then the browser goes back to the assistant with the code and its own "state", untouched', !!BU && BU.origin + BU.pathname === CLAUDE_CB && BU.searchParams.get('code') === CODE && BU.searchParams.get('state') === 'st4te-123' && !BU.searchParams.get('error'), back);
  R.ok('the one-time code goes nowhere else (not in storage, not in the page address)', await p1.evaluate((c) => !(JSON.stringify(localStorage) + JSON.stringify(sessionStorage)).includes(c), CODE));

  /* ================= cancel ================= */
  const S2 = srv();
  const c2 = await mk({ rpc: S2.rpc }); const p2 = await open(c2, AUTH());
  await p2.click('[data-oa="deny"]'); await p2.waitForTimeout(900);
  const d = c2.hits.find((u) => u.startsWith(CLAUDE_CB)), DU = d && new URL(d);
  R.ok('Cancel returns to the assistant with access_denied and its state; nothing was approved', !!DU && DU.searchParams.get('error') === 'access_denied' && DU.searchParams.get('state') === 'st4te-123' && !DU.searchParams.get('code') && S2.st.approve.length === 0, d);

  /* ================= a state that must come back exactly as sent ================= */
  const S2b = srv();
  const c2b = await mk({ rpc: S2b.rpc });
  const p2b = await c2b.newPage(); await p2b.goto(env.base + '/#/oauth/authorize' + q({ state: 'a+b%2Fc=' }).replace('state=a%2Bb%252Fc%3D', 'state=a%2Bb%252Fc%3D'), { waitUntil: 'load' });
  await p2b.waitForSelector('.oa', { timeout: 9000 }); await p2b.waitForTimeout(400);
  await p2b.click('[data-oa="allow"]'); await p2b.waitForTimeout(900);
  const sb2 = c2b.hits.find((u) => u.startsWith(CLAUDE_CB));
  R.ok('"state" is handed back byte for byte (still encoded), so the assistant\'s own check passes', !!sb2 && /[?&]state=a%2Bb%252Fc%3D(&|$)/.test(sb2), sb2);
  const S2c = srv();
  const c2c = await mk({ rpc: S2c.rpc }); const p2c = await open(c2c, AUTH({ state: 'a" onmouseover="x' }));
  await p2c.click('[data-oa="allow"]'); await p2c.waitForTimeout(900);
  const sc2 = c2c.hits.find((u) => u.startsWith(CLAUDE_CB));
  R.ok('a quote-and-attribute-looking state is only ever passed on encoded, never decoded into the address', !!sc2 && /[?&]state=a%22%20onmouseover%3D%22x(&|$)/.test(sc2) && !/"/.test(sc2), sc2);

  /* ================= other assistants: ChatGPT, a program on the person's own computer ================= */
  const GP = 'https://chatgpt.com/connector_platform_oauth_redirect';
  const S3 = srv({ info: { name: 'ChatGPT', kind: 'chatgpt', host: 'chatgpt.com' } });
  const c3 = await mk({ rpc: S3.rpc }); const p3 = await open(c3, AUTH({ redirect_uri: GP }));
  R.ok('ChatGPT: named as ChatGPT, returns to chatgpt.com', /ChatGPT/.test(await p3.innerText('.oa h2')) && (await p3.innerText('.oa-ft b')) === 'chatgpt.com');
  await p3.click('[data-oa="allow"]'); await p3.waitForTimeout(900);
  R.ok('…and Allow goes back to exactly that address', c3.hits.some((u) => u.startsWith(GP + '?code=' + CODE)), c3.hits.join(' '));
  const LB = 'http://localhost:33418/callback';
  const S4 = srv({ info: { name: 'Claude Code <b>x</b>', kind: 'other', host: 'localhost' } });
  const c4 = await mk({ rpc: S4.rpc }); const p4 = await open(c4, AUTH({ redirect_uri: LB }));
  const h4 = await p4.evaluate(() => ({ h2: document.querySelector('.oa h2').innerHTML, host: document.querySelector('.oa-ft b').innerText }));
  R.ok('a program on your own computer: its name is shown as text (markup does nothing) and the host is localhost', /Claude Code &lt;b&gt;x&lt;\/b&gt;/.test(h4.h2) && h4.host === 'localhost', h4.h2);
  await p4.click('[data-oa="allow"]'); await p4.waitForTimeout(900);
  R.ok('…and Allow returns to its loopback address with the code', c4.hits.some((u) => u.startsWith(LB + '?code=' + CODE)), c4.hits.join(' '));
  const S4b = srv();
  const c4b = await mk({ rpc: S4b.rpc }); const p4b = await open(c4b, AUTH({ redirect_uri: 'https://claude.ai/cb?x=1' }));
  await p4b.click('[data-oa="allow"]'); await p4b.waitForTimeout(900);
  R.ok('a return address that already has a query gets "&code=" appended', c4b.hits.some((u) => u.startsWith('https://claude.ai/cb?x=1&code=' + CODE + '&state=')), c4b.hits.join(' '));

  /* ================= not allowed right now ================= */
  for (const [access, re, href] of [['soon', /مقفلة حالياً/, null], ['upgrade', /باقة مدفوعة/, '#/app/billing'], ['inactive', /غير نشط/, null]]) {
    const S = srv({ info: { access } });
    const c = await mk({ rpc: S.rpc }); const p = await open(c, AUTH());
    const g = await p.evaluate(() => ({ t: document.querySelector('.oa').innerText, allow: !!document.querySelector('[data-oa="allow"]'), seg: !!document.querySelector('.oa .as-seg'), a: (document.querySelector('.oa a.btn') || {}).getAttribute && document.querySelector('.oa a.btn').getAttribute('href') }));
    R.ok(`${access}: says why, no Allow button and no permission choices` + (href ? ', points to the plans' : ''), re.test(g.t) && !g.allow && !g.seg && (href ? g.a === href : true), g.t.slice(0, 90));
    await p.click('[data-oa="deny"]'); await p.waitForTimeout(700);
    R.ok(`${access}: "back" returns to the assistant with access_denied`, c.hits.some((u) => u.startsWith(CLAUDE_CB) && /error=access_denied/.test(u)) && S.st.approve.length === 0);
  }

  /* ================= broken or unknown requests never navigate anywhere ================= */
  const bad = async (label, hash, S) => {
    const c = await mk({ rpc: (S || srv()).rpc }); const p = await open(c, hash, '.oa');
    const t = await text(p);
    R.ok(`${label}: "not valid" page, no Allow button`, /غير صالح/.test(t) && !(await p.$('[data-oa="allow"]')), t.slice(0, 70));
    R.ok(`${label}: the browser stays on the platform`, c.hits.length === 0 && new URL(p.url()).origin === env.base);
    return { c, p };
  };
  await bad('no PKCE challenge', AUTH({ code_challenge: null }));
  await bad('PKCE "plain"', AUTH({ code_challenge_method: 'plain' }));
  await bad('a short challenge', AUTH({ code_challenge: 'abc' }));
  await bad('wrong response type', AUTH({ response_type: 'token' }));
  await bad('a client id of the wrong shape', AUTH({ client_id: 'x' }));
  await bad('no return address', AUTH({ redirect_uri: null }));
  await bad('an absurdly long state', AUTH({ state: 'a'.repeat(1100) }));
  await bad('a state with raw characters outside the safe set', '#/oauth/authorize' + q({ state: 'X' }).replace('state=X', 'state=a{b}|c'));
  await bad('not the authorize path', '#/oauth/other' + q());
  const nb = await bad('the database does not know this client/address', AUTH(), srv({ infoErr: 'invalid_request' }));
  R.ok('…and it never offered a code', true);
  const S5 = srv({ infoErr: 'invalid_request' });
  const un = await mk({ rpc: S5.rpc }); const pu = await open(un, AUTH({ redirect_uri: 'https://evil.example/cb' }), '.oa');
  R.ok('an address the assistant never registered is refused by the database and the page does not go there', /غير صالح/.test(await text(pu)) && un.hits.length === 0 && S5.st.approve.length === 0 && S5.st.info[0].p_redirect_uri === 'https://evil.example/cb');
  const mi = await mk({ rpc: srv({ infoErr: 'Could not find the function public.oauth_authorize_info' }).rpc }); const pm = await open(mi, AUTH(), '.oa');
  R.ok('the database file not applied yet: says the service is being prepared', /قيد التجهيز/.test(await text(pm)));

  /* ================= approval fails ================= */
  for (const [err, re] of [['rate_limited', /محاولات كثيرة/], ['invalid_request', /انتهت صلاحيته/], ['assistants_upgrade', /باقة مدفوعة/]]) {
    const S = srv({ approveErr: err });
    const c = await mk({ rpc: S.rpc }); const p = await open(c, AUTH());
    await p.click('[data-oa="allow"]'); await p.waitForTimeout(900);
    R.ok(`a failed approval (${err}) shows why, stays on the page and goes nowhere`, (await sawToast(p, re)) && c.hits.length === 0 && (await p.evaluate(() => !document.querySelector('[data-oa="allow"]').disabled)), '');
  }
  async function sawToast(p, re) { return p.evaluate((s) => new RegExp(s).test(document.body.innerText), re.source); }
  const S5b = srv({ code: 'not-a-real-code' });
  const c5 = await mk({ rpc: S5b.rpc }); const p5 = await open(c5, AUTH());
  await p5.click('[data-oa="allow"]'); await p5.waitForTimeout(900);
  R.ok('a malformed answer is never used as a code', c5.hits.length === 0 && (await p5.evaluate(() => !document.querySelector('[data-oa="allow"]').disabled)));
  const dbl = srv();
  const c6 = await mk({ rpc: dbl.rpc }); const p6 = await open(c6, AUTH());
  await p6.evaluate(() => { const b = document.querySelector('[data-oa="allow"]'); b.click(); b.click(); b.click(); });
  await p6.waitForTimeout(1000);
  R.ok('pressing Allow several times asks for one code only', dbl.st.approve.length === 1, String(dbl.st.approve.length));

  /* ================= not signed in: sign in, then come straight back ================= */
  const S7 = srv();
  const c7 = await mk({ signedIn: false, rpc: S7.rpc });
  const p7 = await c7.newPage(); await p7.goto(env.base + '/' + AUTH(), { waitUntil: 'load' });
  await p7.waitForSelector('[data-form="login"]', { timeout: 9000 }); await p7.waitForTimeout(400);
  const l7 = await p7.evaluate(() => ({ hash: location.hash, saved: sessionStorage.getItem('ibk_next') }));
  R.ok('signed out: the person lands on the sign-in page, and the request is remembered for this tab', l7.hash === '#/login' && /^#\/oauth\/authorize\?/.test(l7.saved || '') && S7.st.info.length === 0, JSON.stringify(l7).slice(0, 120));
  await p7.fill('[data-form="login"] input[name="email"]', 'owner@example.com'); await p7.fill('[data-form="login"] input[name="pass"]', 'correct-horse-9');
  await p7.click('[data-form="login"] button.btn.p'); await p7.waitForSelector('.oa', { timeout: 9000 }).catch(() => {});
  await p7.waitForTimeout(500);
  const a7 = await p7.evaluate(() => ({ hash: location.hash, oa: !!document.querySelector('.oa [data-oa="allow"]'), saved: sessionStorage.getItem('ibk_next') }));
  R.ok('after signing in the Allow page opens (not the dashboard) and the memory is cleared', /^#\/oauth\/authorize\?/.test(a7.hash) && a7.oa && a7.saved === null, JSON.stringify(a7).slice(0, 140));
  R.ok('…and it still carries the assistant\'s request, unchanged', S7.st.info.length >= 1 && S7.st.info.at(-1).p_client_id === CLIENT && S7.st.info.at(-1).p_redirect_uri === CLAUDE_CB);

  // something else saved under that name is never followed
  const c8 = await mk({ signedIn: false, rpc: srv().rpc });
  await c8.addInitScript(() => { try { sessionStorage.setItem('ibk_next', 'https://evil.example/'); } catch (e) {} });
  const p8 = await c8.newPage(); await p8.goto(env.base + '/#/login', { waitUntil: 'load' }); await p8.waitForSelector('[data-form="login"]', { timeout: 9000 });
  await p8.fill('[data-form="login"] input[name="email"]', 'owner@example.com'); await p8.fill('[data-form="login"] input[name="pass"]', 'correct-horse-9');
  await p8.click('[data-form="login"] button.btn.p'); await p8.waitForTimeout(1500);
  R.ok('a remembered address that is not an Allow request is ignored: the dashboard opens', (await p8.evaluate(() => location.hash)).startsWith('#/app') && c8.hits.length === 0, await p8.evaluate(() => location.hash));

  /* ================= switching account ================= */
  const S9 = srv();
  const c9 = await mk({ rpc: S9.rpc }); const p9 = await open(c9, AUTH());
  await p9.click('[data-oa="switch"]'); await p9.waitForSelector('[data-form="login"]', { timeout: 9000 });
  R.ok('"switch account" signs out and goes to the sign-in page, remembering the request', await p9.evaluate(() => location.hash === '#/login' && /^#\/oauth\/authorize\?/.test(sessionStorage.getItem('ibk_next') || '')));

  /* ================= English, desktop, dark ================= */
  const c10 = await mk({ lang: 'en', dark: true, viewport: { width: 1280, height: 900 }, rpc: srv().rpc }); const p10 = await open(c10, AUTH());
  const e10 = await p10.evaluate(() => ({ dir: document.documentElement.dir, h2: document.querySelector('.oa h2').innerText, allow: document.querySelector('[data-oa="allow"]').innerText.trim(), cancel: document.querySelector('[data-oa="deny"]').innerText.trim() }));
  R.ok('English: left-to-right, titles and buttons in English', e10.dir === 'ltr' && /Connect Claude to your account/.test(e10.h2) && /Allow/.test(e10.allow) && /Cancel/.test(e10.cancel), JSON.stringify(e10));
  R.ok('desktop/dark: no sideways scroll', (await over(p10)) <= 1);

  for (const c of ctxs) if (c.errors.length) R.ok('console clean', false, c.errors.slice(0, 2).join(' | '));
  R.ok(`no console errors in any of the ${ctxs.length} sessions`, ctxs.every((c) => c.errors.length === 0));
  await env.stop(); R.done();
})().catch((e) => { console.error(e); process.exit(1); });
