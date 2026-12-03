"use strict";
// Password strength meter + breach check on sign-up / reset / change (Have I Been Pwned range API, k-anonymity).
// What is checked: the meter reacts while typing; a breached or very common password is refused BEFORE any account call; a clean one goes
// through; only the first 5 hex characters of the SHA-1 leave the browser (never the password); an unreachable service never blocks anyone.
const crypto = require('node:crypto');
const { launch } = require('./mock');
let fails = 0; const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n); if (!c) fails++; };
const sha1 = (p) => crypto.createHash('sha1').update(p).digest('hex').toUpperCase();
const BAD = 'Summer2020!x', GOOD = 'tr1cky-Giraffe-42-lamp';
const hibp = (prefix) => (prefix === sha1(BAD).slice(0, 5) ? `${sha1(BAD).slice(5)}:41\r\n0000000000000000000000000000000000A:0\r\n` : '0000000000000000000000000000000000B:3\r\n');
const signup = (h) => h.calls.filter((c) => /auth\/v1\/signup/.test(c.url));
const hits = (h) => h.calls.filter((c) => c.hibp);

(async () => {
  const h = await launch({ role: 'customer', signedIn: false, viewport: { width: 1000, height: 800 }, hibp });
  const { page } = h;
  await h.open('#/signup'); await page.waitForSelector('form[data-form="signup"]');
  await page.waitForFunction(() => window.__uxOn, null, { timeout: 6000 });                  // the meter ships in the lazy ux chunk (starts ~1.5 s after load)
  const lvl = async () => page.locator('form[data-form="signup"] .pwm').getAttribute('data-l');
  await page.fill('form input[name=pass]', 'abcdefgh'); await page.waitForTimeout(150);
  check('meter appears while typing a weak password (level 1)', (await lvl()) === '1');
  await page.fill('form input[name=pass]', GOOD); await page.waitForTimeout(150);
  check('a long mixed password reaches the top level', (await lvl()) === '4');
  check('the meter has a text label', (await page.locator('form[data-form="signup"] .pwm b').innerText()).length > 0);
  await page.fill('form input[name=pass]', ''); await page.waitForTimeout(100);
  check('the meter clears with the field', (await lvl()) === null);

  // breached: warned on blur, refused on submit, no account call
  await page.fill('form input[name=name]', 'سالم'); await page.fill('form input[name=email]', 'salem@example.com');
  await page.fill('form input[name=pass]', BAD); await page.locator('form input[name=pass]').blur(); await page.waitForTimeout(500);
  check('a breached password is flagged as soon as the field loses focus', await page.locator('form[data-form="signup"] .pwm.bad').count() === 1);
  await page.click('form[data-form="signup"] button.btn.p'); await page.waitForTimeout(600);
  check('a breached password is refused: no sign-up request', signup(h).length === 0);
  check('the refusal is shown to the user', /تسريبات|breach/i.test(await page.locator('#toast').innerText()));
  const req = hits(h)[0];
  check('only a 5-character hash prefix is sent to the breach service', !!req && /\/range\/[0-9A-F]{5}$/.test(req.url) && !req.url.includes(sha1(BAD).slice(5)) && !JSON.stringify(h.calls).includes(BAD) === true);
  check('the request asks for padding (response size does not leak the match)', !!req && req.headers['add-padding'] === 'true');

  // very common: refused without even asking the service
  const n0 = hits(h).length;
  await page.fill('form input[name=pass]', 'password123'); await page.click('form[data-form="signup"] button.btn.p'); await page.waitForTimeout(500);
  check('a very common password is refused locally (no sign-up, no network call)', signup(h).length === 0 && hits(h).length === n0);

  // clean: goes through
  await page.fill('form input[name=pass]', GOOD); await page.click('form[data-form="signup"] button.btn.p'); await page.waitForTimeout(700);
  check('a clean password signs up', signup(h).length === 1 && signup(h)[0].body && signup(h)[0].body.password === GOOD);
  check('no page errors', h.errors.length === 0 || (console.log(h.errors), false));
  await h.close();

  // the service is down: nobody is blocked
  const d = await launch({ role: 'customer', signedIn: false, viewport: { width: 1000, height: 800 }, hibpDown: true });
  await d.open('#/signup'); await d.page.waitForSelector('form[data-form="signup"]'); await d.page.waitForFunction(() => window.__uxOn, null, { timeout: 6000 });
  await d.page.fill('form input[name=name]', 'سالم'); await d.page.fill('form input[name=email]', 'salem@example.com'); await d.page.fill('form input[name=pass]', BAD);
  await d.page.click('form[data-form="signup"] button.btn.p'); await d.page.waitForTimeout(900);
  check('breach service unreachable: sign-up still goes through (fail open)', signup(d).length === 1);
  await d.close();

  // reset + change password use the same gate
  const r = await launch({ role: 'customer', viewport: { width: 1000, height: 800 }, hibp });
  await r.open('#/reset'); await r.page.waitForSelector('form[data-form="reset"]'); await r.page.waitForFunction(() => window.__uxOn, null, { timeout: 6000 });
  await r.page.fill('input[name=pass]', BAD); await r.page.click('form[data-form="reset"] button.btn.p'); await r.page.waitForTimeout(600);
  check('reset: a breached password is not sent to the account API', !r.calls.some((c) => /auth\/v1\/user/.test(c.url) && c.method === 'PUT'));
  await r.page.fill('input[name=pass]', GOOD); await r.page.click('form[data-form="reset"] button.btn.p'); await r.page.waitForTimeout(700);
  check('reset: a clean password is accepted', r.calls.some((c) => /auth\/v1\/user/.test(c.url) && c.method === 'PUT' && c.body && c.body.password === GOOD));
  await r.close();
  const c = await launch({ role: 'customer', viewport: { width: 1000, height: 900 }, hibp });
  await c.open('#/app/settings'); await c.page.waitForSelector('form[data-form="password"]'); await c.page.waitForFunction(() => window.__uxOn, null, { timeout: 6000 });
  await c.page.fill('form[data-form="password"] input[name=pass]', BAD); await c.page.click('form[data-form="password"] button'); await c.page.waitForTimeout(600);
  check('settings: a breached new password is refused', !c.calls.some((x) => /auth\/v1\/user/.test(x.url) && x.method === 'PUT'));
  check('settings: the meter is there', await c.page.locator('form[data-form="password"] .pwm').count() === 1);
  await c.close();
  process.exit(fails ? 2 : 0);
})();
