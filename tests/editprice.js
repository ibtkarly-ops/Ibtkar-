"use strict";
// Priced AI edits (Phase A): the customer gets a PREVIEW + a price computed by the server; nothing changes until they accept;
// paid edits wait for payment; then one click applies it (server replays the stored patch, the page saves a version, marks it applied).
// Admin: confirms the price of a large edit, rejects, records the payment. Super Admin sets the unit prices.
const { launch, UID } = require('./mock');
let fails = 0; const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n); if (!c) fails++; };
const now = () => new Date().toISOString();
(async () => {
  const boot = await launch({ role: 'customer' }); await boot.open('#/'); await boot.page.waitForTimeout(300);
  const { html, brief } = await boot.page.evaluate(() => { const brief = { name: 'ملكي', type: 'landing', lang: 'ar', phone: '0912345678', wa: '0912345678', desc: 'وصف', color: '#2433ff', dna: newDNA('landing') }; return { brief, html: genSite(brief) }; });
  const seeded = await boot.page.evaluate(() => JSON.stringify(newDNA('store', 'req-1')) === JSON.stringify(newDNA('store', 'req-1')) && JSON.stringify(newDNA('store', 'req-1')) !== JSON.stringify(newDNA('store', 'req-2')));
  check('a proposal id seeds the design: its preview and its later apply draw the same DNA', seeded);
  await boot.close();
  const site = () => ({ id: 's1', owner_id: UID, name: 'ملكي', slug: 'royal', site_type: 'landing', status: 'published', created_at: now(), config: { html, brief } });
  const base = (mr) => ({ websites: [site()], website_versions: [{ website_id: 's1', version: 3, snapshot: { html }, note: 'initial' }], platform_settings: [{ key: 'public.sites_base_url', value: 'https://x.pages.dev' }], modification_requests: mr || [] });

  // ---- 1. a customer edit becomes a priced proposal: preview only, nothing saved or published ----
  {
    let sent = null;
    const h = await launch({ role: 'customer', viewport: { width: 1200, height: 900 }, tables: base(), rpc: { edit_accept: 'awaiting_payment' },
      functions: { 'ai-gateway': (b) => { sent = b; return { ok: true, changed: true, reply: 'غيّرت اللون للأحمر', brief: { ...brief, color: '#ff0000' }, items: null, redesign: false,
        proposal: { id: 'p1', status: 'proposed', price: 30, lines: [{ kind: 'design', units: 1, unit: 30, amount: 30 }], needs_admin: false, currency: 'LYD' } }; } } });
    await h.open('#/app/site/s1/requests'); await h.page.waitForSelector('form[data-form="sitechat"]');
    await h.page.fill('form[data-form="sitechat"] textarea', 'غيّر اللون للأحمر');
    await h.page.click('form[data-form="sitechat"] button.btn.p');
    await h.page.waitForSelector('#edc-p1', { timeout: 8000 });
    check('gateway got the edit request', sent && sent.action === 'edit' && /أحمر/.test(sent.instruction));
    const card = await h.page.locator('#edc-p1').innerText();
    check('price card: status, total, breakdown line', /معاينة جاهزة/.test(card) && /30 د\.ل/.test(card) && /الألوان والتصميم/.test(card));
    check('accept button shows the price; cancel and preview offered', /30/.test(await h.page.locator('#edc-p1 [data-act="edaccept"]').innerText()) && await h.page.locator('#edc-p1 [data-act="edcancel"]').count() === 1 && await h.page.locator('#edc-p1 [data-act="edprev"]').count() === 1);
    const pv = await h.page.$eval('#scprev', (f) => ({ src: f.srcdoc, flag: f.dataset.preview }));
    check('the preview frame shows the change, marked as a preview', /ff0000/i.test(pv.src) && pv.flag === '1');
    check('NOTHING saved or published before acceptance', !h.calls.some((c) => c.method === 'POST' && /website_versions/.test(c.url)) && !h.calls.some((c) => /request_publish/.test(c.url)));
    const chatSave = h.calls.filter((c) => c.method === 'PATCH' && /\/websites/.test(c.url)).pop();
    check('the chat (with the proposal id) is kept, the page html is not touched', chatSave && chatSave.body.config.ai_chat.some((m) => m.pid === 'p1') && chatSave.body.config.html === html);
    await h.page.click('#edc-p1 [data-act="edaccept"]'); await h.page.waitForTimeout(700);
    check('accept -> server says awaiting payment -> told to pay, nothing applied', h.calls.some((c) => /rpc\/edit_accept/.test(c.url) && c.body.p_id === 'p1') && /بانتظار الدفع/.test(await h.page.locator('body').innerText()) && !h.calls.some((c) => c.body && c.body.action === 'edit_apply'));
    check('no page errors', h.errors.length === 0 || (console.log(h.errors), false));
    await h.close();
  }

  // ---- 2. free (or already paid) edit: accept -> server replays the stored patch -> version saved -> marked applied -> re-published ----
  {
    const mr = [{ id: 'p2', kind: 'ai', website_id: 's1', user_id: UID, status: 'proposed', final_price: 0, estimated_price: 0, price_breakdown: [], description: 'لون أخضر', ai_reason: 'سأجعله أخضر', created_at: now() }];
    let applyReq = null;
    const h = await launch({ role: 'customer', viewport: { width: 1200, height: 900 }, tables: base(mr), rpc: { edit_accept: 'ready', edit_mark_applied: null, request_publish: 'dep-1' },
      functions: { 'ai-gateway': (b) => { if (b.action === 'edit_apply') { applyReq = b; return { ok: true, brief: { ...brief, color: '#00aa00' }, items: null, redesign: false, reply: 'تم', request_id: 'p2' }; } return { ok: false, error: 'x' }; },
        'verify-publish': { ok: true, url: 'https://x.pages.dev/royal' } } });
    await h.open('#/app/site/s1/requests'); await h.page.waitForSelector('#edc-p2', { timeout: 8000 });
    check('an open proposal opens the history automatically, with a free-apply button', await h.page.locator('details.edhist[open]').count() === 1 && /مجاني/.test(await h.page.locator('#edc-p2 [data-act="edaccept"]').innerText()));
    await h.page.click('#edc-p2 [data-act="edaccept"]');
    await h.page.waitForFunction(() => !document.querySelector('#bo'), null, { timeout: 10000 }).catch(() => {});
    await h.page.waitForTimeout(600);
    const v = h.calls.filter((c) => c.method === 'POST' && /website_versions/.test(c.url)).pop();
    const mk = h.calls.find((c) => /rpc\/edit_mark_applied/.test(c.url));
    check('apply asks the server for the merged spec (not the stale preview)', applyReq && applyReq.request_id === 'p2' && !applyReq.preview);
    check('a new version is saved with the change', v && /^edit: لون أخضر/.test(v.body.note) && v.body.snapshot.brief.color === '#00aa00');
    check('then the request is marked applied with that version', mk && mk.body.p_id === 'p2' && mk.body.p_version === v.body.version);
    check('the published site is re-published', h.calls.some((c) => /rpc\/request_publish/.test(c.url)));
    check('no page errors', h.errors.length === 0 || (console.log(h.errors), false));
    await h.close();
  }

  // ---- 3. the history shows what each state allows ----
  {
    const mr = [
      { id: 'p3', kind: 'ai', website_id: 's1', user_id: UID, status: 'paid', final_price: 40, estimated_price: 40, price_breakdown: [{ kind: 'banner', units: 1, unit: 40, amount: 40 }], description: 'بانر جديد', created_at: now() },
      { id: 'p4', kind: 'ai', website_id: 's1', user_id: UID, status: 'approved', final_price: 25, estimated_price: 25, price_breakdown: [], description: 'نص الهيرو', created_at: now() },
      { id: 'p5', kind: 'ai', website_id: 's1', user_id: UID, status: 'analyzing', final_price: null, estimated_price: 340, needs_admin: true, price_breakdown: [{ kind: 'redesign', units: 1, unit: 340, amount: 340 }], description: 'تصميم جديد كلياً', created_at: now() },
      { id: 'p6', kind: 'ai', website_id: 's1', user_id: UID, status: 'done', final_price: 15, estimated_price: 15, applied_version: 3, price_breakdown: [], description: 'قديم', created_at: now() },
    ];
    let pvReq = null;
    const h = await launch({ role: 'customer', viewport: { width: 1200, height: 900 }, tables: base(mr), rpc: { edit_applicable: (b) => b.p_id !== 'p4' },
      functions: { 'ai-gateway': (b) => { if (b.action === 'edit_apply') { pvReq = b; return { ok: true, brief: { ...brief, color: '#123456' }, items: null, redesign: false, reply: '', request_id: b.request_id }; } return { ok: false }; } } });
    await h.open('#/app/site/s1/requests'); await h.page.waitForSelector('#edc-p3', { timeout: 8000 });
    check('paid -> apply now', await h.page.locator('#edc-p3 [data-act="edapply"]').count() === 1 && /تم اعتماد دفعتك/.test(await h.page.locator('#edc-p3').innerText()));
    check('accepted but unpaid -> awaiting payment, no apply button (server said not applicable)', await h.page.locator('#edc-p4 [data-act="edapply"]').count() === 0 && /بانتظار الدفع/.test(await h.page.locator('#edc-p4').innerText()));
    check('large edit -> waiting for IBTIKAR\'s price, estimate shown, cannot accept', await h.page.locator('#edc-p5 [data-act="edaccept"]').count() === 0 && /سيؤكد فريق ابتكار/.test(await h.page.locator('#edc-p5').innerText()) && /340/.test(await h.page.locator('#edc-p5').innerText()));
    check('applied edit shows its state only', /مطبّق/.test(await h.page.locator('#edc-p6').innerText()) && await h.page.locator('#edc-p6 button').count() === 0);
    await h.page.click('#edc-p3 [data-act="edprev"]'); await h.page.waitForTimeout(500);
    check('preview of a stored proposal draws it in the frame (preview flag sent)', pvReq && pvReq.preview === true && /123456/.test(await h.page.$eval('#scprev', (f) => f.srcdoc)));
    check('no page errors', h.errors.length === 0 || (console.log(h.errors), false));
    await h.close();
  }

  // ---- 4. admin queue: confirm price / record payment / reject ----
  {
    const rows = [
      { id: 'a1', kind: 'ai', website_id: 's1', user_id: UID, status: 'analyzing', final_price: null, estimated_price: 150, needs_admin: true, description: 'تصميم كامل', created_at: now(), websites: { name: 'ملكي' }, profiles: { full_name: 'عميل' } },
      { id: 'a2', kind: 'ai', website_id: 's1', user_id: UID, status: 'approved', final_price: 40, estimated_price: 40, description: 'بانر', created_at: now(), websites: { name: 'ملكي' }, profiles: { full_name: 'عميل' } },
      { id: 'm1', kind: 'manual', website_id: 's1', user_id: UID, status: 'submitted', description: 'طلب قديم', created_at: now(), websites: { name: 'ملكي' }, profiles: { full_name: 'عميل' } },
    ];
    const h = await launch({ role: 'super_admin', viewport: { width: 1300, height: 900 }, tables: { modification_requests: rows }, rpc: { edit_admin_price: null, admin_record_edit_payment: 'pay-1', edit_admin_reject: null } });
    await h.open('#/admin/requests'); await h.page.waitForSelector('[data-act="edaprice"]', { timeout: 8000 });
    const top = await h.page.locator('.ct').innerText();
    check('summary: 1 waiting for a price, 1 waiting for payment', /بانتظار تأكيد السعر: 1/.test(top) && /بانتظار الدفع: 1/.test(top));
    await h.page.fill('[data-edrow] input[name=edp]', '120'); await h.page.fill('[data-edrow] input[name=edn]', 'سعر نهائي');
    await h.page.click('[data-act="edaprice"]'); await h.page.waitForTimeout(500);
    const pr = h.calls.find((c) => /rpc\/edit_admin_price/.test(c.url));
    check('confirm price sends the Super Admin\'s number and note', pr && pr.body.p_id === 'a1' && pr.body.p_price === 120 && pr.body.p_note === 'سعر نهائي');
    await h.page.click('[data-act="edapay"]'); await h.page.waitForTimeout(500);
    const pay = h.calls.find((c) => /rpc\/admin_record_edit_payment/.test(c.url));
    check('record payment for the accepted edit (amount prefilled with its price)', pay && pay.body.p_mod === 'a2' && pay.body.p_received === 40);
    h.page.once('dialog', (d) => d.accept());
    await h.page.click('[data-act="edareject"]'); await h.page.waitForTimeout(500);
    check('reject goes to the server', h.calls.some((c) => /rpc\/edit_admin_reject/.test(c.url) && c.body.p_id === 'a1'));
    check('no page errors', h.errors.length === 0 || (console.log(h.errors), false));
    await h.close();
  }

  // ---- 5. Super Admin sets the unit prices and the three switches; payments page labels edit payments ----
  {
    const h = await launch({ role: 'super_admin', viewport: { width: 1300, height: 900 }, rpc: { admin_set_edit_price: null },
      tables: { edit_price_rules: [{ kind: 'text', unit: 10, cap: 5 }, { kind: 'design', unit: 30, cap: 1 }], platform_settings: [{ key: 'edit.min_lyd', value: '10' }, { key: 'edit.auto_max_lyd', value: '100' }, { key: 'edit.require_payment', value: 'true' }],
        site_payments: [{ id: 'sp1', website_id: 's1', customer_id: UID, amount_received: 40, currency: 'LYD', status: 'pending', modification_id: 'a2', created_at: now() }], websites: [site()] } });
    await h.open('#/admin/pricing'); await h.page.waitForSelector('#edrules', { timeout: 8000 });
    check('edit price table lists all 10 kinds', await h.page.locator('#edrules form[data-form="edprice"]').count() === 10);
    const f = h.page.locator('form[data-form="edprice"][data-k="text"]');
    await f.locator('input[name=unit]').fill('7'); await f.locator('button').click(); await h.page.waitForTimeout(400);
    const sp = h.calls.find((c) => /rpc\/admin_set_edit_price/.test(c.url));
    check('unit price saved through the Super Admin function (cap kept)', sp && sp.body.p_kind === 'text' && sp.body.p_unit === 7 && sp.body.p_cap === 5);
    const g = h.page.locator('form[data-form="edset"]');
    await g.locator('input[name=min]').fill('5'); await g.locator('input[name=max]').fill('200'); await g.locator('input[name=pay]').uncheck(); await g.locator('button').click(); await h.page.waitForTimeout(400);
    const up = h.calls.filter((c) => c.method === 'POST' && /platform_settings/.test(c.url)).pop();
    const kv = up ? Object.fromEntries(up.body.map((x) => [x.key, x.value])) : {};
    check('minimum, auto limit and the payment switch saved', kv['edit.min_lyd'] === '5' && kv['edit.auto_max_lyd'] === '200' && kv['edit.require_payment'] === 'false');
    await h.open('#/admin/payments'); await h.page.waitForSelector('[data-act="payrev"]', { timeout: 8000 });
    check('payments page marks the payment as an edit payment', /تعديل/.test(await h.page.locator('table').first().innerText()));
    check('no page errors', h.errors.length === 0 || (console.log(h.errors), false));
    await h.close();
  }

  // ---- 6. notifications open the right page ----
  {
    const h = await launch({ role: 'customer', tables: { notifications: [{ id: 'n1', user_id: UID, type: 'edit_paid', title: 'edit_paid', body: 's1', created_at: now() }] } });
    await h.open('#/app/notes'); await h.page.waitForSelector('a.card', { timeout: 8000 });
    check('"payment approved" notification links to the site\'s edits', await h.page.getAttribute('a.card', 'href') === '#/app/site/s1/requests' && /طبّقه الآن/.test(await h.page.locator('a.card').innerText()));
    await h.close();
  }

  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
  process.exit(fails ? 1 : 0);
})();
