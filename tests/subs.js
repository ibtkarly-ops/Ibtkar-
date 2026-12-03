"use strict";
// Subscriptions: customer plan/billing page (durations, savings, code quote, checkout, redeem, pending order) and the owner's
// console (orders, durations + prices, codes, direct grant). Mock backend, in-page dialogs (native:false).
const { launch } = require('./mock');
let fails = 0; const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n); if (!c) fails++; };
const now = new Date(), iso = (d) => new Date(d).toISOString(), days = (n) => iso(now.getTime() + n * 864e5);
const P1 = '10000000-0000-4000-8000-000000000001', P2 = '10000000-0000-4000-8000-000000000002', P0 = '10000000-0000-4000-8000-000000000000';
const plans = [
  { id: P0, code: 'free', name_ar: 'مجانية', name_en: 'Free', price: 0, websites_limit: 1, storage_mb: 50, ai_requests_limit: 10, active: true, sort: 0 },
  { id: P1, code: 'web', name_ar: 'موقع', name_en: 'Website', price: 100, websites_limit: 3, storage_mb: 500, ai_requests_limit: 100, active: true, sort: 1 },
  { id: P2, code: 'biz', name_ar: 'أعمال', name_en: 'Business', price: 300, websites_limit: 10, storage_mb: 2000, ai_requests_limit: 500, active: true, sort: 2 },
];
const terms = [
  { id: 't1', plan_id: P1, months: 1, price: 100, active: true }, { id: 't2', plan_id: P1, months: 3, price: 270, active: true }, { id: 't3', plan_id: P1, months: 6, price: 500, active: true },
  { id: 't4', plan_id: P2, months: 1, price: 300, active: true },
];
let lastDlg = '';
const okDlg = async (p) => { await p.waitForSelector('.dlg [data-d="1"]'); lastDlg = await p.locator('.dlg').innerText(); await p.click('.dlg [data-d="1"]'); };
const toastText = (p) => p.evaluate(() => [...document.querySelectorAll('#toast div')].map((d) => d.textContent).join('|'));

