"use strict";
// Per-letter animation: on a real navigation every visible text is split into letters (Arabic letters stay joined with ZWJ,
// lam-alef stays together), then the original text nodes come back unchanged. Automated browsers get it only on request
// (window.__ibkLt), so the other tests read plain text.
const { launch } = require('./mock');
let fails = 0; const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n); if (!c) fails++; };
(async () => {
  const h = await launch({ role: 'customer', signedIn: false, viewport: { width: 1200, height: 900 }, tables: { plans: [{ id: 'p1', code: 'pro', name_ar: 'برو', name_en: 'Pro', price: 150, websites_limit: 2, storage_mb: 10240, edits_per_month: 3, ai_enabled: true, active: true, sort: 1 }] } });
  const p = h.page;
  await h.open('#/'); await p.waitForTimeout(600);
  check('off by default in automated browsers (plain text for the other tests)', await p.locator('i-c').count() === 0);
  const plain = async () => { await h.open('#/pricing'); await p.waitForSelector('.plan'); await p.waitForTimeout(3500); return p.evaluate(() => document.querySelector('#v').textContent); };
  const before = await plain();
  await h.open('#/'); await p.waitForTimeout(400);
  await p.evaluate(() => { window.__ibkLt = 1; });
  await h.open('#/pricing'); await p.waitForSelector('.plan'); await p.waitForTimeout(120);
  const mid = await p.evaluate(() => { const cs = [...document.querySelectorAll('#v i-c')]; return { n: cs.length, zwj: cs.filter((c) => c.textContent.includes('‍')).length, la: cs.some((c) => /^‍?لا/.test(c.textContent)) || !document.querySelector('#v').textContent.includes('لا') }; });
  check('letters split on navigation', mid.n > 30);
  check('Arabic letters keep their joined forms (ZWJ on joining sides)', mid.zwj > 10);
  check('lam-alef stays one unit', mid.la);
  await p.waitForTimeout(3500);
  check('original text restored after the animation', await p.locator('#v i-c').count() === 0 && (await p.evaluate(() => document.querySelector('#v').textContent)) === before);
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await h.open('#/'); await p.waitForTimeout(300); await h.open('#/pricing'); await p.waitForSelector('.plan'); await p.waitForTimeout(120);
  check('reduced motion: no letter animation', await p.locator('i-c').count() === 0);
  check('no page errors', h.errors.length === 0 || (console.log(h.errors), false));
  await h.close();
  console.log(fails ? '\n' + fails + ' FAILED' : '\nall letter checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
