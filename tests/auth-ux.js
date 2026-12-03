"use strict";
// Round 2: animated sign-in screen, site cards, login cooldown, two-step login challenge, account-security card (customer 2FA),
// idle warning countdown, scroll reveal.  Runs against the mock backend with the in-page dialogs (native:false).
const { launch } = require('./mock');
let fails = 0; const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n); if (!c) fails++; };
const now = new Date().toISOString(), OWNER = '11111111-2222-3333-4444-555555555555';
const mk = (i, name, type, status) => ({ id: '00000000-0000-4000-8000-00000000000' + i, name, slug: 'site' + i, site_type: type, status, owner_id: OWNER, created_at: now, updated_at: now, config: {} });
const SITES = [mk(1, 'متجر', 'store', 'published'), mk(2, 'مطعم', 'restaurant', 'draft'), mk(3, 'خدمات', 'services', 'published')];

(async () => {
  // ---------- 1) sign-in screen ----------
  let h = await launch({ signedIn: false, native: false, viewport: { width: 1280, height: 800 } }); let p = h.page;
  await h.open('#/login'); await p.waitForSelector('.authw'); await p.waitForTimeout(900);
  check('login: brand panel beside the form on desktop', await p.locator('.authw .authb').isVisible() && await p.locator('.authw .auth form[data-form="login"]').isVisible());
  check('login: brand panel lists three benefits', await p.locator('.authb li').count() === 3);
  check('login: form fields enter one after another (animated)', await p.evaluate(() => { const e = document.querySelector('.authw .auth form > :nth-child(5)'); return getComputedStyle(e).animationName === 'cin' && getComputedStyle(e).animationDelay !== '0s'; }));
  check('login: floating orbs animate on the hi tier', await p.evaluate(() => { document.documentElement.dataset.perf = 'hi'; return getComputedStyle(document.querySelector('.authb .orb')).animationName === 'float'; }));
  await p.evaluate(() => { document.documentElement.dataset.perf = 'lite'; });
  check('login: lite tier removes the orbs', await p.evaluate(() => getComputedStyle(document.querySelector('.authb .orb')).display === 'none'));
  await p.setViewportSize({ width: 390, height: 844 });
  check('login: brand panel hidden on phones, form stays', !(await p.locator('.authb').isVisible()) && await p.locator('form[data-form="login"]').isVisible());
  for (const m of ['signup', 'forgot']) { await h.open('#/' + m); await p.waitForSelector('.authw .auth'); check(m + ': uses the same animated layout', await p.locator('.authw .auth').count() === 1); }

  // ---------- 1b) Google / Apple buttons: only for providers that are switched on in Supabase ----------
  const settings = (ext) => (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ external: ext, disable_signup: false }) });
  for (const [label, ext, want] of [['none enabled', { email: true }, []], ['google only', { email: true, google: true }, ['google']], ['google + apple', { google: true, apple: true }, ['google', 'apple']]]) {
    const hh = await launch({ signedIn: false, native: false, viewport: { width: 1280, height: 800 } });
    await hh.page.route('**/auth/v1/settings*', settings(ext));
    await hh.open('#/login'); await hh.page.waitForSelector('form[data-form="login"]'); await hh.page.waitForTimeout(2200);
    const got = await hh.page.evaluate(() => [...document.querySelectorAll('.oauth [data-p]')].map((b) => b.dataset.p));
    check('provider buttons (' + label + '): ' + JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want));
    if (want.includes('google')) {
      await hh.page.evaluate(() => { window.__oa = []; sb.auth.signInWithOAuth = async (o) => { window.__oa.push(o); return { data: {} }; }; });
      await hh.page.click('.oauth [data-p="google"]'); await hh.page.waitForTimeout(300);
      check('Google button starts the OAuth sign-in and returns to this page', await hh.page.evaluate(() => window.__oa.length === 1 && window.__oa[0].provider === 'google' && window.__oa[0].options.redirectTo.startsWith(location.origin)));
      check('the sign-up page shows them too', (await hh.open('#/signup'), await hh.page.waitForSelector('form[data-form="signup"]'), await hh.page.waitForTimeout(1200), await hh.page.locator('.oauth [data-p="google"]').count() === 1));
    }
    check('provider buttons (' + label + '): no page errors', hh.errors.length === 0 || (console.log(hh.errors), false));
    await hh.close();
  }

  // ---------- 2) cooldown after repeated failures ----------
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.route('**/auth/v1/token*', (r) => r.fulfill({ status: 400, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ error_code: 'invalid_credentials', msg: 'Invalid login credentials' }) }));
  await h.open('#/login'); await p.waitForSelector('form[data-form="login"]'); await p.waitForTimeout(1800);
  const attempt = async () => { await p.fill('input[name=email]', 'a@b.ly'); await p.fill('input[name=pass]', 'wrong-pass-1'); await p.click('form[data-form="login"] button.btn.p'); await p.waitForTimeout(450); };
  for (let i = 0; i < 3; i++) await attempt();
  check('3 failed sign-ins: a countdown appears and the button is disabled', await p.locator('.cool').count() === 1 && await p.locator('form[data-form="login"] button.btn.p').isDisabled());
  check('cooldown text names the wait in seconds', /\d+/.test(await p.locator('.cool').innerText()));
  const before = h.calls.filter((c) => /auth\/v1\/token/.test(c.url)).length;
  await p.evaluate(() => document.querySelector('form[data-form="login"]').requestSubmit()); await p.waitForTimeout(300);
  check('during cooldown no request reaches the auth server', h.calls.filter((c) => /auth\/v1\/token/.test(c.url)).length === before);
  check('failed sign-ins are still reported to the security log', h.calls.some((c) => /rpc\/sec_report/.test(c.url)));
  await h.close();

  // ---------- 3) two-step challenge at sign-in ----------
  h = await launch({ role: 'customer', signedIn: false, native: false, viewport: { width: 1280, height: 800 }, tables: { websites: SITES, plans: [], notifications: [] } }); p = h.page;
  await h.open('#/login'); await p.waitForSelector('form[data-form="login"]'); await p.waitForTimeout(1800);
  await p.evaluate(() => {
    window.__mf = { verify: [], so: 0 };
    sb.auth.mfa.getAuthenticatorAssuranceLevel = async () => ({ data: { currentLevel: 'aal1', nextLevel: 'aal2' } });
    sb.auth.mfa.listFactors = async () => ({ data: { totp: [{ id: 'f1', status: 'verified' }], all: [{ id: 'f1', status: 'verified', factor_type: 'totp' }] } });
    sb.auth.mfa.challenge = async () => ({ data: { id: 'c1' } });
    sb.auth.mfa.verify = async ({ code }) => { window.__mf.verify.push(code); return code === '123456' ? { data: {} } : { error: { message: 'bad', code: 'mfa_verification_failed' } }; };
    const so = sb.auth.signOut.bind(sb.auth); sb.auth.signOut = async (...a) => { window.__mf.so++; return so(...a); };
  });
  await p.fill('input[name=email]', 'a@b.ly'); await p.fill('input[name=pass]', 'correct-horse-9'); await p.click('form[data-form="login"] button.btn.p');
  await p.waitForSelector('.dlg input.dlg-in', { timeout: 6000 });
  check('2FA: a code dialog opens after the password is accepted (not yet signed in)', (await p.locator('.dlg h3').innerText()).length > 3 && (await p.evaluate(() => location.hash)) === '#/login');
  check('2FA: code field is numeric, 6 digits, one-time-code', await p.evaluate(() => { const i = document.querySelector('.dlg-in'); return i.inputMode === 'numeric' && i.maxLength === 6 && i.autocomplete === 'one-time-code'; }));
  await p.fill('.dlg-in', '000000'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  check('2FA: a wrong code keeps the dialog open and says so', await p.locator('.dlg').count() === 1 && /.{4}/.test(await p.locator('.dlg p').innerText()));
  await p.fill('.dlg-in', '123456'); await p.keyboard.press('Enter');
  await p.waitForURL(/#\/app/, { timeout: 6000 }).catch(() => {});
  check('2FA: the right code signs the user in', (await p.evaluate(() => location.hash)).startsWith('#/app') && JSON.stringify(await p.evaluate(() => window.__mf.verify)) === '["000000","123456"]');
  check('2FA: no page errors', h.errors.length === 0 || (console.log(h.errors), false));
  await h.close();

  h = await launch({ role: 'customer', signedIn: false, native: false, viewport: { width: 1280, height: 800 } }); p = h.page;
  await h.open('#/login'); await p.waitForSelector('form[data-form="login"]'); await p.waitForTimeout(1800);
  await p.evaluate(() => {
    window.__mf = { so: 0 };
    sb.auth.mfa.getAuthenticatorAssuranceLevel = async () => ({ data: { currentLevel: 'aal1', nextLevel: 'aal2' } });
    sb.auth.mfa.listFactors = async () => ({ data: { totp: [{ id: 'f1', status: 'verified' }] } });
    const so = sb.auth.signOut.bind(sb.auth); sb.auth.signOut = async (...a) => { window.__mf.so++; return so(...a); };
  });
  await p.fill('input[name=email]', 'a@b.ly'); await p.fill('input[name=pass]', 'correct-horse-9'); await p.click('form[data-form="login"] button.btn.p');
  await p.waitForSelector('.dlg input.dlg-in'); await p.keyboard.press('Escape'); await p.waitForTimeout(600);
  check('2FA: cancelling the dialog signs the half-open session out and stays on login', (await p.evaluate(() => window.__mf.so)) >= 1 && (await p.evaluate(() => location.hash)) === '#/login');
  await h.close();

  // ---------- 4) site cards + account-security card (customer) ----------
  h = await launch({ role: 'customer', native: false, viewport: { width: 1280, height: 800 }, tables: { websites: SITES, plans: [], notifications: [] } }); p = h.page;
  await h.open('#/app/sites'); await p.waitForSelector('.scard'); await p.waitForTimeout(700);
  check('sites: every card has a typed, coloured thumbnail instead of a grey placeholder', await p.locator('.scard .noth[data-ty]').count() === 3);
  check('sites: type is shown in the user language, not the raw code', !/store|restaurant|services/.test(await p.locator('.sgrid').innerText()));
  check('sites: published sites show a live dot, drafts do not', await p.evaluate(() => [...document.querySelectorAll('.scard')].map((c) => getComputedStyle(c.querySelector('.sthumb'), '::after').content !== 'none').join()) === 'true,false,true');
  await h.open('#/app/settings'); await p.waitForSelector('#acctSec .a2', { timeout: 6000 });
  check('settings: account-security card with a score and three checks', await p.locator('#acctSec .a2l li').count() === 3 && /\d/.test(await p.locator('#acctSec .a2r b').innerText()));
  await p.evaluate(() => {
    window.__a2 = { enroll: 0, unenroll: [], verify: [], others: 0 };
    let on = false;
    sb.auth.mfa.listFactors = async () => ({ data: { totp: on ? [{ id: 'fx', status: 'verified' }] : [], all: [] } });
    sb.auth.mfa.enroll = async () => { window.__a2.enroll++; return { data: { id: 'fx', totp: { qr_code: 'data:image/svg+xml;base64,PHN2Zy8+', secret: 'ABCDEFGH' } } }; };
    sb.auth.mfa.challenge = async () => ({ data: { id: 'c9' } });
    sb.auth.mfa.verify = async ({ code }) => { window.__a2.verify.push(code); on = true; return { data: {} }; };
    sb.auth.mfa.unenroll = async ({ factorId }) => { window.__a2.unenroll.push(factorId); on = false; return { data: {} }; };
  });
  await p.click('[data-act="acct2fa"]'); await p.waitForSelector('#a2c');
  check('enable 2FA: QR, secret and a code field appear', await p.locator('.a2q img').count() === 1 && /ABCDEFGH/.test(await p.locator('.a2q').innerText()));
  await p.click('[data-act="acct2fa_ok"]'); await p.waitForTimeout(300);
  check('enable 2FA: a code that is not 6 digits is refused before any request', (await p.evaluate(() => window.__a2.verify.length)) === 0);
  await p.fill('#a2c', '654321'); await p.click('[data-act="acct2fa_ok"]'); await p.waitForTimeout(900);
  check('enable 2FA: verified, card shows it as on and the score rises', JSON.stringify(await p.evaluate(() => window.__a2.verify)) === '["654321"]' && await p.locator('[data-act="acct2fa_off"]').count() === 1 && (+(await p.locator('#acctSec .a2r b').innerText())) >= 55);
  await p.click('[data-act="acct2fa_off"]'); await p.waitForSelector('.dlg'); await p.click('.dlg [data-d="1"]'); await p.waitForTimeout(800);
  check('disable 2FA: asks first, then removes the factor', JSON.stringify(await p.evaluate(() => window.__a2.unenroll)) === '["fx"]' && await p.locator('[data-act="acct2fa"]').count() === 1);
  await p.click('[data-act="acctothers"]'); await p.waitForSelector('.dlg'); await p.click('.dlg [data-d="1"]'); await p.waitForTimeout(800);
  check('other devices: signs out with scope=others after confirmation', h.calls.some((c) => /auth\/v1\/logout/.test(c.url) && /scope=others/.test(c.url)));
  check('other devices: raises the hygiene check on the card', (await p.locator('#acctSec .a2l li i.ok').count()) >= 1);
  check('settings: no page errors', h.errors.length === 0 || (console.log(h.errors), false));
  await h.close();

  // ---------- 5) idle warning (staff) ----------
  h = await launch({ role: 'super_admin', native: false, viewport: { width: 1280, height: 800 } }); p = h.page;
  await h.open('#/admin'); await p.waitForTimeout(1200);
  await p.evaluate(() => { localStorage.setItem('ibk-act', String(Date.now() - 28.5 * 60e3)); uxIdle(90e3); }); await p.waitForSelector('#idw', { timeout: 6000 });
  const t0 = await p.locator('#idw b').innerText(); await p.waitForTimeout(1300); const t1 = await p.locator('#idw b').innerText();
  check('idle: a warning with a ticking minutes:seconds countdown appears', /^\d:\d\d$/.test(t0) && t0 !== t1);
  await p.click('#idw button'); await p.waitForTimeout(300);
  check('idle: "stay signed in" removes the warning and refreshes the activity clock', await p.locator('#idw').count() === 0 && (await p.evaluate(() => Date.now() - (+localStorage.getItem('ibk-act'))) ) < 4000);
  await h.close();

  // ---------- 6) scroll reveal on dashboard screens ----------
  const many = Array.from({ length: 24 }, (_, i) => mk(10 + i, 'موقع ' + i, 'company', 'published'));
  h = await launch({ role: 'customer', native: false, viewport: { width: 1280, height: 700 }, tables: { websites: many, plans: [], notifications: [] } }); p = h.page;
  await h.open('#/app/sites'); await p.waitForTimeout(2200);
  const n = await p.locator('#v .rvh').count();
  check('dashboard: cards below the fold wait hidden for scroll (' + n + ')', n >= 1);
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(1300);
  check('dashboard: after scrolling they are revealed (no hidden leftovers in view)', await p.evaluate(() => [...document.querySelectorAll('#v .rvh')].every((e) => e.getBoundingClientRect().top > innerHeight)));
  await h.close();
  h = await launch({ role: 'customer', native: false, viewport: { width: 1280, height: 700 }, tables: { websites: many, plans: [], notifications: [] } }); p = h.page;
  await p.emulateMedia({ reducedMotion: 'reduce' }); await h.open('#/app/sites'); await p.waitForTimeout(2200);
  check('reduced motion: nothing is hidden for reveal', await p.locator('#v .rvh').count() === 0);
  await h.close();

  console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
