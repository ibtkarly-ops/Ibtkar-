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
    ok(await b.page.$('form[data-form=signup] input[name=phone][required]') !== null, 'sign-up has a required phone field');
    ok(await b.page.$('form[data-form=signup] input[name=wa]') !== null, 'sign-up has the WhatsApp consent checkbox');
    await b.page.fill('input[name=name]', 'Ali'); await b.page.fill('input[name=email]', 'ali@test.ly'); await b.page.fill('input[name=pass]', 'Str0ng!Pass#2026x');
    await b.page.fill('input[name=phone]', '123');
    await b.page.click('form[data-form=signup] button.btn.p'); await b.page.waitForTimeout(800);
    ok(!b.calls.some((c) => c.url.startsWith('/auth/v1/signup')), 'invalid phone: no sign-up request is sent');
    await b.page.fill('input[name=phone]', '0912345678'); await b.page.click('form[data-form=signup] button.btn.p'); await b.page.waitForTimeout(1500);
    const su = b.calls.find((c) => c.url.startsWith('/auth/v1/signup'));
    ok(su && su.body && su.body.data && su.body.data.phone === '+218912345678', 'valid phone is normalised to +218912345678 in sign-up metadata');
    ok(su && su.body.data.wa_ok === true, 'consent checkbox is sent (wa_ok=true)');
    await b.close();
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
    ok(c && c.body.p_phone === '+218922222222' && c.body.p_wa_ok === true, 'set_my_phone called with the normalised number');
    ok(await b.page.$('#ibkPh') === null, 'prompt closes after saving');
    await b.close();
  }
  // 3) admin page
  {
    const evil = '<img src=x onerror="window.__xss=1">';
    const rows = [{ broadcast_id: 'b1', user_id: 'u1', name: 'Ali Salem', phone: '+218912345678', sent_at: null }, { broadcast_id: 'b1', user_id: 'u2', name: evil, phone: '+218922222222', sent_at: null }];
    const b = await launch({ role: 'super_admin', viewport: { width: 1200, height: 900 }, tables: { wa_recipients: rows, wa_broadcasts: [], platform_settings: [] },
      rpc: { admin_wa_counts: () => ({ all: { ready: 2, no_phone: 1, opted_out: 1 }, owners: { ready: 1, no_phone: 0, opted_out: 0 }, published: { ready: 0, no_phone: 0, opted_out: 0 }, no_site: { ready: 1, no_phone: 1, opted_out: 0 }, subscribers: { ready: 0, no_phone: 0, opted_out: 0 } }), admin_wa_create: () => 'b1', admin_wa_mark: () => null } });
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
    ok(b.calls.some((c) => c.url.includes('admin_wa_mark') && c.body.p_uid === 'u1' && c.body.p_sent === true), 'opening WhatsApp marks the recipient as sent');
    ok((await b.page.textContent('#waroot')).includes('1/2'), 'progress shows 1/2');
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
