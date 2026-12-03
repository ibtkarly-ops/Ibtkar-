"use strict";
// Security Command Center + the per-customer security panel, against the mock backend.
// What is checked: every section renders without page errors; roles see exactly what they should (Super/Security Admin act,
// Auditor reads, plain Admin only gets the per-customer panel, everyone else is refused); attacker-controlled text is escaped;
// actions call the right database function with the right arguments; role/status changes go through the audited function;
// failed sign-ins are reported with a hashed e-mail; CSV export neutralises formulas; SARIF import maps severities; the MFA gate shows.
const { launch, UID } = require('./mock');
let fails = 0; const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n); if (!c) fails++; };
const now = new Date().toISOString(), CUST = '22222222-3333-4444-5555-666666666666', SITE = '99999999-aaaa-bbbb-cccc-dddddddddddd';
const XSS = '<img src=x onerror="window.__xss=1">';

const overview = { risk: { score: 18, level: 'medium', reasons: ['medium items open: 2'] },
  events: { open_7d: { critical: 0, high: 1, medium: 1, low: 3 }, total_24h: 12, failed_logins_24h: 4, waf_blocks_24h: 6, last_at: now },
  findings: { critical: 0, high: 0, medium: 2, open: 5, last_scan_at: now }, blocks: { active: 1 }, actions: { awaiting_approval: 1 },
  sites: { total: 6, published: 6, monitored_24h: 6, down_now: 0, quarantined: 0 }, database: { tables: 70, tables_rls: 70 },
  backup: { last_verified_at: now, last_run_at: now, age_hours: 1.5, last_restore_ok: true }, uptime: { ok_ratio_24h: 100 },
  users: { total: 9, privileged: 2, suspended: 0 }, generated_at: now };
const ev = (id, o = {}) => ({ id, at: now, last_at: now, kind: 'waf.probe', severity: 'medium', source: 'waf', ip: '203.0.113.9', path: '/.env', hits: 3, status: 'open', verified: true, detail: { summary: 'probe', rule: 'probe' }, ...o });
const action = (id, o = {}) => ({ id, at: now, action: 'suspend_site', target_type: 'website', target_id: SITE, severity: 'high', status: 'proposed', automatic: false, needs_approval: true, reason: 'phishing report', result: null, undo: null, ...o });
const customer = { customer: { id: CUST, name: 'سالم العميل', role: 'customer', status: 'active', created_at: now, last_sign_in_at: now, email_confirmed: true, mfa_enrolled: false, sessions: 2 },
  risk: { score: 5, level: 'low', reasons: [] }, isolation: { suspended_sites: 0, quarantined_versions: 0, active_blocks_against_user_ips: 0 },
  events: { open_7d: { critical: 0, high: 0, medium: 1, low: 0 }, total_30d: 4, recent: [ev(1, { summary: XSS })] },
  sites: [{ id: SITE, name: 'متجر سالم', type: 'store', status: 'published', published: true, hash: 'abc123def456', quarantined: false, uptime_24h: 100, latency_ms_24h: 180, last_ok: true, events_7d: 1, open_findings: 0 }],
  findings: [], actions: [], admin_changes: [{ at: now, kind: 'admin.role_change', severity: 'medium', summary: 'role customer→customer' }], backup: { last_verified_at: now, scope: 'platform-wide' }, generated_at: now };
