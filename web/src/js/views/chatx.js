/* ==========================================================================================================
   views/chatx.js (dash chunk) — extras for the site-edit chat: attach pictures and dictate by voice.
   Pictures: shrunk to WebP in the browser, uploaded to the site's own folder in `site-assets` (the same place item and
   banner pictures go) and the links travel with the request, so the AI can place them (gallery, banner, item picture).
   The gateway only accepts links from that bucket, so a pasted outside link can never end up in a site.
   Voice: the browser's own speech recognition (Chrome, Edge, Safari) types into the box and the text stays editable
   until it is sent. No audio is recorded or stored by us; where the browser has no recogniser the mic is not shown.
   Files that are not pictures are not supported here: the AI cannot read them and nothing would use them.
   ========================================================================================================== */
Object.assign(ICP, {
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3M9 21h6',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9.5h.01',
  x: 'M6 6l12 12M18 6L6 18'
});
const CHX = { site: '', files: [], MAX: 4, rec: null, base: '' };
const CHX_RE = /\n\n\[صور مرفقة من صاحب الموقع[^\]]*\]\s*$/;
/** the links ride at the end of the request text (the gateway reads at most 1500 characters of it) */
const chxSuffix = (urls) => (urls && urls.length ? '\n\n[صور مرفقة من صاحب الموقع (استخدم الروابط كما هي): ' + urls.join(' ') + ']' : '');
const chxStrip = (s) => String(s == null ? '' : s).replace(CHX_RE, '');
/** characters left for the typed text once n pictures are attached (a link is about 140) */
const chxRoom = (n) => 1500 - (n ? 80 + n * 150 : 0);
/** links into our own site-assets bucket only (the same rule the page builder and the gateway apply) */
const chxOk = (u) => /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/site-assets\/[^\s"'()<>]+$/i.test(String(u || ''));
const chxSR = () => window.SpeechRecognition || window.webkitSpeechRecognition || null;

function chxBar(site) {
  if (CHX.site !== site) { chxStop(true); CHX.files.forEach((f) => URL.revokeObjectURL(f.pv)); CHX.files = []; CHX.site = site; }
  setTimeout(chxPaint, 0);
  return `<div class="ac-tray" id="sctray" hidden></div><div class="chx-st" id="scst" role="status" aria-live="polite" hidden></div>`;
}
/** the two small tool buttons + the hidden picker, placed beside the box */
function chxTools() {
  const mic = chxSR() ? `<button type="button" class="btn s chx-ic" data-chx="mic" aria-pressed="false" title="${esc(tt('إملاء بالصوت', 'Dictate by voice'))}" aria-label="${esc(tt('إملاء بالصوت', 'Dictate by voice'))}">${ic('mic')}</button>` : '';
  return `${mic}<button type="button" class="btn s chx-ic" data-chx="attach" title="${esc(tt('إرفاق صور', 'Attach pictures'))}" aria-label="${esc(tt('إرفاق صور', 'Attach pictures'))}">${ic('image')}</button><input type="file" hidden multiple accept="image/png,image/jpeg,image/webp,image/gif" data-chx-file>`;
}
function chxPaint() {
  const tray = document.getElementById('sctray'); if (!tray) return;
  tray.hidden = !CHX.files.length;
  tray.innerHTML = CHX.files.map((f, i) => `<span class="chx-t"><img alt="" src="${esc(f.pv)}"><button type="button" data-chx="rm" data-i="${i}" aria-label="${esc(tt('إزالة الصورة', 'Remove picture'))}">${ic('x')}</button></span>`).join('');
  const ta = document.querySelector('form[data-form="sitechat"] textarea'); if (ta) ta.maxLength = chxRoom(CHX.files.length);
  const at = document.querySelector('[data-chx="attach"]'); if (at) at.disabled = CHX.files.length >= CHX.MAX;
}
function chxSay(msg) { const s = document.getElementById('scst'); if (s) { s.textContent = msg || ''; s.hidden = !msg; } }
function chxAdd(list) {
  for (const f of list) {
    if (CHX.files.length >= CHX.MAX) { toast(tt('الحد الأقصى 4 صور في الرسالة الواحدة', 'Up to 4 pictures per message'), 1); break; }
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(f.type)) { toast(t('img_type'), 1); continue; }
    if (f.size > 12 * 1048576) { toast(t('img_big'), 1); continue; }
    CHX.files.push({ file: f, pv: URL.createObjectURL(f) });
  }
  chxPaint();
}
/** the pictures for the message being sent (the tray empties; chxBack puts them back if sending fails) */
function chxTake() { const f = CHX.files; CHX.files = []; chxPaint(); return f; }
function chxBack(f) { CHX.files = f.concat(CHX.files); chxPaint(); }
function chxDone(f) { f.forEach((x) => URL.revokeObjectURL(x.pv)); }
async function chxUpload(site, files) {
  const out = [];
  for (const f of files) out.push(await uploadAsset(site, f.file, 1600));
  return out;
}
/** small thumbnails in a sent bubble: only links into our own bucket are drawn */
function chxThumbs(list) {
  const u = (Array.isArray(list) ? list : []).filter(chxOk).slice(0, 6);
  return u.length ? `<span class="chx-g">${u.map((x) => `<a href="${esc(x)}" target="_blank" rel="noopener"><img alt="" loading="lazy" src="${esc(x)}"></a>`).join('')}</span>` : '';
}

