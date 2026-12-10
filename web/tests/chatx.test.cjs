// Site-edit chat extras: attach pictures (uploaded to the site's own folder, links ride with the request) and voice dictation.
const zlib = require('node:zlib');
const { start, context, reporter } = require('./support/run.cjs');

/** a real 8x8 PNG (the browser has to decode it to shrink it) */
function png() {
  const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'ascii'); d.copy(b, 8); b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + d.length)) >>> 0, 8 + d.length); return b; };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(8, 0); ihdr.writeUInt32BE(8, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc(8 * (1 + 8 * 4)); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const o = y * 33 + 1 + x * 4; raw[o] = 200; raw[o + 1] = 60 + x * 20; raw[o + 2] = 90; raw[o + 3] = 255; }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const IMG = (n) => ({ name: `p${n}.png`, mimeType: 'image/png', buffer: png() });
/** a stand-in for the browser recogniser: tap the mic and it "hears" an interim phrase, then the final one */
const FAKE_SR = `(() => { class SR { constructor(){ this.onresult=null; this.onend=null; this.onerror=null; SR.last=this; }
  start(){ SR.started=(SR.started||0)+1; this.lang0=this.lang; setTimeout(()=>this.emit('غيّر لون الموقع',false),60); setTimeout(()=>this.emit('غيّر لون الموقع إلى الأخضر',true),160); }
  emit(t,f){ if(!this.onresult) return; const r=[{0:{transcript:t},isFinal:f,length:1}]; r.length=1; this.onresult({results:r}); }
  stop(){ SR.stopped=(SR.stopped||0)+1; setTimeout(()=>this.onend&&this.onend(),10); } abort(){ SR.aborted=(SR.aborted||0)+1; this.onresult=null; setTimeout(()=>this.onend&&this.onend(),10); } }
  window.webkitSpeechRecognition = SR; window.SpeechRecognition = SR; window.__SR = SR; })();`;
const NO_SR = 'delete window.SpeechRecognition; delete window.webkitSpeechRecognition;';

