// Background notifications: service worker handlers, the sender's pure logic, and the settings card (fake PushManager).
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { start, context, reporter } = require('./support/run.cjs');
const KEY = require('node:crypto').createECDH('prime256v1'); KEY.generateKeys();
const VAPID = KEY.getPublicKey().toString('base64url');
const US = (rows) => ({ platform_settings: rows });
const SETTINGS = (withKey) => US([{ key: 'public.maintenance', value: 'off' }, ...(withKey ? [{ key: 'public.vapid_key', value: VAPID }] : [])]);

(async () => {
  const R = reporter('push');

  // ---- 1. the service worker (the built file, run in a sandbox with a fake worker scope) ----
  const swSrc = fs.readFileSync(path.resolve(__dirname, '..', 'dist', 'sw.js'), 'utf8');
  const L = {}; const shown = []; const posted = []; let opened = null; let focused = 0; let clients = [];
  const self = {
    addEventListener: (n, f) => { L[n] = f; },
    registration: { showNotification: (t, o) => { shown.push([t, o]); return Promise.resolve(); } },
    clients: { matchAll: () => Promise.resolve(clients), openWindow: (u) => { opened = u; return Promise.resolve(); }, claim: () => Promise.resolve() },
    skipWaiting: () => Promise.resolve(),
  };
  vm.runInNewContext(swSrc, { self, location: { origin: 'https://x.test' }, caches: { open: () => Promise.resolve({ add() {}, put() {}, match() {} }), keys: () => Promise.resolve([]), match: () => Promise.resolve(null) }, URL, Request: class {}, Response: class {}, fetch: () => Promise.reject(new Error('off')), Promise });
  R.ok('the worker listens for push and for taps', typeof L.push === 'function' && typeof L.notificationclick === 'function');
  const run = async (ev) => { let p; ev.waitUntil = (x) => { p = x; }; L[ev.__t](ev); await p; };
  await run({ __t: 'push', data: { json: () => ({ title: 'تم تأكيد دفعك', body: 'flowers.ly', url: '/#/app/services', tag: 'service_paid:1', lang: 'ar' }) } });
  const n1 = shown[0];
  R.ok('a push shows a notification with title, body, tag and the page to open', n1 && n1[0] === 'تم تأكيد دفعك' && n1[1].body === 'flowers.ly' && n1[1].tag === 'service_paid:1' && n1[1].data.url === '/#/app/services', JSON.stringify(n1));
  R.ok('Arabic is shown right-to-left, English left-to-right', n1[1].dir === 'rtl' && n1[1].lang === 'ar');
  await run({ __t: 'push', data: { json: () => ({ title: 'Paid', lang: 'en', url: 'javascript:alert(1)' }) } });
  R.ok('English is left-to-right and a non-site url is replaced by "/"', shown[1][1].dir === 'ltr' && shown[1][1].data.url === '/', JSON.stringify(shown[1][1]));
  await run({ __t: 'push', data: { json: () => { throw new Error('not json'); }, text: () => 'plain words' } });
  R.ok('a plain-text push still shows something', shown[2] && shown[2][0] === 'plain words');
  await run({ __t: 'push', data: null });
  R.ok('an empty push still shows a notification (browsers require one)', shown[3] && shown[3][0] === 'ابتكار');
  let closed = 0;
  const focus = () => { focused++; return Promise.resolve(); };
  clients = [{ focus, postMessage: (m) => posted.push(m) }];
  await run({ __t: 'notificationclick', notification: { close: () => { closed++; }, data: { url: '/#/app/billing' } } });
  R.ok('tapping focuses the open page and tells it where to go', closed === 1 && focused === 1 && posted[0] && posted[0].type === 'ibk-nav' && posted[0].url === '/#/app/billing', JSON.stringify(posted));
  clients = [];
  await run({ __t: 'notificationclick', notification: { close() {}, data: { url: '/#/app/services' } } });
  R.ok('tapping with the site closed opens it at that page', opened === '/#/app/services', String(opened));

  // ---- 2. the sender's pure logic (TypeScript, run by Node without Deno) ----
  const core = path.resolve(__dirname, '..', '..', 'supabase', 'functions', 'push-send');
  const out = execFileSync(process.execPath, ['--no-warnings', '--experimental-strip-types', '-e', `
    (async () => {
      const c = await import('file://${core}/core.ts'), t = await import('file://${core}/text.ts');
      const id = '11111111-2222-3333-4444-555555555555', r = {};
      r.auth = [c.authorised('abc123', 'abc123'), c.authorised('abc124', 'abc123'), c.authorised('', 'abc123'), c.authorised('abc123', ''), c.authorised(null, 'x'), c.authorised('abc', 'abc123')];
      r.url = [c.urlFor({ user_id: 'u', type: 'new_order', title: 'new_order', body: id }, t.LINKS), c.urlFor({ user_id: 'u', type: 'new_order', title: 'x', body: 'not-an-id' }, t.LINKS), c.urlFor({ user_id: 'u', type: 'service_paid', title: 'x' }, t.LINKS), c.urlFor({ user_id: 'u', type: 'unknown_type', title: 'x' }, t.LINKS)];
      r.ar = c.buildPayload({ id: '9', user_id: 'u', type: 'service_paid', title: 'service_paid', body: 'flowers.ly' }, 'ar', t.TEXTS, t.LINKS);
      r.en = c.buildPayload({ id: '9', user_id: 'u', type: 'service_paid', title: 'service_paid', body: id }, 'en', t.TEXTS, t.LINKS);
      r.unk = c.buildPayload({ user_id: 'u', type: 'zzz', title: 'zzz' }, 'ar', t.TEXTS, t.LINKS);
      r.free = c.buildPayload({ user_id: 'u', type: 'zzz', title: 'رسالة جديدة من العميل' }, 'ar', t.TEXTS, t.LINKS);
      r.gone = [c.isGone(410), c.isGone(404), c.isGone(500), c.isGone(undefined)];
      r.cover = Object.keys(t.LINKS).filter((k) => !t.TEXTS[k] || !t.TEXTS[k].ar || !t.TEXTS[k].en);
      console.log(JSON.stringify(r));
    })();`], { encoding: 'utf8' });
  const r = JSON.parse(out.trim().split('\n').pop());
  R.ok('only the exact shared secret is accepted', JSON.stringify(r.auth) === '[true,false,false,false,false,false]', JSON.stringify(r.auth));
  R.ok('a tap opens the same page the bell links to (with the site id when there is one)', r.url[0] === '/#/app/site/11111111-2222-3333-4444-555555555555/orders' && r.url[1] === '/#/app/site' && r.url[2] === '/#/app/services' && r.url[3] === '/#/app', JSON.stringify(r.url));
  R.ok('Arabic title from the dictionary, body shown', r.ar.title === 'تم تأكيد دفعك وبدأنا تنفيذ طلبك' && r.ar.body === 'flowers.ly' && r.ar.lang === 'ar', JSON.stringify(r.ar));
  R.ok('English title, and a raw id is never shown as the body', r.en.title === 'Your payment is confirmed and we started your request' && r.en.body === '' && r.en.lang === 'en', JSON.stringify(r.en));
  R.ok('an unknown type gets a generic title; free text titles are kept', r.unk.title === 'إشعار جديد من ابتكار' && r.free.title === 'رسالة جديدة من العميل');
  R.ok('only 404 and 410 delete a subscription', JSON.stringify(r.gone) === '[true,true,false,false]');
  R.ok('every notification type has an Arabic and an English text', r.cover.length === 0, r.cover.join(','));

  // ---- 3. the settings card, with a fake PushManager ----
  const env = await start();
  const FAKE = `(() => {
    const sw = new EventTarget(); let sub = null;
    const reg = { pushManager: { getSubscription: async () => sub, subscribe: async (o) => { window.__opts = o; sub = { endpoint: 'https://push.example/abc123', toJSON: () => ({ endpoint: 'https://push.example/abc123', keys: { p256dh: 'P'.repeat(87), auth: 'A'.repeat(22) } }), unsubscribe: async () => { sub = null; return true; } }; return sub; } }, showNotification: async (t, o) => { window.__shown = [t, o]; } };
    sw.ready = Promise.resolve(reg); sw.register = () => Promise.resolve(reg); sw.getRegistrations = async () => [];
    Object.defineProperty(navigator, 'serviceWorker', { value: sw, configurable: true });
    window.PushManager = function () {};
    window.Notification = { permission: window.__perm || 'default', requestPermission: async () => { window.__asked = (window.__asked || 0) + 1; window.Notification.permission = window.__answer || 'granted'; return window.Notification.permission; } };
  })();`;
  const open = async (o, pre) => { const c = await context(env, { touch: true, ...o }); await c.addInitScript((s) => { eval(s); }, pre || FAKE); const p = await c.newPage(); await p.goto(env.base + '/#/app/settings', { waitUntil: 'load' }); await p.waitForSelector('#pushCard', { timeout: 8000 }); await p.waitForTimeout(700); return { c, p }; };
  const msg = (p) => p.evaluate(() => document.getElementById('pushCard').innerText.replace(/\s+/g, ' '));

  const a = await open({ tables: SETTINGS(false) });
  R.ok('not configured by the admin: says so, no enable button', /غير مفعّلة من الإدارة/.test(await msg(a.p)) && (await a.p.$('[data-push=on]')) === null, await msg(a.p));
  const b = await open({ tables: SETTINGS(true) });
  R.ok('configured: shows the enable button', (await b.p.$('[data-push=on]')) !== null, await msg(b.p));
  await b.p.click('[data-push=on]'); await b.p.waitForTimeout(900);
  const sub = b.c.mock.calls.filter((x) => /rpc\/push_subscribe/.test(x.url)).pop();
  R.ok('turning on asks the browser for permission and subscribes with the VAPID key', await b.p.evaluate(() => window.__asked === 1 && window.__opts.userVisibleOnly === true && window.__opts.applicationServerKey.length === 65));
  R.ok('the subscription is stored through the RPC (endpoint and both keys)', !!sub && sub.body.p_endpoint === 'https://push.example/abc123' && sub.body.p_p256dh.length === 87 && sub.body.p_auth.length === 22, JSON.stringify(sub && sub.body).slice(0, 140));
  R.ok('the card then says it is on, with test and off buttons', /مفعّلة على هذا الجهاز/.test(await msg(b.p)) && (await b.p.$('[data-push=test]')) !== null && (await b.p.$('[data-push=off]')) !== null, await msg(b.p));
  await b.p.click('[data-push=test]'); await b.p.waitForTimeout(400);
  R.ok('the test button shows a local notification', await b.p.evaluate(() => !!window.__shown && /تعمل/.test(window.__shown[1].body)));
  await b.p.click('[data-push=off]'); await b.p.waitForTimeout(900);
  R.ok('turning off removes the subscription on the server and in the browser', b.c.mock.calls.some((x) => /rpc\/push_unsubscribe/.test(x.url)) && (await b.p.$('[data-push=on]')) !== null);
  const d = await open({ tables: SETTINGS(true) }, `window.__perm = 'denied'; ${FAKE}`);
  R.ok('permission blocked in the browser: explains how to allow it', /محجوبة/.test(await msg(d.p)) && (await d.p.$('[data-push=on]')) === null, await msg(d.p));
  const e = await open({ tables: SETTINGS(true) }, `window.__answer = 'denied'; ${FAKE}`);
  await e.p.click('[data-push=on]'); await e.p.waitForTimeout(700);
  R.ok('refusing the browser prompt stores nothing', !e.c.mock.calls.some((x) => /rpc\/push_subscribe/.test(x.url)));
  const f = await open({ tables: SETTINGS(true) }, `Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1' }); delete window.PushManager;`);
  R.ok('iPhone outside the home-screen app: explains how to install it first', /الشاشة الرئيسية/.test(await msg(f.p)) && (await f.p.$('[data-push=on]')) === null, await msg(f.p));
  await b.p.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'ibk-nav', url: '/#/app/billing' } })));
  await b.p.waitForTimeout(500);
  R.ok('a tapped notification moves the open page to its route', await b.p.evaluate(() => location.hash === '#/app/billing'));
  for (const [n, x] of [['not-configured', a], ['configured', b], ['blocked', d], ['refused', e], ['ios', f]]) R.ok(`${n}: no console errors`, x.c.errors.length === 0, x.c.errors.slice(0, 2).join(' | '));
  await env.stop(); R.done();
})();