(async () => {
  // ---------- customer ----------
  const sub = { id: 's1', user_id: 'u', plan_id: P1, status: 'active', started_at: days(-10), ends_at: days(20) };
  const rpcCalls = [];
  const rpc = {
    sub_quote: (b) => { rpcCalls.push(['sub_quote', b]); const c = (b.p_code || '').toUpperCase(); if (c === 'HALF') return { ok: true, kind: 'percent', list: 270, discount: 135, total: 135, code: 'HALF' }; if (c === 'FREE1') return { ok: true, kind: 'free_months', months: 1, plan_id: P1, code: 'FREE1' }; if (c) return { ok: false, error: 'code_invalid' }; const tm = terms.find((x) => x.plan_id === b.p_plan && x.months === b.p_months); return { ok: true, kind: null, list: tm.price, discount: 0, total: tm.price }; },
    sub_redeem: (b) => { rpcCalls.push(['sub_redeem', b]); return (b.p_code || '').toUpperCase() === 'OLD' ? { ok: false, error: 'code_expired' } : { ok: true, months: 1, ends_at: days(50) }; },
    sub_checkout: (b) => { rpcCalls.push(['sub_checkout', b]); return { ok: true, order_id: 'o1', total: 135, status: 'pending' }; },
    sub_order_cancel: (b) => { rpcCalls.push(['sub_order_cancel', b]); return { ok: true }; },
  };
  let h = await launch({ role: 'customer', native: false, viewport: { width: 1100, height: 900 }, rpc, tables: { plans, plan_terms: terms, subscriptions: [sub], subscription_orders: [], invoices: [], notifications: [{ id: 'n1', user_id: 'u', type: 'sub_activated', title: 'sub_activated', body: '2027-01-01', read_at: null, created_at: days(0) }] } });
  let p = h.page; await h.open('#/app/billing'); await p.waitForSelector('.sub-plan');
  check('customer: current plan + days left shown', (await p.locator('.sub-cur').innerText()).includes('موقع') && /20|19/.test(await p.locator('.sub-cur').innerText()));
  check('customer: progress bar present', await p.locator('.sub-bar i').count() === 1);
  check('customer: only sellable plans listed (free plan has no durations)', await p.locator('.sub-plan').count() === 2);
  check('customer: owner-set durations shown as choices (3 for Website)', await p.locator('.sub-plan').first().locator('input[type=radio]').count() === 3);
  check('customer: saving vs paying monthly is computed (3 months: 10%)', (await p.locator('.sub-plan').first().innerText()).includes('10%'));
  check('customer: current plan marked + renew label', (await p.locator('.sub-plan.mine').innerText()).includes('تمديد'));
  // code quote
  await p.locator('.sub-plan').first().locator('input[type=radio]').nth(1).check({ force: true });
  await p.fill('#sc' + P1, 'half'); await p.click('[data-act="sub_quote"][data-id="' + P1 + '"]'); await p.waitForTimeout(400);
  check('customer: quote shows discount + new total', /135/.test(await p.locator('#sq' + P1).innerText()) && /270/.test(await p.locator('#sq' + P1).innerText()));
  check('customer: quote sent the chosen duration + code', rpcCalls.some(([n, b]) => n === 'sub_quote' && b.p_months === 3 && b.p_code === 'half'));
  await p.fill('#sc' + P1, 'nope'); await p.click('[data-act="sub_quote"][data-id="' + P1 + '"]'); await p.waitForTimeout(400);
  check('customer: bad code → clear message', (await toastText(p)).includes('الكود غير صحيح'));
  await p.fill('#sc' + P1, 'FREE1'); await p.click('[data-act="sub_quote"][data-id="' + P1 + '"]'); await p.waitForTimeout(400);
  check('customer: free-month code is recognised in the plan box', (await p.locator('#sq' + P1).innerText()).includes('كود مجاني'));
  // checkout
  await p.fill('#sc' + P1, 'half');
  await p.click('[data-act="sub_buy"][data-id="' + P1 + '"]'); await okDlg(p); await p.waitForTimeout(600);
  check('customer: order created with plan, months and code', rpcCalls.some(([n, b]) => n === 'sub_checkout' && b.p_plan === P1 && b.p_months === 3 && b.p_code === 'half'));
  check('customer: confirmation dialog states the total ($135)', lastDlg.includes('$135'));
  // redeem
  await p.fill('#sredeem', 'old'); await p.click('[data-act="sub_redeem"]'); await p.waitForTimeout(400);
  check('customer: expired code explained', (await toastText(p)).includes('انتهت صلاحية'));
  await p.fill('#sredeem', 'free1'); await p.click('[data-act="sub_redeem"]'); await p.waitForTimeout(500);
  check('customer: redeem success message', (await toastText(p)).includes('تم تفعيل الكود'));
  check('customer: no page errors', h.errors.length === 0 || (console.log(h.errors), false));
  await h.close();

  // pending order + cancel + notification text + English
  h = await launch({ role: 'customer', native: false, lang: 'en', viewport: { width: 1100, height: 900 }, rpc, tables: { plans, plan_terms: terms, subscriptions: [], subscription_orders: [{ id: 'o9', user_id: 'u', plan_id: P2, months: 1, total: 300, status: 'pending', created_at: days(0) }], invoices: [], notifications: [{ id: 'n1', user_id: 'u', type: 'sub_expiring', title: 'sub_expiring', body: 's1', read_at: null, created_at: days(0) }] } });
  p = h.page; await h.open('#/app/billing'); await p.waitForSelector('.sub-ord');
  check('english: page title + pending order card', (await p.locator('h1').first().innerText()).includes('Plan & billing') && (await p.locator('.sub-ord').innerText()).includes('Business'));
  check('english: no active plan message', (await p.locator('.sub-cur').innerText()).includes('No active paid plan'));
  await p.click('[data-act="sub_cancel"]'); await okDlg(p); await p.waitForTimeout(500);
  check('customer: cancel pending order calls the API', rpcCalls.some(([n, b]) => n === 'sub_order_cancel' && b.p_order === 'o9'));
  await h.open('#/app/notes'); await p.waitForSelector('.card');
  check('english: expiry notification has a readable title + renew hint', (await p.locator('main, #v').first().innerText()).includes('Your plan ends soon') && (await p.locator('a.card[href="#/app/billing"]').count()) === 1);
  check('english: no page errors', h.errors.length === 0 || (console.log(h.errors), false));
  await h.close();

  // pricing page link goes to billing when signed in
  h = await launch({ role: 'customer', native: false, viewport: { width: 1100, height: 900 }, tables: { plans } });
  p = h.page; await h.open('#/pricing'); await p.waitForSelector('.plan a.btn');
  check('pricing page (signed in): “choose” goes to the plan page', await p.locator('.plan a.btn').first().getAttribute('href') === '#/app/billing');
  await h.close();

  // ---------- owner ----------
  const codes = [
    { code: 'FREEMONTH', kind: 'free_months', value: 1, plan_id: P1, max_uses: 50, uses: 3, expires_at: null, active: true, note: 'حملة', created_at: days(-2) },
    { code: 'HALF', kind: 'percent', value: 50, plan_id: null, max_uses: 1, uses: 1, expires_at: null, active: true, note: '', created_at: days(-3) },
    { code: 'OLD', kind: 'amount', value: 20, plan_id: null, max_uses: null, uses: 0, expires_at: days(-1), active: true, note: '', created_at: days(-4) },
  ];
  const orders = [{ id: 'o1', user_id: 'u2', plan_id: P1, months: 3, list_price: 270, discount: 0, total: 270, code: null, status: 'pending', created_at: days(-1), profiles: { full_name: 'عميل تجريبي' } }, { id: 'o2', user_id: 'u3', plan_id: P2, months: 1, total: 300, status: 'paid', created_at: days(-5), profiles: { full_name: 'آخر' } }];
  const rpc2 = { sub_order_confirm: (b) => { rpcCalls.push(['confirm', b]); return { ok: true, ends_at: days(90) }; }, sub_order_cancel: (b) => { rpcCalls.push(['ocancel', b]); return { ok: true }; }, sub_admin_grant: (b) => { rpcCalls.push(['grant', b]); return { ok: true, ends_at: days(60) }; } };
  h = await launch({ role: 'super_admin', native: false, viewport: { width: 1300, height: 1000 }, rpc: rpc2, tables: { plans, plan_terms: terms, promo_codes: codes, subscription_orders: orders } });
  h.T.profiles.push({ id: 'cust1', full_name: 'زبون', role: 'customer', status: 'active', created_at: days(-9) });
  p = h.page; await h.open('#/admin/subs'); await p.waitForSelector('[data-act="subadm_oc"]');
  check('owner: sidebar has the subscriptions page', await p.locator('a[href="#/admin/subs"]').count() >= 1);
  check('owner: pending order listed with confirm + cancel, paid one without', await p.locator('[data-act="subadm_oc"]').count() === 1 && await p.locator('[data-act="subadm_ox"]').count() === 1);
  check('owner: orders show customer name', (await p.locator('body').innerText()).includes('عميل تجريبي'));
  check('owner: code table shows status chips (active / used up / expired)', await p.evaluate(() => { const r = [...document.querySelectorAll('tr')].filter((x) => /FREEMONTH|HALF|OLD/.test(x.textContent)); return r.length === 3 && r[0].textContent.includes('فعّال') && r[1].textContent.includes('مستنفد') && r[2].textContent.includes('منتهي'); }));
  check('owner: used code cannot be deleted (only disabled)', await p.locator('[data-act="subadm_cdel"]').count() === 1);
  check('owner: every plan has its durations editor', await p.locator('[data-act="subadm_tadd"]').count() === 3 && await p.locator('[data-act="subadm_tsave"]').count() === 4);
  await p.click('[data-act="subadm_oc"]'); await okDlg(p); await p.waitForTimeout(500);
  check('owner: confirming payment calls the secure RPC', rpcCalls.some(([n, b]) => n === 'confirm' && b.p_order === 'o1'));
  // durations
  await p.fill('#nm' + P2, '12'); await p.fill('#np' + P2, '3000'); await p.click('[data-act="subadm_tadd"][data-id="' + P2 + '"]'); await p.waitForTimeout(500);
  check('owner: adding a duration saves plan, months, price', h.calls.some((c) => c.method === 'POST' && /plan_terms/.test(c.url) && c.body && c.body.plan_id === P2 && c.body.months === 12 && c.body.price === 3000));
  const before = h.calls.filter((c) => c.method === 'POST' && /plan_terms/.test(c.url)).length;
  await p.fill('#nm' + P2, '0'); await p.fill('#np' + P2, '10'); await p.click('[data-act="subadm_tadd"][data-id="' + P2 + '"]'); await p.waitForTimeout(400);
  check('owner: invalid duration refused (nothing sent)', h.calls.filter((c) => c.method === 'POST' && /plan_terms/.test(c.url)).length === before && (await toastText(p)).includes('تحقق'));
  await p.fill('#tp' + 't1', '90'); await p.click('[data-act="subadm_tsave"][data-id="t1"]'); await p.waitForTimeout(400);
  check('owner: editing a price sends the update', h.calls.some((c) => c.method === 'PATCH' && /plan_terms/.test(c.url) && c.body && c.body.price === 90));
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
  await p.selectOption('#gu', 'cust1'); await p.selectOption('#gp', P2); await p.fill('#gm', '2'); await p.click('[data-act="subadm_grant"]'); await p.waitForTimeout(500);
  check('owner: direct grant calls the secure RPC', rpcCalls.some(([n, b]) => n === 'grant' && b.p_user === 'cust1' && b.p_plan === P2 && b.p_months === 2));
  check('owner: no page errors', h.errors.length === 0 || (console.log(h.errors), false));
  await h.close();


  // public pricing page + customer plan page show the owner's description / features / popular flag (and escape them)
  const rich = plans.map((x) => x.id === P1 ? { ...x, popular: true, description_ar: 'وصف <b>خطير</b>', description_en: 'Desc', features_ar: ['ميزة أولى', '<img src=x onerror=alert(1)>'], features_en: ['First feature'] } : x);
  h = await launch({ role: 'customer', native: false, viewport: { width: 1100, height: 900 }, tables: { plans: rich } });
  p = h.page; await h.open('#/pricing'); await p.waitForSelector('.plan');
  const web = p.locator('.plan.pop');
  check('pricing page: popular flag from the owner highlights that plan only', await p.locator('.plan.pop').count() === 1 && (await web.innerText()).includes('موقع'));
  check('pricing page: description and extra features shown, in the page language', (await web.innerText()).includes('ميزة أولى') && (await web.innerText()).includes('وصف'));
  check('pricing page: owner text is escaped (no injected markup)', await p.locator('.plan img, .plan b').count() === 0);
  await h.close();
  h = await launch({ role: 'customer', native: false, lang: 'en', viewport: { width: 1100, height: 900 }, tables: { plans: rich, plan_terms: terms, subscriptions: [], subscription_orders: [], invoices: [] } });
  p = h.page; await h.open('#/app/billing'); await p.waitForSelector('.sub-plan');
  check('plan page (English): English description + features', (await p.locator('.sub-plan').first().innerText()).includes('First feature') && (await p.locator('.sub-plan').first().innerText()).includes('Desc'));
  await h.close();

  // ---------- owner: full plan editor ----------
  h = await launch({ role: 'super_admin', native: false, viewport: { width: 1300, height: 1100 }, tables: { plans, plan_terms: terms } });
  p = h.page; await h.open('#/admin/plans'); await p.waitForSelector('[data-act="subadm_psave"]');
  check('plans editor: every plan has all fields + save/delete, plus a new-plan card', await p.locator('[data-act="subadm_psave"]').count() === 3 && await p.locator('[data-act="subadm_padd"]').count() === 1 && await p.locator('#pa' + P1 + ', #pe' + P1 + ', #pp' + P1 + ', #pw' + P1 + ', #ps' + P1 + ', #pi' + P1 + ', #pt' + P1 + ', #pv' + P1).count() === 8);
  await p.fill('#pa' + P1, 'موقع بلس'); await p.fill('#pe' + P1, 'Website Plus'); await p.fill('#pp' + P1, '25.5'); await p.fill('#pw' + P1, '7'); await p.fill('#ps' + P1, '9000'); await p.fill('#pi' + P1, '800'); await p.fill('#pt' + P1, '4'); await p.uncheck('#pv' + P1); await p.fill('#pd' + P1, 'مناسبة للمشاريع الصغيرة'); await p.fill('#pq' + P1, 'Great for small projects'); await p.fill('#pf' + P1, 'دعم فني 24/7\n\n  دومين مجاني  \nشهادة SSL'); await p.fill('#pg' + P1, 'Support 24/7\nFree domain'); await p.check('#pm' + P1);
  await p.click('[data-act="subadm_psave"][data-id="' + P1 + '"]'); await p.waitForTimeout(500);
  const up = h.calls.filter((c) => c.method === 'PATCH' && /\/plans/.test(c.url)).pop();
  check('plans editor: saves names, price, limits, order and visibility', up && up.body.name_ar === 'موقع بلس' && up.body.name_en === 'Website Plus' && up.body.price === 25.5 && up.body.websites_limit === 7 && up.body.storage_mb === 9000 && up.body.ai_requests_limit === 800 && up.body.sort === 4 && up.body.active === false);
  check('plans editor: description, feature lines (blank lines dropped, trimmed) and popular flag saved', up.body.description_ar === 'مناسبة للمشاريع الصغيرة' && up.body.description_en === 'Great for small projects' && JSON.stringify(up.body.features_ar) === JSON.stringify(['دعم فني 24/7', 'دومين مجاني', 'شهادة SSL']) && JSON.stringify(up.body.features_en) === JSON.stringify(['Support 24/7', 'Free domain']) && up.body.popular === true);
  await p.fill('#pf' + P2, Array.from({ length: 21 }, (_, i) => 'f' + i).join('\n')); const pn = h.calls.filter((c) => c.method === 'PATCH' && /\/plans/.test(c.url)).length; await p.click('[data-act="subadm_psave"][data-id="' + P2 + '"]'); await p.waitForTimeout(300);
  check('plans editor: more than 20 features refused', h.calls.filter((c) => c.method === 'PATCH' && /\/plans/.test(c.url)).length === pn);
  await p.fill('#pf' + P2, '');
  const np = h.calls.filter((c) => c.method === 'POST' && /\/plans/.test(c.url)).length;
  await p.fill('#paN', 'جديدة'); await p.fill('#peN', 'New'); await p.fill('#pcN', 'Bad Code!'); await p.click('[data-act="subadm_padd"]'); await p.waitForTimeout(400);
  check('plans editor: bad code refused (nothing sent)', h.calls.filter((c) => c.method === 'POST' && /\/plans/.test(c.url)).length === np);
  await p.fill('#pcN', 'starter_2'); await p.fill('#ppN', '5'); await p.click('[data-act="subadm_padd"]'); await p.waitForTimeout(500);
  const ins = h.calls.filter((c) => c.method === 'POST' && /\/plans/.test(c.url)).pop();
  check('plans editor: new plan saved with its code', ins && ins.body.code === 'starter_2' && ins.body.name_en === 'New' && ins.body.price === 5 && ins.body.active === true);
  await p.fill('#pp' + P2, '-3'); await p.click('[data-act="subadm_psave"][data-id="' + P2 + '"]'); await p.waitForTimeout(300);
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
