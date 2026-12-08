// Regenerates src/prerender/hero.html: the first screen of the Arabic landing page, rendered by the real app and
// inlined into index.html so the page paints before any JavaScript has run.
//   npm run build && npm run prerender && npm run build
// (run it whenever the hero copy or markup changes; the runtime diff-swaps it, so a stale file only costs a repaint).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { chromium } = require('../tests/support/pw.cjs');
const { install } = require('../tests/support/mockdb.cjs');
const { serve } = await import('../tests/support/server.mjs');
const srv = await serve(path.join(web, 'dist'));
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
await install(ctx, { role: 'customer', signedIn: false, lang: 'ar' });
const page = await ctx.newPage();
await page.goto(`http://127.0.0.1:${srv.port}/#/`, { waitUntil: 'load' });
await page.waitForFunction(() => typeof vHome === 'function' && document.querySelector('#v .hero'));
// the markup the app itself produces for a signed-out visitor: hero + ticker (everything below is appended by the app)
const html = await page.evaluate(async () => {
  const tpl = document.createElement('template');
  tpl.innerHTML = await vHome();
  return [...tpl.content.children].slice(0, 2).map((n) => n.outerHTML).join('');
});
await browser.close(); srv.close();
if (!/class="hero"/.test(html)) throw new Error('hero not found in vHome() output');
fs.mkdirSync(path.join(web, 'src', 'prerender'), { recursive: true });
fs.writeFileSync(path.join(web, 'src', 'prerender', 'hero.html'), html + '\n');
console.log(`prerender: wrote src/prerender/hero.html (${html.length} bytes)`);
