(async function () {
  var m = document.getElementById('m');
  var ERR = { unauthorized: 'سجّل الدخول أولاً.', forbidden: 'هذي الصفحة لصاحب المنصة فقط.', mfa_required: 'ادخل بالتحقق بخطوتين ثم ارجع.', key_missing: 'هذا المزوّد ما فيش له مفتاح.', model_not_found: 'الموديل غير مفعّل.' };
  function note(t) { m.innerHTML = '<div class="card"><p></p><p><a class="btn" href="/#/login">دخول</a></p></div>'; m.querySelector('p').textContent = t }
  try {
    var sb = supabase.createClient('https://ppegbmqkcdwopakewetl.supabase.co', 'sb_publishable_5Ch9XW29qSLTxPuqvVVBnA_jjHsHtu0');
    if (!(await sb.auth.getSession()).data.session) return note(ERR.unauthorized);
    async function api(body) {
      var r = await sb.functions.invoke('admin-chat', { body: body });
      if (!r.error) return r.data;
      var j = {}; try { j = await r.error.context.json() } catch (e) {}
      throw new Error(ERR[j.error] || j.detail || 'تعذر الاتصال.');
    }
    var init = await api({ action: 'init' });
    if (!init.models.length) return note('ما فيش موديلات مفعّلة.');
    m.innerHTML = '<select id="model"></select><details class="card"><summary>تعليماتي للموديل (تتطبق على كل المحادثة)</summary><textarea id="ins" rows="6" maxlength="8000"></textarea><button class="btn" id="save">حفظ</button> <span id="saved"></span></details><div id="log"></div><div id="bar"><textarea id="q" rows="2" placeholder="اكتب رسالتك…"></textarea><button class="btn" id="send">إرسال</button> <button class="btn o" id="clr">محادثة جديدة</button></div>';
    var $ = function (id) { return document.getElementById(id) }, history = [];
    init.models.forEach(function (x) { $('model').add(new Option(x.label, x.id)) });
    try { var last = localStorage.getItem('ibk-model'); if (init.models.some(function (x) { return x.id === last })) $('model').value = last } catch (e) {}
    $('model').onchange = function () { try { localStorage.setItem('ibk-model', $('model').value) } catch (e) {} };
    $('ins').value = init.instructions;
    $('save').onclick = async function () { try { await api({ action: 'save', instructions: $('ins').value }); $('saved').textContent = 'تم الحفظ' } catch (e) { $('saved').textContent = e.message } };
    function bubble(cls, text) { var d = document.createElement('div'); d.className = cls; d.textContent = text; $('log').appendChild(d); d.scrollIntoView({ behavior: 'smooth', block: 'end' }); return d }
    $('clr').onclick = function () { history = []; $('log').innerHTML = '' };
    $('send').onclick = async function () {
      var text = $('q').value.trim(); if (!text) return;
      var turn = history.concat({ role: 'user', content: text }), chat = history;
      $('q').value = ''; $('send').disabled = $('clr').disabled = true; bubble('u', text); var wait = bubble('a', '…');
      try { var r = await api({ action: 'chat', model: $('model').value, messages: turn }); wait.textContent = r.text || '(رد فاضي)'; chat.push(turn[turn.length - 1], { role: 'assistant', content: r.text || '-' }) }
      catch (e) { wait.className = 'e'; wait.textContent = e.message; $('q').value = text }
      $('send').disabled = $('clr').disabled = false;
    };
  } catch (e) { note(e.message || 'تعذر التحميل.') }
})();