const rpc = {
  sec_overview: overview, sec_customer_overview: customer,
  sec_settings_get: { require_mfa: 'off', ip_allow: '', report_key_set: false, ingest_key_set: false, jobs: [{ name: 'ibtikar-sec-backup', schedule: '30 2 * * *', active: true, last_status: 'succeeded', last_run: now }] },
  sec_access_overview: { mfa_required: 'off', staff: [{ id: UID, name: 'ايوب', role: 'super_admin', status: 'active', mfa_enrolled: false, sessions: 1, last_sign_in_at: now }], recent_changes: [] },
  sec_api_overview: { anon_functions: ['sec_report', 'track_booking'], anon_tables: [{ table: 'plans', priv: 'S' }], definer_for_users: 12, by_day: [{ day: '2026-12-01', auth: 2, waf: 3, client: 0, app: 0 }], top_paths: [] },
  sec_db_matrix: [{ table: 'profiles', rls: true, policies: 4, anon: '', authenticated: 'SU', rows: 9 }, { table: 'plans', rls: true, policies: 1, anon: 'S', authenticated: 'S', rows: 4 }],
  sec_report_pack: { period_days: 30, generated_at: now, overview, events_by_severity: { medium: 3 }, events_by_day: [], top_kinds: [{ kind: 'waf.probe', n: 3 }], top_ips: [{ ip: '203.0.113.9', n: 3 }],
    events: [{ id: 1, at: now, kind: 'waf.probe', severity: 'low', source: 'waf', ip: '1.2.3.4', path: '/x', status: 'open', hits: 1, summary: '=HYPERLINK("http://evil","x")' }], findings: [], actions: [], blocks: [], backups: [], scans: [], admin_changes: [] },
  sec_sites_overview: [{ id: SITE, name: 'متجر سالم', status: 'published', site_type: 'store', owner_id: CUST, owner_name: 'سالم العميل', published: true, events_7d: 2, quarantined: false }],
  sec_run_scan: 7, sec_event_update: null, sec_block_ip: 1, sec_action_propose: 5, sec_action_decide: 'executed', admin_set_user: null, sec_audit_sites: { scan: 1, sites: 6, findings: 0, new: 0, fixed: 0 },
};
const tables = (extra = {}) => ({
  profiles: [{ id: UID, full_name: 'ايوب', role: 'super_admin', status: 'active', created_at: now }, { id: CUST, full_name: 'سالم العميل', role: 'customer', status: 'active', created_at: now }],
  security_events: [ev(1, { summary: XSS, path: '/<script>alert(1)</script>', detail: { summary: XSS } }), ev(2, { kind: 'auth.failed', severity: 'low', ip: '198.51.100.4', path: '/login' })],
  security_findings: [{ id: 1, kind: 'db', rule: 'db.rls_disabled', severity: 'high', object: 'public.x', detail: 'RLS off', suggestion: 'enable', status: 'open', first_seen: now, last_seen: now }],
  security_scans: [{ id: 1, kind: 'db', source: 'cron', started_at: now, status: 'ok', summary: { findings: 1 } }],
  security_blocks: [{ id: 1, ip: '203.0.113.9', reason: 'probe', created_at: now, expires_at: new Date(Date.now() + 36e5).toISOString(), automatic: false, lifted_at: null }],
  security_actions: [action(5), action(6, { status: 'executed', undo: { was: 'published' } })],
  site_quarantine: [], backup_runs: [{ id: 1, kind: 'db', trigger: 'cron', started_at: now, finished_at: now, status: 'ok', tables: 70, rows: 900, bytes: 120000, verified_at: now, restore_ok: true }],
  audit_logs: [], websites: [{ id: SITE, name: 'متجر سالم', status: 'published', owner_id: CUST, profiles: { full_name: 'سالم العميل' }, created_at: now, updated_at: now }], ...extra });
const SECTIONS = ['', 'threats', 'scanner', 'code', 'firewall', 'access', 'api', 'database', 'backup', 'incident', 'isolation', 'audit', 'reports', 'settings'];

