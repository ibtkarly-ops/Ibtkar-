// Published sites are served by the same bundle: /<slug> renders the site (sandboxed iframe), unknown slugs show the
// "not found" page, and neither leaks the platform shell.
const { start, context, reporter } = require('./support/run.cjs');
(async () => {
  const env = await start(); const R = reporter('site');
  const site = [{ website_id: 's1', name: 'متجر الورد', html: '<!doctype html><html><head><title>متجر الورد</title></head><body><h1 id="x">أهلاً من الموقع المنشور</h1></body></html>' }];
  const ctx = await context(env, { signedIn: false, rpc: { get_published_site: site } });
  const p = await ctx.newPage();
  const tracked = []; ctx.on('request', (r) => { if (/functions\/v1\/track/.test(r.url())) tracked.push(r.url()); });
  await p.goto(env.base + '/flowers', { waitUntil: 'load' }); await p.waitForTimeout(1500);
  const frame = p.frames().find((f) => f !== p.mainFrame());
  R.ok('published site renders inside a sandboxed iframe', !!frame && /أهلاً من الموقع المنشور/.test(await frame.content()), frame ? '' : 'no iframe');
  R.ok('page title comes from the site', (await p.title()) === 'متجر الورد', await p.title());
  R.ok('platform shell is not mounted', !(await p.$('#app .m-pub, #app .m-app')));
  R.ok('visit is tracked', tracked.length >= 1, String(tracked.length));
  const miss = await context(env, { signedIn: false, rpc: { get_published_site: [] } });
  const p2 = await miss.newPage(); await p2.goto(env.base + '/nothing-here', { waitUntil: 'load' }); await p2.waitForTimeout(1200);
  R.ok('unknown slug shows a not-found page', /404|غير موجود|not found/i.test(await p2.evaluate(() => document.body.innerText)), (await p2.evaluate(() => document.body.innerText)).slice(0, 60));
  R.ok('no console errors', ctx.errors.length + miss.errors.length === 0, [...ctx.errors, ...miss.errors].slice(0, 2).join(' | '));
  await env.stop(); R.done();
})().catch((e) => { console.error(e); process.exit(1); });
