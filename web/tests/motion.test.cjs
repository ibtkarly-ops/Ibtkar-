// The motion layer actually runs: press ripples, page-exit ghost, sign-in choreography, error shake, sliding pills,
// press-to-prefetch. (Checks that the animated elements/classes appear and clean up; looks are checked by eye.)
const { start, context, reporter } = require('./support/run.cjs');
(async () => {
  const env = await start(); const R = reporter('motion');
  const pub = await context(env, { signedIn: false, touch: true }); const p = await pub.newPage();
  await p.goto(env.base + '/#/login', { waitUntil: 'load' }); await p.waitForTimeout(1500);
  R.ok('login page renders on first load', !!(await p.$('form[data-form=login] input[name=email]')));
  await p.fill('input[name=email]', 'admin@test.ly'); await p.fill('input[name=pass]', 'secret123');
  const btn = 'form[data-form=login] button:not([type=button])';
  const box = await p.locator(btn).boundingBox();
  await p.mouse.move(box.x + 20, box.y + box.height / 2); await p.mouse.down();
  R.ok('press spawns a ripple inside the button', await p.evaluate((s) => !!document.querySelector(s + ' .rpl'), btn));
  await p.mouse.up();
  await p.waitForFunction(() => location.hash === '#/app', null, { timeout: 8000, polling: 'raf' });
  const mid = await p.evaluate(() => ({ ghost: !!document.querySelector('.ghost'), enter: document.getElementById('app').classList.contains('k-enter'), h: location.hash }));
  R.ok('signing in: the login page floats away (ghost) while the app chrome plays its entrance', mid.ghost || mid.enter, JSON.stringify(mid));
  await p.waitForTimeout(1600);
  const end = await p.evaluate(() => ({ h: location.hash, ghosts: document.querySelectorAll('.ghost').length, rp: document.querySelectorAll('.rpl').length }));
  R.ok('lands on the dashboard', end.h === '#/app', end.h);
  R.ok('ghosts and ripples clean themselves up', end.ghosts === 0 && end.rp === 0, JSON.stringify(end));
  // page push between app pages
  await p.click('#tabs a[href="#/app/sites"]'); await p.waitForTimeout(60);
  const push = await p.evaluate(() => ({ g: document.querySelector('.ghost')?.className || '', v: document.getElementById('v').className }));
  R.ok('tab change: old page leaves as a ghost, new page pushes in', /fx-g/.test(push.g) && /pg-/.test(push.v), JSON.stringify(push));
  await p.waitForTimeout(900);
  R.ok('bottom bar highlight slid to the new tab', await p.evaluate(() => { const pl = document.querySelector('#tabs .bn-pill'), a = document.querySelector('#tabs .bn-i.on'); return !!pl && !!a && Math.abs(parseFloat(pl.style.getPropertyValue('--bx')) - (a.offsetLeft + 5)) < 2; }));
  // error feedback
  await p.dispatchEvent('#tb .back', 'pointerdown');
  await p.evaluate(() => { toast('x', 1); });
  R.ok('an error shakes what was just used', await p.evaluate(() => !!document.querySelector('.fx-shk')));
  // prefetch on press
  await p.waitForTimeout(800);
  await p.dispatchEvent('#tabs a[href="#/app"]', 'pointerdown');
  R.ok('pressing a nav link starts loading that page', await p.evaluate(() => !!NAV.pre && NAV.pre.hash === '#/app'));
  // sliding site tabs
  const p2 = await pub.newPage(); await p2.goto(env.base + '/#/app/site/s1', { waitUntil: 'load' }); await p2.waitForTimeout(1400);
  const x0 = await p2.evaluate(() => document.querySelector('#v .tabs .tpill')?.style.transform || '');
  await p2.click('#v .tabs a[href$="/items"]'); await p2.waitForTimeout(80);
  const x1 = await p2.evaluate(() => ({ t: document.querySelector('#v .tabs .tpill')?.style.transform || '', go: !!document.querySelector('#v .tabs .tpill.go') }));
  R.ok('site tabs: the pill slides from the old tab to the new one', !!x0 && x1.go && x1.t !== x0, JSON.stringify({ x0, x1 }));
  R.ok('no console errors', !pub.errors.length, pub.errors.slice(0, 3).join(' | '));
  await env.stop(); R.done();
})().catch((e) => { console.error(e); process.exit(1); });