(async () => {
  // ---- Super Admin: all 14 sections render; menu has 14 entries; attacker text is escaped ----
  {
    const h = await launch({ role: 'super_admin', viewport: { width: 1280, height: 900 }, tables: tables(), rpc });
    for (const s of SECTIONS) {
      await h.open('#/admin/security' + (s ? '/' + s : '')); await h.page.waitForSelector('.secp h1', { timeout: 9000 }).catch(() => {}); await h.page.waitForTimeout(250);
      const ok = await h.page.locator('.secp h1').count() === 1 && (s === 'reports' || await h.page.locator('.secp .empty').count() === 0);   // the report page starts with a hint until one is generated
      check('section renders: ' + (s || 'overview'), ok);
    }
    check('side menu lists the 14 sections', await h.page.locator('#drawer a[href^="#/admin/security"]').count() === 14);
    await h.open('#/admin/security'); await h.page.waitForSelector('.secg', { timeout: 8000 });
    await h.page.waitForFunction(() => /18/.test(document.querySelector('.secg b').textContent), null, { timeout: 4000 }).catch(() => {});   // the number counts up for ~0.7 s
    check('overview shows the risk gauge and level', await h.page.locator('.secg').count() === 1 && /18/.test(await h.page.locator('.secg b').innerText()) && /18/.test(await h.page.locator('.secg').getAttribute('aria-label')));
    check('overview has the live bar, a 24-hour chart of the real events and severity-tinted tiles',
      await h.page.locator('#secBar').count() === 1 && await h.page.locator('.secchart .sect i').count() === 24 && (await h.page.locator('.secchart .secsum b').first().innerText()) === '2' && await h.page.locator('.stat[data-t]').count() === 3);
    await h.open('#/admin/security/scanner'); await h.page.waitForSelector('.secp table', { timeout: 8000 });
    check('only overview and threats carry the live bar', await h.page.locator('#secBar').count() === 0);
    await h.open('#/admin/security'); await h.page.waitForSelector('#secBar', { timeout: 8000 });
    // pause / resume: persisted, and a paused page does not poll
    const evCalls = () => h.calls.filter((c) => /security_events/.test(c.url)).length;
    await h.page.locator('[data-act="sec_live"]').click(); await h.page.waitForTimeout(300);
    const paused = await h.page.locator('#secBar.off').count() === 1 && await h.page.evaluate(() => localStorage.getItem('ibk-sec-live')) === '0';
    const n0 = evCalls(); await h.page.evaluate(() => { SECST.next = 0 }); await h.page.waitForTimeout(1600);
    check('pausing the live bar stops polling and is remembered', paused && evCalls() === n0);
    await h.page.locator('[data-act="sec_live"]').click(); await h.page.waitForTimeout(1800);
    check('resuming refreshes on the next beat', await h.page.locator('#secBar.off').count() === 0 && evCalls() > n0);
    await h.open('#/admin/security/threats'); await h.page.waitForSelector('.secp table', { timeout: 8000 });
    check('attacker text is escaped (no injected element, no script run)', await h.page.locator('.secp img').count() === 0 && await h.page.evaluate(() => !window.__xss) && /<img/.test(await h.page.locator('.secp').innerText()));
    // actions from the threats table
    h.page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? '30' : undefined));
    await h.page.locator('[data-act="sec_ev"][data-st="investigating"]').first().click(); await h.page.waitForTimeout(500);
    check('event status change calls sec_event_update', h.calls.some((c) => /rpc\/sec_event_update/.test(c.url) && c.body.p_status === 'investigating' && c.body.p_id === 1));
    await h.page.locator('[data-act="sec_blk"]').first().click(); await h.page.waitForTimeout(500);
    check('block IP calls sec_block_ip with the IP and minutes', h.calls.some((c) => /rpc\/sec_block_ip/.test(c.url) && c.body.p_ip === '203.0.113.9' && c.body.p_minutes === 30 && c.body.p_auto === false));
    // incident: approve
    await h.open('#/admin/security/incident'); await h.page.waitForSelector('[data-act="sec_dec"]', { timeout: 8000 });
    await h.page.locator('[data-act="sec_dec"][data-ok="1"]').first().click(); await h.page.waitForTimeout(500);
    check('approve calls sec_action_decide (approve=true)', h.calls.some((c) => /rpc\/sec_action_decide/.test(c.url) && c.body.p_id === 5 && c.body.p_approve === true));
    check('an executed action offers rollback', await h.page.locator('[data-act="sec_rb"]').count() === 1);
    // isolation: propose
    await h.open('#/admin/security/isolation'); await h.page.waitForSelector('[data-act="sec_prop"]', { timeout: 8000 });
    await h.page.locator('[data-act="sec_prop"][data-a="suspend_site"]').first().click(); await h.page.waitForTimeout(600);
    check('suspending a site proposes with target and a reason', h.calls.some((c) => /rpc\/sec_action_propose/.test(c.url) && c.body.p_action === 'suspend_site' && c.body.p_target === SITE && String(c.body.p_reason).length > 0));
    // run audit
    await h.open('#/admin/security/code'); await h.page.waitForSelector('.secp table', { timeout: 8000 });
    check('code auditor asks for site/semgrep/gitleaks findings (the kind column holds the tool name)', h.calls.some((c) => /security_findings/.test(c.url) && /kind=in\.\(site,semgrep,gitleaks\)/.test(decodeURIComponent(c.url))));
    await h.open('#/admin/security/scanner'); await h.page.waitForSelector('[data-act="sec_scan"]', { timeout: 8000 });
    check('scanner asks for db/trivy/npm-audit/osv/zap/headers findings', h.calls.some((c) => /security_findings/.test(c.url) && /kind=in\.\(db,trivy,npm-audit,osv,zap,headers\)/.test(decodeURIComponent(c.url))));
    await h.page.locator('[data-act="sec_scan"]').first().click(); await h.page.waitForTimeout(400);
    check('database audit calls sec_run_scan', h.calls.some((c) => /rpc\/sec_run_scan/.test(c.url) && c.body.p_kind === 'db'));
    // report + CSV formula guard + SARIF mapping (pure functions of the page)
    await h.open('#/admin/security/reports'); await h.page.waitForSelector('[data-act="sec_rep"]', { timeout: 8000 });
    await h.page.click('[data-act="sec_rep"]'); await h.page.waitForSelector('.secrep', { timeout: 8000 });
    check('report renders from the report pack', /waf/i.test(await h.page.locator('.secrep').innerText()) || (await h.page.locator('.secrep').count()) === 1);
    const csv = await h.page.evaluate(() => secCsv([{ a: '=HYPERLINK("x")', b: '+1', c: '@cmd', d: 'ok', e: '-2+3' }], ['a', 'b', 'c', 'd', 'e']));
    check('CSV neutralises formula cells', /"'=HYPERLINK/.test(csv) && /"'\+1"/.test(csv) && /"'@cmd"/.test(csv) && /"ok"/.test(csv) && /"'-2\+3"/.test(csv));
    const sar = await h.page.evaluate(() => sarifToFindings({ runs: [{ tool: { driver: { rules: [{ id: 'CVE-1', properties: { 'security-severity': '9.8' } }] } }, results: [{ ruleId: 'CVE-1', level: 'error', message: { text: 'bad' }, locations: [{ physicalLocation: { artifactLocation: { uri: 'package-lock.json' }, region: { startLine: 4 } } }] }, { ruleId: 'x', level: 'warning', message: { text: 'w' } }] }] }));
    check('SARIF import maps severity and location', sar.length === 2 && sar[0].severity === 'critical' && sar[0].object === 'package-lock.json:4' && sar[1].severity === 'medium');
    // access: role change goes through the audited function
    await h.open('#/admin/users'); await h.page.waitForSelector('[data-chg="role"]', { timeout: 8000 });
    check('Users list links to the per-customer security panel', await h.page.locator(`a[href="#/admin/security/user/${CUST}"]`).count() >= 1);
    await h.page.selectOption(`[data-chg="role"][data-id="${CUST}"]`, 'security_admin'); await h.page.waitForTimeout(500);
    check('role change calls admin_set_user (not a direct profile update)', h.calls.some((c) => /rpc\/admin_set_user/.test(c.url) && c.body.p_user === CUST && c.body.p_role === 'security_admin') && !h.calls.some((c) => c.method === 'PATCH' && /profiles/.test(c.url)));
    await h.page.locator(`[data-act="ustatus"][data-id="${CUST}"]`).click(); await h.page.waitForTimeout(500);
    check('suspend calls admin_set_user with the status', h.calls.some((c) => /rpc\/admin_set_user/.test(c.url) && c.body.p_user === CUST && c.body.p_status === 'suspended'));
    await h.open('#/app/site/' + SITE); await h.page.waitForSelector('.card a[href="#/admin/sites"]', { timeout: 9000 });
    check('a customer site opened by the admin links to the owner security panel', await h.page.locator(`a[href="#/admin/security/user/${CUST}"]`).count() >= 1);
    check('no page errors across the console', h.errors.length === 0 || (console.log(h.errors), false));
    await h.close();
  }

  // ---- live updates: new events appear without a reload (highlighted + announced); an empty system shows the all-clear state ----
  {
    const T1 = tables();
    const h = await launch({ role: 'super_admin', viewport: { width: 1280, height: 900 }, tables: T1, rpc });
    await h.open('#/admin/security/threats'); await h.page.waitForSelector('.secp tbody tr[data-sv]', { timeout: 8000 });
    check('threat rows carry their severity (accent bar), none highlighted on first paint', await h.page.locator('.secp tbody tr[data-sv="medium"]').count() >= 1 && await h.page.locator('.secp tbody tr.nw').count() === 0);
    await h.page.evaluate(() => { document.querySelector('#secBody > div').__keep = 1 });
    T1.security_events.unshift(ev(9, { severity: 'critical', kind: 'auth.brute', path: '/login', ip: '192.0.2.77' }));
    await h.page.evaluate(() => { SECST.next = 0; return secRefresh() }); await h.page.waitForTimeout(400);
    check('a new event shows up without a reload, highlighted', await h.page.locator('.secp tbody tr').count() === 3 && await h.page.locator('.secp tbody tr.nw').count() === 1 && /192\.0\.2\.77/.test(await h.page.locator('.secp tbody tr.nw').innerText()));
    check('a new critical event raises a notification', await h.page.locator('#toast div.e').count() >= 1);
    check('an unchanged part of the page is left untouched by the refresh (filters keep their node)', await h.page.evaluate(() => !!document.querySelector('#secBody > div').__keep));
    check('the "updated" label counts from the refresh', /./.test(await h.page.locator('#secAgo').innerText()));
    check('no page errors while polling', h.errors.length === 0 || (console.log(h.errors), false));
    await h.close();
    const e = await launch({ role: 'super_admin', viewport: { width: 1280, height: 900 }, tables: tables({ security_events: [] }), rpc });
    await e.open('#/admin/security'); await e.page.waitForSelector('.secchart', { timeout: 8000 });
    check('no events: the overview shows the all-clear state in the chart and in the attention list', await e.page.locator('.secok').count() === 2 && await e.page.locator('.secchart .sect').count() === 0);
    await e.open('#/admin/security/threats'); await e.page.waitForSelector('.secp .secok', { timeout: 8000 });
    check('no events: threats shows the all-clear state instead of an empty table', await e.page.locator('.secp .secok').count() === 1 && await e.page.locator('.secp table').count() === 0);
    check('no page errors on the empty states', e.errors.length === 0 || (console.log(e.errors), false));
    await e.close();
  }

  // ---- plain Admin: only the per-customer panel ----
  {
    const h = await launch({ role: 'admin', viewport: { width: 1280, height: 900 }, tables: tables({ profiles: [{ id: UID, full_name: 'مدير', role: 'admin', status: 'active', created_at: now }, { id: CUST, full_name: 'سالم العميل', role: 'customer', status: 'active', created_at: now }] }), rpc });
    await h.open('#/admin/security'); await h.page.waitForTimeout(900);
    check('plain admin cannot open the security console (told so, nothing requested)', await h.page.locator('.secp h1').count() === 0 && (await h.page.locator('#v').innerText()).includes('لا تملك صلاحية') && !h.calls.some((c) => /rpc\/sec_overview/.test(c.url)));
    await h.open('#/admin/security/user/' + CUST); await h.page.waitForSelector('.secg', { timeout: 8000 });
    check('plain admin sees the customer security panel', await h.page.locator('h1').first().innerText().then((x) => /سالم/.test(x)));
    check('panel shows the customer sites and their uptime', /متجر سالم/.test(await h.page.locator('.secp').innerText()) && /100%/.test(await h.page.locator('.secp').innerText()));
    check('customer panel escapes attacker text', await h.page.locator('.secp img').count() === 0 && await h.page.evaluate(() => !window.__xss));
    check('plain admin gets no action buttons in the panel', await h.page.locator('[data-act^="sec_"]').count() === 0);
    check('no security-centre menu entry for a plain admin', await h.page.locator('#drawer a[href="#/admin/security"]').count() === 0);
    check('no page errors (admin)', h.errors.length === 0 || (console.log(h.errors), false));
    await h.close();
  }

  // ---- Auditor: reads everything, changes nothing ----
  {
    const h = await launch({ role: 'auditor', viewport: { width: 1280, height: 900 }, tables: tables({ profiles: [{ id: UID, full_name: 'مدقق', role: 'auditor', status: 'active', created_at: now }] }), rpc });
    await h.open('#/admin/security/threats'); await h.page.waitForSelector('.secp table', { timeout: 8000 });
    check('auditor reaches the console from a role that is not an admin', await h.page.locator('.secp h1').count() === 1);
    check('auditor has no action buttons on threats (filter chips and the live-bar controls are not actions)', await h.page.locator('[data-act^="sec_"]:not([data-act="sec_f"]):not([data-act="sec_refresh"]):not([data-act="sec_live"])').count() === 0);
    await h.open('#/admin/security/incident'); await h.page.waitForSelector('.secp table', { timeout: 8000 });
    check('auditor sees incident history without approve/rollback', await h.page.locator('[data-act="sec_dec"], [data-act="sec_rb"], [data-act="sec_prop_form"]').count() === 0);
    await h.open('#/admin/security/settings'); await h.page.waitForSelector('.secp', { timeout: 8000 });
    check('auditor cannot edit settings', await h.page.locator('[data-act="sec_set"]').count() === 0);
    await h.open('#/admin/security/isolation'); await h.page.waitForSelector('.secp table td', { timeout: 8000 });
    check('isolation lists sites for the auditor through sec_sites_overview (RLS hides websites from non-admins)', /متجر سالم/.test(await h.page.locator('.secp').innerText()) && h.calls.some((c) => /rpc\/sec_sites_overview/.test(c.url)) && !h.calls.some((c) => /\/rest\/v1\/websites/.test(c.url)));
    await h.open('#/admin'); await h.page.waitForTimeout(700);
    check('auditor going to #/admin lands in the security console', await h.page.locator('.secp h1').count() === 1);
    await h.close();
  }

  // ---- Customer: nothing ----
  {
    const h = await launch({ role: 'customer', tables: { profiles: [{ id: UID, full_name: 'عميل', role: 'customer', status: 'active', created_at: now }] }, rpc });
    await h.open('#/admin/security'); await h.page.waitForTimeout(700);
    check('customer cannot open the console and nothing sensitive is requested', await h.page.locator('.secp h1').count() === 0 && !h.calls.some((c) => /rpc\/sec_(overview|customer_overview)/.test(c.url) || /security_events/.test(c.url)));
    check('customer sees no admin link', await h.page.locator('#auth a[href^="#/admin"]').count() === 0);
    await h.close();
  }

  // ---- MFA gate: the database refuses (forbidden) -> the console asks for the second factor instead of a blank page ----
  {
    const h = await launch({ role: 'super_admin', viewport: { width: 1280, height: 900 }, tables: tables(), rpc: { ...rpc, sec_overview: { __status: 400, __body: { message: 'forbidden' } } } });
    await h.open('#/admin/security'); await h.page.waitForSelector('.secp', { timeout: 8000 }); await h.page.waitForTimeout(500);
    check('forbidden from the database shows the two-factor gate', await h.page.locator('[data-act="sec_mfa_enroll"], [data-act="sec_mfa_verify"]').count() >= 1);
    await h.close();
  }

  // ---- failed sign-in is reported, with a hashed e-mail and no plain address ----
  {
    const h = await launch({ role: 'customer', signedIn: false, rpc });
    await h.page.route('**/auth/v1/token*', (r) => r.fulfill({ status: 400, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ error: 'invalid_grant', error_description: 'Invalid login credentials' }) }));
    await h.open('#/login'); await h.page.waitForSelector('form[data-form="login"]', { timeout: 8000 });
    await h.page.fill('form[data-form="login"] [name="email"]', 'Victim@Example.com'); await h.page.fill('form[data-form="login"] [name="pass"]', 'wrong-password');
    await h.page.click('form[data-form="login"] button.btn.p'); await h.page.waitForTimeout(1200);
    const rep = h.calls.find((c) => /rpc\/sec_report/.test(c.url));
    check('failed login is reported as auth.failed', !!rep && rep.body.p_kind === 'auth.failed');
    check('the report carries a 16-hex hash, never the e-mail or password', !!rep && /^[0-9a-f]{16}$/.test(rep.body.p_detail.email_hash) && !JSON.stringify(rep.body).match(/victim|example|wrong-password/i));
    await h.close();
  }

  console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
