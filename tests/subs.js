"use strict";
// Plans v2: Free (templates only) / Pro / Max / Custom. Customer billing page (plan hero + usage meters, renew, switch with the
// price difference + admin approval, custom builder, codes, pending order timeline) and the owner's console (orders incl.
// switches, durations + prices, codes, direct grant incl. custom amounts, plan editor). Mock backend, in-page dialogs.
const { launch } = require('./mock');
let fails = 0; const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n); if (!c) fails++; };
const now = new Date(), iso = (d) => new Date(d).toISOString(), days = (n) => iso(now.getTime() + n * 864e5);
const P0 = '10000000-0000-4000-8000-000000000000', P1 = '10000000-0000-4000-8000-000000000001', P2 = '10000000-0000-4000-8000-000000000002', PC = '10000000-0000-4000-8000-000000000003';
const plans = [
  { id: P0, code: 'free', name_ar: 'المجانية', name_en: 'Free', price: 0, websites_limit: 1, storage_mb: 1024, ai_requests_limit: 0, edits_per_month: 0, ai_enabled: false, active: true, sort: 0 },
  { id: P1, code: 'pro', name_ar: 'برو', name_en: 'Pro', price: 150, websites_limit: 2, storage_mb: 10240, ai_requests_limit: 300, edits_per_month: 3, ai_enabled: true, active: true, sort: 1 },
  { id: P2, code: 'max', name_ar: 'ماكس', name_en: 'Max', price: 500, websites_limit: 5, storage_mb: 51200, ai_requests_limit: 1500, edits_per_month: 20, ai_enabled: true, active: true, sort: 2 },
  { id: PC, code: 'custom', name_ar: 'مخصصة', name_en: 'Custom', price: 0, is_custom: true, unit_site: 100, unit_gb: 50, unit_edit: 30, websites_limit: 1, storage_mb: 1024, ai_requests_limit: 200, edits_per_month: 0, ai_enabled: true, active: true, sort: 3 },
];
const terms = [
  { id: 't1', plan_id: P1, months: 1, price: 150, active: true }, { id: 't2', plan_id: P1, months: 3, price: 405, active: true }, { id: 't3', plan_id: P1, months: 6, price: 750, active: true },
  { id: 't4', plan_id: P2, months: 1, price: 500, active: true },
];
const GB = 1073741824;
const proPlan = { sub_id: 's1', plan_id: P1, code: 'pro', name_ar: 'برو', name_en: 'Pro', is_custom: false, sites: 2, storage_mb: 10240, edits: 3, ai: true, ai_requests: 300, monthly: 150, ends_at: days(20), started_at: days(-10), used_sites: 1, used_bytes: 2 * GB, used_edits: 1, edit_price: 30 };
const freePlan = { sub_id: null, plan_id: P0, code: 'free', name_ar: 'المجانية', name_en: 'Free', is_custom: false, sites: 1, storage_mb: 1024, edits: 0, ai: false, ai_requests: 0, monthly: 0, ends_at: null, used_sites: 1, used_bytes: 0, used_edits: 0, edit_price: 30 };
let lastDlg = '';
const okDlg = async (p) => { await p.waitForSelector('.dlg [data-d="1"]'); lastDlg = await p.locator('.dlg').innerText(); await p.click('.dlg [data-d="1"]'); };
const noDlg = async (p) => { await p.waitForSelector('.dlg [data-d="0"]'); lastDlg = await p.locator('.dlg').innerText(); await p.click('.dlg [data-d="0"]'); };
const toastText = (p) => p.evaluate(() => [...document.querySelectorAll('#toast div')].map((d) => d.textContent).join('|'));
const txt = async (p, s) => (await p.locator(s).first().innerText()).replace(/\s+/g, ' ');

