(async function () {
  var m = document.getElementById('m');
  function show(html) { m.innerHTML = '<div class="card">' + html + '</div>' }
  var TYPES = [
    ['support', '🎫', 'تذكرة دعم', 'محتاج مساعدة في شن؟'],
    ['complaint', '📣', 'شكوى', 'احكيلنا شن اللي ما عجبكش.'],
    ['platform_bug', '🛠️', 'مشكلة تقنية', 'شن صار معاك، وين كنت وعلى شن ضغطت.'],
    ['suggestion', '💡', 'اقتراح', 'شن تتمنى نضيفوه؟']
  ];
  var ST = { open: 'جديدة', in_progress: 'قيد المعالجة', waiting_customer: 'في انتظار ردك', resolved: 'تم الحل', closed: 'مغلقة' };
  try {
    var sb = supabase.createClient('https://ppegbmqkcdwopakewetl.supabase.co', 'sb_publishable_5Ch9XW29qSLTxPuqvVVBnA_jjHsHtu0');
    var session = (await sb.auth.getSession()).data.session;
    if (!session) return show('<p>سجّل الدخول أولاً ثم ارجع لهذه الصفحة.</p><p><a class="btn" href="/#/login">دخول</a></p>');
    var kind = TYPES[0], ticket = null;
    m.innerHTML = '<div class="types">' + TYPES.map(function (t, i) { return '<button type="button" data-i="' + i + '" aria-pressed="' + (i === 0) + '"><span>' + t[1] + '</span>' + t[2] + '</button>' }).join('') +
      '</div><form class="card" id="f"><p id="hint">' + kind[3] + '</p><input name="subject" required minlength="3" maxlength="90" placeholder="عنوان قصير"><textarea name="body" rows="5" required minlength="5" maxlength="2000" placeholder="التفاصيل"></textarea><button class="btn">إرسال</button><p id="err" role="alert"></p></form><h2>طلباتي</h2><div id="list"><div class="sk"></div></div>';
    var f = document.getElementById('f'), err = document.getElementById('err');
    m.querySelector('.types').onclick = function (ev) {
      var b = ev.target.closest('button'); if (!b) return;
      kind = TYPES[b.dataset.i]; ticket = null; document.getElementById('hint').textContent = kind[3];
      m.querySelectorAll('.types button').forEach(function (x) { x.setAttribute('aria-pressed', x === b) });
    };
    async function list() {
      var box = document.getElementById('list');
      var r = await sb.from('support_tickets').select('id,subject,status').eq('user_id', session.user.id).order('created_at', { ascending: false }).limit(10);
      box.textContent = '';
      if (r.error) { box.textContent = 'تعذر تحميل طلباتك.'; return }
      if (!r.data.length) { box.textContent = 'ما عندكش طلبات لين توا.'; return }
      r.data.forEach(function (t) {
        var a = document.createElement('a'), s = document.createElement('span'), badge = document.createElement('i');
        a.className = 'card tk'; a.href = '/#/app/support'; s.textContent = t.subject; badge.textContent = ST[t.status] || t.status; badge.className = 'st-' + t.status;
        a.append(s, badge); box.appendChild(a);
      });
    }
    f.onsubmit = async function (ev) {
      ev.preventDefault();
      var b = f.querySelector('button'), subject = f.elements.subject.value.trim(), text = f.elements.body.value.trim();
      if (subject.length < 3 || text.length < 5) { err.textContent = 'اكتب عنوان وتفاصيل أوضح شوية.'; return }
      b.disabled = true; b.textContent = 'جارٍ الإرسال…'; err.textContent = '';
      try {
        if (!ticket) {
          var t = await sb.from('support_tickets').insert({ user_id: session.user.id, subject: (kind[2] + ': ' + subject).slice(0, 120), category: kind[0] }).select('id').single();
          if (t.error) throw t.error; ticket = t.data.id;
        }
        var r = await sb.from('ticket_messages').insert({ ticket_id: ticket, author_id: session.user.id, body: text + (kind[0] === 'platform_bug' ? '\n\n— الجهاز: ' + navigator.userAgent.slice(0, 200) : '') });
        if (r.error) throw r.error;
        ticket = null; f.reset(); err.textContent = '✅ وصلنا طلبك. تلقى حالته تحت.'; list();
      } catch (e) { err.textContent = 'ما انبعثش الطلب، تأكد من الاتصال وحاول مرة ثانية.' }
      b.disabled = false; b.textContent = 'إرسال';
    };
    list();
  } catch (e) { show('<p>تعذر التحميل. تأكد من الاتصال وأعد فتح الصفحة.</p>') }
})();
