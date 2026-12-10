async function uxInit() {
  if (window.__uxOn) return;
  window.__uxOn = 1;
  // invalid form fields shake once
  addEventListener(
    'invalid',
    (e) => {
      const a = e.target;
      a.classList.remove('shk');
      a.offsetWidth;
      a.classList.add('shk');
      setTimeout(() => a.classList.remove('shk'), 450);
    },
    true,
  );
  // Ctrl/Cmd + K opens the command palette
  addEventListener('keydown', (e) => {
    (e.ctrlKey || e.metaKey) && !e.altKey && (e.key || '').toLowerCase() === 'k' && (e.preventDefault(), ibkPalette());
  });
  // password strength meter on sign-up / reset forms
  const r = (e) => e && e.name === 'pass' && e.form && /^(signup|reset|password)$/.test(e.form.dataset.form || '');
  addEventListener('input', (e) => { r(e.target) && pwMeter(e.target).catch(() => {}); }, true);
  addEventListener('change', (e) => { r(e.target) && pwMeter(e.target, 1).catch(() => {}); }, true);
}
async function uxAfter(n) {
  if (!n) return;
  uxAcct(n).catch(() => {});
  uxOAuth(n).catch(() => {});
}
function ux9L() {
  T.ar.a2_t ||
    (Object.assign(T.ar, {
      login_cooldown: "محاولات دخول كثيرة. انتظر قليلاً قبل المحاولة من جديد",
      cool_wait: "يمكنك المحاولة بعد {n} ثانية",
      mfa_t: "التحقق بخطوتين",
      mfa_d: "أدخل الرمز المكوّن من 6 أرقام من تطبيق المصادقة",
      mfa_bad: "الرمز غير صحيح، حاول مرة أخرى",
      mfa_cancel: "أُلغي تسجيل الدخول",
      mfa_locked: "تعذّر التحقق. سجّل الدخول من جديد",
      oauth_or: "أو تابع باستخدام",
      oauth_google: "المتابعة بحساب Google",
      oauth_apple: "المتابعة بحساب Apple",
      oauth_fail: "تعذّر الدخول عبر هذا الحساب، حاول بطريقة أخرى",
      idw_t: "ستُغلق جلستك لعدم النشاط خلال",
      idw_stay: "البقاء متصلاً",
      a2_t: "أمان الحساب",
      a2_score: "درجة الأمان",
      a2_email: "البريد الإلكتروني مؤكَّد",
      a2_2fa: "التحقق بخطوتين",
      a2_dev: "مراجعة الأجهزة (آخر 30 يوماً)",
      a2_on: "مفعّل",
      a2_off: "غير مفعّل",
      a2_enable: "تفعيل التحقق بخطوتين",
      a2_disable: "إيقاف التحقق بخطوتين",
      a2_scan: "امسح الرمز بتطبيق المصادقة (Google Authenticator أو غيره) ثم أدخل الرمز المكوّن من 6 أرقام",
      a2_verify: "تأكيد التفعيل",
      a2_done: "تم تفعيل التحقق بخطوتين",
      a2_off_q: "إيقاف التحقق بخطوتين؟ سيصبح حسابك أقل حماية.",
      a2_off_ok: "تم إيقاف التحقق بخطوتين",
      a2_others: "تسجيل الخروج من الأجهزة الأخرى",
      a2_others_q: "سيتم تسجيل خروجك من كل الأجهزة الأخرى وتبقى هذه الجلسة. متابعة؟",
      a2_others_ok: "تم تسجيل الخروج من الأجهزة الأخرى",
      a2_code_bad: "أدخل رمزاً من 6 أرقام",
      a2_hint: "ننصح بتفعيل التحقق بخطوتين: حتى لو سُرقت كلمة المرور لن يستطيع أحد الدخول بدون هاتفك.",
    }),
    Object.assign(T.en, {
      login_cooldown: "Too many sign-in attempts. Wait a moment before trying again",
      cool_wait: "You can try again in {n} s",
      mfa_t: "Two-step verification",
      mfa_d: "Enter the 6-digit code from your authenticator app",
      mfa_bad: "Wrong code, try again",
      mfa_cancel: "Sign-in cancelled",
      mfa_locked: "Could not verify. Sign in again",
      oauth_or: "Or continue with",
      oauth_google: "Continue with Google",
      oauth_apple: "Continue with Apple",
      oauth_fail: "Could not sign in with this account, try another way",
      idw_t: "Your session will close due to inactivity in",
      idw_stay: "Stay signed in",
      a2_t: "Account security",
      a2_score: "Security score",
      a2_email: "Email confirmed",
      a2_2fa: "Two-step verification",
      a2_dev: "Device review (last 30 days)",
      a2_on: "On",
      a2_off: "Off",
      a2_enable: "Turn on two-step verification",
      a2_disable: "Turn off two-step verification",
      a2_scan: "Scan the code with an authenticator app (Google Authenticator or similar), then enter the 6-digit code",
      a2_verify: "Confirm and turn on",
      a2_done: "Two-step verification is on",
      a2_off_q: "Turn off two-step verification? Your account will be less protected.",
      a2_off_ok: "Two-step verification is off",
      a2_others: "Sign out of other devices",
      a2_others_q: "You will be signed out everywhere else; this session stays. Continue?",
      a2_others_ok: "Signed out of other devices",
      a2_code_bad: "Enter a 6-digit code",
      a2_hint: "We recommend two-step verification: even if your password is stolen, nobody can sign in without your phone.",
    }));
}
/* dialog / security styles formerly injected from here now live in the main stylesheet (ported.css) */
function ux9css() {}