(async () => {
  const env = await start(); const R = reporter('chatx');
  const calls = (c, re, m) => c.mock.calls.filter((x) => (!m || x.method === m) && re.test(x.url));
  const open = async (c) => { const p = await c.newPage(); await p.goto(env.base + '/#/app/site/s1/requests', { waitUntil: 'load' }); await p.waitForSelector('form[data-form=sitechat]', { timeout: 9000 }); return p; };
  const gateway = async (p, reply = { ok: true, reply: 'تم', changed: false }) => { const seen = []; await p.route('**/functions/v1/ai-gateway', (route) => { let b = null; try { b = route.request().postDataJSON(); } catch (e) {} seen.push(b); route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify(reply) }); }); return seen; };

  // ---- the box: tools, tray, limits ----
  const cu = await context(env, { touch: true }); await cu.addInitScript(FAKE_SR);
  const p = await open(cu);
  const tools = await p.evaluate(() => ({ attach: !!document.querySelector('form[data-form=sitechat] [data-chx=attach]'), mic: !!document.querySelector('form[data-form=sitechat] [data-chx=mic]'), file: document.querySelector('input[data-chx-file]')?.accept, multi: document.querySelector('input[data-chx-file]')?.multiple, max: document.querySelector('form[data-form=sitechat] textarea').maxLength, send: document.querySelectorAll('form[data-form=sitechat] button:not([type=button])').length }));
  R.ok('the chat box has an attach-pictures button and a mic', tools.attach && tools.mic, JSON.stringify(tools));
  R.ok('the picker takes pictures only (png, jpg, webp, gif), several at once', /image\/png/.test(tools.file) && !/pdf/.test(tools.file) && tools.multi);
  R.ok('there is still exactly one send button (the tools do not submit)', tools.send === 1);
  R.ok('with no picture the text limit is the full 1500', tools.max === 1500);
  const wide = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  R.ok('no sideways scroll on a phone', wide);

  await p.setInputFiles('input[data-chx-file]', [IMG(1), IMG(2)]); await p.waitForTimeout(250);
  let st = await p.evaluate(() => ({ n: document.querySelectorAll('#sctray .chx-t').length, shown: !document.getElementById('sctray').hidden, max: document.querySelector('form[data-form=sitechat] textarea').maxLength, src: document.querySelector('#sctray img')?.src.slice(0, 5) }));
  R.ok('two pictures show as thumbnails in the tray', st.n === 2 && st.shown && st.src === 'blob:', JSON.stringify(st));
  R.ok('the text limit shrinks to leave room for their links', st.max < 1500 && st.max >= 1000, String(st.max));
  await p.click('#sctray .chx-t:first-child [data-chx=rm]'); await p.waitForTimeout(100);
  st = await p.evaluate(() => ({ n: document.querySelectorAll('#sctray .chx-t').length, max: document.querySelector('form[data-form=sitechat] textarea').maxLength }));
  R.ok('a thumbnail can be removed', st.n === 1 && st.max > 1100, JSON.stringify(st));
  await p.setInputFiles('input[data-chx-file]', [IMG(3), IMG(4), IMG(5), IMG(6)]); await p.waitForTimeout(250);
  st = await p.evaluate(() => ({ n: document.querySelectorAll('#sctray .chx-t').length, dis: document.querySelector('[data-chx=attach]').disabled, toast: document.body.innerText.includes('4') }));
  R.ok('no more than 4 pictures per message (the button locks)', st.n === 4 && st.dis, JSON.stringify(st));
  await p.evaluate(() => { while (document.querySelector('#sctray [data-chx=rm]')) document.querySelector('#sctray [data-chx=rm]').click(); });
  await p.setInputFiles('input[data-chx-file]', { name: 'menu.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(900, 1) }); await p.waitForTimeout(200);
  R.ok('a PDF (not a picture) is refused', await p.evaluate(() => document.querySelectorAll('#sctray .chx-t').length === 0));

  // ---- dictation ----
  await p.fill('form[data-form=sitechat] textarea', 'مرحبا');
  await p.click('[data-chx=mic]'); await p.waitForTimeout(90);
  let mic = await p.evaluate(() => ({ on: document.querySelector('[data-chx=mic]').classList.contains('rec'), pressed: document.querySelector('[data-chx=mic]').getAttribute('aria-pressed'), txt: document.querySelector('form[data-form=sitechat] textarea').value, status: document.getElementById('scst').textContent.trim(), lang: window.__SR.last.lang }));
  R.ok('tapping the mic starts listening and says so', mic.on && mic.pressed === 'true' && /تكلّم/.test(mic.status) && mic.lang === 'ar-SA', JSON.stringify(mic));
  R.ok('what is heard appears live after what was already typed', mic.txt === 'مرحبا غيّر لون الموقع', mic.txt);
  await p.waitForTimeout(200);
  mic = await p.evaluate(() => document.querySelector('form[data-form=sitechat] textarea').value);
  R.ok('the final phrase replaces the live one (no repeats)', mic === 'مرحبا غيّر لون الموقع إلى الأخضر', mic);
  await p.click('[data-chx=mic]'); await p.waitForTimeout(120);
  mic = await p.evaluate(() => ({ on: document.querySelector('[data-chx=mic]').classList.contains('rec'), txt: document.querySelector('form[data-form=sitechat] textarea').value, stopped: window.__SR.stopped, status: document.getElementById('scst').hidden }));
  R.ok('tapping again stops it and keeps the text for editing', !mic.on && mic.stopped === 1 && /الأخضر/.test(mic.txt) && mic.status, JSON.stringify(mic));
  await p.fill('form[data-form=sitechat] textarea', '');

  // ---- sending with a picture ----
  const seen = await gateway(p);
  await p.setInputFiles('input[data-chx-file]', [IMG(7)]); await p.waitForTimeout(200);
  await p.fill('form[data-form=sitechat] textarea', 'ضع هذه الصورة في معرض الصور');
  await p.click('form[data-form=sitechat] button:not([type=button])'); await p.waitForTimeout(1600);
  const ups = calls(cu, /storage\/v1\/object\/site-assets\//, 'POST');
  R.ok('the picture is uploaded to this site\'s own folder in site-assets (webp)', ups.length === 1 && /site-assets\/s1\/[a-z0-9]+\.webp/.test(ups[0].url), ups.map((u) => u.url).join(','));
  const g = seen[0]; const ins = g && g.instruction;
  R.ok('the request reaches the gateway once, with the text first and the link after', seen.length === 1 && ins.startsWith('ضع هذه الصورة في معرض الصور') && /\[صور مرفقة من صاحب الموقع/.test(ins), ins && ins.slice(0, 160));
  const link = (ins.match(/https:\/\/\S+?\.webp/) || [''])[0];
  R.ok('the link is a public site-assets link of this site (the only kind the gateway accepts)', /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/site-assets\/s1\/[a-z0-9]+\.webp$/.test(link), link);
  R.ok('the whole request stays within the gateway\'s 1500 characters', ins.length <= 1500, String(ins.length));
  const sent = await p.evaluate(() => ({ trayN: document.querySelectorAll('#sctray .chx-t').length, hidden: document.getElementById('sctray').hidden, box: document.querySelector('form[data-form=sitechat] textarea').value, bubble: document.querySelector('#scm .ac-b.u:last-of-type, #scm .ac-b.u')?.innerText, thumbs: [...document.querySelectorAll('#scm .ac-b.u .chx-g img')].map((i) => i.src) }));
  R.ok('after sending: the tray and the box are empty', sent.trayN === 0 && sent.hidden && sent.box === '', JSON.stringify(sent));
  R.ok('my message shows my text without the link, plus the picture', /ضع هذه الصورة/.test(sent.bubble) && !/supabase\.co/.test(sent.bubble) && sent.thumbs.length === 1 && sent.thumbs[0] === link, JSON.stringify(sent.thumbs));
  const saved = calls(cu, /rest\/v1\/websites/, 'PATCH').map((x) => x.body).find((b) => b && b.config && b.config.ai_chat);
  const um = saved && saved.config.ai_chat.find((m) => m.role === 'user' && m.imgs);
  R.ok('the saved chat keeps the text and the picture list separately', !!um && um.content === 'ضع هذه الصورة في معرض الصور' && um.imgs.length === 1 && um.imgs[0] === link, JSON.stringify(um));

  // the next message sends the history with the earlier picture, so "use the same picture" works.
  // (the mock backend does not keep PATCHed rows, so put what was saved into the site row, as the real database would)
  cu.mock.T.websites.find((w) => w.id === 's1').config.ai_chat = saved.config.ai_chat;
  await p.fill('form[data-form=sitechat] textarea', 'استخدمها أيضاً في الصفحة الرئيسية');
  await p.click('form[data-form=sitechat] button:not([type=button])'); await p.waitForTimeout(1200);
  const h = seen[1] && seen[1].history;
  R.ok('the next request carries the earlier message with its picture link in the history', seen.length === 2 && Array.isArray(h) && h.some((m) => m.role === 'user' && m.content.includes(link)), JSON.stringify(h && h.map((m) => m.content.slice(0, 60))));
  R.ok('a message with no picture carries no picture text', !/صور مرفقة/.test(seen[1].instruction) && calls(cu, /storage\/v1\/object\/site-assets\//, 'POST').length === 1);

  // ---- failures ----
  await p.setInputFiles('input[data-chx-file]', [IMG(8)]); await p.waitForTimeout(200);
  await p.fill('form[data-form=sitechat] textarea', 'نص طويل '.repeat(150));
  const long = await p.evaluate(() => document.querySelector('form[data-form=sitechat] textarea').value.length);
  R.ok('the box refuses text that would not leave room for the link', long <= 1350, String(long));
  await p.fill('form[data-form=sitechat] textarea', 'تعديل بعد فشل الرفع');
  await p.route('**/storage/v1/object/site-assets/**', (route) => route.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ message: 'boom', statusCode: '500' }) }));
  const before = seen.length;
  await p.click('form[data-form=sitechat] button:not([type=button])'); await p.waitForTimeout(1300);
  const fail = await p.evaluate(() => ({ trayN: document.querySelectorAll('#sctray .chx-t').length, box: document.querySelector('form[data-form=sitechat] textarea').value, bubbles: document.querySelectorAll('#scm .ac-b.u').length, btn: document.querySelector('form[data-form=sitechat] button:not([type=button])').disabled }));
  R.ok('if the upload fails: nothing is sent to the AI', seen.length === before);
  R.ok('…the picture goes back to the tray, my text stays, and I can retry', fail.trayN === 1 && fail.box === 'تعديل بعد فشل الرفع' && !fail.btn && fail.bubbles === 2, JSON.stringify(fail));

  // ---- helpers ----
  const util = await p.evaluate(() => ({ strip: chxStrip('غيّر اللون' + chxSuffix(['https://x.supabase.co/storage/v1/object/public/site-assets/s1/a.webp'])), plain: chxStrip('نص عادي'), nul: chxStrip(null), room0: chxRoom(0), room4: chxRoom(4), thumbs: chxThumbs(['https://evil.example/a.png', 'javascript:alert(1)', 'https://abc.supabase.co/storage/v1/object/public/site-assets/s1/a.webp"onerror="x']).length }));
  R.ok('the links are stripped from the version note and the request history list', util.strip === 'غيّر اللون' && util.plain === 'نص عادي' && util.nul === '');
  R.ok('room: 1500 with none, enough for 4 links with 4', util.room0 === 1500 && util.room4 <= 1500 - 4 * 140);
  R.ok('thumbnails only ever draw our own bucket (foreign, script and injected links are dropped)', util.thumbs === 0);

  // ---- no recogniser: the mic is simply not offered ----
  const nm = await context(env, { touch: true }); await nm.addInitScript(NO_SR);
  const q = await open(nm);
  R.ok('where the browser cannot recognise speech the mic is not shown (pictures still are)', await q.evaluate(() => !document.querySelector('[data-chx=mic]') && !!document.querySelector('[data-chx=attach]')));

  // ---- the mic stops when leaving the page, and the tray does not leak to another site ----
  await p.fill('form[data-form=sitechat] textarea', '');
  await p.click('[data-chx=mic]'); await p.waitForTimeout(80);
  await p.evaluate(() => { location.hash = '#/app/sites'; }); await p.waitForTimeout(400);
  R.ok('leaving the page cancels listening', await p.evaluate(() => window.__SR.aborted >= 1));
  await p.goto(env.base + '/#/app/site/s1/requests', { waitUntil: 'load' }); await p.waitForSelector('form[data-form=sitechat]', { timeout: 9000 }); await p.waitForTimeout(300);
  R.ok('coming back to the same site keeps the picture I had not sent yet', await p.evaluate(() => document.querySelectorAll('#sctray .chx-t').length === 1));
  R.ok('my earlier message is drawn again from the saved chat, with its picture', await p.evaluate((l) => [...document.querySelectorAll('#scm .ac-b.u .chx-g img')].some((i) => i.src === l), link));
  await p.goto(env.base + '/#/app/site/s2/requests', { waitUntil: 'load' }); await p.waitForSelector('form[data-form=sitechat]', { timeout: 9000 }); await p.waitForTimeout(300);
  R.ok('another site\'s chat opens clean (the picture never leaks across sites)', await p.evaluate(() => document.querySelectorAll('#sctray .chx-t').length === 0 && document.querySelector('form[data-form=sitechat] textarea').maxLength === 1500));

  // ---- English / dark / desktop ----
  const en = await context(env, { lang: 'en', dark: true, viewport: { width: 1280, height: 800 } }); await en.addInitScript(FAKE_SR);
  const e = await open(en);
  const ei = await e.evaluate(() => ({ attach: document.querySelector('[data-chx=attach]').getAttribute('aria-label'), mic: document.querySelector('[data-chx=mic]').getAttribute('aria-label'), over: document.documentElement.scrollWidth > innerWidth + 1 }));
  R.ok('English labels and no sideways scroll (desktop, dark)', /Attach/.test(ei.attach) && /Dictate/.test(ei.mic) && !ei.over, JSON.stringify(ei));
  await e.click('[data-chx=mic]'); await e.waitForTimeout(100);
  R.ok('English dictation uses en-US', await e.evaluate(() => window.__SR.last.lang === 'en-US'));

  // ---- the security headers must not forbid the microphone the dictation button needs ----
  for (const f of ['src/static/_headers', 'src/static/_worker.js']) {
    const rule = /microphone=\(([^)]*)\)/.exec(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', f), 'utf8'));
    R.ok(`${f}: the microphone is allowed for the site itself (dictation) and closed to every other origin`, !!rule && rule[1].trim() === 'self', rule ? rule[0] : 'no microphone rule');
  }

  for (const [n, c] of [['customer', cu], ['no-recogniser', nm], ['english', en]]) R.ok(`${n}: no console errors`, c.errors.length === 0, c.errors.slice(0, 2).join(' | '));
  await env.stop(); R.done();
})();
