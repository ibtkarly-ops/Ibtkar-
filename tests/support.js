"use strict";
// Customer AI support: the server diagnoses the customer's own sites, the assistant explains, buttons run existing paths.
const { launch, UID } = require('./mock');
let fails = 0; const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n); if (!c) fails++; };
(async () => {
  let sent = null;
  const h = await launch({ role: 'super_admin', viewport: { width: 1100, height: 900 },
    tables: { websites: [{ id: 's1', owner_id: UID, name: 'متجري', site_type: 'store', status: 'draft', created_at: new Date().toISOString(), config: {} }], support_tickets: [], ticket_messages: [] },
    rpc: { request_publish: 'dep-1' },
    functions: {
      'ai-gateway': (b) => { sent = b; return { ok: true, ai: true, reply: 'موقعك ينتظر توقيع العقد قبل النشر.\nوقّعه ثم أعد النشر.', actions: [{ type: 'open_contract', site: 's1' }, { type: 'republish', site: 's1' }, { type: 'human' }], findings: [{ site: 's1', code: 'contract_pending' }] }; },
      'verify-publish': { ok: true, url: 'https://x.pages.dev/s1' },
    } });
  const { page } = h;
  await h.open('#/app/support'); await page.waitForSelector('form[data-form="supmsg"]', { timeout: 8000 });
  check('support page has the smart assistant above the ticket form, with examples', await page.locator('.supc .chip').count() === 3 && await page.locator('form[data-form="ticket"]').count() === 1);
  await page.click('.supc .chip'); check('an example fills the box', (await page.inputValue('form[data-form="supmsg"] textarea')).length > 5);
  await page.fill('form[data-form="supmsg"] textarea', 'ليش موقعي ما ينشر؟');
  await page.press('form[data-form="supmsg"] textarea', 'Enter');
  await page.waitForSelector('#supm .ac-b.a', { timeout: 8000 });
  check('Enter sends a support request with the language', sent && sent.action === 'support' && /ينشر/.test(sent.message) && sent.lang === 'ar');
  check('reply shown (line breaks kept) with three buttons', /توقيع العقد/.test(await page.locator('#supm .ac-b.a').innerText()) && await page.locator('#supm [data-act="supdo"]').count() === 3);
  await page.click('[data-act="supdo"][data-k="republish"]'); await page.waitForTimeout(800);
  check('"re-publish" runs the normal publish path (server gates apply)', h.calls.some((c) => /rpc\/request_publish/.test(c.url) && c.body.p_site === 's1'));
  await page.click('[data-act="supdo"][data-k="open_contract"]'); await page.waitForTimeout(400);
  check('"open the contract" goes to the contracts page', await page.evaluate(() => location.hash) === '#/app/contracts');
  await h.open('#/app/support'); await page.waitForSelector('#supm .ac-b.a', { timeout: 8000 });
  check('the conversation is kept on this device', await page.locator('#supm .ac-b.u').count() === 1 && await page.locator('#supm .ac-b.a').count() === 1);
  await page.fill('form[data-form="supmsg"] textarea', 'سؤال ثانٍ'); await page.click('form[data-form="supmsg"] button');
  await page.waitForFunction(() => document.querySelectorAll('#supm .ac-b.a').length === 2, null, { timeout: 8000 });
  check('follow-up carries the history', sent.history.length === 2 && sent.history[0].role === 'user');
  await page.locator('[data-act="supdo"][data-k="human"]').last().click(); await page.waitForTimeout(800);
  const tk = h.calls.find((c) => c.method === 'POST' && /support_tickets/.test(c.url));
  const tm = h.calls.find((c) => c.method === 'POST' && /ticket_messages/.test(c.url));
  check('"talk to a person" opens a ticket with the whole transcript', tk && tm && /ليش موقعي ما ينشر/.test(tm.body.body) && /توقيع العقد/.test(tm.body.body));
  check('no page errors', h.errors.length === 0 || (console.log(h.errors), false));
  await h.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})();