/* The old letter-by-letter text animation (ltRun/ltHover) was removed: it split every heading into per-letter nodes and
   was one of the main reasons the app felt heavy. These stubs keep old call sites working. */
const ltRun = () => {},
  ltHover = ltRun;

async function uxLogin(n, o) {
  (ux9L(), ux9css());
  const r = "ibk-lf",
    e = Date.now();
  let a = {};
  try {
    a = JSON.parse(sessionStorage.getItem(r) || "{}");
  } catch {}
  if (n === "pre") {
    const i = Math.ceil(((a.until || 0) - e) / 1e3);
    return (i > 0 && uxCool(i, o), i > 0 ? i : 0);
  }
  if (n === "fail") {
    if (((a.n = (a.n || 0) + 1), a.n >= 3)) {
      const i = Math.min(300, 5 * 2 ** (a.n - 3));
      ((a.until = e + i * 1e3), uxCool(i, o));
    }
    try {
      sessionStorage.setItem(r, JSON.stringify(a));
    } catch {}
    return;
  }
  if (n === "ok") {
    try {
      sessionStorage.removeItem(r);
    } catch {}
    const i = o && o.querySelector("button:not([type=button])");
    i &&
      (i.classList.remove("ld"),
      i.classList.add("ok"),
      await new Promise((s) => setTimeout(s, matchMedia("(prefers-reduced-motion:reduce)").matches ? 0 : 480)));
    return;
  }
  if (n === "mfa") {
    const i = (await sb.auth.mfa.getAuthenticatorAssuranceLevel()).data || {};
    if (i.nextLevel !== "aal2" || i.currentLevel === "aal2") return;
    const s = ((await sb.auth.mfa.listFactors()).data || {}).totp || [],
      c = s.find((d) => d.status === "verified");
    if (!c) return;
    for (let d = 0; d < 5; d++) {
      const f = await ibkDlg({ kind: "prompt", code: 1, ic: "🔐", title: t("mfa_t"), msg: d ? t("mfa_bad") : t("mfa_d"), def: "" });
      if (f === null) {
        try {
          await sb.auth.signOut();
        } catch {}
        throw new Error("mfa_cancel");
      }
      if (!/^\d{6}$/.test(String(f).trim())) continue;
      const h = await sb.auth.mfa.challenge({ factorId: c.id });
      if (h.error) throw h.error;
      if (!(await sb.auth.mfa.verify({ factorId: c.id, challengeId: h.data.id, code: String(f).trim() })).error) return;
    }
    try {
      await sb.auth.signOut();
    } catch {}
    throw new Error("mfa_locked");
  }
}
function uxCool(n, o) {
  const r = o && o.querySelector("button:not([type=button])");
  if (!o) return;
  let e = o.querySelector(".cool");
  e || ((e = document.createElement("div")), (e.className = "cool"), e.setAttribute("role", "status"), o.append(e));
  const a = Date.now() + n * 1e3,
    i = () => {
      const s = Math.ceil((a - Date.now()) / 1e3);
      if (s <= 0) {
        (e.remove(), r && (r.disabled = !1));
        return;
      }
      ((e.textContent = t("login_cooldown") + " — " + t("cool_wait").replace("{n}", s)), r && (r.disabled = !0), setTimeout(i, 1e3));
    };
  setTimeout(i, 40);
}
async function uxIdle(n) {
  if (document.getElementById("idw")) return;
  (ux9L(), ux9css());
  const o = document.createElement("div");
  ((o.id = "idw"),
    (o.className = "idw"),
    o.setAttribute("role", "alertdialog"),
    o.setAttribute("aria-live", "assertive"),
    (o.innerHTML = `<span>${esc(t("idw_t"))}</span><b>0:00</b><button type="button" class="btn p sm">${esc(t("idw_stay"))}</button>`),
    document.body.append(o));
  const r = Date.now() + n,
    e = o.querySelector("b"),
    a = () => {
      try {
        localStorage.setItem("ibk-act", String(Date.now()));
      } catch {}
      (clearInterval(i), o.remove());
    },
    i = setInterval(() => {
      const s = Math.max(0, Math.ceil((r - Date.now()) / 1e3));
      e.textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
      let c = 0;
      try {
        c = +localStorage.getItem("ibk-act") || 0;
      } catch {}
      (s <= 0 || c > r - n + 2e3) && (clearInterval(i), o.remove());
    }, 500);
  ((o.querySelector("button").onclick = a), o.querySelector("button").focus());
}
async function uxOAuth(n) {
  const o = {
      google:
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.5c2.1-1.9 3.4-4.7 3.4-8z"/><path fill="#34A853" d="M12 23c3 0 5.4-1 7.2-2.7l-3.5-2.7c-1 .7-2.2 1-3.7 1-2.8 0-5.2-1.9-6-4.5H2.4v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M6 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.4a11 11 0 0 0 0 9.8z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3 .6 4.2 1.6l3.1-3.1A11 11 0 0 0 2.4 7.1L6 9.9c.8-2.6 3.200-4.500 6-4.500z"/></svg>',
      apple:
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.4 12.7c0-2.500 2-3.700 2.100-3.800-1.200-1.700-3-1.900-3.600-1.900-1.500-.2-3 .9-3.800.9s-2-.9-3.300-.9A4.900 4.900 0 0 0 3.600 10c-1.800 3.100-.5 7.700 1.300 10.200.9 1.200 1.900 2.600 3.200 2.500 1.300-.1 1.800-.8 3.300-.8s2 .8 3.300.8 2.200-1.200 3.100-2.400a11 11 0 0 0 1.400-2.900 4.500 4.500 0 0 1-2.800-4.200zM14 5.200A4.500 4.500 0 0 0 15 2a4.600 4.600 0 0 0-3 1.600 4.300 4.300 0 0 0-1.100 3.100A3.800 3.800 0 0 0 14 5.200z"/></svg>',
    },
    r = n && n.querySelector('form[data-form="login"],form[data-form="signup"]');
  if (!r || r.parentNode.querySelector(".oauth")) return;
  let e = null;
  if (uxOAuth.c) e = uxOAuth.c;
  else {
    try {
      const s = await fetch(SB_URL + "/auth/v1/settings", { headers: { apikey: SB_KEY } });
      e = s.ok ? (await s.json()).external || {} : {};
    } catch {
      e = {};
    }
    uxOAuth.c = e;
  }
  const a = ["google", "apple"].filter((s) => e[s]);
  if (!a.length || !r.isConnected || r.parentNode.querySelector(".oauth")) return;
  (ux9L(), ux9css());
  const i = document.createElement("div");
  ((i.className = "oauth"),
    (i.innerHTML =
      `<div class="sep">${esc(t("oauth_or"))}</div>` +
      a
        .map((s) => `<button type="button" class="btn s lg" data-act="acct_oauth" data-p="${s}">${o[s]}${esc(t("oauth_" + s))}</button>`)
        .join("")),
    r.after(i));
}
async function uxAcct(n) {
  const o = n && n.querySelector("#acctSec");
  if (!o) return;
  (ux9L(), ux9css());
  let r = [];
  try {
    r = ((await sb.auth.mfa.listFactors()).data || {}).totp || [];
  } catch {}
  if (!o.isConnected) return;
  const e = r.some((f) => f.status === "verified"),
    a = !!(me && (me.email_confirmed_at || me.confirmed_at));
  let i = 0;
  try {
    i = Date.now() - (+localStorage.getItem("ibk-others") || 0) < 30 * 864e5;
  } catch {}
  const s = (a ? 25 : 0) + (e ? 55 : 0) + (i ? 20 : 0),
    c = s >= 80 ? "ok" : s >= 50 ? "wa" : "er",
    d = (f, h) =>
      `<li><i class="${h ? "ok" : "er"}">${h ? "✓" : "✕"}</i><span>${esc(t(f))}</span><span class="chip ${h ? "ok" : "er"}">${t(h ? "a2_on" : "a2_off")}</span></li>`;
  ((o.innerHTML = `<div class="a2"><div class="a2r"><svg viewBox="0 0 76 76"><circle class="t" cx="38" cy="38" r="31" pathLength="100"/><circle class="v" cx="38" cy="38" r="31" pathLength="100" stroke-dasharray="0 100" style="stroke:var(--${c})"/></svg><b>${s}</b></div><h3 style="margin:0">${esc(t("a2_t"))}</h3><small style="color:var(--tx2)">${esc(t("a2_score"))} / 100</small></div>
  <ul class="a2l">${d("a2_email", a)}${d("a2_2fa", e)}${d("a2_dev", i)}</ul>
  ${e ? "" : `<p style="font-size:13px;color:var(--tx2);margin:8px 0">${esc(t("a2_hint"))}</p>`}
  <div class="row2" style="flex-wrap:wrap;gap:8px;margin-top:10px">${e ? `<button type="button" class="btn s" data-act="acct2fa_off" data-f="${esc(r.find((f) => f.status === "verified").id)}">${esc(t("a2_disable"))}</button>` : `<button type="button" class="btn p" data-act="acct2fa">${esc(t("a2_enable"))}</button>`}<button type="button" class="btn s" data-act="acctothers">${esc(t("a2_others"))}</button></div><div id="a2e"></div>`),
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const f = o.querySelector(".a2r .v");
        f && f.setAttribute("stroke-dasharray", s + " 100");
      }),
    ));
}
async function uxAcctAct(n, o) {
  if ((ux9L(), n === "acct_oauth")) {
    try {
      sessionStorage.setItem("ibk_oauth", "1");
    } catch {}
    if ((await sb.auth.signInWithOAuth({ provider: o.dataset.p, options: { redirectTo: location.origin + location.pathname } })).error)
      throw new Error("oauth_fail");
    return;
  }
  const r = $("#acctSec");
  if (!r) return;
  const e = () => uxAcct(r.parentNode);
  if (n === "acct2fa") {
    try {
      const d = (await sb.auth.mfa.listFactors()).data || {};
      for (const f of d.all || []) f.factor_type === "totp" && f.status !== "verified" && (await sb.auth.mfa.unenroll({ factorId: f.id }));
    } catch {}
    const a = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "IBTIKAR " + new Date().toISOString() });
    if (a.error) throw a.error;
    const i = a.data,
      s = $("#a2e");
    s.innerHTML = `<div class="a2q"><p style="margin:0;color:var(--tx2);font-size:13.5px">${esc(t("a2_scan"))}</p><img alt="QR" src="${esc(i.totp.qr_code)}"><small dir="ltr" class="secmono" style="word-break:break-all">${esc(i.totp.secret)}</small><input id="a2c" inputmode="numeric" maxlength="6" autocomplete="one-time-code" dir="ltr" placeholder="000000"><button type="button" class="btn p" data-act="acct2fa_ok" data-f="${esc(i.id)}">${esc(t("a2_verify"))}</button></div>`;
    const c = $("#a2c");
    c && c.focus();
    return;
  }
  if (n === "acct2fa_ok") {
    const a = (($("#a2c") || {}).value || "").replace(/\D/g, "");
    if (a.length !== 6) throw new Error(t("a2_code_bad"));
    const i = await sb.auth.mfa.challenge({ factorId: o.dataset.f });
    if (i.error) throw i.error;
    const s = await sb.auth.mfa.verify({ factorId: o.dataset.f, challengeId: i.data.id, code: a });
    if (s.error) throw s.error;
    return (toast(t("a2_done")), e());
  }
  if (n === "acct2fa_off") {
    if (!(await ibkAsk(t("a2_off_q"), o))) return;
    const a = await sb.auth.mfa.unenroll({ factorId: o.dataset.f });
    if (a.error) throw a.error;
    return (toast(t("a2_off_ok")), e());
  }
  if (n === "acctothers") {
    if (!(await ibkAsk(t("a2_others_q"), o))) return;
    const a = await sb.auth.signOut({ scope: "others" });
    if (a && a.error) throw a.error;
    try {
      localStorage.setItem("ibk-others", String(Date.now()));
    } catch {}
    return (toast(t("a2_others_ok")), e());
  }
}
function ibkDlg(n) {
  return new Promise((o) => {
    const r = document.activeElement,
      e = document.createElement("div"),
      a = n.kind === "prompt",
      i = "d" + (Date.now() % 1e6);
    e.className = "dlg-bg";
    const s =
      n.btn &&
      (n.btn.classList.contains("d") || /del|rm|reject|void|reset|cancel|unpublish/.test((n.btn.dataset && n.btn.dataset.act) || ""));
    ((e.innerHTML = `<div class="dlg${s ? " dlg-d" : ""}" role="alertdialog" aria-modal="true" aria-labelledby="${i}t" aria-describedby="${i}m"><div class="dlg-ic" aria-hidden="true">${n.ic || (a ? "✎" : "!")}</div><h3 id="${i}t">${esc(n.title || t(a ? "ux_input_t" : "ux_confirm_t"))}</h3><p id="${i}m">${esc(n.msg)}</p>${a ? `<input class="dlg-in" value="${esc(n.def == null ? "" : n.def)}" ${n.code ? 'inputmode="numeric" maxlength="6" autocomplete="one-time-code" dir="ltr" placeholder="000000" style="text-align:center;letter-spacing:6px;font-size:20px"' : 'autocomplete="off"'}>` : ""}<div class="dlg-a"><button class="btn s" data-d="0" type="button">${t("ux_cancel")}</button><button class="btn p" data-d="1" type="button">${t("ux_ok")}</button></div></div>`),
      document.body.append(e),
      ltRun(e.querySelector(".dlg"), 1));
    const c = e.querySelector("input"),
      d = e.querySelector('[data-d="1"]');
    let f = !1;
    const h = (l) => {
        f ||
          ((f = !0),
          document.removeEventListener("keydown", p, !0),
          e.classList.add("out"),
          setTimeout(() => {
            e.remove();
            try {
              r && r.isConnected && r.focus && r.focus();
            } catch {}
          }, 180),
          n.btn && (l === !1 || l === null) && (n.btn.disabled = !1),
          o(l));
      },
      p = (l) => {
        if (l.key === "Escape") (l.preventDefault(), l.stopPropagation(), h(a ? null : !1));
        else if (l.key === "Enter" && l.target !== e.querySelector('[data-d="0"]')) (l.preventDefault(), h(a ? c.value : !0));
        else if (l.key === "Tab") {
          const m = [...e.querySelectorAll("input,button")],
            g = m.indexOf(document.activeElement);
          (l.preventDefault(), m[(g + (l.shiftKey ? m.length - 1 : 1)) % m.length].focus());
        }
      };
    (document.addEventListener("keydown", p, !0),
      e.addEventListener("click", (l) => {
        const m = l.target.closest("[data-d]");
        m ? h(m.dataset.d === "1" ? (a ? c.value : !0) : a ? null : !1) : l.target === e && h(a ? null : !1);
      }),
      (c || d).focus(),
      c && c.select());
  });
}
async function ibkAsk(n, o) {
  if (window.__ibkNative) {
    const r = window.confirm(n);
    return (!r && o && (o.disabled = !1), r);
  }
  return ibkDlg({ kind: "confirm", msg: n, btn: o });
}
async function ibkPrompt(n, o, r) {
  if (window.__ibkNative) {
    const e = window.prompt(n, o ?? "");
    return (e === null && r && (r.disabled = !1), e);
  }
  return ibkDlg({ kind: "prompt", msg: n, def: o, btn: r });
}
async function ibkPalette() {
  if ($("#ck")) return;
  const n = document.activeElement,
    o = document.createElement("div"),
    r = !!(me && prof);
  ((o.id = "ck"), (o.className = "dlg-bg ck-bg"));
  const e = new Set(),
    a = [],
    i = (u, v, b, _) => {
      !u || e.has(u) || !v || (e.add(u), a.push({ h: u, n: v, k: b, i: _ || ICH[u] || "arrow" }));
    };
  (document.querySelectorAll("#drawer a.dr-i,#pubdr a.dr-i").forEach((u) => i(u.getAttribute("href"), u.textContent.trim(), t("ux_pages"))),
    a.length ||
      [
        ["#/", t("home")],
        ["#/pricing", t("pricing")],
        ["#/apps", t("apps")],
      ].forEach(([u, v]) => i(u, v, t("ux_pages"))));
  const s = [
    { n: t("ux_theme"), k: t("ux_actions"), i: "moon", f: () => document.querySelector("[data-act=theme]").click() },
    { n: t("ux_lang"), k: t("ux_actions"), i: "globe", f: () => $("#langbtn").click() },
  ];
  r && s.push({ n: t("logout"), k: t("ux_actions"), i: "logout", f: () => document.querySelector("[data-act=logout]").click() });
  const c = [...a, ...s];
  let d = 0,
    f = [];
  ((o.innerHTML = `<div class="ck" role="dialog" aria-modal="true" aria-label="${esc(t("ux_search_ph"))}"><div class="ck-in">${ic("search")}<input id="cki" placeholder="${esc(t("ux_search_ph"))}" autocomplete="off" role="combobox" aria-expanded="true" aria-controls="ckl"><kbd>Esc</kbd></div><div class="ck-l" id="ckl" role="listbox"></div><div class="ck-f"><span><kbd>↑</kbd> <kbd>↓</kbd> ${t("ux_hint_nav")}</span><span><kbd>↵</kbd> ${t("ux_hint_open")}</span></div></div>`),
    document.body.append(o));
  const h = $("#cki"),
    p = $("#ckl"),
    l = (u) => String(u || "").toLowerCase(),
    m = () => {
      const u = l(h.value).trim(),
        v = [...c, ...f.map((y) => ({ h: "#/app/site/" + y.id, n: y.name, k: t("ux_sites"), i: "globe" }))],
        b = u ? v.filter((y) => u.split(/\s+/).every((x) => l(y.n).includes(x))) : v;
      (d >= b.length && (d = Math.max(0, b.length - 1)),
        (p.innerHTML = b.length
          ? b
              .map(
                (y, x) =>
                  `<div class="ck-i" role="option" id="cko${x}" data-i="${x}" aria-selected="${x === d}">${ic(y.i)}<span>${esc(y.n)}</span><small>${esc(y.k)}</small></div>`,
              )
              .join("")
          : `<div class="ck-e">${t("ux_none")}</div>`),
        (p._rs = b),
        h.setAttribute("aria-activedescendant", "cko" + d));
      const _ = p.querySelector("[aria-selected=true]");
      _ && _.scrollIntoView && _.scrollIntoView({ block: "nearest" });
    },
    g = () => {
      (document.removeEventListener("keydown", k, !0),
        o.classList.add("out"),
        setTimeout(() => {
          o.remove();
          try {
            n && n.isConnected && n.focus && n.focus();
          } catch {}
        }, 180));
    },
    w = (u) => {
      (g(), u && (u.f ? setTimeout(u.f, 200) : (location.hash = u.h)));
    },
    k = (u) => {
      if (u.key === "Escape") (u.preventDefault(), u.stopPropagation(), g());
      else if (u.key === "ArrowDown" || u.key === "ArrowUp") {
        u.preventDefault();
        const v = (p._rs || []).length;
        v && ((d = (d + (u.key === "ArrowDown" ? 1 : v - 1)) % v), m());
      } else u.key === "Enter" ? (u.preventDefault(), w((p._rs || [])[d])) : u.key === "Tab" && u.preventDefault();
    };
  if (
    (document.addEventListener("keydown", k, !0),
    h.addEventListener("input", () => {
      ((d = 0), m());
    }),
    p.addEventListener("click", (u) => {
      const v = u.target.closest(".ck-i");
      v && w(p._rs[+v.dataset.i]);
    }),
    p.addEventListener("pointermove", (u) => {
      const v = u.target.closest(".ck-i");
      v &&
        +v.dataset.i !== d &&
        ((d = +v.dataset.i), p.querySelectorAll(".ck-i").forEach((b, _) => b.setAttribute("aria-selected", _ === d)));
    }),
    o.addEventListener("pointerdown", (u) => {
      u.target === o && g();
    }),
    m(),
    h.focus(),
    r)
  )
    try {
      const u = await sb.from("websites").select("id,name").order("updated_at", { ascending: !1 }).limit(12);
      u.data && o.isConnected && ((f = u.data), m());
    } catch {}
}
const PW_TOP = [
    "12345678",
    "123456789",
    "1234567890",
    "password",
    "password1",
    "password123",
    "qwertyui",
    "qwerty123",
    "11111111",
    "00000000",
    "iloveyou",
    "abc12345",
    "1q2w3e4r",
    "admin123",
    "letmein1",
    "welcome1",
    "87654321",
    "12341234",
    "asdfghjk",
    "zxcvbnm1",
  ],
  PWC = {};
