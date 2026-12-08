(async function () {
  var URL0 = 'https://ppegbmqkcdwopakewetl.supabase.co';
  var sb = supabase.createClient(URL0, 'sb_publishable_5Ch9XW29qSLTxPuqvVVBnA_jjHsHtu0'), m = document.getElementById('m');
  if (!(await sb.auth.getSession()).data.session) { m.innerHTML = '<div class="card"><p>سجّل الدخول أولاً ثم ارجع لهذه الصفحة.</p><p><a class="btn" href="/#/login">دخول</a></p></div>'; return }
  m.innerHTML = '<div class="card"><h3>١. أنشئ رابطك الخاص</h3><p>الرابط مثل كلمة السر: لا ترسله لأحد.</p><p><button class="btn" id="new">إنشاء رابط</button> <button class="btn o" id="off">إلغاء الربط</button></p><div id="out"></div></div>'
    + '<div class="card"><h3>٢. في Claude</h3><p>الإعدادات ← Connectors ← إضافة موصل مخصص ← الصق الرابط.</p></div>'
    + '<div class="card"><h3>٢. في ChatGPT</h3><p>من موقع ChatGPT على الويب: فعّل Developer mode من الإعدادات، ثم أضف خادم MCP مخصصاً، الصق الرابط واختر بدون مصادقة. يحتاج اشتراكاً مدفوعاً، وقد لا تسمح بعض الباقات بالتعديل.</p></div>'
    + '<div class="card"><h3>٣. اكتب له</h3><p>«اعرض مواقعي في ابتكار» أو «سوّي لي موقعاً لمحل ملابس في ابتكار».<br>التعديلات تُحفظ مسودة، وأنت تنشرها من لوحتك.</p></div>';
  var out = document.getElementById('out');
  document.getElementById('new').onclick = async function () {
    var r = await sb.rpc('mcp_new_token');
    if (r.error) { out.textContent = 'تعذر إنشاء الرابط.'; return }
    out.innerHTML = '<code></code><button class="btn o">نسخ</button><p>يظهر مرة واحدة. إنشاء رابط جديد يلغي القديم.</p>';
    out.querySelector('code').textContent = URL0 + '/functions/v1/mcp?k=' + r.data;
    out.querySelector('button').onclick = function (e) { navigator.clipboard.writeText(out.querySelector('code').textContent).then(function () { e.target.textContent = 'تم النسخ' }) };
  };
  document.getElementById('off').onclick = async function () { var r = await sb.rpc('mcp_revoke'); out.textContent = r.error ? 'تعذر الإلغاء.' : 'أُلغي الربط.' };
})();
