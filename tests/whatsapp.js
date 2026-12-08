// Playwright: required phone at sign-up, existing-customer prompt, admin WhatsApp broadcast page.
// Needs a static server on :PORT serving dist/ (default 8772).  node tests/whatsapp.js
const { launch } = require('./mock');
const http = require('http'), fs = require('fs'), path = require('path');
const DIST = path.resolve(__dirname, '..', 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(DIST, path.normalize(p)); if (!f.startsWith(DIST) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
let B = '';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('FAIL  ' + m); } };
(async () => {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); B = 'http://127.0.0.1:' + srv.address().port + '/';
  // 1) sign-up form
  {
    const b = await launch({ signedIn: false, viewport: { width: 420, height: 900 } });
    await b.page.goto(B + '#/signup'); await b.page.waitForSelector('form[data-form=signup]');
    ok(await b.page.$('form[data-form=signup] input[name=phone]:not([required])') !== null, 'sign-up phone field is OPTIONAL (not required)');
    ok(await b.page.$('form[data-form=signup] input[name=wa]') !== null && !(await b.page.isChecked('form[data-form=signup] input[name=wa]')), 'consent checkbox exists and is UNCHECKED by default (opt-in)');
    await b.page.fill('input[name=name]', 'Ali'); await b.page.fill('input[name=email]', 'ali@test.ly'); await b.page.fill('input[name=pass]', 'Str0ng!Pass#2026x');
    await b.page.fill('input[name=phone]', '123');
    await b.page.click('form[data-form=signup] button.btn.p'); await b.page.waitForTimeout(800);
    ok(!b.calls.some((c) => c.url.startsWith('/auth/v1/signup')), 'invalid phone: no sign-up request is sent');
    await b.page.fill('input[name=phone]', '0912345678'); await b.page.click('form[data-form=signup] button.btn.p'); await b.page.waitForTimeout(1500);
    let su = b.calls.find((c) => c.url.startsWith('/auth/v1/signup'));
    ok(su && su.body && su.body.data && su.body.data.phone === '+218912345678', 'valid phone is normalised to +218912345678 in sign-up metadata');
    ok(su && su.body.data.wa_ok === false, 'phone given but consent NOT ticked => wa_ok=false (no consent assumed)');
    await b.close();
    const b2 = await launch({ signedIn: false, viewport: { width: 420, height: 900 } });
    await b2.page.goto(B + '#/signup'); await b2.page.waitForSelector('form[data-form=signup]');
    await b2.page.fill('input[name=name]', 'Sara'); await b2.page.fill('input[name=email]', 'sara@test.ly'); await b2.page.fill('input[name=pass]', 'Str0ng!Pass#2026x');
    await b2.page.click('form[data-form=signup] button.btn.p'); await b2.page.waitForTimeout(1500);
    su = b2.calls.find((c) => c.url.startsWith('/auth/v1/signup'));
    ok(su && su.body.data.phone === '' && su.body.data.wa_ok === false, 'sign-up WITHOUT a phone succeeds (phone is optional, wa_ok=false)');
    await b2.close();
    const b3 = await launch({ signedIn: false, viewport: { width: 420, height: 900 } });
    await b3.page.goto(B + '#/signup'); await b3.page.waitForSelector('form[data-form=signup]');
    await b3.page.fill('input[name=name]', 'Omar'); await b3.page.fill('input[name=email]', 'omar@test.ly'); await b3.page.fill('input[name=pass]', 'Str0ng!Pass#2026x');
    await b3.page.fill('input[name=phone]', '0912345678'); await b3.page.check('form[data-form=signup] input[name=wa]');
    await b3.page.click('form[data-form=signup] button.btn.p'); await b3.page.waitForTimeout(1500);
    su = b3.calls.find((c) => c.url.startsWith('/auth/v1/signup'));
    ok(su && su.body.data.wa_ok === true, 'consent ticked explicitly => wa_ok=true');
    await b3.close();
  }
  // 2) existing customer without a phone gets the prompt
  {
    const b = await launch({ role: 'customer', viewport: { width: 420, height: 900 }, tables: { profiles: [{ id: '11111111-2222-3333-4444-555555555555', full_name: 'Ayoub', role: 'customer', status: 'active', phone: null }], platform_settings: [], websites: [] } });
    await b.page.goto(B + '#/app'); await b.page.waitForSelector('#ibkPh', { timeout: 9000 });
    ok(true, 'customer without phone sees the phone prompt');
    await b.page.fill('#ibkPh input[name=p]', 'abc'); await b.page.click('#ibkPh button'); await b.page.waitForTimeout(200);
    ok((await b.page.textContent('#ibkPhE')).length > 0 && !b.calls.some((c) => c.url.includes('set_my_phone')), 'invalid number is refused client-side');
    await b.page.fill('#ibkPh input[name=p]', '0922222222'); await b.page.click('#ibkPh button'); await b.page.waitForTimeout(800);
    const c = b.calls.find((x) => x.url.includes('set_my_phone'));
    ok(c && c.body.p_phone === '+218922222222' && c.body.p_wa_ok === false, 'set_my_phone: normalised number, consent defaults to FALSE');
    ok(await b.page.$('#ibkPh') === null, 'prompt closes after saving');
    await b.close();
  }
  // 2b) "Not now" snoozes: no re-prompt, nothing saved
  {
    const b = await launch({ role: 'customer', viewport: { width: 420, height: 900 }, tables: { profiles: [{ id: '11111111-2222-3333-4444-555555555555', full_name: 'Ayoub', role: 'customer', status: 'active', phone: null }], platform_settings: [], websites: [] } });
    await b.page.goto(B + '#/app'); await b.page.waitForSelector('#ibkPh', { timeout: 9000 });
    ok(!(await b.page.isChecked('#ibkPh input[name=w]')), 'prompt consent checkbox is unchecked by default');
    await b.page.click('#ibkPh [data-x]'); await b.page.waitForTimeout(300);
    ok(await b.page.$('#ibkPh') === null && !b.calls.some((c) => c.url.includes('set_my_phone')), '"Not now" closes the prompt and saves nothing');
    ok(await b.page.evaluate(() => +localStorage.ibkPhSnooze > Date.now() + 25 * 864e5), 'snoozed for ~30 days');
    await b.page.evaluate(() => { sessionStorage.removeItem('ibkPhOk'); }); await b.page.goto(B + '#/app/sites'); await b.page.waitForTimeout(6500);
    ok(await b.page.$('#ibkPh') === null, 'no repeated popup while snoozed');
    await b.close();
  }
  // 2c) Settings: change / remove the number
  {
    const b = await launch({ role: 'customer', viewport: { width: 420, height: 900 }, tables: { profiles: [{ id: '11111111-2222-3333-4444-555555555555', full_name: 'Ayoub', role: 'customer', status: 'active', phone: '+218911111111', wa_ok: true }], platform_settings: [], websites: [] } });
    await b.page.goto(B + '#/app/settings'); await b.page.waitForSelector('#ibkWaCard', { timeout: 9000 });
    ok((await b.page.textContent('#ibkWaCard')).includes('+218911111111'), 'settings card shows the current number');
    await b.page.click('#ibkWaCard button'); await b.page.waitForSelector('#ibkPh');
    ok(await b.page.isChecked('#ibkPh input[name=w]'), 'manage dialog reflects existing consent');
    await b.page.click('#ibkPh [data-rm]'); await b.page.waitForTimeout(600);
    const c = b.calls.find((x) => x.url.includes('set_my_phone'));
    ok(c && c.body.p_phone === null && c.body.p_wa_ok === false, 'Remove my number => set_my_phone(null,false)');
    await b.close();
  }
  // 3) admin page
  {
    const evil = '<img src=x onerror="window.__xss=1">';
    const rows = [{ broadcast_id: 'b1', user_id: 'u1', name: 'Ali Salem', phone: '+218912345678', opened_at: null, confirmed_at: null }, { broadcast_id: 'b1', user_id: 'u2', name: evil, phone: '+218922222222', opened_at: null, confirmed_at: null }];
    const b = await launch({ role: 'super_admin', viewport: { width: 1200, height: 900 }, tables: { wa_recipients: rows, wa_broadcasts: [], platform_settings: [] },
      rpc: { admin_wa_counts: () => ({ all: { ready: 2, no_phone: 1, opted_out: 1 }, owners: { ready: 1, no_phone: 0, opted_out: 0 }, published: { ready: 0, no_phone: 0, opted_out: 0 }, no_site: { ready: 1, no_phone: 1, opted_out: 0 }, subscribers: { ready: 0, no_phone: 0, opted_out: 0 } }), admin_wa_create: () => 'b1', admin_wa_status: () => null, admin_wa_log: () => null } });
    await b.page.goto(B + '#/admin/wa'); await b.page.waitForSelector('#waroot #wabody', { timeout: 9000 });
    ok(true, 'admin WhatsApp page renders');
    ok((await b.page.textContent('#waaud')).includes('2'), 'audience counts come from admin_wa_counts');
    await b.page.click('[data-wa=tpl][data-k=maint]');
    ok((await b.page.inputValue('#wabody')).includes('صيانة'), 'maintenance template fills the message');
    await b.page.fill('#wabody', 'مرحباً {name}، صيانة غداً');
    await b.page.click('[data-wa=create]'); await b.page.waitForSelector('[data-wa=open]', { timeout: 6000 });
    ok(b.calls.some((c) => c.url.includes('admin_wa_create') && c.body.p_aud === 'all'), 'create calls admin_wa_create with the audience');
    const links = await b.page.$$eval('[data-wa=open]', (a) => a.map((x) => x.href));
    ok(links.length === 2 && links[0].startsWith('https://wa.me/218912345678?text='), 'each recipient gets a wa.me link with digits only');
    ok(decodeURIComponent(links[0].split('text=')[1]) === 'مرحباً Ali، صيانة غداً', '{name} is replaced by the first name');
    ok((await b.page.evaluate(() => window.__xss)) === undefined && (await b.page.$('#waroot img')) === null, 'customer names are escaped (no XSS)');
    const [pop] = await Promise.all([b.context.waitForEvent('page', { timeout: 5000 }).catch(() => null), b.page.click('[data-wa=open][data-uid=u1]')]);
    await b.page.waitForTimeout(900);
    ok(b.calls.some((c) => c.url.includes('admin_wa_status') && c.body.p_uid === 'u1' && c.body.p_status === 'opened'), 'opening WhatsApp records status "opened"');
    ok(!b.calls.some((c) => c.url.includes('admin_wa_status') && c.body.p_status === 'confirmed'), 'opening WhatsApp does NOT mark the message as sent');
    ok((await b.page.textContent('#waroot')).includes('0/2') && (await b.page.textContent('#waroot')).includes('لم يُؤكَّد'), 'progress stays 0/2 and the row says "opened (not confirmed)"');
    await b.page.click('[data-wa=confirm][data-uid=u1]'); await b.page.waitForTimeout(500);
    ok(b.calls.some((c) => c.url.includes('admin_wa_status') && c.body.p_uid === 'u1' && c.body.p_status === 'confirmed'), 'only the explicit "I sent it" button records confirmed');
    ok((await b.page.textContent('#waroot')).includes('1/2'), 'progress shows 1/2 after confirmation');
    await b.page.click('[data-wa=csv]'); await b.page.waitForTimeout(300);
    ok(b.calls.some((c) => c.url.includes('admin_wa_log') && c.body.p_action === 'wa.csv_export'), 'CSV export is written to the audit log');
    if (pop) await pop.close();
    await b.close();
  }
  // 4) a plain customer cannot reach the page
  {
    const b = await launch({ role: 'customer', viewport: { width: 1200, height: 900 }, tables: { platform_settings: [], websites: [] } });
    await b.page.goto(B + '#/admin/wa'); await b.page.waitForTimeout(2500);
    ok(await b.page.$('#wabody') === null, 'customer cannot see the broadcast composer');
    await b.close();
  }
  srv.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