/* ---- dictation ---- */
/** hard = drop whatever is still being recognised (sending, leaving the page); otherwise finish and keep the text */
function chxStop(hard) { const r = CHX.rec; if (!r) return; if (hard === true) r.onresult = null; try { hard === true ? r.abort() : r.stop(); } catch (e) {} }
function chxMic(btn) {
  const SR = chxSR(); const ta = document.querySelector('form[data-form="sitechat"] textarea'); if (!SR || !ta) return;
  if (CHX.rec) return chxStop();
  const r = new SR(); CHX.rec = r;
  r.lang = L === 'ar' ? 'ar-SA' : 'en-US'; r.interimResults = true; r.continuous = true; r.maxAlternatives = 1;
  CHX.base = ta.value.trim(); let fin = '';
  const room = () => ta.maxLength > 0 ? ta.maxLength : 1500;
  const show = (live) => { ta.value = [CHX.base, fin, live].filter(Boolean).join(' ').slice(0, room()); ta.dispatchEvent(new Event('input', { bubbles: true })); };
  const off = () => { CHX.rec = null; btn.classList.remove('rec'); btn.setAttribute('aria-pressed', 'false'); chxSay(''); };
  r.onresult = (ev) => {
    let live = ''; fin = '';
    for (let i = 0; i < ev.results.length; i++) { const x = ev.results[i]; if (x.isFinal) fin += (fin ? ' ' : '') + x[0].transcript.trim(); else live += x[0].transcript; }
    show(live.trim());
  };
  r.onerror = (ev) => {
    const e = ev && ev.error;
    if (e === 'not-allowed' || e === 'service-not-allowed') toast(tt('اسمح للمتصفح باستخدام المايكروفون من إعدادات الموقع، ثم جرّب. وعلى الآيفون قد لا يعمل الإملاء داخل التطبيق المثبّت: افتح الموقع في سفاري.', 'Allow the microphone for this site in the browser settings, then try again. On iPhone dictation may not work in the installed app: open the site in Safari.'), 1);
    else if (e === 'network') toast(tt('الإملاء يحتاج اتصالاً بالإنترنت', 'Dictation needs an internet connection'), 1);
    else if (e === 'audio-capture') toast(tt('لم يُعثر على مايكروفون', 'No microphone found'), 1);
  };
  r.onend = off;
  try { r.start(); btn.classList.add('rec'); btn.setAttribute('aria-pressed', 'true'); chxSay(tt('أسمعك… تكلّم الآن، واضغط المايك مرة ثانية للإيقاف', 'Listening… speak now, tap the mic again to stop')); }
  catch (e) { off(); }
}

document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-chx]'); if (!b) return;
  const k = b.dataset.chx;
  if (k === 'attach') { const i = document.querySelector('input[data-chx-file]'); if (i) i.click(); }
  else if (k === 'rm') { const f = CHX.files[+b.dataset.i]; if (f) { URL.revokeObjectURL(f.pv); CHX.files.splice(+b.dataset.i, 1); chxPaint(); } }
  else if (k === 'mic') chxMic(b);
});
document.addEventListener('change', (ev) => {
  const i = ev.target.closest && ev.target.closest('input[data-chx-file]'); if (!i) return;
  chxAdd([...i.files]); i.value = '';
});
/* leaving the chat page (or sending) stops the microphone */
addEventListener('hashchange', () => chxStop(true));