function pwScore(n, o) {
  const r = n.length,
    e = n.toLowerCase();
  if (r < 8 || PW_TOP.includes(e)) return 0;
  let a = r >= 16 ? 4 : r >= 12 ? 3 : r >= 10 ? 2 : 1;
  ([/[a-zء-ي]/, /[A-Z]/, /\d/, /[^A-Za-z\dء-ي]/].filter((c) => c.test(n)).length >= 3 && a < 4 && a++,
    (/^\d+$/.test(n) || /^(.)\1+$/.test(n)) && (a = Math.min(a, 1)),
    (/(?:0123|1234|2345|3456|4567|5678|6789|abcd|bcde|qwer|asdf|zxcv)/i.test(n) || /(.)\1{3,}/.test(n)) && (a = Math.max(0, a - 1)));
  const s = String((o && o.email) || "")
    .split("@")[0]
    .toLowerCase();
  return (s.length >= 4 && e.includes(s) && (a = Math.min(a, 1)), a);
}
async function pwBreached(n) {
  try {
    const o = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(n)),
      r = [...new Uint8Array(o)]
        .map((i) => i.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase(),
      e = r.slice(0, 5);
    if (!PWC[e]) {
      const i = new AbortController(),
        s = setTimeout(() => i.abort(), 3500);
      try {
        const d = await fetch("https://api.pwnedpasswords.com/range/" + e, {
          headers: { "Add-Padding": "true" },
          signal: i.signal,
          referrerPolicy: "no-referrer",
        });
        if (!d.ok) return 0;
        PWC[e] = await d.text();
      } finally {
        clearTimeout(s);
      }
      const c = Object.keys(PWC);
      c.length > 3 && delete PWC[c[0]];
    }
    const a = PWC[e]
      .split(
        `
`,
      )
      .find((i) => i.slice(0, 35) === r.slice(5));
    return a ? Math.max(0, parseInt(a.split(":")[1], 10) || 0) : 0;
  } catch {
    return 0;
  }
}
async function pwGate(n, o) {
  return PW_TOP.includes(String(n).toLowerCase()) ? "pw_common" : (await pwBreached(n)) > 0 ? "pw_breached" : "";
}
async function pwMeter(n, o) {
  const r = n.closest(".pwbox") || n;
  let e = r.nextElementSibling;
  (!e || !e.classList.contains("pwm")) &&
    ((e = document.createElement("div")),
    (e.className = "pwm"),
    e.setAttribute("aria-live", "polite"),
    (e.innerHTML = "<i></i><i></i><i></i><i></i><b></b>"),
    r.after(e));
  const a = n.value;
  if ((e.classList.remove("bad"), !a)) {
    (e.removeAttribute("data-l"), (e.lastChild.textContent = ""));
    return;
  }
  const i = Math.max(1, pwScore(a, n.form ? Object.fromEntries(new FormData(n.form)) : {}));
  if (((e.dataset.l = i), (e.lastChild.textContent = t("pw_l" + i)), o && a.length >= 8)) {
    const s = PW_TOP.includes(a.toLowerCase()) ? 1 : await pwBreached(a);
    n.value === a && s > 0 && (e.classList.add("bad"), (e.dataset.l = 1), (e.lastChild.textContent = t("pw_breached_s")));
  }
}
__ibkOK("ux");
