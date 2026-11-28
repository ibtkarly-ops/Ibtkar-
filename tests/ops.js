"use strict";
// AI operations centre (UI): the credential leaves the page when sent and is never rendered back; chat shows what ran; destructive commands wait for approval.
const { launch, UID } = require('./mock');
let fails = 0; const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n); if (!c) fails++; };
const now = new Date().toISOString();
const SID = '11111111-1111-4111-8111-111111111111', R1 = '22222222-2222-4222-8222-222222222222', R2 = '33333333-3333-4333-8333-333333333333';
const tables = (role) => ({
  profiles: [{ id: UID, full_name: 'مالك', role, status: 'active' }],
  ops_servers: [{ id: SID, name: 'main', host: '203.0.113.10', port: 22, ssh_user: 'root', auth_type: 'password', autonomy: 'ask_destructive', status: 'online', os_info: 'Linux 6.1\nUbuntu 24.04\nup 3 days', last_seen: now, watch_services: ['ibtikar-caddy'], last_error: null }],
  ops_runs: [
    { id: R1, server_id: SID, server_name: 'main', command: 'systemctl status caddy', risk: 'read', status: 'done', exit_code: 0, output: 'active (running)', created_at: now },
    { id: R2, server_id: SID, server_name: 'main', command: 'rm -rf /var/cache/old', risk: 'destructive', status: 'pending_approval', why: 'تنظيف', created_at: now },
  ],
  ops_chat: [{ id: 1, user_id: UID, role: 'user', content: 'نظّف الكاش', run_ids: [], created_at: now }, { id: 2, user_id: UID, role: 'assistant', content: 'فحصت ووجدت ملفات قديمة.', run_ids: [R1, R2], created_at: now }],
});
(async () => {
  {
    const calls = [];
    const h = await launch({ role: 'super_admin', viewport: { width: 1200, height: 1100 }, tables: tables('super_admin'),
      functions: { 'ops-ai': (b) => { calls.push(b); if (b.action === 'add_server') return { body: { ok: true, server_id: SID, status: 'online', info: 'Linux' } }; if (b.action === 'chat') return { body: { ok: true, reply: 'تم', runs: [], pending: [] } }; return { body: { ok: true } }; } } });
    const { page } = h; page.on('dialog', (d) => d.accept('FULL AUTO'));
    await h.open('#/admin/ops'); await page.waitForSelector('#opsroot', { timeout: 8000 });
    const txt = await page.locator('#opsroot').innerText();
    check('server card shows address, status, OS and watched service', /203\.0\.113\.10/.test(txt) && /Ubuntu 24\.04/.test(txt) && /ibtikar-caddy/.test(txt));
    check('the chat history shows the commands that ran, with risk and output', /systemctl status caddy/.test(txt) && (await page.locator('.oprun').count()) >= 2);
    check('a destructive command is listed as pending with Approve and Reject (also at the top)', (await page.locator('[data-act="opsapprove"]').count()) >= 1 && (await page.locator('[data-act="opsreject"]').count()) >= 1 && /rm -rf/.test(txt));
    check('no credential field is rendered for an existing server (write-only)', (await page.locator('#opsroot input[type=password], #opsroot [name=secret]').count()) === 1 && !/password|secret/i.test(await page.locator('.opsrv').first().innerHTML().then((x) => x.replace(/data-act="opssecret"|ops_new_secret|بيانات دخول جديدة/g, ''))));
    // add a server: the secret leaves the field immediately
    await page.locator('details.card summary').click();
    await page.fill('input[name=name]', 'second'); await page.fill('input[name=host]', '198.51.100.7');
    await page.fill('textarea[name=secret]', 'hunter2-root-pw');
    await page.click('form[data-form="opsadd"] button'); await page.waitForTimeout(500);
    const add = calls.find((c) => c.action === 'add_server');
    check('add_server sends name/host/auth/secret once', !!add && add.name === 'second' && add.host === '198.51.100.7' && add.secret === 'hunter2-root-pw' && add.auth === 'password');
    check('after sending, the secret is nowhere in the page', !(await page.content()).includes('hunter2-root-pw'));
    // approve / reject
    await h.open('#/admin/ops'); await page.waitForSelector('[data-act="opsapprove"]');
    await page.locator('[data-act="opsapprove"]').first().click(); await page.waitForTimeout(400);
    check('approve calls the approve action with the run id', calls.some((c) => c.action === 'approve' && c.run_id === R2));
    await h.open('#/admin/ops'); await page.waitForSelector('[data-act="opsreject"]');
    await page.locator('[data-act="opsreject"]').first().click(); await page.waitForTimeout(400);
    check('reject calls the reject action', calls.some((c) => c.action === 'reject' && c.run_id === R2));
    // full autonomy needs the typed phrase (the dialog above answers FULL AUTO)
    await h.open('#/admin/ops'); await page.waitForSelector('[data-chg="opsauto"]');
    await page.check('[data-chg="opsauto"]'); await page.waitForTimeout(400);
    const au = calls.find((c) => c.action === 'set_autonomy');
    check('full autonomy sends the typed confirmation phrase', !!au && au.level === 'full_auto' && au.confirm === 'FULL AUTO');
    // chat
    await h.open('#/admin/ops'); await page.waitForSelector('form[data-form="opschat"]');
    await page.fill('form[data-form="opschat"] textarea', 'افحص الخادم'); await page.click('form[data-form="opschat"] button'); await page.waitForTimeout(600);
    const ch = calls.find((c) => c.action === 'chat');
    check('chat sends the message to ops-ai', !!ch && ch.message === 'افحص الخادم');
    check('no page errors', h.errors.length === 0 || (console.log(h.errors), false));
    await h.close();
  }
  {
    const h = await launch({ role: 'admin', viewport: { width: 1200, height: 900 }, tables: tables('admin') });
    await h.open('#/admin/ops'); await h.page.waitForSelector('.empty', { timeout: 8000 });
    check('a plain admin gets nothing (no servers, no chat, no form)', (await h.page.locator('#opsroot').count()) === 0);
    await h.close();
  }
  {
    // the page must not leak the error detail of a missing encryption key as a crash
    const h = await launch({ role: 'super_admin', viewport: { width: 1200, height: 900 }, tables: { ...tables('super_admin'), ops_servers: [], ops_runs: [], ops_chat: [] }, functions: { 'ops-ai': () => ({ status: 500, body: { error: 'ops_key_missing' } }) } });
    const { page } = h; await h.open('#/admin/ops'); await page.waitForSelector('form[data-form="opsadd"]');
    check('with no servers the add form is open', await page.locator('form[data-form="opsadd"]').isVisible());
    await page.fill('input[name=name]', 'x1'); await page.fill('input[name=host]', '198.51.100.9'); await page.fill('textarea[name=secret]', 'pw');
    await page.click('form[data-form="opsadd"] button'); await page.waitForTimeout(500);
    check('a missing encryption key is explained in plain words', /OPS_ENC_KEY/.test(await page.locator('#toast').innerText()));
    await h.close();
  }
  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