(async () => {
  // ---------- customer on Pro ----------
  const sub = { id: 's1', user_id: 'u', plan_id: P1, status: 'active', started_at: days(-10), ends_at: days(20), monthly_price: 150 };
  const rpcCalls = [];
  const rpc = {
    my_plan: () => proPlan,
    sub_quote: (b) => { rpcCalls.push(['sub_quote', b]); const c = (b.p_code || '').toUpperCase(); if (c === 'HALF') return { ok: true, kind: 'percent', list: 405, discount: 205, total: 200, code: 'HALF' }; if (c === 'FREE1') return { ok: true, kind: 'free_months', months: 1, plan_id: P1, code: 'FREE1' }; if (c) return { ok: false, error: 'code_invalid' }; if (b.p_sites) return { ok: true, kind: null, list: (b.p_sites * 100 + b.p_gb * 50 + b.p_edits * 30) * b.p_months, discount: 0, total: (b.p_sites * 100 + b.p_gb * 50 + b.p_edits * 30) * b.p_months }; const tm = terms.find((x) => x.plan_id === b.p_plan && x.months === b.p_months); return { ok: true, kind: null, list: tm.price, discount: 0, total: tm.price }; },
    sub_redeem: (b) => { rpcCalls.push(['sub_redeem', b]); return (b.p_code || '').toUpperCase() === 'OLD' ? { ok: false, error: 'code_expired' } : { ok: true, months: 1, ends_at: days(50) }; },
    sub_checkout: (b) => { rpcCalls.push(['sub_checkout', b]); return { ok: true, order_id: 'o1', total: 200, status: 'pending' }; },
    sub_order_cancel: (b) => { rpcCalls.push(['sub_order_cancel', b]); return { ok: true }; },
    sub_switch_quote: (b) => { rpcCalls.push(['sub_switch_quote', b]); return b.p_plan === P2 ? { ok: true, current_monthly: 150, new_monthly: 500, months_left: 1, total: 350, ends_at: days(20) } : { ok: true, current_monthly: 150, new_monthly: (b.p_sites || 0) * 100 + (b.p_gb || 0) * 50 + (b.p_edits || 0) * 30, months_left: 1, total: 390, ends_at: days(20), custom: true }; },
    sub_switch: (b) => { rpcCalls.push(['sub_switch', b]); return { ok: true, order_id: 'o5', total: 350, status: 'pending' }; },
  };
  let h = await launch({ role: 'customer', native: false, viewport: { width: 1100, height: 900 }, rpc, tables: { plans, plan_terms: terms, subscriptions: [sub], subscription_orders: [], invoices: [{ id: 'i1', user_id: 'u', amount: 150, currency: 'LYD', status: 'paid', created_at: days(-10) }] } });
  let p = h.page; await h.open('#/app/billing'); await p.waitForSelector('.sub-plan');
  const hero = await txt(p, '.bh');
  check('pro: hero shows the plan name, active chip and days left', hero.includes('برو') && hero.includes('فعّال') && /20|19/.test(hero));
  check('pro: hero shows the monthly price in dinars', hero.includes('150 د.ل'));
  check('pro: time-left progress bar in the hero', await p.locator('.bh-l .sub-bar i').count() === 1);
  check('pro: three usage meters (sites, storage, AI edits)', await p.locator('.bh-u .um').count() === 3);
  const meters = await txt(p, '.bh-u');
  check('pro: meters read 1 of 2 sites, 2 of 10 GB, 1 of 3 edits', meters.includes('1 من 2') && meters.includes('2 جيجا من 10 جيجا') && meters.includes('1 من 3'));
  check('pro: plan grid lists Free / Pro / Max (custom has its own builder)', await p.locator('.sub-plan').count() === 3 && await p.locator('#cb').count() === 1);
  check('pro: current plan marked', (await txt(p, '.sub-plan.mine')).includes('خطتك الحالية') && (await txt(p, '.sub-plan.mine')).includes('برو'));
  const cards = await p.locator('.sub-plan').allInnerTexts();
  check('free card: templates only, no AI, and the return-to-free note', cards[0].includes('قوالب جاهزة فقط') && cards[0].includes('تعود إلى المجانية'));
  check('pro card: 2 sites, 10 GB, AI, 3 edits a month', cards[1].includes('موقعان') && cards[1].includes('10 جيجا') && cards[1].includes('بالذكاء الاصطناعي') && cards[1].includes('3 تعديلات بالذكاء كل شهر'));
  check('max card: 500 a month, 5 sites, 50 GB, 20 edits, and a switch button', cards[2].includes('500 د.ل') && cards[2].includes('5 مواقع') && cards[2].includes('50 جيجا') && cards[2].includes('20 تعديلاً') && await p.locator(`[data-act="sub_sw"][data-id="${P2}"]`).count() === 1);
  check('pro: no switch button on the current or the free plan', await p.locator(`[data-act="sub_sw"][data-id="${P1}"], [data-act="sub_sw"][data-id="${P0}"]`).count() === 0);
  // renew (in the hero)
  await p.click('details.bh-r summary'); await p.waitForTimeout(200);
  check('renew: owner-set durations for Pro (3) with the 3-month saving (10%)', await p.locator('details.bh-r input[type=radio]').count() === 3 && (await txt(p, 'details.bh-r')).includes('10%'));
  await p.locator('details.bh-r input[type=radio]').nth(1).check({ force: true });
  await p.fill('#sc' + P1, 'half'); await p.click(`[data-act="sub_quote"][data-id="${P1}"]`); await p.waitForTimeout(400);
  check('renew: code quote shows the discount and new total', /200/.test(await p.locator('#sq' + P1).innerText()) && /405/.test(await p.locator('#sq' + P1).innerText()));
  await p.fill('#sc' + P1, 'nope'); await p.click(`[data-act="sub_quote"][data-id="${P1}"]`); await p.waitForTimeout(400);
  check('renew: bad code → clear message', (await toastText(p)).includes('الكود غير صحيح'));
  await p.fill('#sc' + P1, 'half');
  await p.click(`[data-act="sub_buy"][data-id="${P1}"][data-renew="1"]`); await okDlg(p); await p.waitForTimeout(700);
  check('renew: order sent with plan, months and code', rpcCalls.some(([n, b]) => n === 'sub_checkout' && b.p_plan === P1 && b.p_months === 3 && b.p_code === 'half'));
  check('renew: confirmation states the total in dinars', lastDlg.includes('200 د.ل'));
  check('renew: celebration screen with the next steps', (await txt(p, '#bo')).includes('تم إرسال طلبك') && await p.locator('#bo .bo-s li').count() === 3);
  await p.click('#bo [data-act="boclose"]'); await p.waitForTimeout(500);
  // switch Pro → Max: pay only the difference, approval by the admin
  await p.click(`[data-act="sub_sw"][data-id="${P2}"]`); await okDlg(p); await p.waitForTimeout(700);
  check('switch: quote asked for the new plan', rpcCalls.some(([n, b]) => n === 'sub_switch_quote' && b.p_plan === P2 && !('p_sites' in b)));
  check('switch: dialog explains the difference (150 → 500, total 350) and the approval', lastDlg.includes('فرق السعر') && lastDlg.includes('150 د.ل') && lastDlg.includes('500 د.ل') && lastDlg.includes('350 د.ل') && lastDlg.includes('موافقة الإدارة'));
  check('switch: request sent', rpcCalls.some(([n, b]) => n === 'sub_switch' && b.p_plan === P2));
  check('switch: celebration says the change waits for approval', (await txt(p, '#bo')).includes('وصل طلب التبديل'));
  await p.click('#bo [data-act="boclose"]'); await p.waitForTimeout(500);
  // custom builder
  check('custom builder: unit prices shown, default 1 site + 5 GB + 3 edits = 440 a month', (await txt(p, '#cb')).includes('100 د.ل لكل موقع') && (await txt(p, '#cb')).includes('50 د.ل لكل جيجا') && (await txt(p, '#cb')).includes('30 د.ل لكل تعديل') && (await p.locator('#cb_m').innerText()).includes('440'));
  await p.click('[data-act="sub_step"][data-k="s"][data-d="1"]'); await p.waitForTimeout(150);
  check('custom builder: + adds a site and the price updates live (540)', (await p.inputValue('#cb_s')) === '2' && (await p.locator('#cb_m').innerText()).includes('540'));
  await p.fill('#cb_e', '10'); await p.dispatchEvent('#cb_e', 'input'); await p.waitForTimeout(150);
  check('custom builder: typing an amount updates the price (2×100 + 5×50 + 10×30 = 750)', (await p.locator('#cb_m').innerText()).includes('750'));
  await p.click('[data-act="sub_step"][data-k="s"][data-d="-1"]'); await p.click('[data-act="sub_step"][data-k="s"][data-d="-1"]'); await p.waitForTimeout(150);
  check('custom builder: sites never go below 1', (await p.inputValue('#cb_s')) === '1');
  await p.click('[data-act="sub_sw"][data-cu="1"]'); await noDlg(p); await p.waitForTimeout(400);
  check('custom builder: switching sends the chosen amounts', rpcCalls.some(([n, b]) => n === 'sub_switch_quote' && b.p_plan === PC && b.p_sites === 1 && b.p_gb === 5 && b.p_edits === 10));
  check('custom builder: saying no sends nothing', rpcCalls.filter(([n]) => n === 'sub_switch').length === 1);
  // redeem
  await p.fill('#sredeem', 'old'); await p.click('[data-act="sub_redeem"]'); await p.waitForTimeout(400);
  check('redeem: expired code explained', (await toastText(p)).includes('انتهت صلاحية'));
  await p.fill('#sredeem', 'free1'); await p.click('[data-act="sub_redeem"]'); await p.waitForTimeout(500);
  check('redeem: success message', (await toastText(p)).includes('تم تفعيل الكود'));
  check('invoices in dinars', (await txt(p, 'main')).includes('150 د.ل'));
  check('pro: no page errors', h.errors.length === 0 || (console.log(h.errors), false));
  await h.close();

  // ---------- free customer (English): templates note, order a paid plan, order a custom plan ----------
  rpc.my_plan = () => freePlan;
  h = await launch({ role: 'customer', native: false, lang: 'en', viewport: { width: 1100, height: 900 }, rpc, tables: { plans, plan_terms: terms, subscriptions: [], subscription_orders: [], invoices: [] } });
  p = h.page; await h.open('#/app/billing'); await p.waitForSelector('.sub-plan');
  check('free (en): page title + Free in the hero + no paid plan', (await p.locator('h1').first().innerText()).includes('Plan & billing') && (await txt(p, '.bh')).includes('Free') && (await txt(p, '.bh')).includes('No active paid plan'));
  check('free (en): two meters and the templates-only note', await p.locator('.bh-u .um').count() === 2 && (await txt(p, '.um-no')).includes('templates'));
  check('free (en): Free card is the current plan', (await txt(p, '.sub-plan.mine')).includes('Free') && (await txt(p, '.sub-plan.mine')).includes('Your plan'));
  check('free (en): Pro card offers durations, a code box and an order button', await p.locator('.sub-plan').nth(1).locator('input[type=radio]').count() === 3 && await p.locator('#sc' + P1).count() === 1 && await p.locator(`[data-act="sub_buy"][data-id="${P1}"]`).count() === 1);
  await p.selectOption('#cb_mo', '3'); await p.waitForTimeout(200);
  check('custom (en): total follows the months (440 × 3 = 1320 LYD)', (await p.locator('#cb_t').innerText()).includes('1320 LYD'));
  await p.click('[data-act="sub_buy"][data-cu="1"]'); await okDlg(p); await p.waitForTimeout(700);
  check('custom (en): order carries months and amounts', rpcCalls.some(([n, b]) => n === 'sub_checkout' && b.p_plan === PC && b.p_months === 3 && b.p_sites === 1 && b.p_gb === 5 && b.p_edits === 3 && b.p_code === null));
  check('custom (en): confirmation shows 1320 LYD', lastDlg.includes('1320 LYD'));
  await p.click('#bo [data-act="boclose"]'); await p.waitForTimeout(400);
  await p.locator('.sub-plan').nth(1).locator('input[type=radio]').first().check({ force: true });
  await p.click(`[data-act="sub_buy"][data-id="${P1}"]`); await okDlg(p); await p.waitForTimeout(600);
  check('pro order (en): plan + 1 month, no custom amounts', rpcCalls.some(([n, b]) => n === 'sub_checkout' && b.p_plan === P1 && b.p_months === 1 && !('p_sites' in b)));
  check('free (en): no page errors', h.errors.length === 0 || (console.log(h.errors), false));
  await h.close();

  // ---------- pending switch order: timeline + cancel; expiring notification ----------
  rpc.my_plan = () => proPlan;
  h = await launch({ role: 'customer', native: false, lang: 'en', viewport: { width: 1100, height: 900 }, rpc, tables: { plans, plan_terms: terms, subscriptions: [sub], subscription_orders: [{ id: 'o9', user_id: 'u', kind: 'switch', from_plan: P1, plan_id: P2, months: 1, total: 350, status: 'pending', created_at: days(0) }], invoices: [], notifications: [{ id: 'n1', user_id: 'u', type: 'sub_expiring', title: 'sub_expiring', body: 's1', read_at: null, created_at: days(0) }] } });
  p = h.page; await h.open('#/app/billing'); await p.waitForSelector('.sub-ord');
  const ord = await txt(p, '.sub-ord');
  check('pending switch: card names the change Pro → Max, the total, and waits for approval', ord.includes('Plan change request') && ord.includes('Pro') && ord.includes('Max') && ord.includes('350 LYD') && ord.includes('Waiting for approval'));
  check('pending switch: three-step timeline, first step done', await p.locator('.sub-ord .tl li').count() === 3 && await p.locator('.sub-ord .tl li.ok').count() === 1);
  check('pending switch: no other buy/switch buttons while it waits', await p.locator('[data-act="sub_sw"], [data-act="sub_buy"]').count() === 0);
  await p.click('[data-act="sub_cancel"]'); await okDlg(p); await p.waitForTimeout(500);
  check('pending: cancel calls the API', rpcCalls.some(([n, b]) => n === 'sub_order_cancel' && b.p_order === 'o9'));
  await h.open('#/app/notes'); await p.waitForSelector('.card');
  check('notification: readable expiry title + link to the plan page', (await p.locator('main, #v').first().innerText()).includes('Your plan ends soon') && (await p.locator('a.card[href="#/app/billing"]').count()) === 1);
  check('pending: no page errors', h.errors.length === 0 || (console.log(h.errors), false));
  await h.close();

  // ---------- public pricing page ----------
  const rich = plans.map((x) => x.id === P1 ? { ...x, popular: true, description_ar: 'وصف <b>خطير</b>', description_en: 'Desc', features_ar: ['ميزة أولى', '<img src=x onerror=alert(1)>'], features_en: ['First feature'] } : x);
  h = await launch({ role: 'customer', native: false, viewport: { width: 1100, height: 900 }, tables: { plans: rich } });
  p = h.page; await h.open('#/pricing'); await p.waitForSelector('.plan a.btn');
  check('pricing (signed in): “choose” goes to the plan page', await p.locator('.plan a.btn').first().getAttribute('href') === '#/app/billing');
  check('pricing: four plans, prices in dinars', await p.locator('.plan').count() === 4 && (await txt(p, '.pcs')).includes('150 د.ل') && (await txt(p, '.pcs')).includes('500 د.ل'));
  const pc = await p.locator('.plan').allInnerTexts();
  check('pricing: free = templates only; custom = unit prices', pc[0].includes('قوالب جاهزة فقط') && pc[3].includes('100 د.ل لكل موقع') && pc[3].includes('50 د.ل لكل جيجا') && pc[3].includes('30 د.ل لكل تعديل'));
  check('pricing: popular flag highlights that plan only', await p.locator('.plan.pop').count() === 1 && (await p.locator('.plan.pop').innerText()).includes('برو'));
  check('pricing: description and extra features shown', (await p.locator('.plan.pop').innerText()).includes('ميزة أولى') && (await p.locator('.plan.pop').innerText()).includes('وصف'));
  check('pricing: owner text is escaped (no injected markup)', await p.locator('.plan img, .plan b').count() === 0);
  await h.close();
  h = await launch({ role: 'customer', native: false, lang: 'en', viewport: { width: 1100, height: 900 }, rpc: { my_plan: () => freePlan }, tables: { plans: rich, plan_terms: terms, subscriptions: [], subscription_orders: [], invoices: [] } });
  p = h.page; await h.open('#/app/billing'); await p.waitForSelector('.sub-plan');
  check('plan page (English): English description + features', (await p.locator('.sub-plan').nth(1).innerText()).includes('First feature') && (await p.locator('.sub-plan').nth(1).innerText()).includes('Desc'));
  await h.close();

  // ---------- owner ----------
  const codes = [
    { code: 'FREEMONTH', kind: 'free_months', value: 1, plan_id: P1, max_uses: 50, uses: 3, expires_at: null, active: true, note: 'حملة', created_at: days(-2) },
    { code: 'HALF', kind: 'percent', value: 50, plan_id: null, max_uses: 1, uses: 1, expires_at: null, active: true, note: '', created_at: days(-3) },
    { code: 'OLD', kind: 'amount', value: 20, plan_id: null, max_uses: null, uses: 0, expires_at: days(-1), active: true, note: '', created_at: days(-4) },
  ];
  const orders = [
    { id: 'o1', user_id: 'u2', kind: 'new', plan_id: P1, months: 3, list_price: 405, discount: 0, total: 405, code: null, status: 'pending', created_at: days(-1), profiles: { full_name: 'عميل تجريبي' } },
    { id: 'o3', user_id: 'u4', kind: 'switch', from_plan: P1, plan_id: PC, months: 1, sites: 3, storage_gb: 20, edits: 10, total: 390, status: 'pending', created_at: days(-1), profiles: { full_name: 'زبون التبديل' } },
    { id: 'o2', user_id: 'u3', kind: 'new', plan_id: P2, months: 1, total: 500, status: 'paid', created_at: days(-5), profiles: { full_name: 'آخر' } },
  ];
  const rpc2 = { sub_order_confirm: (b) => { rpcCalls.push(['confirm', b]); return { ok: true, ends_at: days(90) }; }, sub_order_cancel: (b) => { rpcCalls.push(['ocancel', b]); return { ok: true }; }, sub_admin_grant: (b) => { rpcCalls.push(['grant', b]); return { ok: true, ends_at: days(60) }; } };
  h = await launch({ role: 'super_admin', native: false, viewport: { width: 1300, height: 1000 }, rpc: rpc2, tables: { plans, plan_terms: terms, promo_codes: codes, subscription_orders: orders } });
  h.T.profiles.push({ id: 'cust1', full_name: 'زبون', role: 'customer', status: 'active', created_at: days(-9) });
  p = h.page; await h.open('#/admin/subs'); await p.waitForSelector('[data-act="subadm_oc"]');
  check('owner: sidebar has the subscriptions page', await p.locator('a[href="#/admin/subs"]').count() >= 1);
  check('owner: pending orders (new + switch) have confirm + cancel, paid one none', await p.locator('[data-act="subadm_oc"]').count() === 2 && await p.locator('[data-act="subadm_ox"]').count() === 2);
  const swRow = await p.evaluate(() => { const r = [...document.querySelectorAll('tr')].find((x) => x.textContent.includes('زبون التبديل')); return r ? r.textContent.replace(/\s+/g, ' ') : ''; });
  check('owner: switch order shows the switch chip, from → to, custom amounts, no months', swRow.includes('تبديل') && swRow.includes('برو') && swRow.includes('مخصصة') && swRow.includes('3 مواقع') && swRow.includes('20 جيجا') && swRow.includes('10 تعديلات') && swRow.includes('—'));
  check('owner: orders show customer name', (await p.locator('body').innerText()).includes('عميل تجريبي'));
  check('owner: code table shows status chips (active / used up / expired)', await p.evaluate(() => { const r = [...document.querySelectorAll('tr')].filter((x) => /FREEMONTH|HALF|OLD/.test(x.textContent)); return r.length === 3 && r[0].textContent.includes('فعّال') && r[1].textContent.includes('مستنفد') && r[2].textContent.includes('منتهي'); }));
  check('owner: used code cannot be deleted (only disabled)', await p.locator('[data-act="subadm_cdel"]').count() === 1);
  check('owner: durations editor only for Pro and Max (not Free, not Custom)', await p.locator('[data-act="subadm_tadd"]').count() === 2 && await p.locator('[data-act="subadm_tsave"]').count() === 4 && await p.locator('#nm' + P0 + ', #nm' + PC).count() === 0);
  await p.click(`[data-act="subadm_oc"][data-id="o3"]`); await okDlg(p); await p.waitForTimeout(500);
  check('owner: approving the switch calls the secure RPC', rpcCalls.some(([n, b]) => n === 'confirm' && b.p_order === 'o3'));
  // durations
  await p.fill('#nm' + P2, '12'); await p.fill('#np' + P2, '5000'); await p.click(`[data-act="subadm_tadd"][data-id="${P2}"]`); await p.waitForTimeout(500);
  check('owner: adding a duration saves plan, months, price', h.calls.some((c) => c.method === 'POST' && /plan_terms/.test(c.url) && c.body && c.body.plan_id === P2 && c.body.months === 12 && c.body.price === 5000));
  const before = h.calls.filter((c) => c.method === 'POST' && /plan_terms/.test(c.url)).length;
  await p.fill('#nm' + P2, '0'); await p.fill('#np' + P2, '10'); await p.click(`[data-act="subadm_tadd"][data-id="${P2}"]`); await p.waitForTimeout(400);
  check('owner: invalid duration refused (nothing sent)', h.calls.filter((c) => c.method === 'POST' && /plan_terms/.test(c.url)).length === before && (await toastText(p)).includes('تحقق'));
  await p.fill('#tp' + 't1', '140'); await p.click('[data-act="subadm_tsave"][data-id="t1"]'); await p.waitForTimeout(400);
  check('owner: editing a price sends the update', h.calls.some((c) => c.method === 'PATCH' && /plan_terms/.test(c.url) && c.body && c.body.price === 140));
  // codes
  await p.click('[data-act="subadm_cgen"]');
  const gen = await p.inputValue('#cc'); check('owner: generated code looks right', /^IB-[A-Z2-9]{8}$/.test(gen));
  await p.selectOption('#ck', 'free_months'); await p.selectOption('#cp', ''); await p.fill('#cv', '1'); const nb = h.calls.filter((c) => c.method === 'POST' && /promo_codes/.test(c.url)).length;
  await p.click('[data-act="subadm_cadd"]'); await p.waitForTimeout(400);
  check('owner: free-month code without a plan refused', h.calls.filter((c) => c.method === 'POST' && /promo_codes/.test(c.url)).length === nb && (await toastText(p)).includes('الخطة'));
  await p.selectOption('#cp', P1); await p.fill('#cm', '25'); await p.fill('#cx', '2030-01-31'); await p.fill('#cn', 'ترويج'); await p.click('[data-act="subadm_cadd"]'); await p.waitForTimeout(500);
  const post = h.calls.filter((c) => c.method === 'POST' && /promo_codes/.test(c.url)).pop();
  check('owner: free-month code saved with plan, limit, expiry', post && post.body.code === gen && post.body.kind === 'free_months' && post.body.value === 1 && post.body.plan_id === P1 && post.body.max_uses === 25 && /^2030-01-31T|^2030-02-0/.test(post.body.expires_at) && post.body.note === 'ترويج');
  await p.selectOption('#ck', 'percent'); await p.fill('#cc', 'sale 20!'); await p.fill('#cv', '150'); const nb2 = h.calls.filter((c) => c.method === 'POST' && /promo_codes/.test(c.url)).length;
  await p.click('[data-act="subadm_cadd"]'); await p.waitForTimeout(400);
  check('owner: percent above 100 refused', h.calls.filter((c) => c.method === 'POST' && /promo_codes/.test(c.url)).length === nb2);
  await p.fill('#cv', '20'); await p.click('[data-act="subadm_cadd"]'); await p.waitForTimeout(500);
  const post2 = h.calls.filter((c) => c.method === 'POST' && /promo_codes/.test(c.url)).pop();
  check('owner: typed code is cleaned to A-Z0-9 (SALE20)', post2.body.code === 'SALE20' && post2.body.kind === 'percent' && post2.body.value === 20 && post2.body.plan_id === null);
  await p.click('[data-act="subadm_ctog"][data-id="FREEMONTH"]'); await p.waitForTimeout(400);
  check('owner: disabling a code sends active=false', h.calls.some((c) => c.method === 'PATCH' && /promo_codes/.test(c.url) && c.body && c.body.active === false));
  // grant
  check('owner: grant list has no Free plan', await p.locator(`#gp option[value="${P0}"]`).count() === 0 && await p.locator(`#gp option[value="${PC}"][data-cu]`).count() === 1);
  await p.selectOption('#gu', 'cust1'); await p.selectOption('#gp', P2); await p.fill('#gm', '2'); await p.click('[data-act="subadm_grant"]'); await p.waitForTimeout(500);
  check('owner: direct grant calls the secure RPC (no custom amounts for Max)', rpcCalls.some(([n, b]) => n === 'grant' && b.p_user === 'cust1' && b.p_plan === P2 && b.p_months === 2 && !('p_sites' in b)));
  await p.selectOption('#gu', 'cust1'); await p.selectOption('#gp', PC); await p.fill('#gm', '1'); await p.fill('#gs', '3'); await p.fill('#gg', '25'); await p.fill('#ge', '7'); await p.click('[data-act="subadm_grant"]'); await p.waitForTimeout(500);
  check('owner: granting the custom plan sends the amounts', rpcCalls.some(([n, b]) => n === 'grant' && b.p_plan === PC && b.p_sites === 3 && b.p_gb === 25 && b.p_edits === 7));
  check('owner: no page errors', h.errors.length === 0 || (console.log(h.errors), false));
  await h.close();

  // ---------- owner: plan editor ----------
  h = await launch({ role: 'super_admin', native: false, viewport: { width: 1300, height: 1100 }, tables: { plans, plan_terms: terms } });
  p = h.page; await h.open('#/admin/plans'); await p.waitForSelector('[data-act="subadm_psave"]');
  check('plans editor: every plan + a new-plan card', await p.locator('[data-act="subadm_psave"]').count() === 4 && await p.locator('[data-act="subadm_padd"]').count() === 1);
  check('plans editor: normal plan has price, sites, GB, AI requests, edits, AI switch', await p.locator(['pa', 'pe', 'pp', 'pw', 'ps', 'pi', 'px', 'pai', 'pt', 'pv'].map((x) => '#' + x + P1).join(', ')).count() === 10);
  check('plans editor: storage shown in GB (10)', (await p.inputValue('#ps' + P1)) === '10');
  check('plans editor: custom plan has unit prices instead of a price', await p.locator(['pus', 'pug', 'pue', 'pi'].map((x) => '#' + x + PC).join(', ')).count() === 4 && await p.locator('#pp' + PC + ', #pw' + PC + ', #pai' + PC).count() === 0);
  await p.fill('#pa' + P1, 'برو بلس'); await p.fill('#pe' + P1, 'Pro Plus'); await p.fill('#pp' + P1, '175.5'); await p.fill('#pw' + P1, '3'); await p.fill('#ps' + P1, '12.5'); await p.fill('#pi' + P1, '400'); await p.fill('#px' + P1, '5'); await p.fill('#pt' + P1, '4'); await p.uncheck('#pv' + P1); await p.uncheck('#pai' + P1);
  await p.fill('#pd' + P1, 'مناسبة للمشاريع الصغيرة'); await p.fill('#pq' + P1, 'Great for small projects'); await p.fill('#pf' + P1, 'دعم فني 24/7\n\n  دومين مجاني  \nشهادة SSL'); await p.fill('#pg' + P1, 'Support 24/7\nFree domain'); await p.check('#pm' + P1);
  await p.click(`[data-act="subadm_psave"][data-id="${P1}"]`); await p.waitForTimeout(500);
  const up = h.calls.filter((c) => c.method === 'PATCH' && /\/plans/.test(c.url)).pop();
  check('plans editor: saves names, price, limits (GB → MB), edits, AI switch, order and visibility', up && up.body.name_ar === 'برو بلس' && up.body.name_en === 'Pro Plus' && up.body.price === 175.5 && up.body.websites_limit === 3 && up.body.storage_mb === 12800 && up.body.ai_requests_limit === 400 && up.body.edits_per_month === 5 && up.body.ai_enabled === false && up.body.sort === 4 && up.body.active === false);
  check('plans editor: description, feature lines (blank lines dropped, trimmed) and popular flag saved', up.body.description_ar === 'مناسبة للمشاريع الصغيرة' && up.body.description_en === 'Great for small projects' && JSON.stringify(up.body.features_ar) === JSON.stringify(['دعم فني 24/7', 'دومين مجاني', 'شهادة SSL']) && JSON.stringify(up.body.features_en) === JSON.stringify(['Support 24/7', 'Free domain']) && up.body.popular === true);
  await p.fill('#pus' + PC, '120'); await p.fill('#pug' + PC, '45'); await p.fill('#pue' + PC, '35'); await p.click(`[data-act="subadm_psave"][data-id="${PC}"]`); await p.waitForTimeout(500);
  const upc = h.calls.filter((c) => c.method === 'PATCH' && /\/plans/.test(c.url)).pop();
  check('plans editor: custom plan saves the unit prices only', upc && upc.body.unit_site === 120 && upc.body.unit_gb === 45 && upc.body.unit_edit === 35 && !('price' in upc.body) && !('storage_mb' in upc.body));
  await p.fill('#pf' + P2, Array.from({ length: 21 }, (_, i) => 'f' + i).join('\n')); const pn = h.calls.filter((c) => c.method === 'PATCH' && /\/plans/.test(c.url)).length; await p.click(`[data-act="subadm_psave"][data-id="${P2}"]`); await p.waitForTimeout(300);
  check('plans editor: more than 20 features refused', h.calls.filter((c) => c.method === 'PATCH' && /\/plans/.test(c.url)).length === pn);
  await p.fill('#pf' + P2, ''); await p.fill('#ps' + P2, '0'); await p.click(`[data-act="subadm_psave"][data-id="${P2}"]`); await p.waitForTimeout(300);
  check('plans editor: zero storage refused', h.calls.filter((c) => c.method === 'PATCH' && /\/plans/.test(c.url)).length === pn);
  await p.fill('#ps' + P2, '50');
  const np = h.calls.filter((c) => c.method === 'POST' && /\/plans/.test(c.url)).length;
  await p.fill('#paN', 'جديدة'); await p.fill('#peN', 'New'); await p.fill('#pcN', 'Bad Code!'); await p.click('[data-act="subadm_padd"]'); await p.waitForTimeout(400);
  check('plans editor: bad code refused (nothing sent)', h.calls.filter((c) => c.method === 'POST' && /\/plans/.test(c.url)).length === np);
  await p.fill('#pcN', 'starter_2'); await p.fill('#ppN', '5'); await p.click('[data-act="subadm_padd"]'); await p.waitForTimeout(500);
  const ins = h.calls.filter((c) => c.method === 'POST' && /\/plans/.test(c.url)).pop();
  check('plans editor: new plan saved with its code', ins && ins.body.code === 'starter_2' && ins.body.name_en === 'New' && ins.body.price === 5 && ins.body.active === true && ins.body.storage_mb === 1024);
  await p.fill('#pp' + P2, '-3'); await p.click(`[data-act="subadm_psave"][data-id="${P2}"]`); await p.waitForTimeout(300);
  check('plans editor: negative price refused', (await toastText(p)).includes('تحقق'));
  check('plans editor: no page errors', h.errors.length === 0 || (console.log(h.errors), false));
  await h.close();

  // non-owner admin: orders only
  h = await launch({ role: 'admin', native: false, viewport: { width: 1300, height: 900 }, rpc: rpc2, tables: { plans, plan_terms: terms, promo_codes: codes, subscription_orders: orders } });
  p = h.page; await h.open('#/admin/subs'); await p.waitForSelector('[data-act="subadm_oc"]');
  check('admin (not owner): can confirm orders but sees no price/code editors', await p.locator('[data-act="subadm_tadd"]').count() === 0 && await p.locator('[data-act="subadm_cadd"]').count() === 0);
  await h.close();

  console.log(fails ? '\n' + fails + ' FAILED' : '\nall subscription checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
