(async function () {
  var sb = supabase.createClient('https://ppegbmqkcdwopakewetl.supabase.co', 'sb_publishable_5Ch9XW29qSLTxPuqvVVBnA_jjHsHtu0');
  var m = document.getElementById('m');
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';' }) }
  var session = (await sb.auth.getSession()).data.session;
  if (!session) { m.innerHTML = '<div class="card"><p>سجّل الدخول أولاً ثم ارجع لهذه الصفحة.</p><p><a class="btn" href="/#/login">دخول</a></p></div>'; return }
  var STEPS = [['view', 'دخل الموقع'], ['item_view', 'شاهد منتجاً'], ['add_to_cart', 'أضاف للسلة'], ['checkout_start', 'بدأ إتمام الطلب'], ['order_sent', 'أكمل الطلب']];
  var ERR = { site_limit_reached: 'وصلت لحد المواقع في باقتك.', external_needs_https: 'الرابط يجب أن يبدأ بـ https://' };
  var sites = [], current = null;
  async function load() {
    var r = await sb.from('websites').select('id,name,url').eq('site_type', 'external').eq('owner_id', session.user.id).order('created_at');
    if (r.error) throw r.error;
    sites = r.data; current = sites.filter(function (s) { return current && s.id === current.id })[0] || sites[0] || null;
    await draw();
  }
  async function stats(id) {
    var since = new Date(Date.now() - 7 * 864e5).toISOString(), rows = [];
    for (var from = 0; from < 10000; from += 1000) {
      var r = await sb.from('site_events').select('event,item,session,visitor').eq('website_id', id).gte('created_at', since).order('id', { ascending: false }).range(from, from + 999);
      if (r.error) throw r.error;
      rows = rows.concat(r.data); if (r.data.length < 1000) break;
    }
    var by = {}, items = {};
    STEPS.forEach(function (s) { by[s[0]] = new Set() });
    rows.forEach(function (e) {
      var who = e.session || e.visitor; if (by[e.event]) by[e.event].add(who);
      if (e.item && (e.event === 'item_view' || e.event === 'add_to_cart')) { var it = items[e.item] || (items[e.item] = { item_view: new Set(), add_to_cart: new Set() }); it[e.event].add(who) }
    });
    if (!rows.length) return '';
    var top = Math.max(1, by.view.size);
    var funnel = STEPS.map(function (s) { var n = by[s[0]].size; return '<p>' + s[1] + ': <b>' + n + '</b></p><div class="bar"><i style="width:' + Math.min(100, n / top * 100) + '%"></i></div>' }).join('');
    var list = Object.keys(items).sort(function (a, b) { return items[b].item_view.size - items[a].item_view.size }).slice(0, 20)
      .map(function (k) { return '<tr><td>' + esc(k) + '</td><td>' + items[k].item_view.size + '</td><td>' + items[k].add_to_cart.size + '</td></tr>' }).join('');
    return '<h2>رحلة الزبون (آخر ٧ أيام' + (rows.length >= 10000 ? '، آخر ١٠٬٠٠٠ حدث فقط' : '') + ')</h2><div class="card">' + funnel + '</div>'
      + (list ? '<h2>المنتجات</h2><div class="card"><table><tr><th>المنتج</th><th>شاهده</th><th>أضافه</th></tr>' + list + '</table></div>' : '');
  }
  async function draw() {
    var html = '<h2>اربط موقعك</h2><form class="card" id="f" novalidate><ol class="steps"><li>اكتب رابط موقعك</li><li>اضغط «ربط»</li><li>خلاص، نراقبه لك</li></ol><input name="url" dir="ltr" inputmode="url" autocapitalize="none" autocorrect="off" placeholder="yourstore.com" required><button class="btn">ربط</button><p id="err"></p></form>';
    if (current) {
      var tag = '<script src="' + location.origin + '/connect.js" data-site="' + current.id + '" defer></' + 'script>';
      html += '<h2>مواقعك المربوطة</h2><select id="sel">' + sites.map(function (s) { return '<option value="' + s.id + '"' + (s.id === current.id ? ' selected' : '') + '>' + esc(s.name) + ' — ' + esc(s.url) + '</option>' }).join('') + '</select>'
        + '<div class="card"><p>✅ <b>موقعك مربوط</b>، ومراقبة توقفه شغالة بدون أي تركيب.</p><p id="up"></p></div>'
        + await stats(current.id)
        + '<details class="card"><summary><b>اختياري:</b> تبي تشوف زوارك ومنتجاتك؟</summary><p>هذي بس تحتاج تركيب مرة وحدة داخل موقعك.</p><p><button class="btn" id="wp">ووردبريس: حمّل الإضافة</button> <button class="btn o" id="wa">أرسله لمن صمم موقعك</button></p>'
        + '<p>ووردبريس: إضافات ← أضف جديد ← رفع إضافة ← اختر الملف ← فعّل.<br>شوبيفاي: المتجر الإلكتروني ← القوالب ← تعديل الكود ← theme.liquid ← الصق السطر قبل &lt;/head&gt;.</p>'
        + '<code>' + esc(tag) + '</code><button class="btn o" id="copy">نسخ</button> <button class="btn o" id="chk">تحقق من الربط</button><p id="res"></p></details>';
    }
    m.innerHTML = html;
    document.getElementById('f').onsubmit = async function (ev) {
      ev.preventDefault(); var f = ev.target, b = f.querySelector('button'); b.disabled = true;
      var u, raw = f.elements.url.value.trim().replace(/^(https?:\/\/)?/i, 'https://');
      try { u = new URL(raw) } catch (e) {}
      if (!u || !/\.[^.]{2,}$/.test(u.hostname) || u.username) { b.disabled = false; document.getElementById('err').textContent = 'اكتب رابط صحيح، مثل yourstore.com'; return }
      var same = sites.filter(function (s) { try { return new URL(s.url).host === u.host } catch (e) { return false } })[0];
      if (same) { current = same; draw().catch(fail); return }
      var r = await sb.from('websites').insert({ owner_id: session.user.id, name: u.hostname.replace(/^www\./, '').slice(0, 80), url: u.href, site_type: 'external', status: 'published' }).select('id').single();
      b.disabled = false;
      if (r.error) { document.getElementById('err').textContent = ERR[r.error.message] || 'تعذر الربط، حاول مرة أخرى.'; return }
      current = r.data; load().catch(fail);
    };
    if (current) {
      sb.from('uptime_checks').select('ok').eq('website_id', current.id).order('checked_at', { ascending: false }).limit(1).then(function (r) {
        var el = document.getElementById('up'), x = r && r.data && r.data[0];
        if (el) el.textContent = x ? (x.ok ? '🟢 آخر فحص: الموقع شغال' : '🔴 آخر فحص: الموقع ما ردّش') : 'أول فحص يظهر هنا بعد قليل.';
      });
      document.getElementById('sel').onchange = function (e) { current = sites.filter(function (s) { return s.id === e.target.value })[0]; draw().catch(fail) };
      var line = m.querySelector('code').textContent;
      document.getElementById('wa').onclick = function () { window.open('https://wa.me/?text=' + encodeURIComponent('من فضلك ضع هذا السطر قبل </head> في كل صفحات موقعي:\n' + line), '_blank', 'noopener') };
      document.getElementById('wp').onclick = function () {
        var php = "<?php\n/* Plugin Name: IBTIKAR Connect\n * Version: 1.0 */\nif (!defined('ABSPATH')) exit;\nadd_action('wp_enqueue_scripts', function () { wp_enqueue_script('ibtikar-connect', '" + location.origin + "/connect.js', array(), null, false); });\n"
          + "add_filter('script_loader_tag', function ($t, $h) { return $h === 'ibtikar-connect' ? str_replace(' src=', ' defer data-site=\"" + current.id + "\" src=', $t) : $t; }, 10, 2);\n";
        var zip = fflate.zipSync({ 'ibtikar-connect/ibtikar-connect.php': fflate.strToU8(php) });
        var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([zip], { type: 'application/zip' })); a.download = 'ibtikar-connect.zip'; a.click();
      };
      document.getElementById('chk').onclick = async function () {
        var r = await sb.from('site_events').select('id').eq('website_id', current.id).range(0, 0);
        document.getElementById('res').textContent = r.error ? 'تعذر التحقق.' : r.data.length ? '✅ الربط يعمل' : 'لم تصل زيارة بعد. افتح موقعك ثم أعد التحقق.';
      };
      document.getElementById('copy').onclick = function (e) { navigator.clipboard.writeText(m.querySelector('code').textContent).then(function () { e.target.textContent = 'تم النسخ' }) };
    }
  }
  function fail() { m.innerHTML = '<div class="card"><p>تعذر تحميل البيانات. تحقق من الاتصال ثم أعد فتح الصفحة.</p></div>' }
  load().catch(fail);
})();
