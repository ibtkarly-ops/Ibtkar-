const ROLES = [
  "customer",
  "super_admin",
  "admin",
  "technical_manager",
  "developer",
  "ai_supervisor",
  "support_manager",
  "support_agent",
  "billing_manager",
  "content_manager",
  "marketing_manager",
  "security_admin",
  "auditor",
];
async function easBlock() {
  const [{ data: e }, { data: c }] = await Promise.all([
      sb.rpc("integration_secret_status"),
      sb.from("platform_settings").select("key,value").in("key", ["apps.build_repo", "apps.build_ref"]),
    ]),
    i = (r) => (Array.isArray(e) ? e : []).find((o) => o.name === r),
    s = (r) => ((Array.isArray(c) ? c : []).find((o) => o.key === r) || {}).value || "",
    a = (r, o) =>
      `<label>${o} ${i(r) ? `<span class="chip ok">${t("eas_set")} · ${fmtD(i(r).updated_at)}</span>` : `<span class="chip wa">${t("eas_unset")}</span>`}</label><input name="${r}" type="password" autocomplete="off" dir="ltr" placeholder="${i(r) ? "••••••••" : ""}">`;
  return `<form data-form="eascfg" class="card" style="max-width:640px;margin-top:18px"><h3 style="margin:0 0 6px">${t("eas_t")}</h3><p style="color:var(--tx2);font-size:13px">${t("eas_d")}</p>
  ${a("github_token", t("eas_gh"))}${a("build_secret", t("eas_bs"))}
  <div class="row2"><div style="flex:2"><label>${t("eas_repo")}</label><input name="repo" dir="ltr" value="${esc(s("apps.build_repo"))}" placeholder="ibtkarly-ops/Ibtkar-"></div><div style="flex:1"><label>${t("eas_ref")}</label><input name="ref" dir="ltr" value="${esc(s("apps.build_ref"))}" placeholder="main"></div></div>
  <br><button class="btn p">${t("save")}</button></form>`;
}
const reqRow = (e) =>
  `<tr><td>${esc(e.websites && e.websites.name)}<br><small style="color:var(--tx2)">${esc((e.profiles && e.profiles.full_name) || "")}</small></td><td>${esc(e.description || "").slice(0, 60)}</td><td><span class="chip">${t(e.status === "in_progress" ? "in_progress_" : e.status)}</span></td></tr>`;
async function vADash() {
  const e = async (y) => (await sb.from(y).select("*", { count: "exact", head: !0 })).count || 0;
  subAL();
  const [c, i, s, a, r, o, l, n, u, d, _, lc, mq, ibn] = await Promise.all([
      sb.from("profiles").select("created_at").gte("created_at", since(90)).limit(5e3),
      sb.from("websites").select("status,created_at").limit(5e3),
      sb.from("invoices").select("amount,created_at").eq("status", "paid").limit(5e3),
      sb.from("support_tickets").select("id").neq("status", "closed").limit(2e3),
      sb
        .from("modification_requests")
        .select("id,status,description,websites(name),profiles!user_id(full_name)")
        .order("created_at", { ascending: !1 })
        .limit(5),
      sb.from("subscriptions").select("plan_id,monthly_price,ends_at").eq("status", "active").limit(5e3),
      sb.from("audit_logs").select("action,created_at").order("created_at", { ascending: !1 }).limit(6),
      e("profiles"),
      e("websites"),
      sb.from("subscription_orders").select("id").eq("status", "pending").limit(500),
      sb.from("plans").select("id,name_ar,name_en,price"),
      sb.from("profiles").select("id,full_name,role,status,created_at").order("created_at", { ascending: !1 }).limit(5),
      sb
        .from("modification_requests")
        .select("id", { count: "exact", head: !0 })
        .in("status", ["submitted", "analyzing", "approved", "paid", "in_progress"]),
      typeof inboxCount === "function" ? inboxCount() : null,
    ]),
    h = i.data || [],
    f = c.data || [],
    g = s.data || [],
    v = g.reduce((y, x) => y + Number(x.amount), 0),
    p = !c.error && !i.error,
    b = new Map((_.data || []).map((y) => [y.id, y])),
    w = (o.data || []).filter((y) => !y.ends_at || new Date(y.ends_at) > Date.now()),
    k = w.reduce((y, x) => y + Number(x.monthly_price ?? (b.get(x.plan_id) || {}).price ?? 0), 0),
    S = [...w.reduce((y, x) => y.set(x.plan_id, (y.get(x.plan_id) || 0) + 1), new Map())];
  return shell(
    SIDE_A(),
    "#/admin",
    `<div class="banner"><div><h1>${t("hello")} ${esc(prof.full_name || "")}</h1><p>${t("adminsub")}</p><span class="chip">● ${p ? t("dbok") : t("dberr")}</span></div>${LOGO.replace("<svg", '<svg class="bl"')}</div>
  <div class="att">${[
    typeof ibn === "number"
      ? [ibn, L === "ar" ? "تنتظر قرارك (حوالات وطلبات)" : "Waiting for your action", "#/admin/inbox", "bell"]
      : [(d.data || []).length, L === "ar" ? "اشتراكات تنتظر موافقتك" : "Orders awaiting approval", "#/admin/subs", "card"],
    [(a.data || []).length, L === "ar" ? "تذاكر دعم مفتوحة" : "Open tickets", "#/admin/tickets", "chat"],
    [(mq && mq.count) || 0, L === "ar" ? "تعديلات قيد المتابعة" : "Active change requests", "#/admin/requests", "list"],
    [h.filter((y) => y.status === "stopped").length, L === "ar" ? "مواقع متوقفة" : "Stopped sites", "#/admin/sites", "globe"],
  ]
    .map(([y, x, z, q]) => `<a class="${y ? "hot" : ""}" href="${z}"><b>${y}</b><span>${x}</span>${ic(q)}</a>`)
    .join("")}</div><div class="s4">${statCard(
    "card",
    t("revenue"),
    v,
    series(g, 14, (y) => y.amount),
    L === "ar" ? "د.ل " : "LYD ",
  )}${statCard("users", t("totalU"), n, series(f, 14))}${statCard("globe", t("totalS"), u, series(h, 14))}${statCard("chat", t("openT"), (a.data || []).length, [0, 0, 0, 0, 0, 0, 0])}</div>
  <div class="dgrid d2"><div class="c3 card"><div class="row2"><h3>${t("latestReq")}</h3><span class="sp"></span><a class="more" href="#/admin/requests">${t("viewAll")}</a></div>${(r.data || []).map((y) => `<a class="li" href="#/admin/requests"><div class="ico">${ic("list")}</div><div style="flex:1"><b>${esc((y.websites && y.websites.name) || "—")}</b><small>${esc((y.profiles && y.profiles.full_name) || "")}</small></div></a>`).join("") || `<div class="empty">${t("nodata")}</div>`}</div><div class="c6">${chartBox(
    "su",
    series(g, 90, (y) => y.amount),
    lbls(90),
    t("revenue"),
    7,
  )}</div><div class="c3 card"><h3>${t("byStatus")}</h3><br>${donut(statusItems(h), h.length, t("allsites"))}</div>
  <div class="c9 card"><div class="row2"><h3>${L === "ar" ? "أحدث العملاء" : "Latest customers"}</h3><span class="sp"></span><a class="more" href="#/admin/users">${t("viewAll")}</a></div>${tbl(
    [t("name"), t("role"), t("status"), t("when")],
    (lc.data || []).map(
      (y) =>
        `<tr><td><span class="avs">${esc((y.full_name || "?").trim().charAt(0))}</span> ${esc(y.full_name || "—")}</td><td>${esc(ROLE(y.role))}</td><td><span class="chip ${y.status === "active" ? "ok" : "er"}">${esc(y.status === "active" ? (L === "ar" ? "نشط" : "Active") : L === "ar" ? "موقوف" : "Suspended")}</span></td><td>${fmtD(y.created_at)}</td></tr>`,
    ),
  )}</div>
  <div class="c3 promo"><h3>${t("adm_subs")}</h3><small>${t("adm_mrr")}</small><b>${fmtLYD(Math.round(k))}</b><small>${t("adm_pend")}: ${(d.data || []).length}</small>${S.map(([y, x]) => `<small>${esc(b.get(y) ? planName(b.get(y)) : "—")}: ${x}</small>`).join("")}<a class="btn" href="#/admin/subs">${t("viewAll")}</a></div>
  <div class="c12 card"><h3>${t("activity")}</h3>${(l.data || []).map((y) => `<div class="li"><div style="flex:1">${esc(y.action)}<small>${fmtD(y.created_at)}</small></div></div>`).join("")}</div>${isSuper() ? `<div class="c12 qc">${svcCard()}</div>` : ""}</div>`,
  );
}
async function vAAnalytics() {
  const [e, c, i, s, a] = await Promise.all([
      sb.from("site_events").select(EVSEL).gte("created_at", since(90)).limit(15e3),
      sb.from("profiles").select("created_at").gte("created_at", since(90)).limit(5e3),
      sb.from("websites").select("created_at").gte("created_at", since(90)).limit(5e3),
      sb.from("ai_usage").select("created_at").eq("status", "ok").gte("created_at", since(90)).limit(1e4),
      sb.from("invoices").select("amount,created_at").eq("status", "paid").gte("created_at", since(90)).limit(5e3),
    ]),
    r = e.data || [],
    o = c.data || [],
    l = i.data || [],
    n = s.data || [],
    u = a.data || [],
    d = {};
  r.forEach((f) => (d[f.website_id] = (d[f.website_id] || 0) + 1));
  const _ = Object.entries(d)
    .sort((f, g) => g[1] - f[1])
    .slice(0, 6);
  let h = {};
  return (
    _.length &&
      (
        (
          await sb
            .from("websites")
            .select("id,name")
            .in(
              "id",
              _.map((g) => g[0]),
            )
        ).data || []
      ).forEach((g) => (h[g.id] = g.name)),
    shell(
      SIDE_A(),
      "#/admin/analytics",
      `<div class="ph"><h1>${t("navAnalytics")}</h1></div>
  <div class="s4" style="margin-top:0">${statCard("users", t("newusers"), o.length, series(o, 14))}${statCard("globe", t("newsites"), l.length, series(l, 14))}${statCard("bolt", t("usageReq"), n.length, series(n, 14))}${statCard(
    "card",
    t("paidRev"),
    u.reduce((f, g) => f + Number(g.amount), 0),
    series(u, 14, (f) => f.amount),
    "$",
  )}</div><br>
  ${r.length ? analyticsBlock(r) : `<div class="empty">${t("nodata")}</div>`}<div class="card" style="margin-top:18px"><h3>${t("topsites")}</h3><br>${topList(Object.fromEntries(_.map(([f, g]) => [h[f] || f, g])))}</div>`,
    )
  );
}
async function vAPrompts() {
  const [{ data: e }, { data: c }] = await Promise.all([
      sb.from("ai_prompts").select("*"),
      sb
        .from("platform_settings")
        .select("key,value")
        .in("key", ["ai.quote_bounds", "ai.free_budget_usd", "ai.cost_markup", "ai.master_rules", "ai.master_rules_core"]),
    ]),
    i = (s) => ((c || []).find((a) => a.key === s) || {}).value || "";
  return shell(
    SIDE_A(),
    "#/admin/prompts",
    `<div class="ph"><h1>${t("prompts")}</h1></div><p style="color:var(--tx2);margin-bottom:16px">${t("prompts_h")}</p><form data-form="airules" class="card" style="margin-bottom:16px;border-color:var(--ac)"><h3>${t("rules_t")}</h3><p style="color:var(--tx2);font-size:13px;margin:6px 0 10px">${t("rules_d")}</p><label>${t("rules_core")}</label><textarea name="core" style="min-height:200px" maxlength="6000" placeholder="${esc(t("rules_core_ph"))}">${esc(i("ai.master_rules_core"))}</textarea><label>${t("rules_full")}</label><textarea name="full" style="min-height:260px" maxlength="60000">${esc(i("ai.master_rules"))}</textarea><br><br><button class="btn p">${t("save")}</button></form>` +
      ["master", "company", "store", "landing", "restaurant"]
        .map((s) => {
          const a = (e || []).find((r) => r.key === s);
          return a
            ? `<div class="card" style="margin-bottom:16px"><div class="row2"><h3>${esc(a.title)}</h3><span class="chip">${s}</span><span class="sp"></span><button class="btn p sm" data-act="saveprompt" data-key="${s}">${t("save")}</button></div><textarea id="pr_${s}" style="min-height:240px;margin-top:12px" maxlength="60000">${esc(a.body)}</textarea></div>`
            : "";
        })
        .join("") +
      `<form data-form="aicfg" class="card"><h3>${t("aicfg")}</h3><p style="color:var(--tx2);font-size:13px;margin:0 0 10px">${t("aireq")}</p><label>${t("markup")}</label><input name="markup" type="number" min="1" step="0.1" value="${esc(i("ai.cost_markup") || "4")}"><label>${t("freeb")}</label><input name="free" type="number" min="0" step="0.01" value="${esc(i("ai.free_budget_usd") || "0.25")}"><label>${t("bounds")}</label><textarea name="bounds" dir="ltr" style="min-height:90px">${esc(i("ai.quote_bounds"))}</textarea><br><br><button class="btn p">${t("save")}</button></form>`,
  );
}
const KIND_L = {
    gemini: "Gemini",
    openai: "OpenAI",
    anthropic: "Claude",
    groq: "Groq",
    deepseek: "DeepSeek",
    xai: "Grok",
    mistral: "Mistral",
    openrouter: "OpenRouter",
    together: "Together",
    fireworks: "Fireworks",
    cerebras: "Cerebras",
    nvidia: "NVIDIA NIM",
    cohere: "Cohere",
    llm7: "LLM7",
    ovh: "OVHcloud",
    ollama: "Ollama Cloud",
    zai: "Z AI",
    chutes: "Chutes",
    siliconflow: "SiliconFlow",
    modelscope: "ModelScope",
    kilo: "Kilo Code",
    opencode: "OpenCode Zen",
    aion: "Aion Labs",
    agnes: "Agnes AI",
    gonka: "Gonka",
    cloudflare: "Cloudflare AI",
    custom: "",
  },
  connectCard =
    () => `<div class="card" style="margin-bottom:18px"><h3>${t("c_title")}</h3><p style="color:var(--tx2);font-size:13px;margin:6px 0 12px">${t("c_sub")}</p>
<div class="rg" style="margin-bottom:14px"><button type="button" class="on" data-act="cmode" data-mode="key">${t("c_mode_key")}</button><button type="button" data-act="cmode" data-mode="curl">${t("c_mode_curl")}</button></div>
<div id="cm-key"><div class="row2" style="margin-bottom:12px">${Object.keys(KIND_L)
      .map(
        (e, c) =>
          `<button type="button" class="chip pk${c ? "" : " on"}" data-act="pickkind" data-kind="${e}">${e === "custom" ? t("c_custom") : KIND_L[e]}</button>`,
      )
      .join("")}</div>
<div id="cinfo" class="pinfo">${provInfo("gemini")}</div>
<form data-form="connect"><input type="hidden" name="kind" value="gemini"><div id="cacc" class="row2" style="margin-bottom:10px" hidden><input name="account_id" placeholder="${t("c_account")}" dir="ltr" autocomplete="off" maxlength="32" style="width:340px;max-width:100%"></div><div id="cx" class="row2" style="margin-bottom:10px" hidden><input name="name" placeholder="${t("c_name")}" style="width:170px"><input name="endpoint" placeholder="https://api.example.com/v1" dir="ltr" style="width:300px;max-width:100%"></div>
<div class="row2"><input name="key" type="password" required autocomplete="off" placeholder="${t("c_key")}" dir="auto" style="width:340px;max-width:100%"><button class="btn p">${t("c_btn")}</button></div></form></div>
<div id="cm-curl" hidden><form data-form="connect"><textarea name="curl" required dir="ltr" placeholder="curl https://api.groq.com/openai/v1/chat/completions \\&#10;  -H &quot;Authorization: Bearer gsk_...&quot; \\&#10;  -d '{&quot;model&quot;:&quot;llama-3.3-70b-versatile&quot;,&quot;messages&quot;:[{&quot;role&quot;:&quot;user&quot;,&quot;content&quot;:&quot;hi&quot;}]}'" style="min-height:150px;font-family:ui-monospace,Menlo,monospace;font-size:12.5px"></textarea><p style="color:var(--tx2);font-size:12.5px;margin:8px 0 12px">${t("c_curl_note")}</p><button class="btn p">${t("c_btn")}</button></form></div>
<div id="cres" style="margin-top:12px" hidden></div>
<p style="color:var(--tx2);font-size:12.5px;margin:10px 0 0">${t("c_note")}</p></div>`,
  providerCard = (e, c) => {
    const i = c.filter((r) => r.enabled),
      s = c.filter((r) => !r.enabled),
      a = e.health === "down" || /\b40[13]\b/.test(e.last_error || "");
    return `<div class="card" style="margin-bottom:14px"><div class="row2"><h3>${esc(e.name)}</h3><span class="chip" dir="ltr">${esc(e.kind === "custom" && e.endpoint ? e.endpoint.replace(/^https?:\/\//, "").split("/")[0] : e.kind)}</span>
  <span class="chip ${e.health === "healthy" ? "ok" : e.health === "not_configured" ? "" : "er"}">${a && e.health !== "healthy" ? t("c_badkey") : t(e.health === "not_configured" ? "notcfg" : e.health)}</span><span class="chip ${e.enabled ? "ok" : ""}">${e.enabled ? t("active") : "off"}</span></div>
  ${e.last_error ? `<small style="color:var(--er);display:block;margin-top:8px" dir="ltr">${t("lasterr")}: ${esc(String(e.last_error).slice(0, 200))}</small>` : ""}
  <div style="margin-top:12px"><b style="font-size:13px">${t("c_models")}</b><div class="row2" style="margin-top:8px">${c.length ? [...i, ...s].map((r) => `<button type="button" class="chip pk${r.enabled ? " on" : ""}" data-act="mtoggle" data-id="${r.id}" data-to="${!r.enabled}" dir="ltr" title="${r.enabled ? t("disable") : t("enable")}">${esc(r.model_id)}</button>`).join("") : `<span style="color:var(--tx2);font-size:13px">${t("c_nomodels")}</span>`}</div></div>
  <div class="row2" style="margin-top:12px"><button class="btn p sm" data-act="pmodels" data-id="${e.id}">${t("c_refresh")}</button><button class="btn s sm" data-act="ptest" data-id="${e.id}">${t("test")}</button><button class="btn s sm" data-act="ptoggle" data-id="${e.id}" data-to="${!e.enabled}">${e.enabled ? t("disable") : t("enable")}</button><button class="btn d sm" data-act="pdel" data-id="${e.id}">${t("del")}</button></div>
  <details style="margin-top:12px"><summary style="cursor:pointer;color:var(--tx2);font-size:13px">${t("c_adv")}</summary>
  <div class="row2" style="margin-top:10px"><input type="password" id="k${e.id}" placeholder="${t("c_replace")}" autocomplete="off" dir="ltr" style="width:260px"><button class="btn s sm" data-act="setkey" data-id="${e.id}">${t("setkey")}</button></div>
  <div class="row2" style="margin-top:10px"><input id="pe${e.id}" value="${esc(e.endpoint || "")}" placeholder="${t("endpoint")}" style="width:220px" dir="ltr"><input id="ppr${e.id}" type="number" value="${e.priority}" title="${t("priority")}" style="width:90px"><button class="btn s sm" data-act="psave" data-id="${e.id}">${t("save")}</button></div>
  <div class="row2" style="margin-top:10px"><input id="m${e.id}" placeholder="${t("model")}" style="width:200px" dir="ltr"><button class="btn s sm" data-act="addmodel" data-id="${e.id}">${t("add")}</button></div></details></div>`;
  },
  chatCard = () =>
    `<div class="card" style="margin-bottom:18px"><h3>${t("c_chat")}</h3><div class="row2" style="margin-top:10px"><input id="aimsg" placeholder="${t("c_chat_ph")}" style="flex:1;min-width:200px"><button class="btn p sm" data-act="aichat">${t("c_send")}</button></div><div id="aiout" style="margin-top:10px;white-space:pre-wrap;color:var(--tx2);font-size:14px"></div></div>`;
async function vAdmin0(e) {
  if (!me) return `<div class="wrap sec">${t("loginreq")}</div>`;
  if (!isAdm()) return `<div class="wrap sec">${t("noaccess")}</div>`;
  const c = "#/admin" + (e ? "/" + e : "");
  let i = "";
  if (!e) {
    const s = async (u) => (await sb.from(u).select("*", { count: "exact", head: !0 })).count ?? 0,
      a = new Date();
    (a.setUTCDate(1), a.setUTCHours(0, 0, 0, 0));
    const [r, o, l, n] = await Promise.all([
      s("profiles"),
      s("websites"),
      s("subscriptions"),
      sb
        .from("ai_usage")
        .select("*", { count: "exact", head: !0 })
        .gte("created_at", a.toISOString())
        .then((u) => u.count ?? 0),
    ]);
    i = `<div class="stats">${[
      [t("totalU"), r],
      [t("totalS"), o],
      [t("totalSub"), l],
      [t("usage"), n],
    ]
      .map(([u, d]) => `<div class="card stat"><b data-count="${d}">0</b><span>${u}</span></div>`)
      .join("")}</div>`;
  }
  if (e === "users") {
    const { data: s } = await sb.from("profiles").select("*").order("created_at", { ascending: !1 }).limit(200);
    // what the owner opened for each user alone (the whole table is small; staff may read every row)
    const { data: sa } = await sb.from("user_service_access").select("user_id,service").limit(5e3),
      OPEN = {};
    (sa || []).forEach((x) => (OPEN[x.user_id] = OPEN[x.user_id] || new Set()).add(x.service));
    const USV = [
      ["chatgpt", "ChatGPT", "ChatGPT"],
      ["assistants", "المساعدات الذكية", "Smart assistants"],
      ["link", "ربط موقعي", "Link my site"],
      ["bot", "بوت ابتكار", "Ibtikar Bot"],
      ["apps", "بناء التطبيقات", "App building"],
      ["khatm", "ختمات", "Khatmat"],
    ];
    const usvCell = (a) => {
      const on = OPEN[a.id] || new Set();
      return `<details class="usv"><summary class="btn s sm">${ic("plus")} ${L === "ar" ? "خدمات" : "Services"} <b>${on.size || ""}</b></summary><div class="usv-b">${USV.map(
        ([k, ar, en]) =>
          `<label class="apsw"><input type="checkbox" data-chg="usvc" data-id="${a.id}" data-svc="${k}" ${on.has(k) ? "checked" : ""} ${isSuper() ? "" : 'disabled title="' + t("superonly") + '"'}> ${L === "ar" ? ar : en}${SVC[k] === "open" ? ` <small class="mut">(${L === "ar" ? "مفتوحة للجميع" : "open to all"})</small>` : ""}</label>`,
      ).join("")}<p class="mut">${L === "ar" ? "يفتح الخدمة لهذا المستخدم وحده. شرط الباقة المدفوعة في المساعدات الذكية يبقى كما هو." : "Opens the service for this user only. The paid-plan rule of the smart assistants stays."}</p></div></details>`;
    };
    i = tbl(
      [t("name"), t("role"), t("status"), t("apps_access"), L === "ar" ? "فتح خدمة له" : "Open a service", ""],
      (s || []).map(
        (a) => `<tr><td>${esc(a.full_name)}</td>
    <td><select data-chg="role" ${isSuper() ? "" : 'disabled title="' + t("superonly") + '"'} data-id="${a.id}">${ROLES.map((r) => `<option value="${r}" ${r === a.role ? "selected" : ""}>${esc(ROLE(r))}</option>`).join("")}</select></td>
    <td><span class="chip ${a.status === "active" ? "ok" : "er"}">${a.status === "active" ? (L === "ar" ? "نشط" : "Active") : L === "ar" ? "موقوف" : "Suspended"}</span></td>
    <td>${a.role === "super_admin" ? `<span class="chip ok">${t("apps_enabled")}</span>` : `<label class="apsw"><input type="checkbox" data-chg="appsacc" data-id="${a.id}" ${a.apps_access ? "checked" : ""} ${isSuper() ? "" : 'disabled title="' + t("superonly") + '"'}> ${t("apps_enabled")}</label>`}</td>
    <td>${usvCell(a)}</td>
    <td><a class="btn s sm" href="#/admin/security/user/${a.id}" title="${t("sec_panel_d")}">${ic("shield")} ${t("sec_panel")}</a> <button class="btn s sm" data-act="ustatus" data-id="${a.id}" data-to="${a.status === "active" ? "suspended" : "active"}">${a.status === "active" ? t("suspend") : t("activate")}</button></td></tr>`,
      ),
    );
  }
  if (e === "sites") {
    const { data: s } = await sb
      .from("websites")
      .select("id,name,owner_id,status,updated_at,created_at,profiles(full_name)")
      .order("created_at", { ascending: !1 })
      .limit(200);
    i = tbl(
      [t("sname"), t("name"), t("status"), t("when"), ""],
      (s || []).map(
        (a) =>
          `<tr><td>${esc(a.name)}</td><td>${esc(a.profiles?.full_name)}</td><td>${stChip(a.status)}</td><td>${fmtD(a.updated_at)}</td><td>${a.owner_id ? `<a class="btn s sm" href="#/admin/security/user/${a.owner_id}">${ic("shield")} ${t("sec_panel")}</a>` : ""}</td></tr>`,
      ),
    );
  }
  if (e === "banners") {
    const { data: s } = await sb.from("banners").select("*").order("sort");
    i =
      `<form data-form="banner" class="card row2" style="margin-bottom:16px"><select name="placement"><option>announcement</option><option>hero</option><option>promo</option><option>dashboard</option></select>
    <input name="ar" placeholder="${t("text")} (ع)" style="width:200px"><input name="en" placeholder="${t("text")} (EN)" style="width:200px"><input name="link" placeholder="${t("link")}" style="width:180px"><button class="btn p sm">${t("add")}</button></form>` +
      tbl(
        [t("place"), t("text"), t("views"), t("clicks"), ""],
        (s || []).map(
          (a) => `<tr><td>${esc(a.placement)}</td><td>${esc(a.title_ar || a.title_en)}</td><td>${a.views}</td><td>${a.clicks}</td>
    <td class="row2"><button class="btn s sm" data-act="btoggle" data-id="${a.id}" data-to="${!a.active}">${a.active ? t("disable") : t("enable")}</button><button class="btn d sm" data-act="bdel" data-id="${a.id}">${t("del")}</button></td></tr>`,
        ),
      );
  }
  if (e === "engine") {
    const [{ data: s }, { data: a }] = await Promise.all([
      sb.from("ai_providers").select("*").order("priority"),
      sb.from("ai_models").select("*"),
    ]);
    i =
      connectCard() +
      (s || [])
        .map((r) =>
          providerCard(
            r,
            (a || []).filter((o) => o.provider_id === r.id).sort((o, l) => Number(l.enabled) - Number(o.enabled)),
          ),
        )
        .join("") +
      ((s || []).some((r) => r.enabled && r.health === "healthy") ? chatCard() : "");
  }
  if (e === "audit") {
    const { data: s } = await sb.from("audit_logs").select("*").order("created_at", { ascending: !1 }).limit(100);
    i = tbl(
      [t("when"), t("action"), ""],
      (s || []).map((a) => `<tr><td>${fmtD(a.created_at)}</td><td>${esc(a.action)}</td><td>${esc(a.entity || "")}</td></tr>`),
    );
  }
  return shell(SIDE_A(), c, i);
}
async function supportBlock() {
  const [{ data: e }, { data: c }] = await Promise.all([
    sb.from("platform_settings").select("value").eq("key", "public.support_whatsapp").maybeSingle(),
    sb.from("account_help_requests").select("*").order("created_at", { ascending: !1 }).limit(50),
  ]);
  return `<form data-form="support" class="card" style="max-width:640px;margin-top:18px"><h3>${t("support_wa")}</h3><p style="color:var(--tx2);font-size:13px;margin:6px 0 10px">${t("support_wa_h")}</p><input name="num" value="${esc((e && e.value) || "")}" placeholder="2189XXXXXXXX" dir="ltr"><br><br><button class="btn p">${t("save")}</button></form>
  <h3 style="margin:24px 0 10px">${t("help_reqs")}</h3>${tbl(
    [t("help_code"), t("when"), ""],
    (c || []).map(
      (i) =>
        `<tr><td dir="ltr" style="text-align:start;font-weight:700;letter-spacing:.1em">${esc(i.code)}</td><td>${fmtD(i.created_at)}</td><td>${i.handled ? `<span class="chip ok">${t("help_done")}</span>` : `<button class="btn s sm" data-act="helpdone" data-id="${i.id}">${t("help_mark")}</button>`}</td></tr>`,
    ),
  )}`;
}
function sadM(e) {
  return L === "ar"
    ? e + " " + t(e === 1 ? "sub_m1" : e === 2 ? "sub_m2" : e <= 10 ? "sub_m3" : "sub_m4")
    : e + " " + t(e === 1 ? "sub_m1" : "sub_m2");
}
function sadP(e) {
  return fmtLYD(Math.round(Number(e) * 100) / 100);
}
function sadD(e) {
  return e && !isNaN(new Date(e)) ? new Date(e).toLocaleDateString(L === "ar" ? "ar-LY" : "en", { dateStyle: "medium" }) : "—";
}
function subAL() {
  T.ar.sad_t ||
    (Object.assign(T.ar, {
      pl_t: "الباقات",
      pl_desc_ar: "الشرح (عربي)",
      pl_desc_en: "الشرح (إنجليزي)",
      pl_feat_ar: "المميزات (عربي) — ميزة في كل سطر",
      pl_feat_en: "المميزات (إنجليزي) — ميزة في كل سطر",
      pl_popular: "الأكثر طلباً (تظهر مميّزة)",
      pl_long: "الشرح أقصاه 300 حرف، والمميزات حتى 20 ميزة بطول 120 حرفاً للواحدة",
      pl_d: "عدّل كل بيانات أي باقة: الاسم بالعربي والإنجليزي، السعر، الحدود، الترتيب، وإظهارها للبيع. تعطيل الباقة يخفيها عن الزوار والعملاء ولا يلغي اشتراكات الحاليين.",
      pl_name_ar: "الاسم (عربي)",
      pl_name_en: "الاسم (إنجليزي)",
      pl_code: "المعرّف (إنجليزي، لا يتغير)",
      pl_price: "السعر الشهري (د.ل)",
      pl_sites: "عدد المواقع",
      pl_storage: "التخزين (جيجا)",
      pl_aion: "الذكاء الاصطناعي متاح",
      pl_edits: "تعديلات الذكاء / شهر",
      pl_us: "سعر الموقع (د.ل)",
      pl_ug: "سعر الجيجا (د.ل)",
      pl_ue: "سعر التعديل (د.ل)",
      pl_ai_site: "طلبات الذكاء / شهر لكل موقع",
      pl_cu_d:
        "الباقة المخصصة: يختار العميل عدد المواقع والجيجا والتعديلات، والسعر الشهري = الكميات × أسعار الوحدة. سعر التعديل هنا هو أيضاً سعر كل تعديل إضافي في كل الباقات.",
      sad_kind_sw: "تبديل",
      sad_kind_new: "جديد",
      sad_qty: "للمخصصة: مواقع · جيجا · تعديلات",
      adm_subs: "الاشتراكات",
      adm_mrr: "الدخل الشهري المتوقع",
      adm_pend: "بانتظار الموافقة",
      adm_nosubs: "لا توجد اشتراكات مدفوعة بعد",
      pl_ai: "طلبات الذكاء / شهر",
      pl_sort: "الترتيب",
      pl_active: "ظاهرة للبيع",
      pl_new: "باقة جديدة",
      pl_add: "إضافة الباقة",
      pl_del_q: "حذف هذه الباقة نهائياً؟",
      pl_in_use: "عليها اشتراكات أو طلبات فلا تُحذف. عطّلها بدلاً من ذلك",
      pl_code_bad: "المعرّف: أحرف إنجليزية صغيرة وأرقام و_ فقط (من 2 إلى 30)",
      pl_saved: "تم حفظ الباقة",
      sub_m1: "شهر",
      sub_m2: "شهران",
      sub_m3: "أشهر",
      sub_m4: "شهراً",
      sub_e_not_found: "الطلب غير موجود",
      sub_e_not_pending: "الطلب لم يعد قيد الانتظار",
      sad_t: "الاشتراكات والأكواد",
      sad_orders: "طلبات الاشتراك",
      sad_noord: "لا توجد طلبات",
      sad_confirm: "تأكيد الدفع",
      sad_confirm_q: "تأكيد استلام الدفع وتفعيل الاشتراك؟",
      sad_cancel: "إلغاء",
      sad_cancel_q: "إلغاء هذا الطلب؟",
      sad_terms: "المدد والأسعار",
      sad_terms_d: "لكل خطة حدّد المدة بالأشهر وسعرها. يختار العميل منها عند الشراء.",
      sad_months: "عدد الأشهر",
      sad_price: "السعر",
      sad_codes: "الأكواد",
      sad_codes_d: "شهر مجاني، خصم بنسبة، أو خصم بمبلغ. كل عميل يستخدم الكود مرة واحدة.",
      sad_kind_free: "شهر مجاني",
      sad_kind_pct: "خصم نسبة %",
      sad_kind_amt: "خصم مبلغ",
      sad_val: "القيمة",
      sad_val_free: "عدد الأشهر المجانية",
      sad_plan: "الخطة",
      sad_any_plan: "كل الخطط",
      sad_max: "أقصى عدد استخدامات (اختياري)",
      sad_exp: "ينتهي في (اختياري)",
      sad_note: "ملاحظة",
      sad_gen: "توليد",
      sad_code_ph: "الكود (أو اتركه فارغاً)",
      sad_uses: "الاستخدام",
      sad_grant: "منح اشتراك مباشر",
      sad_grant_d: "أعطِ عميلاً اشتراكاً بدون دفع (هدية أو تعويض).",
      sad_cust: "العميل",
      sad_free_need: "الشهر المجاني يحتاج تحديد الخطة",
      sad_bad: "تحقق من القيم المدخلة",
      sad_dup: "موجود مسبقاً",
      sad_granted: "تم منح الاشتراك",
      sad_confirmed: "تم تفعيل الاشتراك",
      sad_pending: "بانتظار الدفع",
      sad_paid: "مدفوع",
      sad_cancelled: "ملغي",
      sad_off: "معطّل",
      sad_spent: "مستنفد",
      sad_expired: "منتهي",
      sad_on: "فعّال",
      sad_term: "المدة",
      sad_total: "الإجمالي",
      sad_code: "الكود",
      sad_type: "النوع",
      sad_exp_col: "الانتهاء",
      sad_no_terms: "لا توجد مدد بعد",
      sad_none: "لا توجد أكواد بعد",
      sad_super: "تعديل المدد والأكواد للمدير العام فقط",
    }),
    Object.assign(T.en, {
      pl_t: "Plans",
      pl_desc_ar: "Description (Arabic)",
      pl_desc_en: "Description (English)",
      pl_feat_ar: "Features (Arabic) — one per line",
      pl_feat_en: "Features (English) — one per line",
      pl_popular: "Most popular (highlighted)",
      pl_long: "Description up to 300 characters; up to 20 features of 120 characters each",
      pl_d: "Edit everything about a plan: Arabic and English names, price, limits, order, and whether it is on sale. Disabling a plan hides it from visitors and customers; current subscribers keep theirs.",
      pl_name_ar: "Name (Arabic)",
      pl_name_en: "Name (English)",
      pl_code: "Code (English, fixed)",
      pl_price: "Monthly price (LYD)",
      pl_sites: "Websites",
      pl_storage: "Storage (GB)",
      pl_aion: "AI available",
      pl_edits: "AI edits / month",
      pl_us: "Price per site (LYD)",
      pl_ug: "Price per GB (LYD)",
      pl_ue: "Price per edit (LYD)",
      pl_ai_site: "AI requests / month per site",
      pl_cu_d:
        "Custom plan: the customer picks sites, GB and edits; the monthly price = amounts × unit prices. The edit price here is also the price of every extra edit on all plans.",
      sad_kind_sw: "Switch",
      sad_kind_new: "New",
      sad_qty: "Custom only: sites · GB · edits",
      adm_subs: "Subscriptions",
      adm_mrr: "Expected monthly income",
      adm_pend: "Waiting for approval",
      adm_nosubs: "No paid subscriptions yet",
      pl_ai: "AI requests / month",
      pl_sort: "Order",
      pl_active: "On sale",
      pl_new: "New plan",
      pl_add: "Add plan",
      pl_del_q: "Delete this plan permanently?",
      pl_in_use: "It has subscriptions or orders, so it cannot be deleted. Disable it instead",
      pl_code_bad: "Code: lowercase English letters, digits and _ only (2 to 30)",
      pl_saved: "Plan saved",
      sub_m1: "month",
      sub_m2: "months",
      sub_m3: "months",
      sub_m4: "months",
      sub_e_not_found: "Order not found",
      sub_e_not_pending: "The order is no longer pending",
      sad_t: "Subscriptions & codes",
      sad_orders: "Plan orders",
      sad_noord: "No orders",
      sad_confirm: "Confirm payment",
      sad_confirm_q: "Confirm payment received and activate the plan?",
      sad_cancel: "Cancel",
      sad_cancel_q: "Cancel this order?",
      sad_terms: "Durations & prices",
      sad_terms_d: "For each plan set the duration in months and its price. Customers pick from these when buying.",
      sad_months: "Months",
      sad_price: "Price",
      sad_codes: "Codes",
      sad_codes_d: "Free month, percent off, or amount off. Each customer can use a code once.",
      sad_kind_free: "Free months",
      sad_kind_pct: "Percent off %",
      sad_kind_amt: "Amount off",
      sad_val: "Value",
      sad_val_free: "Free months",
      sad_plan: "Plan",
      sad_any_plan: "All plans",
      sad_max: "Max uses (optional)",
      sad_exp: "Expires (optional)",
      sad_note: "Note",
      sad_gen: "Generate",
      sad_code_ph: "Code (or leave empty)",
      sad_uses: "Uses",
      sad_grant: "Grant a plan directly",
      sad_grant_d: "Give a customer a plan without payment (gift or compensation).",
      sad_cust: "Customer",
      sad_free_need: "A free-month code needs a plan",
      sad_bad: "Check the values",
      sad_dup: "Already exists",
      sad_granted: "Plan granted",
      sad_confirmed: "Plan activated",
      sad_pending: "Awaiting payment",
      sad_paid: "Paid",
      sad_cancelled: "Cancelled",
      sad_off: "Disabled",
      sad_spent: "Used up",
      sad_expired: "Expired",
      sad_on: "Active",
      sad_term: "Duration",
      sad_total: "Total",
      sad_code: "Code",
      sad_type: "Type",
      sad_exp_col: "Expires",
      sad_no_terms: "No durations yet",
      sad_none: "No codes yet",
      sad_super: "Only the owner can edit durations and codes",
    }));
}
async function vSubsAdm() {
  subAL();
  const e = isSuper(),
    [c, i, s, a, r] = await Promise.all([
      sb.from("plans").select("*").order("sort"),
      sb.from("plan_terms").select("*").order("months"),
      e ? sb.from("promo_codes").select("*").order("created_at", { ascending: !1 }) : { data: [] },
      sb.from("subscription_orders").select("*,profiles(full_name)").order("created_at", { ascending: !1 }).limit(60),
      e
        ? sb.from("profiles").select("id,full_name").eq("role", "customer").order("created_at", { ascending: !1 }).limit(300)
        : { data: [] },
    ]),
    o = c.data || [],
    l = new Map(o.map((p) => [p.id, p])),
    n = i.data || [],
    u = Date.now(),
    d = (p) => {
      const b = l.get(p);
      return b ? esc(planName(b)) : "—";
    },
    _ = (p) =>
      p.kind === "free_months"
        ? `${sadM(Number(p.value))} · ${t("sad_kind_free")}`
        : p.kind === "percent"
          ? Number(p.value) + "%"
          : sadP(p.value),
    h = (p) =>
      p.active
        ? p.expires_at && new Date(p.expires_at) <= u
          ? ["er", t("sad_expired")]
          : p.max_uses && p.uses >= p.max_uses
            ? ["wa", t("sad_spent")]
            : ["ok", t("sad_on")]
        : ["", t("sad_off")],
    f = { pending: ["wa", t("sad_pending")], paid: ["ok", t("sad_paid")], cancelled: ["er", t("sad_cancelled")] },
    g = (a.data || []).filter((p) => p.status === "pending");
  let v = `<div class="ph"><h1>${t("sad_t")}</h1></div>`;
  return (
    (v +=
      `<h2 style="margin:6px 0 12px">${t("sad_orders")}${g.length ? ` <span class="chip wa">${g.length}</span>` : ""}</h2>` +
      tbl(
        [t("customer"), t("sad_plan"), t("sad_term"), t("sad_total"), t("sad_code"), t("when"), t("status"), ""],
        (a.data || []).map(
          (p) =>
            `<tr><td>${esc((p.profiles && p.profiles.full_name) || "—")}</td><td><span class="chip${p.kind === "switch" ? " wa" : ""}">${t(p.kind === "switch" ? "sad_kind_sw" : "sad_kind_new")}</span> ${p.kind === "switch" && p.from_plan ? d(p.from_plan) + (L === "ar" ? " ← " : " → ") : ""}<b>${d(p.plan_id)}</b>${p.sites ? `<br><small>${esc(subQty(p).slice(3))}</small>` : ""}</td><td>${p.kind === "switch" ? "—" : sadM(p.months)}</td><td>${sadP(p.total)}</td><td dir="ltr">${esc(p.code || "")}</td><td>${fmtD(p.created_at)}</td><td><span class="chip ${f[p.status][0]}">${f[p.status][1]}</span></td><td class="row2">${p.receipt_path ? `<button class="btn s sm" data-rcview="${esc(p.receipt_path)}">${t("pay_view")}</button>` : ""}${p.pay_ref ? `<small dir="ltr" style="color:var(--tx2)">${esc(p.pay_ref)}</small>` : ""}${p.status === "pending" ? `<button class="btn p sm" data-act="subadm_oc" data-id="${esc(p.id)}">${t("sad_confirm")}</button><button class="btn d sm" data-act="subadm_ox" data-id="${esc(p.id)}">${t("sad_cancel")}</button>` : ""}</td></tr>`,
        ),
      )),
    e
      ? ((v += `<h2 style="margin:30px 0 4px">${t("sad_terms")}</h2><p style="color:var(--tx2);margin:0 0 14px">${t("sad_terms_d")}</p><div class="grid">${o
          .filter((p) => !p.is_custom && p.code !== "free")
          .map((p) => {
            const b = n.filter((w) => w.plan_id === p.id);
            return `<div class="card"><div class="row2"><h3 style="margin:0">${esc(planName(p))}</h3><span class="sp"></span><small style="color:var(--tx2)">${sadP(p.price)} ${t("perMo")}</small></div><div style="display:grid;gap:8px;margin:12px 0">${b.length ? b.map((w) => `<div class="row2"><b style="min-width:84px">${sadM(w.months)}</b><input type="number" min="0" step="0.01" value="${Number(w.price)}" style="width:100px" id="tp${esc(w.id)}" ${w.active ? "" : "disabled"}><button class="btn s sm" data-act="subadm_tsave" data-id="${esc(w.id)}">${t("save")}</button><button class="btn s sm" data-act="subadm_ttog" data-id="${esc(w.id)}" data-to="${!w.active}">${w.active ? t("disable") : t("enable")}</button><button class="btn d sm" data-act="subadm_tdel" data-id="${esc(w.id)}">${t("del")}</button></div>`).join("") : `<small style="color:var(--tx2)">${t("sad_no_terms")}</small>`}</div><div class="row2"><input type="number" min="1" max="60" step="1" id="nm${esc(p.id)}" placeholder="${esc(t("sad_months"))}" style="width:120px"><input type="number" min="0" step="0.01" id="np${esc(p.id)}" placeholder="${esc(t("sad_price"))}" style="width:110px"><button class="btn p sm" data-act="subadm_tadd" data-id="${esc(p.id)}">${t("add")}</button></div></div>`;
          })
          .join("")}</div>`),
        (v +=
          `<h2 style="margin:30px 0 4px">${t("sad_codes")}</h2><p style="color:var(--tx2);margin:0 0 14px">${t("sad_codes_d")}</p><div class="card row2" style="margin-bottom:14px;align-items:flex-end"><div><label style="margin-top:0">${t("sad_code")}</label><div class="row2" style="gap:6px"><input id="cc" dir="ltr" maxlength="32" placeholder="${esc(t("sad_code_ph"))}" style="width:190px;text-transform:uppercase"><button class="btn s sm" data-act="subadm_cgen">${t("sad_gen")}</button></div></div>
    <div><label style="margin-top:0">${t("sad_type")}</label><select id="ck" style="width:auto"><option value="free_months">${t("sad_kind_free")}</option><option value="percent">${t("sad_kind_pct")}</option><option value="amount">${t("sad_kind_amt")}</option></select></div>
    <div><label style="margin-top:0">${t("sad_val")}</label><input id="cv" type="number" min="1" step="0.01" value="1" style="width:90px"></div>
    <div><label style="margin-top:0">${t("sad_plan")}</label><select id="cp" style="width:auto"><option value="">${t("sad_any_plan")}</option>${o.map((p) => `<option value="${esc(p.id)}">${esc(planName(p))}</option>`).join("")}</select></div>
    <div><label style="margin-top:0">${t("sad_max")}</label><input id="cm" type="number" min="1" step="1" style="width:110px"></div>
    <div><label style="margin-top:0">${t("sad_exp")}</label><input id="cx" type="date" style="width:auto"></div>
    <div><label style="margin-top:0">${t("sad_note")}</label><input id="cn" maxlength="200" style="width:170px"></div>
    <button class="btn p" data-act="subadm_cadd">${t("add")}</button></div>` +
          tbl(
            [t("sad_code"), t("sad_type"), t("sad_plan"), t("sad_uses"), t("sad_exp_col"), t("status"), t("sad_note"), ""],
            (s.data || []).map((p) => {
              const b = h(p);
              return `<tr><td dir="ltr"><b>${esc(p.code)}</b></td><td>${esc(_(p))}</td><td>${p.plan_id ? d(p.plan_id) : t("sad_any_plan")}</td><td>${p.uses}${p.max_uses ? " / " + p.max_uses : ""}</td><td>${p.expires_at ? sadD(p.expires_at) : "—"}</td><td><span class="chip ${b[0]}">${b[1]}</span></td><td>${esc(p.note || "")}</td><td class="row2"><button class="btn s sm" data-act="subadm_ctog" data-id="${esc(p.code)}" data-to="${!p.active}">${p.active ? t("disable") : t("enable")}</button>${p.uses ? "" : `<button class="btn d sm" data-act="subadm_cdel" data-id="${esc(p.code)}">${t("del")}</button>`}</td></tr>`;
            }),
          )),
        (v += `<h2 style="margin:30px 0 4px">${t("sad_grant")}</h2><p style="color:var(--tx2);margin:0 0 14px">${t("sad_grant_d")}</p><div class="card row2" style="align-items:flex-end"><div><label style="margin-top:0">${t("sad_cust")}</label><select id="gu" style="min-width:220px">${(r.data || []).map((p) => `<option value="${esc(p.id)}">${esc(p.full_name || p.id.slice(0, 8))}</option>`).join("")}</select></div><div><label style="margin-top:0">${t("sad_plan")}</label><select id="gp" style="width:auto">${o
          .filter((p) => p.code !== "free")
          .map((p) => `<option value="${esc(p.id)}"${p.is_custom ? ' data-cu="1"' : ""}>${esc(planName(p))}</option>`)
          .join(
            "",
          )}</select></div><div><label style="margin-top:0">${t("sad_months")}</label><input id="gm" type="number" min="1" max="60" step="1" value="1" style="width:90px"></div><div><label style="margin-top:0">${t("sad_qty")}</label><div class="row2" style="gap:6px">${[
          ["gs", 1, 100],
          ["gg", 1, 2e3],
          ["ge", 0, 500],
        ]
          .map(([p, b, w]) => `<input id="${p}" type="number" min="${b}" max="${w}" step="1" value="${b || 1}" style="width:76px">`)
          .join("")}</div></div><button class="btn p" data-act="subadm_grant">${t("sad_grant")}</button></div>`),
        v)
      : v + `<p style="color:var(--tx2);margin-top:18px">${t("sad_super")}</p>`
  );
}
async function vPlansAdm() {
  subAL();
  const { data: e } = await sb.from("plans").select("*").order("sort"),
    c = (a, r) => `<div><label style="margin-top:0">${t(a)}</label>${r}</div>`,
    i = (a, r, o) => `<input type="number" id="${a}" value="${r}" min="0" step="${o || 1}" style="width:130px">`,
    s = (a) => {
      const r = a ? esc(a.id) : "N";
      return `<div class="card" style="${a && !a.active ? "opacity:.7" : ""}"><div class="row2"><h3 style="margin:0">${a ? esc(planName(a)) : t("pl_new")}</h3><span class="sp"></span>${a ? `<small dir="ltr" style="color:var(--tx2)">${esc(a.code)}</small>` : ""}</div>
    ${a && a.is_custom ? `<p style="color:var(--tx2);margin:8px 0 0">${t("pl_cu_d")}</p>` : ""}<div class="row2" style="align-items:flex-end;margin-top:12px">${c("pl_name_ar", `<input id="pa${r}" maxlength="60" value="${a ? esc(a.name_ar) : ""}" style="width:170px">`)}${c("pl_name_en", `<input id="pe${r}" maxlength="60" dir="ltr" value="${a ? esc(a.name_en) : ""}" style="width:170px">`)}${a ? "" : c("pl_code", '<input id="pcN" maxlength="30" dir="ltr" style="width:150px">')}
    ${a && a.is_custom ? c("pl_us", i("pus" + r, Number(a.unit_site) || 0, 0.01)) + c("pl_ug", i("pug" + r, Number(a.unit_gb) || 0, 0.01)) + c("pl_ue", i("pue" + r, Number(a.unit_edit) || 0, 0.01)) + c("pl_ai_site", i("pi" + r, a.ai_requests_limit)) : c("pl_price", i("pp" + r, a ? Number(a.price) : 0, 0.01)) + c("pl_sites", i("pw" + r, a ? a.websites_limit : 1)) + c("pl_storage", i("ps" + r, a ? +(a.storage_mb / 1024).toFixed(2) : 1, 0.5)) + c("pl_ai", i("pi" + r, a ? a.ai_requests_limit : 50)) + c("pl_edits", i("px" + r, (a && a.edits_per_month) || 0))}${c("pl_sort", i("pt" + r, a ? a.sort : (e || []).length + 1))}
    ${a && a.is_custom ? "" : `<label class="row2" style="gap:6px;cursor:pointer"><input type="checkbox" id="pai${r}" ${!a || a.ai_enabled !== !1 ? "checked" : ""} style="width:auto"> ${t("pl_aion")}</label>`}<label class="row2" style="gap:6px;cursor:pointer"><input type="checkbox" id="pv${r}" ${!a || a.active ? "checked" : ""} style="width:auto"> ${t("pl_active")}</label><label class="row2" style="gap:6px;cursor:pointer"><input type="checkbox" id="pm${r}" ${a && a.popular ? "checked" : ""} style="width:auto"> ${t("pl_popular")}</label></div>
    <div class="row2" style="align-items:flex-start;margin-top:12px">${c("pl_desc_ar", `<textarea id="pd${r}" rows="3" maxlength="300" style="width:290px">${a ? esc(a.description_ar || "") : ""}</textarea>`)}${c("pl_desc_en", `<textarea id="pq${r}" rows="3" maxlength="300" dir="ltr" style="width:290px">${a ? esc(a.description_en || "") : ""}</textarea>`)}${c(
      "pl_feat_ar",
      `<textarea id="pf${r}" rows="5" style="width:290px">${
        a
          ? esc(
              (a.features_ar || []).join(`
`),
            )
          : ""
      }</textarea>`,
    )}${c(
      "pl_feat_en",
      `<textarea id="pg${r}" rows="5" dir="ltr" style="width:290px">${
        a
          ? esc(
              (a.features_en || []).join(`
`),
            )
          : ""
      }</textarea>`,
    )}</div><small style="color:var(--tx2)">${t("pl_long")}</small>
    <div class="row2" style="margin-top:14px">${a ? `<button class="btn p sm" data-act="subadm_psave" data-id="${esc(a.id)}">${t("save")}</button><button class="btn d sm" data-act="subadm_pdel" data-id="${esc(a.id)}">${t("del")}</button>` : `<button class="btn p sm" data-act="subadm_padd">${t("pl_add")}</button>`}</div></div>`;
    };
  return `<div class="ph"><h1>${t("pl_t")}</h1></div><p style="color:var(--tx2);margin:0 0 16px">${t("pl_d")}</p><div style="display:grid;gap:14px">${(e || []).map(s).join("")}${s(null)}</div>`;
}
async function subAdmAct(e, c) {
  subAL();
  const i = c.dataset.id,
    s = (n) => (($(n) || {}).value || "").trim(),
    a = (n) => {
      const u = s(n);
      return u === "" ? NaN : Number(u);
    },
    r = (n) => {
      (toast(n || t("saved")), render({ keep: !0 }));
    },
    o = () => toast(t("sad_bad"), 1),
    l = async (n, u) => {
      const d = await sb.rpc(n, u);
      if (d.error) throw d.error;
      const _ = d.data || {};
      return _.ok ? _ : (toast(t("sub_e_" + _.error), 1), null);
    };
  try {
    if (e === "subadm_psave" || e === "subadm_padd") {
      const n = e === "subadm_padd" ? "N" : i,
        u = (b) =>
          (($("#" + b + n) || {}).value || "")
            .split(
              `
`,
            )
            .map((w) => w.trim())
            .filter(Boolean),
        d = (b) => s("#" + b + n),
        _ = (b) => a("#" + b + n),
        h = e === "subadm_padd" ? s("#pcN") : null,
        f = !!$("#pus" + n),
        g = _("ps"),
        v = {
          name_ar: d("pa"),
          name_en: d("pe"),
          ai_requests_limit: _("pi"),
          sort: _("pt"),
          active: !!($("#pv" + n) || {}).checked,
          popular: !!($("#pm" + n) || {}).checked,
          description_ar: d("pd") || null,
          description_en: d("pq") || null,
          features_ar: u("pf"),
          features_en: u("pg"),
          ...(f
            ? { unit_site: _("pus"), unit_gb: _("pug"), unit_edit: _("pue") }
            : {
                price: _("pp"),
                websites_limit: _("pw"),
                storage_mb: Math.round(g * 1024),
                edits_per_month: _("px"),
                ai_enabled: !!($("#pai" + n) || {}).checked,
              }),
        };
      if (
        !v.name_ar ||
        !v.name_en ||
        ![v.ai_requests_limit, v.sort, ...(f ? [] : [v.websites_limit, v.storage_mb, v.edits_per_month])].every(
          (b) => Number.isInteger(b) && b >= 0,
        ) ||
        !(f ? [v.unit_site, v.unit_gb, v.unit_edit].every((b) => b >= 0) : v.price >= 0 && g > 0) ||
        v.features_ar.length > 20 ||
        v.features_en.length > 20 ||
        [...v.features_ar, ...v.features_en].some((b) => b.length > 120)
      )
        return o();
      if (h !== null) {
        if (!/^[a-z0-9_]{2,30}$/.test(h)) return toast(t("pl_code_bad"), 1);
        v.code = h;
      }
      const p = h !== null ? await sb.from("plans").insert(v) : await sb.from("plans").update(v).eq("id", i);
      if (p.error) throw p.error;
      return (
        await audit(h !== null ? "plan.add" : "plan.edit", "plans", { id: h !== null ? h : i, price: v.price, active: v.active }),
        r(t("pl_saved"))
      );
    }
    if (e === "subadm_pdel") {
      if (!(await ibkAsk(t("pl_del_q"), c))) return;
      const n = await sb.from("plans").delete().eq("id", i);
      if (n.error) throw n.error;
      return (await audit("plan.delete", "plans", { id: i }), r());
    }
    if (e === "subadm_oc") {
      if (!(await ibkAsk(t("sad_confirm_q"), c))) return;
      (await l("sub_order_confirm", { p_order: i })) && r(t("sad_confirmed"));
      return;
    }
    if (e === "subadm_ox") {
      if (!(await ibkAsk(t("sad_cancel_q"), c))) return;
      (await l("sub_order_cancel", { p_order: i })) && r();
      return;
    }
    if (e === "subadm_tadd") {
      const n = a("#nm" + i),
        u = a("#np" + i);
      if (!Number.isInteger(n) || n < 1 || n > 60 || !(u >= 0)) return o();
      const d = await sb.from("plan_terms").insert({ plan_id: i, months: n, price: u });
      if (d.error) throw d.error;
      return (await audit("sub.term_add", "plan_terms", { plan: i, months: n, price: u }), r());
    }
    if (e === "subadm_tsave") {
      const n = a("#tp" + i);
      if (!(n >= 0)) return o();
      const u = await sb.from("plan_terms").update({ price: n }).eq("id", i);
      if (u.error) throw u.error;
      return (await audit("sub.term_price", "plan_terms", { id: i, p: n }), r());
    }
    if (e === "subadm_ttog") {
      const n = await sb
        .from("plan_terms")
        .update({ active: c.dataset.to === "true" })
        .eq("id", i);
      if (n.error) throw n.error;
      return r();
    }
    if (e === "subadm_tdel") {
      if (!(await ibkAsk(t("del") + "?", c))) return;
      const n = await sb.from("plan_terms").delete().eq("id", i);
      if (n.error) throw n.error;
      return (await audit("sub.term_del", "plan_terms", { id: i }), r());
    }
    if (e === "subadm_cgen") {
      const n = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789",
        u = crypto.getRandomValues(new Uint8Array(8));
      $("#cc").value = "IB-" + [...u].map((d) => n[d % n.length]).join("");
      return;
    }
    if (e === "subadm_cadd") {
      const n = s("#ck"),
        u = a("#cv"),
        d = s("#cp") || null,
        _ = s("#cm"),
        h = s("#cx");
      let f = s("#cc")
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, "");
      if (!f) {
        const v = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        f = "IB-" + [...crypto.getRandomValues(new Uint8Array(8))].map((b) => v[b % v.length]).join("");
      }
      if (
        f.length < 3 ||
        f.length > 32 ||
        !(u > 0) ||
        (n === "percent" && u > 100) ||
        (n === "free_months" && (!Number.isInteger(u) || u > 24)) ||
        (_ && !(+_ >= 1))
      )
        return o();
      if (n === "free_months" && !d) return toast(t("sad_free_need"), 1);
      const g = await sb
        .from("promo_codes")
        .insert({
          code: f,
          kind: n,
          value: u,
          plan_id: d,
          max_uses: _ ? Math.floor(+_) : null,
          expires_at: h ? new Date(h + "T23:59:59").toISOString() : null,
          note: s("#cn") || null,
          created_by: me.id,
        });
      if (g.error) throw g.error;
      return (await audit("sub.code_add", "promo_codes", { code: f, kind: n, v: u }), r());
    }
    if (e === "subadm_ctog") {
      const n = await sb
        .from("promo_codes")
        .update({ active: c.dataset.to === "true" })
        .eq("code", i);
      if (n.error) throw n.error;
      return r();
    }
    if (e === "subadm_cdel") {
      if (!(await ibkAsk(t("del") + "?", c))) return;
      const n = await sb.from("promo_codes").delete().eq("code", i);
      if (n.error) throw n.error;
      return (await audit("sub.code_del", "promo_codes", { code: i }), r());
    }
    if (e === "subadm_grant") {
      const n = a("#gm");
      if (!s("#gu") || !s("#gp") || !Number.isInteger(n) || n < 1 || n > 60) return o();
      const u = ($("#gp") || {}).selectedOptions,
        d = u && u[0] && u[0].dataset.cu ? { p_sites: a("#gs"), p_gb: a("#gg"), p_edits: a("#ge") } : {};
      (await l("sub_admin_grant", { p_user: s("#gu"), p_plan: s("#gp"), p_months: n, ...d })) && r(t("sad_granted"));
      return;
    }
  } catch (n) {
    if (n && n.code === "23505") return toast(t("sad_dup"), 1);
    if (n && n.code === "23503") return toast(t("pl_in_use"), 1);
    throw n;
  }
}
async function vAdmin(e) {
  if (me && /^security(\/|$)/.test(e || "")) return vASec((e || "").replace(/^security\/?/, ""));
  if (me && !isAdm() && isSec()) return vASec("");
  if (!me || !isAdm()) return vAdmin0(e);
  const c = SIDE_A();
  if (!e) return vADash();
  if (e === "chat")
    return isSuper()
      ? shell(c, "#/admin/chat", `<iframe class="emb" src="/c/chat/" title="${L === "ar" ? "محادثة الموديلات" : "Model chat"}"></iframe>`)
      : `<div class="wrap sec">${t("noaccess")}</div>`;
  if (e === "apps") return shell(c, "#/admin/apps", await appsBody("#/admin/apps"));
  if (e && e.startsWith("apps/"))
    return canApps() ? shell(c, "#/admin/apps", await appChat(e.slice(5), "#/admin/apps")) : shell(c, "#/admin/apps", await appsBody());
  if (e === "subs") return shell(c, "#/admin/subs", await vSubsAdm());
  if (e === "services") return shell(c, "#/admin/services", await vAdServices());
  if (e === "inbox") return vAdInbox();
  if (e === "assistants") return vAdAssistants();
  if (e === "analytics") return vAAnalytics();
  if (e === "prompts") return vAPrompts();
  if (e === "settings") {
    if (!isSuper()) return `<div class="wrap sec">${t("noaccess")}</div>`;
    await loadSvc();
    const { data: i } = await sb.from("platform_settings").select("value").eq("key", "public.sites_base_url").maybeSingle();
    return shell(
      c,
      "#/admin/settings",
      `<div class="ph"><h1>${t("settingsT")}</h1></div>${svcCard()}<form data-form="platform" class="card" style="max-width:640px"><label style="margin-top:0">${t("baseurl")}</label><input name="url" value="${esc((i && i.value) || "")}" placeholder="https://" dir="ltr" required><p style="color:var(--tx2);font-size:13px;margin-top:8px">${t("baseurlh")}</p><br><button class="btn p">${t("save")}</button></form>` +
        (await easBlock()) +
        (await supportBlock()),
    );
  }
  if ((e === "plans" || e === "engine" || e === "settings" || e === "prompts") && !isSuper())
    return `<div class="wrap sec">${t("noaccess")}</div>`;
  if (e === "plans") return shell(c, "#/admin/plans", await vPlansAdm());
  if (e === "sites") {
    const { data: i } = await sb
      .from("websites")
      .select("id,name,owner_id,status,updated_at,created_at,profiles(full_name)")
      .order("created_at", { ascending: !1 })
      .limit(300);
    return shell(
      c,
      "#/admin/sites",
      `<h2>${t("allsites")}</h2><br>` +
        tbl(
          [t("sname"), t("customer"), t("status"), t("when"), ""],
          (i || []).map(
            (s) => `<tr><td>${esc(s.name)}</td><td>${esc(s.profiles?.full_name)}</td>
    <td><select style="width:auto" data-chg="wstatus" data-id="${s.id}">${["draft", "building", "stopped", "published"].map((a) => `<option value="${a}" ${a === s.status ? "selected" : ""} ${a === "published" && s.status !== "published" ? "disabled" : ""}>${t(a === "building" ? "building_" : a)}</option>`).join("")}</select></td><td>${fmtD(s.updated_at)}</td>
    <td><a class="btn s sm" href="#/app/site/${s.id}">${t("open_")}</a></td></tr>`,
          ),
        ),
    );
  }
  if (e === "tickets") {
    const { data: i } = await sb
      .from("support_tickets")
      .select("*,profiles!user_id(full_name)")
      .order("created_at", { ascending: !1 })
      .limit(200);
    return shell(
      c,
      "#/admin/tickets",
      `<h2>${t("tickets")}</h2><br>` +
        tbl(
          [t("subject"), t("customer"), t("status"), ""],
          (i || []).map(
            (s) =>
              `<tr><td>${esc(s.subject)}</td><td>${esc(s.profiles?.full_name)}</td><td><span class="chip">${t(s.status)}</span></td><td><a class="btn s sm" href="#/admin/tickets/${s.id}">${t("open_")}</a></td></tr>`,
          ),
        ),
    );
  }
  if (e && e.startsWith("tickets/")) return shell(c, "#/admin/tickets", await thread(e.slice(8), "#/admin/tickets", !0));
  if (e === "requests") {
    const { data: i } = await sb
        .from("modification_requests")
        .select("*,websites(name),profiles!user_id(full_name)")
        .order("created_at", { ascending: !1 })
        .limit(200),
      s = i || [],
      a = s.filter((l) => l.kind === "ai" && l.status === "analyzing").length,
      r = s.filter((l) => l.kind === "ai" && l.status === "approved" && Number(l.final_price) > 0).length,
      o = (l) => (l.kind === "ai" && (l.status === "analyzing" || (l.status === "approved" && Number(l.final_price) > 0)) ? 0 : 1);
    return shell(
      c,
      "#/admin/requests",
      `<h2>${t("requests")}</h2><p style="color:var(--tx2);margin:6px 0 14px">${t("ed_page_d")}</p>${a || r ? `<div class="card row2" style="margin-bottom:14px;border-color:var(--wa)"><span>${t("ed_a_needs")}: <b>${a}</b></span><span>${t("ed_a_awaiting")}: <b>${r}</b></span></div>` : ""}` +
        edTable(
          [...s].sort((l, n) => o(l) - o(n)),
          !0,
        ),
    );
  }
  if (e === "invoices") {
    const [{ data: i }, { data: s }, { data: a }] = await Promise.all([
        sb.from("invoices").select("*,profiles(full_name)").order("created_at", { ascending: !1 }).limit(200),
        sb.from("profiles").select("id,full_name").order("full_name").limit(500),
        sb.from("subscription_orders").select("invoice_id").eq("status", "pending").not("invoice_id", "is", null),
      ]),
      r = new Set((a || []).map((o) => o.invoice_id));
    return shell(
      c,
      "#/admin/invoices",
      `<h2>${t("invs")}</h2><form data-form="invoice" class="card row2" style="margin:14px 0"><select name="user" required>${(s || []).map((o) => `<option value="${o.id}">${esc(o.full_name)}</option>`).join("")}</select>
    <input name="amount" type="number" min="0.01" step="0.01" required placeholder="${t("amount")}" style="width:120px"><button class="btn p sm">${t("add")}</button></form>` +
        tbl(
          [t("customer"), t("amount"), t("status"), ""],
          (i || []).map(
            (o) =>
              `<tr><td>${esc(o.profiles?.full_name)}</td><td>${o.currency === "LYD" ? fmtLYD(o.amount) : Number(o.amount) + " " + esc(o.currency)}</td><td><span class="chip ${o.status === "paid" ? "ok" : "wa"}">${t(o.status)}</span></td><td>${o.status !== "pending" ? "" : r.has(o.id) ? `<a class="btn p sm" href="#/admin/subs">${L === "ar" ? "تأكيد من الاشتراكات" : "Confirm in Subscriptions"}</a>` : `<button class="btn s sm" data-act="paid" data-id="${o.id}">${t("markpaid")}</button>`}</td></tr>`,
          ),
        ),
    );
  }
  if (e === "monitor") {
    const { data: i } = await sb.from("uptime_checks").select("*,websites(name)").order("checked_at", { ascending: !1 }).limit(60);
    return shell(
      c,
      "#/admin/monitor",
      `<div class="row2"><h2>${t("monitor")}</h2><span class="sp"></span><button class="btn p sm" data-act="runcheck">${t("runcheck")}</button></div><br>` +
        tbl(
          [t("sname"), t("status"), "ms", t("when")],
          (i || []).map(
            (s) =>
              `<tr><td>${esc(s.websites?.name)}</td><td><span class="chip ${s.ok ? "ok" : "er"}">${s.status_code ?? esc(s.error || "")}</span></td><td>${s.latency_ms ?? ""}</td><td>${fmtD(s.checked_at)}</td></tr>`,
          ),
        ),
    );
  }
  return e === "contracts" || (e && e.startsWith("contracts/"))
    ? vAContracts(e === "contracts" ? "" : e.slice(10))
    : e === "payments"
      ? vAPayments()
      : e === "ops"
        ? vAOps()
        : e === "wa"
          ? vAWa()
          : vAdmin0(e);
}
const SEC_I18N = {
    ar: {
      sec_s_overview: "نظرة عامة",
      sec_s_threats: "التهديدات الحية",
      sec_s_scanner: "فاحص الثغرات",
      sec_s_code: "مدقق الكود",
      sec_s_firewall: "جدار الحماية",
      sec_s_access: "التحكم بالوصول",
      sec_s_api: "أمان الـ API",
      sec_s_database: "أمان قاعدة البيانات",
      sec_s_backup: "النسخ الاحتياطي",
      sec_s_incident: "الاستجابة للحوادث",
      sec_s_isolation: "عزل المواقع",
      sec_s_audit: "سجل التدقيق",
      sec_s_reports: "التقارير",
      sec_s_settings: "الإعدادات",
      sec_d_overview: "مستوى المخاطر الحالي محسوب من بيانات حقيقية في قاعدة البيانات: أحداث مفتوحة، ثغرات، آخر نسخة موثقة.",
      sec_d_threats: "كل حدث أمني مسجّل (دخول فاشل، محاولات جدار الحماية، كشف التسلل). يتحدّث تلقائياً كل 20 ثانية.",
      sec_d_scanner: "فحص قاعدة البيانات (RLS، الصلاحيات، الدوال) واستيراد نتائج Trivy / npm audit / OSV / ZAP.",
      sec_d_code: "فحص ثابت للصفحات المنشورة بحثاً عن مفاتيح مكشوفة وأنماط خطرة. للقراءة فقط: لا يعدّل أي ملف.",
      sec_d_firewall: "قواعد الجدار على حافة Cloudflare، الهجمات المرصودة، قائمة حظر الـ IP.",
      sec_d_access: "الأدوار، المصادقة الثنائية، الجلسات، وآخر تغييرات الصلاحيات.",
      sec_d_api: "ما الذي يستطيع الزائر المجهول الوصول إليه فعلاً، وحدود الاستخدام لكل خدمة.",
      sec_d_database: "مصفوفة RLS والصلاحيات لكل جدول، مقاسة من كتالوج PostgreSQL.",
      sec_d_backup: "نسخ مشفّرة ومفحوصة: لا تُعدّ ناجحة إلا بعد فك التشفير ومطابقة البصمة واختبار استعادة.",
      sec_d_incident: "إجراءات الاستجابة: اقتراح ← موافقة ← تنفيذ ← تراجع. الإجراءات الحرجة تحتاج المالك.",
      sec_d_isolation: "إيقاف أو عزل موقع واحد دون التأثير على بقية العملاء.",
      sec_d_audit: "من فعل ماذا ومتى: تغييرات الأدوار والصلاحيات والنسخ والإعدادات.",
      sec_d_reports: "تقرير أمني قابل للطباعة (PDF) والتصدير (CSV) من بيانات حقيقية.",
      sec_d_settings: "اشتراط التحقق بخطوتين، قائمة IP المسموحة، مفاتيح الربط، والمهام المجدولة.",
      sec_now: "الآن",
      sec_min: "د",
      sec_hr: "س",
      sec_day: "يوم",
      sec_sev: "الخطورة",
      sec_sev_critical: "حرج",
      sec_sev_high: "عالٍ",
      sec_sev_medium: "متوسط",
      sec_sev_low: "منخفض",
      sec_sev_info: "معلومة",
      sec_st_open: "مفتوح",
      sec_st_investigating: "قيد التحقيق",
      sec_st_handled: "تمت المعالجة",
      sec_st_false_positive: "إنذار كاذب",
      sec_st_fixed: "تم الإصلاح",
      sec_st_accepted: "مقبول",
      sec_st_proposed: "بانتظار الموافقة",
      sec_st_approved: "موافق عليه",
      sec_st_executed: "نُفّذ",
      sec_st_rejected: "مرفوض",
      sec_st_failed: "فشل",
      sec_st_rolled_back: "تم التراجع",
      sec_st_ok: "سليم",
      sec_st_running: "قيد التنفيذ",
      sec_st_active: "فعّال",
      sec_lvl_low: "منخفض",
      sec_lvl_medium: "متوسط",
      sec_lvl_high: "عالٍ",
      sec_lvl_critical: "حرج",
      sec_risk: "مستوى المخاطر",
      sec_risk_note: "الدرجة من 100: أقل = أفضل. تقدير مبني على ما تم قياسه فقط، وليست ضماناً بعدم الاختراق.",
      sec_no_reasons: "لا توجد عناصر مفتوحة ترفع المخاطر",
      sec_run_scan: "فحص قاعدة البيانات الآن",
      sec_run_sites: "فحص المواقع المنشورة",
      sec_backup_now: "نسخة احتياطية الآن",
      sec_k_ev24: "أحداث (24 ساعة)",
      sec_k_fail: "دخول فاشل (24 ساعة)",
      sec_k_waf: "حجب الجدار (24 ساعة)",
      sec_k_find: "ثغرات مفتوحة",
      sec_k_blocks: "عناوين محظورة",
      sec_k_appr: "بانتظار الموافقة",
      sec_k_quar: "مواقع معزولة",
      sec_k_down: "مواقع متوقفة الآن",
      sec_posture: "الوضع الحالي",
      sec_p_rls: "جداول بحماية RLS",
      sec_p_backup: "آخر نسخة موثّقة",
      sec_p_scan: "آخر فحص",
      sec_p_uptime: "التوفّر (24 ساعة)",
      sec_p_users: "المستخدمون",
      sec_p_priv: "بصلاحيات عليا",
      sec_p_susp: "موقوفون",
      sec_p_find: "الثغرات المفتوحة",
      sec_restore_ok: "اختبار الاستعادة نجح",
      sec_none: "لا يوجد",
      sec_hot: "أحداث تحتاج انتباهاً",
      sec_none_open: "لا أحداث مفتوحة بخطورة متوسطة أو أعلى",
      sec_pending: "إجراءات بانتظار موافقة المالك",
      sec_event: "الحدث",
      sec_unverified: "غير موثّق المصدر",
      sec_block: "حظر IP",
      sec_all: "الكل",
      sec_live: "مباشر",
      sec_threats_note:
        "الأحداث القادمة من المتصفح غير موثّقة المصدر (قد يرسلها أي أحد)، ولذلك لا يُحظر أي IP تلقائياً إلا بدليل موثّق من الخادم أو الجدار.",
      sec_rule: "القاعدة",
      sec_object: "الكائن",
      sec_detail: "التفاصيل",
      sec_kind: "النوع",
      sec_source: "المصدر",
      sec_summary: "الملخص",
      sec_scans: "آخر عمليات الفحص",
      sec_findings: "الثغرات",
      sec_import: "استيراد نتائج فاحص خارجي (SARIF / JSON)",
      sec_import_d: "شغّل الفاحص على جهازك أو في GitHub Actions ثم ارفع ملف SARIF هنا. نتائج Semgrep وGitleaks تظهر في «مدقق الكود».",
      sec_import_go: "استيراد",
      sec_scanner_note: "الفحص الداخلي يعمل تلقائياً كل ليلة. الفاحصات الثقيلة (ZAP، Trivy…) تعمل خارج الخادم وتُستورد نتائجها.",
      sec_code_d: "يفحص الصفحات المنشورة بقواعد ثابتة ويبلّغ فقط، لا يُصلح ولا يعدّل أي ملف إنتاج:",
      sec_code_nofix: "الإصلاح يتم يدوياً من صاحب الموقع أو الدعم بعد المراجعة.",
      sec_waf_rules: "قواعد جدار الحماية",
      sec_waf_r_traversal: "تجاوز المسارات ../",
      sec_waf_r_probe: "مسارات حساسة (.env، .git، wp-admin…)",
      sec_waf_r_sqli: "حقن SQL في الرابط",
      sec_waf_r_xss: "XSS في الرابط",
      sec_waf_r_ssrf: "SSRF / عناوين داخلية",
      sec_waf_r_cmd: "حقن أوامر",
      sec_waf_r_len: "رابط طويل جداً",
      sec_waf_r_rate: "تجاوز حد الطلبات لكل IP",
      sec_hits: "المرات",
      sec_top_ips: "أكثر العناوين",
      sec_top_paths: "أكثر المسارات",
      sec_blocks: "قائمة الحظر",
      sec_active: "فعّال",
      sec_minutes: "دقائق",
      sec_reason: "السبب",
      sec_expires: "ينتهي",
      sec_auto: "تلقائي",
      sec_unblock: "رفع الحظر",
      sec_blocked: "تم الحظر",
      sec_unblocked: "رُفع الحظر",
      sec_nokey:
        "مفتاح الربط بين الجدار وقاعدة البيانات غير مضبوط: الجدار يحجب لكن لا يُوثَّق بلاغه ولا يطبّق قائمة الحظر. اضبطه من «الإعدادات».",
      sec_fw_note:
        "الجدار يفحص المسار والاستعلام فقط على حافة المواقع المنشورة؛ طلبات Supabase API لا تمر به وتحميها RLS وحدود الاستخدام. يعمل بوضع fail-open: عطل الجدار لا يُسقط الموقع.",
      sec_my: "حسابي",
      sec_mfa: "التحقق بخطوتين",
      sec_mfa_on: "مفعّل",
      sec_mfa_off: "غير مفعّل",
      sec_mfa_enroll: "تفعيل التحقق بخطوتين",
      sec_mfa_scan: "امسح الرمز بتطبيق المصادقة (Google Authenticator / Authy) ثم أدخل الرمز المكوّن من 6 أرقام.",
      sec_verify_code: "تحقق",
      sec_code_bad: "أدخل رمزاً من 6 أرقام",
      sec_mfa_done: "تم التحقق بخطوتين",
      sec_logout_all: "تسجيل الخروج من كل الأجهزة",
      sec_logout_all_q: "تسجيل الخروج من كل الأجهزة؟",
      sec_idle_note:
        "حسابات الإدارة تُغلق تلقائياً بعد 30 دقيقة من عدم النشاط. مفاتيح Passkeys غير مدعومة في نظام الدخول الحالي (التطبيق يدعم TOTP).",
      sec_matrix: "مصفوفة الصلاحيات الأمنية",
      sec_m_read: "عرض",
      sec_m_write: "إدارة",
      sec_m_crit: "إجراءات حرجة",
      sec_m_export: "تصدير النسخ",
      sec_m_roles: "تغيير الأدوار",
      sec_matrix_note: "الأدوار الأخرى (الدعم، الفوترة…) لا ترى هذا المركز إطلاقاً. التنفيذ الفعلي يفرضه قاعدة البيانات لا الواجهة.",
      sec_staff: "فريق الإدارة",
      sec_required: "إلزامي",
      sec_optional: "اختياري",
      sec_last_in: "آخر دخول",
      sec_sessions: "الجلسات",
      sec_recent_changes: "آخر تغييرات الصلاحيات",
      sec_anon_fn: "دوال متاحة للزائر المجهول",
      sec_anon_fn_d: "هذه هي كل الدوال التي يمكن لأي شخص بلا حساب استدعاؤها. كل واحدة مقيّدة بحدود استخدام داخلها.",
      sec_anon_tb: "جداول يصل إليها الزائر المجهول",
      sec_none_anon: "لا جدول متاح للزائر المجهول",
      sec_table: "الجدول",
      sec_priv: "الصلاحيات",
      sec_definer: "دوال SECURITY DEFINER",
      sec_definer_d: "دالة مرتفعة الصلاحية يستدعيها المستخدمون؛ كلٌّ منها يتحقق من الهوية داخلياً وتُفحص ليلاً.",
      sec_edge: "الدوال الطرفية (Edge Functions)",
      sec_auth: "المصادقة",
      sec_protect: "الحماية",
      sec_auth_public: "عامة",
      sec_auth_jwt: "تسجيل دخول",
      sec_auth_super: "المالك فقط",
      sec_fn_bk: "حد حجوزات لكل IP ولكل موقع، تحقق من المدخلات، لا تُرجع بيانات الآخرين",
      sec_fn_od: "حد طلبات لكل IP، تحقق من المنتجات والأسعار من الخادم",
      sec_fn_tr: "حد تتبّع لكل IP، يرجع الحالة فقط برمز التتبع",
      sec_fn_ai: "حصص استخدام لكل خطة، JWT إلزامي",
      sec_fn_cc: "JWT إلزامي، حد استخدام، تحقق من الملكية",
      sec_fn_op: "المالك فقط، حد استخدام، سجل لكل أمر",
      sec_7d: "آخر 7 أيام",
      sec_k_auth: "دخول",
      sec_k_client: "المتصفح",
      sec_k_app: "التطبيق",
      sec_api_note: "الأرقام مجمّعة من سجل الأحداث. غياب الأحداث لا يعني غياب الهجمات، بل أنها لم تُرصد.",
      sec_anon_write: "جداول تقبل كتابة مجهولة",
      sec_matrix_db: "مصفوفة الجداول",
      sec_policies: "السياسات",
      sec_rows: "الصفوف",
      sec_db_note: "الصفوف تقدير من إحصاءات PostgreSQL. الفحص الليلي يتحقق أن كل جدول RLS مفعّل وأن الزائر المجهول لا يملك كتابة.",
      sec_backup: "نسخة احتياطية",
      sec_last_ok: "آخر نسخة موثّقة",
      sec_schedule: "الجدول",
      sec_verify_last: "أعد التحقق من آخر نسخة",
      sec_export: "تنزيل نسخة مشفّرة",
      sec_key: "مفتاح فك التشفير",
      sec_trigger: "السبب",
      sec_tables: "جداول",
      sec_size: "الحجم",
      sec_verified: "موثّقة",
      sec_restore_test: "اختبار استعادة",
      sec_dur: "المدة",
      sec_working: "جارٍ العمل…",
      sec_bk_ok: "تم وتم التحقق",
      sec_backup_q: "إنشاء نسخة احتياطية الآن والتحقق منها؟",
      sec_export_q: "تنزيل نسخة مشفّرة؟ تُسجَّل العملية في سجل التدقيق.",
      sec_export_done: "تم التنزيل",
      sec_key_q: "إظهار مفتاح فك التشفير؟ تُسجَّل العملية. احفظه بعيداً عن النسخة.",
      sec_key_d: "أي شخص يملك النسخة والمفتاح معاً يستطيع قراءة البيانات. احتفظ بكل منهما في مكان مختلف.",
      sec_bk_how: "كيف تعمل النسخ وما حدودها",
      sec_bk_1:
        "كل جدول يُشفَّر (AES-256) ويُحسب له SHA-256؛ لا تُحسب النسخة ناجحة إلا بعد فك التشفير ومطابقة البصمة والصفوف واستعادة تجريبية في جدول مؤقت.",
      sec_bk_2: "النسخة داخل مشروع Supabase نفسه: لا تحميك من فقدان المشروع كاملاً. نزّل النسخة المشفّرة والمفتاح واحفظهما خارجه.",
      sec_bk_3: "لا تشمل ملفات التخزين (الصور المرفوعة) ولا حسابات الدخول (auth.users).",
      sec_bk_4: "تعمل تلقائياً كل ليلة 02:30 UTC، ويُنبَّه المالك إن فشلت أو تأخرت.",
      sec_propose: "اقتراح إجراء استجابة",
      sec_act_block_ip: "حظر IP",
      sec_act_suspend_site: "إيقاف الموقع",
      sec_act_quarantine_site: "عزل الموقع",
      sec_act_lock_user: "قفل المستخدم",
      sec_act_revoke_sessions: "إنهاء الجلسات",
      sec_target_ph: "الهدف: IP أو معرّف الموقع أو المستخدم",
      sec_propose_go: "اقتراح",
      sec_propose_note:
        "إيقاف أو عزل موقع وقفل مستخدم تحتاج موافقة المالك. لا يُحظر حساب المالك أبداً، ولا يتأثر عميل آخر بإجراء على موقع واحد.",
      sec_proposed: "تم الاقتراح — بانتظار الموافقة",
      sec_executed: "نُفّذ",
      sec_exec_now_q: "أنت المالك: تنفيذ الإجراء الآن؟ (إلغاء = يبقى مقترحاً)",
      sec_actions: "الإجراءات",
      sec_action: "الإجراء",
      sec_target: "الهدف",
      sec_result: "النتيجة",
      sec_approve: "موافقة",
      sec_reject: "رفض",
      sec_rollback: "تراجع",
      sec_approve_q: "الموافقة على الإجراء وتنفيذه الآن؟",
      sec_rollback_q: "التراجع عن هذا الإجراء؟",
      sec_note_q: "ملاحظة (اختياري)",
      sec_reason_q: "سبب الإجراء (إلزامي)",
      sec_minutes_q: "مدة الحظر بالدقائق",
      sec_quarantine: "نسخ المواقع المعزولة",
      sec_ir_note: "كل إجراء يُسجَّل بالأدلة ويمكن التراجع عنه. لا يُحظر شيء بإشارة ضعيفة واحدة، ولا تُوقف المنصة كلها بسبب موقع واحد.",
      sec_iso_d: "عزل موقع يوقف نشره ويحفظ نسخة منه للتحقيق ويمكن استعادته؛ بقية العملاء لا يتأثرون.",
      sec_events7: "أحداث (7 أيام)",
      sec_quar: "معزول",
      sec_admin_log: "تغييرات الإدارة",
      sec_csv: "تصدير CSV",
      sec_platform_log: "سجل المنصة",
      sec_audit_note: "سجل التغييرات الأمنية لا يُعدَّل ولا يُحذف من الواجهة. تُنظَّف الأحداث القديمة تلقائياً بعد فترة الاحتفاظ.",
      sec_gen: "إنشاء التقرير",
      sec_print: "طباعة / PDF",
      sec_csv_ev: "الأحداث CSV",
      sec_csv_fi: "الثغرات CSV",
      sec_csv_ac: "الإجراءات CSV",
      sec_rep_empty: "اختر المدة ثم «إنشاء التقرير».",
      sec_rep_title: "تقرير الأمان",
      sec_rep_events: "الأحداث حسب الخطورة",
      sec_rep_disclaimer: "هذا التقرير يعرض ما قيس وما رُصد فعلاً. لا يعني أن المنصة محصّنة بالكامل أو غير قابلة للاختراق.",
      sec_set_mfa: "اشتراط التحقق بخطوتين",
      sec_set_mfa_l: "إلزام كل المشرفين بالتحقق بخطوتين",
      sec_set_mfa_d:
        "عند التفعيل ترفض قاعدة البيانات مركز الأمان ولوحات الأمان للعملاء وتنزيل النسخ وإظهار مفتاحها وتغيير هذه الإعدادات لأي جلسة بلا تحقق ثنائي (صفحات الإدارة العادية لا تتأثر). لا يمكن تفعيله إلا من جلسة تحققت بخطوتين، حتى لا تُقفل خارج حسابك.",
      sec_set_allow: "IP مسموح بها",
      sec_set_allow_d: "عناوين لا تُحظر أبداً (مكتبك مثلاً)، مفصولة بفواصل.",
      sec_set_wkey: "مفتاح ربط الجدار (Cloudflare)",
      sec_set_wkey_d:
        "ضع القيمة نفسها كمتغير SEC_REPORT_KEY في Cloudflare. بدونها تبقى بلاغات الجدار «غير موثّقة» ولا تُطبَّق قائمة الحظر على الحافة. القيمة لا تُعرض بعد الحفظ.",
      sec_set_ikey: "مفتاح رفع نتائج الفحص (CI)",
      sec_set_ikey_d:
        "يستخدمه GitHub Actions لرفع نتائج Trivy/Semgrep/Gitleaks. أضفه كسر في المستودع باسم SECURITY_INGEST_KEY. لا يُعرض بعد الحفظ.",
      sec_set_on: "مضبوط",
      sec_set_off: "غير مضبوط",
      sec_set_newkey: "مفتاح جديد",
      sec_set_clear: "مسح",
      sec_jobs: "المهام المجدولة",
      sec_job: "المهمة",
      sec_last_run: "آخر تشغيل",
      sec_set_notify: "الإشعارات",
      sec_set_notify_d:
        "التنبيهات الحرجة تظهر للمالك داخل المركز (بانتظار الموافقة، فشل النسخ، موقع متوقف). إرسالها بالبريد أو SMS يحتاج مزوّد خدمة ومفاتيحه منك ولم يُفعَّل بعد.",
      sec_gate_t: "مطلوب التحقق بخطوتين",
      sec_gate_d: "المالك فعّل اشتراط التحقق بخطوتين. أدخل رمز تطبيق المصادقة لمتابعة العمل في مركز الأمان.",
      sec_user_d:
        "لوحة أمان هذا الحساب: المخاطر، المواقع، الأحداث، الثغرات، الإجراءات، وتغييرات الإدارة. للعرض؛ الإجراءات تحتاج صلاحية أمنية.",
      sec_email_ok: "البريد مؤكَّد",
      sec_susp_sites: "مواقع موقوفة",
      sec_sites: "المواقع",
      sec_type: "النوع",
      sec_pub: "منشور",
      sec_uptime: "التوفّر",
      sec_down: "متوقف",
      sec_done: "تم",
      sec_pick_file: "اختر ملفاً",
      sec_too_big: "الملف كبير (الحد 5 ميغابايت)",
      sec_e_forbidden: "غير مسموح لك بهذه العملية (صلاحية أو تحقق ثنائي)",
      sec_e_super_admin_required: "هذا الإجراء يحتاج المالك (Super Admin)",
      sec_e_protected_account: "حساب المالك محمي من القفل",
      sec_e_allow_listed: "العنوان في قائمة المسموح ولا يُحظر",
      sec_e_private_ip: "عنوان داخلي لا يُحظر",
      sec_e_bad_ip: "عنوان IP أو هدف غير صالح",
      sec_e_bad_action: "إجراء غير معروف",
      sec_e_already_decided: "تم البتّ في هذا الإجراء مسبقاً",
      sec_e_not_found: "غير موجود",
      sec_e_not_reversible: "لا يمكن التراجع عن هذا الإجراء",
      sec_e_not_executed: "الإجراء لم يُنفَّذ بعد",
      sec_e_key_too_short: "المفتاح قصير",
      sec_e_bad_value: "قيمة غير صالحة",
      sec_e_mfa_required_to_enable: "فعّل التحقق بخطوتين لحسابك وسجّل الدخول به أولاً",
      sec_e_run_not_verified: "هذه النسخة لم تُوثَّق بعد",
      sec_e_user_not_found: "المستخدم غير موجود",
      sec_e_site_not_found: "الموقع غير موجود",
      sec_e_too_long: "النص طويل",
      sec_e_auto_block_cap: "بلغ حد الحظر التلقائي",
      "sec_kind_auth.failed": "دخول فاشل",
      "sec_kind_auth.locked": "حساب مقفول",
      "sec_kind_waf.block": "حجب من الجدار",
      "sec_kind_waf.probe": "فحص مسارات حساسة",
      "sec_kind_waf.rate": "تجاوز حد الطلبات",
      "sec_kind_client.denied": "رفض صلاحية",
      "sec_kind_client.error": "خطأ في المتصفح",
      "sec_kind_csp.violation": "مخالفة سياسة المحتوى",
      "sec_kind_ids.bruteforce": "تخمين كلمات المرور",
      "sec_kind_ids.credential_stuffing": "حشو بيانات الدخول",
      "sec_kind_ids.priv_escalation": "محاولة رفع صلاحيات",
      "sec_kind_ids.scanner_probe": "أداة فحص تهاجم الموقع",
      "sec_kind_ids.traffic_spike": "ارتفاع غير عادي في الطلبات",
      "sec_kind_abuse.mass_signup": "تسجيل جماعي مشبوه",
      "sec_kind_abuse.intake_flood": "إغراق طلبات على موقع",
      "sec_kind_abuse.ai_usage": "استهلاك ذكاء اصطناعي غير معتاد",
      "sec_kind_monitor.site_down": "موقع متوقف",
      "sec_kind_backup.ok": "نسخة احتياطية ناجحة",
      "sec_kind_backup.failed": "فشل النسخ الاحتياطي",
      "sec_kind_backup.stale": "لا نسخة حديثة موثّقة",
      "sec_kind_incident.proposed": "اقتراح إجراء",
      "sec_kind_incident.executed": "تنفيذ إجراء",
      "sec_kind_incident.rejected": "رفض إجراء",
      "sec_kind_incident.failed": "فشل إجراء",
      "sec_kind_incident.rolled_back": "تراجع عن إجراء",
      "sec_kind_incident.block_ip": "حظر IP",
      "sec_kind_incident.unblock_ip": "رفع حظر IP",
      "sec_kind_scan.new_findings": "ثغرات جديدة من فاحص",
      "sec_kind_scan.bad_key": "رفع نتائج بمفتاح خاطئ",
      "sec_kind_admin.role_change": "تغيير دور",
      "sec_kind_admin.user_status": "تغيير حالة مستخدم",
      "sec_kind_admin.apps_access": "تغيير صلاحية التطبيقات",
      "sec_kind_admin.permission": "تغيير صلاحية",
      "sec_kind_admin.setting": "تغيير إعداد",
      "sec_kind_admin.secret_change": "تغيير سر",
      "sec_kind_admin.payment": "تغيير دفعة",
      "sec_kind_admin.site_status": "تغيير حالة موقع",
      "sec_kind_admin.backup_export": "تنزيل نسخة احتياطية",
      "sec_kind_admin.backup_key_export": "إظهار مفتاح النسخ",
      "sec_kind_admin.event_status": "معالجة حدث",
      "sec_kind_admin.finding_status": "معالجة ثغرة",
    },
  },
  SEC_UX = {
    ar: {
      sec_paused: "متوقف مؤقتاً",
      sec_pause: "إيقاف التحديث",
      sec_resume: "استئناف",
      sec_refresh: "تحديث الآن",
      sec_updated: "آخر تحديث",
      sec_sec: "ث",
      sec_chart_t: "نشاط الأحداث الأمنية — آخر 24 ساعة",
      sec_chart_total: "الإجمالي",
      sec_chart_peak: "الذروة",
      sec_chart_cut: "مقتطع إلى آخر 1000 حدث",
      sec_chart_none: "لا أحداث مسجّلة في آخر 24 ساعة.",
      sec_ev_n: "حدث",
      sec_leg_hi: "حرج / عالٍ",
      sec_leg_md: "متوسط",
      sec_leg_lo: "منخفض / معلومة",
      sec_clear_t: "كل شيء على ما يرام",
      sec_none_open2: "لا توجد أحداث مفتوحة. سيظهر هنا أي تهديد جديد لحظة رصده.",
      sec_none_match: "لا نتائج بهذه المرشحات",
      sec_new_ev: "أحداث أمنية جديدة تحتاج مراجعة",
      sec_gauge_l: "درجة الخطورة {n} من 100",
    },
  },
  SEC_CSS = `
.atk{display:grid;gap:16px}
.atk-hero{position:relative;overflow:hidden;border-radius:26px;padding:26px;color:#fff;background:radial-gradient(1200px 400px at 85% -10%,#1b6bff55,transparent),linear-gradient(160deg,#050d24,#0a1d52 60%,#0a3a9c);border:1px solid #2c5fd155;display:grid;grid-template-columns:auto 1fr;gap:26px;align-items:center}
.atk-radar{position:relative;width:170px;height:170px;border-radius:50%;background:repeating-radial-gradient(circle,#4cc3ff22 0 1px,transparent 1px 28px),radial-gradient(circle,#0a5cff33,transparent 70%);border:1px solid #4cc3ff55;flex:none}
.atk-radar:before{content:"";position:absolute;inset:0;border-radius:50%;background:conic-gradient(from 0deg,#4cc3ff00 0 300deg,#4cc3ffaa 360deg);animation:atkSweep 3.2s linear infinite}
.atk-radar:after{content:"";position:absolute;left:50%;top:50%;width:8px;height:8px;margin:-4px;border-radius:50%;background:#4cc3ff;box-shadow:0 0 14px #4cc3ff}
.atk-radar i{position:absolute;width:9px;height:9px;border-radius:50%;background:var(--c,#ff4d5e);box-shadow:0 0 12px var(--c,#ff4d5e);left:var(--x);top:var(--y);animation:atkBlip 2.4s ease-in-out infinite;animation-delay:var(--d)}
@keyframes atkSweep{to{rotate:360deg}}@keyframes atkBlip{0%,100%{opacity:.15;scale:.6}40%{opacity:1;scale:1.25}}
.atk-hero h2{margin:0 0 4px;font-size:24px;color:#fff}.atk-hero p{margin:0;color:#b8cbff}
.atk-kp{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin-top:16px}
.atk-kp div{background:#ffffff10;border:1px solid #ffffff1c;border-radius:16px;padding:12px 14px;}
.atk-kp b{display:block;font-size:28px;line-height:1.1;font-variant-numeric:tabular-nums}.atk-kp span{font-size:12px;color:#b8cbff}
.atk-kp .hot b{color:#ff8a95}
.atk-live{display:inline-flex;align-items:center;gap:6px;font-size:12px;background:#ffffff14;border-radius:999px;padding:4px 10px;margin-bottom:10px}
.atk-live i{width:8px;height:8px;border-radius:50%;background:#2fe58a;box-shadow:0 0 0 0 #2fe58a;animation:atkPulse 1.6s infinite}
@keyframes atkPulse{70%{box-shadow:0 0 0 9px #2fe58a00}100%{box-shadow:0 0 0 0 #2fe58a00}}
.atk-g2{display:grid;grid-template-columns:1fr 1.4fr;gap:16px}
.atk-donut{display:flex;align-items:center;gap:20px;flex-wrap:wrap}
.atk-ring{width:150px;height:150px;border-radius:50%;background:conic-gradient(var(--g));display:grid;place-items:center;flex:none}
.atk-ring:before{content:"";grid-area:1/1;width:98px;height:98px;border-radius:50%;background:var(--card)}
.atk-ring b{grid-area:1/1;font-size:26px;z-index:1}
.atk-lg{display:grid;gap:7px;font-size:13px;flex:1;min-width:150px}.atk-lg div{display:flex;align-items:center;gap:8px}.atk-lg i{width:11px;height:11px;border-radius:4px;background:var(--c)}.atk-lg b{margin-inline-start:auto}
.atk-heat{display:grid;grid-template-columns:repeat(24,1fr);gap:3px}
.atk-heat i{aspect-ratio:1;border-radius:4px;background:color-mix(in srgb,var(--er) calc(var(--v)*1%),var(--bd));opacity:calc(.35 + var(--v)/160)}
.atk-hd{display:flex;justify-content:space-between;font-size:11px;color:var(--tx2);margin-top:6px}
.atk-rows{display:grid;gap:9px}.atk-row{display:grid;grid-template-columns:minmax(0,1.2fr) 2fr auto;gap:10px;align-items:center;font-size:13px}
.atk-row .n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;direction:ltr;text-align:start;font-family:ui-monospace,Menlo,monospace;font-size:12.5px}
.atk-bar{height:9px;border-radius:9px;background:var(--bd);overflow:hidden}.atk-bar i{display:block;height:100%;width:var(--w);border-radius:9px;background:linear-gradient(90deg,#0a5cff,#ff4d5e);transform-origin:right;animation:atkGrow .8s cubic-bezier(.2,.8,.2,1)}
@keyframes atkGrow{from{transform:scaleX(0)}}
.atk-feed{display:grid;gap:8px;max-height:430px;overflow:auto}
.atk-ev{display:grid;grid-template-columns:auto 1fr auto;gap:12px;align-items:center;padding:11px 14px;border-radius:14px;background:var(--surf,var(--card));border:1px solid var(--bd);border-inline-start:4px solid var(--c)}
.atk-ev.nw{animation:atkIn .5s cubic-bezier(.2,.9,.25,1)}
@keyframes atkIn{from{opacity:0;transform:translateY(-10px);background:#ff4d5e22}}
.atk-ev .ic{width:34px;height:34px;border-radius:11px;display:grid;place-items:center;background:color-mix(in srgb,var(--c) 16%,transparent);color:var(--c);font-weight:800}
.atk-ev b{font-size:13.5px}.atk-ev small{color:var(--tx2);display:block;unicode-bidi:plaintext;text-align:start;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:46vw}
.atk-ev time{font-size:12px;color:var(--tx2);white-space:nowrap}
@media(max-width:900px){.atk-hero{grid-template-columns:1fr;justify-items:center;text-align:center}.atk-g2{grid-template-columns:1fr}}
@media(prefers-reduced-motion:reduce){.atk-radar:before,.atk-radar i,.atk-live i{animation:none}}

.secp .row2{display:flex;align-items:center;gap:10px}.secp .sp{flex:1}
.secp .secmono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px;word-break:break-all}
.secp .secmini{width:100%;border-collapse:collapse}.secp .secmini td{padding:5px 8px;border-bottom:1px solid var(--bd);font-size:13.5px}
.secp .secact{white-space:nowrap}.secp .secact .btn{margin:2px 3px}
.secp .row2>*{max-width:100%}.secp .row2>.secact{flex:0 1 auto}.secp td .secmono{word-break:normal;overflow-wrap:break-word}
.secp .secc h3{margin:0 0 10px}
.secp .chip.pk{cursor:pointer}.secp .chip.pk.on{background:var(--ac);color:#fff;border-color:var(--ac)}
.secp .stat{text-decoration:none;color:inherit;position:relative;overflow:hidden}.secp a.stat:hover{border-color:var(--ac)}
.secp .stat[data-t]::before{content:"";position:absolute;inset-block:0;inset-inline-start:0;width:3px;background:var(--k)}
.secp .stat[data-t=ok]{--k:var(--ok)}.secp .stat[data-t=wa]{--k:var(--wa)}.secp .stat[data-t=er]{--k:var(--er)}
.secp .tw{overflow-x:auto}
.secp input,.secp select{max-width:100%}
.secp .stats{grid-template-columns:repeat(auto-fit,minmax(200px,1fr))}
.secgrid .secw{grid-column:span 2}@media(max-width:1100px){.secgrid .secw{grid-column:auto}}
.secrisk{background:linear-gradient(135deg,color-mix(in srgb,var(--c,var(--ok)) 9%,var(--card)),var(--card) 58%)}
.secg{--p:0;--c:var(--ok);position:relative;width:132px;height:132px;flex:none;display:grid;place-items:center;border-radius:50%}
.secg::before{content:"";position:absolute;inset:9px;border-radius:50%;box-shadow:0 0 36px -8px color-mix(in srgb,var(--c) 55%,transparent)}
.secg svg{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}
.secg circle{fill:none;stroke-width:9;stroke-linecap:round}
.secg .trk{stroke:color-mix(in srgb,var(--tx2) 20%,transparent)}
.secg .arc{stroke:var(--c);stroke-dasharray:var(--p) 100}
.secg .gv{position:relative;display:grid;justify-items:center;line-height:1.05}
.secg b{font-size:36px;font-weight:800;color:var(--c);font-variant-numeric:tabular-nums}.secg small{font-size:11px;color:var(--tx2)}
.secbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 14px;padding:8px 12px;border:1px solid var(--bd);border-radius:14px;background:var(--surf)}
.secbar .live{display:inline-flex;align-items:center;gap:8px;font-weight:600;font-size:13px}
.secbar .dot{position:relative;width:9px;height:9px;border-radius:50%;background:var(--ok)}
.secbar .dot::after{content:"";position:absolute;inset:0;border-radius:50%;background:var(--ok);animation:secping 1.8s var(--e3) infinite}
.secbar.off .dot{background:var(--tx2)}.secbar.off .dot::after{display:none}
.secbar .ago{color:var(--tx2);font-size:13px;font-variant-numeric:tabular-nums}
@keyframes secping{from{transform:scale(1);opacity:.55}to{transform:scale(3.2);opacity:0}}
.secsum{display:flex;gap:18px;flex-wrap:wrap;margin:0 0 4px;color:var(--tx2);font-size:13px}.secsum b{color:var(--tx);font-size:15px}
.sect{display:flex;align-items:flex-end;gap:3px;height:104px;direction:ltr;margin-top:6px}
.sect i{flex:1;min-width:3px;height:var(--h);border-radius:5px 5px 2px 2px;background:var(--c);transform-origin:bottom;opacity:.92;transition:opacity var(--t2)}
.sect i.z{height:3px;border-radius:2px;background:var(--bd);opacity:1}.sect i:hover{opacity:1}
.sectl{display:flex;justify-content:space-between;direction:ltr;margin-top:6px;font-size:11.5px;color:var(--tx2);font-variant-numeric:tabular-nums}
.secleg{display:flex;gap:14px;flex-wrap:wrap;margin-top:10px;font-size:12.5px;color:var(--tx2)}
.secleg i{display:inline-block;width:9px;height:9px;border-radius:3px;margin-inline-end:6px;background:var(--c)}
.secok{display:grid;justify-items:center;gap:6px;padding:22px 12px;text-align:center}
.secok svg{width:64px;height:64px;margin-bottom:4px}.secok b{font-size:16px}.secok span{color:var(--tx2);font-size:13.5px}
.secok .sh{fill:color-mix(in srgb,var(--ok) 14%,transparent);stroke:var(--ok);stroke-width:2.5;stroke-linejoin:round}
.secok .ck{fill:none;stroke:var(--ok);stroke-width:3.6;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:30}
.secp tbody tr[data-sv]>td:first-child{position:relative}
.secp tbody tr[data-sv]>td:first-child::before{content:"";position:absolute;inset-block:8px;inset-inline-start:0;width:3px;border-radius:3px;background:var(--sv)}
.secp tr[data-sv=critical],.secp tr[data-sv=high]{--sv:var(--er)}.secp tr[data-sv=medium]{--sv:var(--wa)}.secp tr[data-sv=low]{--sv:var(--ac)}.secp tr[data-sv=info]{--sv:var(--ok)}
.secp tr.nw>td{animation:secnew 2.4s var(--e3)}@keyframes secnew{from{background:color-mix(in srgb,var(--wa) 26%,transparent)}}
#v.nv .secg .arc{animation:secarc 1.2s var(--e1) backwards}@keyframes secarc{from{stroke-dasharray:0 100}}
#v.nv .sect i{animation:secbar .7s var(--e1) backwards;animation-delay:calc(var(--k)*22ms)}@keyframes secbar{from{transform:scaleY(0)}}
#v.nv .secok .sh{animation:popin .5s var(--e2) backwards}#v.nv .secok .ck{animation:secdraw .7s .25s var(--e1) backwards}@keyframes secdraw{from{stroke-dashoffset:30}}
#v.nv .secbar,#v.nv .secrisk,#v.nv .secchart{animation:cin var(--t3) var(--e1) backwards}#v.nv .secrisk{animation-delay:60ms}#v.nv .secchart{animation-delay:120ms}
html[data-perf=lite] :is(.secbar .dot::after,.secp tr.nw>td,#v.nv .sect i,#v.nv .secg .arc){animation:none}
@media(max-width:640px){.secg{width:112px;height:112px}.secg b{font-size:30px}.secbar{padding:8px 10px}.secp .stats{grid-template-columns:repeat(2,1fr);gap:10px}}
`;
function secCss() {
  if (document.getElementById("secCss")) return;
  const e = document.createElement("style");
  ((e.id = "secCss"), (e.textContent = SEC_CSS), document.head.appendChild(e));
}
function secI18n() {
  secI18n.d ||
    ((secI18n.d = 1),
    Object.assign(T.ar, SEC_I18N.ar, SEC_UX.ar, {
      sec_s_attacks: "شاشة الهجمات",
      sec_d_attacks: "مراقبة حية لكل هجوم: النوع، المصدر، الوقت، والمسارات المستهدفة. تتحدث كل 15 ثانية.",
    }),
    T.en &&
      Object.assign(T.en, {
        sec_s_attacks: "Attack center",
        sec_d_attacks: "Live view of every attack: type, source, time and targeted paths. Refreshes every 15 seconds.",
      }),
    secCss());
}
const SEC_SECTIONS = [
    "overview",
    "attacks",
    "threats",
    "scanner",
    "code",
    "firewall",
    "access",
    "api",
    "database",
    "backup",
    "incident",
    "isolation",
    "audit",
    "reports",
    "settings",
  ],
  SIDE_SEC = () => SEC_SECTIONS.map((e) => ["#/admin/security" + (e === "overview" ? "" : "/" + e), t("sec_s_" + e)]),
  secRpc = async (e, c) => {
    const i = await sb.rpc(e, c || {});
    if (i.error) throw i.error;
    return i.data;
  },
  secQ = async (e) => {
    const c = await e;
    if (c.error) throw c.error;
    return c.data || [];
  },
  secErr = (e) => {
    const c = (e && e.message) || "";
    return T[L]["sec_e_" + c] || T[L][c] || (c === "forbidden" ? t("noaccess") : c) || t("err");
  },
  secAgo = (e) => {
    if (!e) return "—";
    const c = Math.round((Date.now() - new Date(e)) / 6e4);
    return c < 1
      ? t("sec_now")
      : c < 60
        ? c + " " + t("sec_min")
        : c < 1440
          ? Math.round(c / 60) + " " + t("sec_hr")
          : Math.round(c / 1440) + " " + t("sec_day");
  },
  secSev = (e) =>
    `<span class="chip ${e === "critical" || e === "high" ? "er" : e === "medium" ? "wa" : e === "info" ? "ok" : ""}">${esc(T[L]["sec_sev_" + e] || e)}</span>`,
  secSt = (e) =>
    `<span class="chip ${["handled", "fixed", "executed", "ok", "approved", "active"].includes(e) ? "ok" : ["open", "proposed", "failed", "investigating", "running"].includes(e) ? "wa" : ""}">${esc(T[L]["sec_st_" + e] || e)}</span>`,
  secYes = (e, c) => `<span class="chip ${e ? (c ? "er" : "ok") : c ? "ok" : "er"}">${e ? "✓" : "✗"}</span>`,
  secLvl = (e) => (e === "low" ? "var(--ok)" : e === "medium" ? "var(--wa)" : "var(--er)"),
  secCard = (e, c, i, s) => `<section class="card secc${s ? " " + s : ""}"${i || ""}><h3>${e}</h3>${c}</section>`,
  secBtn = (e, c, i, s) => `<button class="btn ${s || "s"} sm" data-act="${e}" ${i || ""}>${c}</button>`,
  secW = () => !!prof && ["super_admin", "security_admin"].includes(prof.role),
  secKind = (e) => T[L]["sec_kind_" + e] || e,
  SECF = { sev: "", st: "open" },
  SECST = { rep: null, tmr: 0, k: null, live: null, at: 0, next: 0, busy: 0, seen: null, nx: null },
  SEC_LIVE = { overview: 30, attacks: 15, threats: 20 };
function secGauge(e) {
  const c = Math.max(0, Math.min(100, Math.round(+e.score || 0)));
  return `<div class="secg" role="img" aria-label="${esc(t("sec_gauge_l").replace("{n}", c))} — ${esc(t("sec_lvl_" + e.level))}" style="--p:${Math.max(2, c)};--c:${secLvl(e.level)}"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="trk" cx="60" cy="60" r="52"/><circle class="arc" cx="60" cy="60" r="52" pathLength="100"/></svg><div class="gv"><b data-count="${c}">0</b><small dir="ltr">/100</small></div></div>`;
}
function secKpi(e, c, i, s) {
  return `<a class="card stat"${s ? ` data-t="${s}"` : ""} href="#/admin/security${i ? "/" + i : ""}"><b data-count="${Number(e) || 0}">0</b><span>${t(c)}</span></a>`;
}
const secNew = (e) => (SECST.nx && SECST.nx.set(e.id, e.severity), SECST.seen && !SECST.seen.has(e.id) ? ' class="nw"' : ""),
  secClear = (e, c) =>
    `<div class="secok"><svg viewBox="0 0 64 64" aria-hidden="true"><path class="sh" d="M32 5 54 13v17c0 14-9 24-22 29C19 54 10 44 10 30V13z"/><path class="ck" pathLength="30" d="M21 32l8 8 14-16"/></svg><b>${e}</b>${c ? `<span>${c}</span>` : ""}</div>`;
function secChart(e, c) {
  const s = Array.from({ length: 24 }, () => ({ n: 0, s: 0 })),
    a = { critical: 3, high: 3, medium: 2 };
  e.forEach((d) => {
    const _ = Math.floor((new Date(d.at) - c) / 36e5);
    _ >= 0 && _ < 24 && (s[_].n++, (s[_].s = Math.max(s[_].s, a[d.severity] || 1)));
  });
  const r = (d) => String(new Date(c + d * 36e5).getHours()).padStart(2, "0") + ":00",
    o = Math.max(...s.map((d) => d.n)),
    l = s.findIndex((d) => d.n === o),
    n = e.length >= 1e3,
    u = s
      .map((d, _) =>
        d.n
          ? `<i style="--h:${Math.max(8, Math.round((d.n / o) * 100))}%;--c:${d.s === 3 ? "var(--er)" : d.s === 2 ? "var(--wa)" : "var(--ac)"};--k:${_}" title="${r(_)} · ${d.n} ${t("sec_ev_n")}"></i>`
          : `<i class="z" style="--k:${_}" title="${r(_)} · 0"></i>`,
      )
      .join("");
  return (
    `<section class="card secc secchart"><h3>${t("sec_chart_t")}</h3>` +
    (e.length
      ? `<div class="secsum"><span>${t("sec_chart_total")}: <b>${e.length}${n ? "+" : ""}</b></span><span>${t("sec_chart_peak")}: <b>${r(l)}</b> · ${o} ${t("sec_ev_n")}</span></div><div class="sect" role="img" aria-label="${esc(t("sec_chart_t"))}: ${e.length}">${u}</div><div class="sectl"><span>${r(0)}</span><span>${r(12)}</span><span>${r(23)}</span></div><div class="secleg"><span><i style="--c:var(--er)"></i>${t("sec_leg_hi")}</span><span><i style="--c:var(--wa)"></i>${t("sec_leg_md")}</span><span><i style="--c:var(--ac)"></i>${t("sec_leg_lo")}</span></div>${n ? `<small style="color:var(--tx2)">${t("sec_chart_cut")}</small>` : ""}`
      : secClear(t("sec_clear_t"), t("sec_chart_none"))) +
    "</section>"
  );
}
const secLiveOn = () => {
    if (SECST.live == null)
      try {
        SECST.live = localStorage.getItem("ibk-sec-live") !== "0";
      } catch {
        SECST.live = !0;
      }
    return SECST.live;
  },
  secAgoS = (e) => {
    const c = Math.max(0, Math.round((Date.now() - e) / 1e3));
    return c < 5 ? t("sec_now") : c < 60 ? c + " " + t("sec_sec") : secAgo(new Date(e));
  };
function secBar(e) {
  if (!SEC_LIVE[e]) return "";
  const c = secLiveOn();
  return `<div class="secbar${c ? "" : " off"}" id="secBar"><span class="live"><i class="dot"></i><span id="secLv">${t(c ? "sec_live" : "sec_paused")}</span></span><span class="ago" id="secAgo"></span><span class="sp"></span>${secBtn("sec_refresh", "↻ " + t("sec_refresh"))}${secBtn("sec_live", `<span id="secLvB">${t(c ? "sec_pause" : "sec_resume")}</span>`)}</div>`;
}
function secLiveSet(e) {
  SECST.live = e;
  try {
    localStorage.setItem("ibk-sec-live", e ? "1" : "0");
  } catch {}
  const c = $("#secBar"),
    i = $("#secLv"),
    s = $("#secLvB");
  (c && c.classList.toggle("off", !e),
    i && (i.textContent = t(e ? "sec_live" : "sec_paused")),
    s && (s.textContent = t(e ? "sec_pause" : "sec_resume")),
    e && (SECST.next = 0));
}
function secEvRows(e, c) {
  return (
    (c = c || {}),
    e
      .map(
        (
          i,
        ) => `<tr data-sv="${esc(i.severity)}"${secNew(i)}><td>${fmtD(i.at)}<br><small style="color:var(--tx2)">${secAgo(i.at)}</small></td><td>${secSev(i.severity)}</td><td><b>${esc(secKind(i.kind))}</b><br><small style="color:var(--tx2)">${esc(i.summary || (i.detail && i.detail.summary) || "")}</small></td>
    <td dir="ltr" style="text-align:start"><span class="secmono">${esc(i.ip || "—")}</span>${i.verified === !1 ? `<br><small style="color:var(--tx2)">${t("sec_unverified")}</small>` : ""}</td><td dir="ltr" style="text-align:start"><span class="secmono">${esc(i.path || "")}</span></td><td>${i.hits > 1 ? "×" + i.hits : ""}</td><td>${secSt(i.status || "open")}</td>
    ${c.act && secW() ? `<td class="secact">${["investigating", "handled", "false_positive"].map((s) => (i.status === s ? "" : secBtn("sec_ev", t("sec_st_" + s), `data-id="${i.id}" data-st="${s}"`))).join("")}${i.ip ? secBtn("sec_blk", t("sec_block"), `data-ip="${esc(i.ip)}" data-ev="${i.id}"`, "d") : ""}</td>` : c.act ? "<td></td>" : ""}</tr>`,
      )
      .join("")
  );
}
const secEvHead = (e) => [t("when"), t("sec_sev"), t("sec_event"), "IP", "Path", "", t("status")].concat(e ? [""] : []);
async function secOverview() {
  const c = Math.floor(Date.now() / 36e5) * 36e5 - 828e5,
    [i, s, a, r] = await Promise.all([
      secRpc("sec_overview"),
      secQ(sb.from("security_actions").select("*").eq("status", "proposed").order("at", { ascending: !1 }).limit(5)),
      secQ(
        sb
          .from("security_events")
          .select("*")
          .in("severity", ["critical", "high", "medium"])
          .in("status", ["open", "investigating"])
          .order("at", { ascending: !1 })
          .limit(6),
      ),
      secQ(
        sb.from("security_events").select("at,severity").gte("at", new Date(c).toISOString()).order("at", { ascending: !1 }).limit(1e3),
      ).catch(() => null),
    ]),
    o = i.risk,
    l = i.backup,
    n = l.last_verified_at
      ? `${secAgo(l.last_verified_at)} · ${l.last_restore_ok ? "✓ " + t("sec_restore_ok") : "✗"}`
      : `<span class="chip er">${t("sec_none")}</span>`;
  return `<div class="card secrisk" style="--c:${secLvl(o.level)}"><div class="row2" style="gap:22px;flex-wrap:wrap">${secGauge(o)}<div style="flex:1;min-width:240px"><h2 style="margin:0">${t("sec_risk")}: <span style="color:${secLvl(o.level)}">${t("sec_lvl_" + o.level)}</span></h2>
    <p style="margin:6px 0;color:var(--tx2)">${o.reasons.length ? o.reasons.map((u) => `<span class="chip wa" style="margin-inline-end:6px">${esc(u)}</span>`).join("") : t("sec_no_reasons")}</p>
    <small style="color:var(--tx2)">${t("sec_risk_note")}</small></div>${secW() ? `<div class="secact" style="display:flex;gap:8px;flex-wrap:wrap">${secBtn("sec_scan", t("sec_run_scan"), "", "p")}${secBtn("sec_sites", t("sec_run_sites"))}${secBtn("sec_backup", t("sec_backup_now"))}</div>` : ""}</div></div>
  <div class="stats" style="margin:16px 0">${secKpi(i.events.total_24h, "sec_k_ev24", "threats")}${secKpi(i.events.failed_logins_24h, "sec_k_fail", "threats")}${secKpi(i.events.waf_blocks_24h, "sec_k_waf", "firewall")}${secKpi(i.findings.open, "sec_k_find", "scanner", i.findings.critical > 0 ? "er" : i.findings.open > 0 ? "wa" : "ok")}${secKpi(i.blocks.active, "sec_k_blocks", "firewall")}${secKpi(i.actions.awaiting_approval, "sec_k_appr", "incident", i.actions.awaiting_approval > 0 ? "wa" : "ok")}${secKpi(i.sites.quarantined, "sec_k_quar", "isolation", i.sites.quarantined > 0 ? "wa" : "")}${secKpi(i.sites.down_now, "sec_k_down", "isolation", i.sites.down_now > 0 ? "er" : "ok")}</div>
  ${r ? secChart(r, c) : ""}
  <div class="grid secgrid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
  ${secCard(
    t("sec_posture"),
    `<table class="secmini"><tr><td>${t("sec_p_rls")}</td><td><b>${i.database.tables_rls}/${i.database.tables}</b> ${secYes(i.database.tables_rls === i.database.tables)}</td></tr>
    <tr><td>${t("sec_p_backup")}</td><td>${n}</td></tr><tr><td>${t("sec_p_scan")}</td><td>${i.findings.last_scan_at ? secAgo(i.findings.last_scan_at) : `<span class="chip er">${t("sec_none")}</span>`}</td></tr>
    <tr><td>${t("sec_p_uptime")}</td><td>${i.uptime.ok_ratio_24h == null ? "—" : i.uptime.ok_ratio_24h + "%"} <small style="color:var(--tx2)">(${i.sites.monitored_24h}/${i.sites.published})</small></td></tr>
    <tr><td>${t("sec_p_users")}</td><td>${i.users.total} · ${t("sec_p_priv")} ${i.users.privileged} · ${t("sec_p_susp")} ${i.users.suspended}</td></tr>
    <tr><td>${t("sec_p_find")}</td><td>${secSev("critical")} ${i.findings.critical} ${secSev("high")} ${i.findings.high} ${secSev("medium")} ${i.findings.medium}</td></tr></table>`,
  )}
  ${secCard(t("sec_hot"), a.length ? tbl([t("when"), t("sec_sev"), t("sec_event"), "IP", "Path", "", t("status")], [secEvRows(a)]) : secClear(t("sec_clear_t"), t("sec_none_open")), "", "secw")}
  ${s.length ? secCard(t("sec_pending"), s.map((u) => `<div class="row2" style="padding:6px 0;border-bottom:1px solid var(--bd)"><b>${esc(T[L]["sec_act_" + u.action] || u.action)}</b><span dir="ltr" class="secmono">${esc(u.target_id.slice(0, 40))}</span><span class="sp"></span><a class="btn s sm" href="#/admin/security/incident">${t("open")}</a></div>`).join("")) : ""}</div>`;
}
async function secThreats() {
  let e = sb.from("security_events").select("*").order("at", { ascending: !1 }).limit(120);
  (SECF.sev === "high" ? (e = e.in("severity", ["critical", "high"])) : SECF.sev && (e = e.eq("severity", SECF.sev)),
    SECF.st && (e = e.eq("status", SECF.st)));
  const c = await secQ(e),
    i = (s, a, r) => `<button class="chip pk${SECF[s] === a ? " on" : ""}" data-act="sec_f" data-k="${s}" data-v="${a}">${r}</button>`;
  return (
    `<div class="row2" style="flex-wrap:wrap;gap:8px;margin-bottom:12px"><small>${t("sec_sev")}:</small>${i("sev", "", t("sec_all"))}${i("sev", "high", t("sec_sev_high") + "+")}${i("sev", "medium", t("sec_sev_medium"))}${i("sev", "low", t("sec_sev_low"))}${i("sev", "info", t("sec_sev_info"))}
    <span style="width:14px"></span><small>${t("status")}:</small>${i("st", "", t("sec_all"))}${i("st", "open", t("sec_st_open"))}${i("st", "investigating", t("sec_st_investigating"))}${i("st", "handled", t("sec_st_handled"))}${i("st", "false_positive", t("sec_st_false_positive"))}</div>` +
    (c.length
      ? tbl(secEvHead(!0), [secEvRows(c, { act: !0 })])
      : `<div class="card">${SECF.st === "open" && !SECF.sev ? secClear(t("sec_clear_t"), t("sec_none_open2")) : secClear(t("sec_none_match"))}</div>`) +
    `<p style="color:var(--tx2);font-size:13px;margin-top:10px">${t("sec_threats_note")}</p>`
  );
}
const SEC_SCAN_KINDS = ["db", "deps", "dast"];
async function secFindingsTable(e, c) {
  const i = await secQ(
      sb
        .from("security_findings")
        .select("*")
        .in("kind", e)
        .in("status", ["open", "accepted"])
        .order("last_seen", { ascending: !1 })
        .limit(150),
    ),
    s = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
  return (
    i.sort((a, r) => (s[a.severity] ?? 9) - (s[r.severity] ?? 9)),
    tbl(
      [t("sec_sev"), t("sec_rule"), t("sec_object"), t("sec_detail"), t("status"), secW() ? "" : null].filter((a) => a !== null),
      i.map(
        (
          a,
        ) => `<tr><td>${secSev(a.severity)}</td><td><b>${esc(a.rule)}</b><br><small style="color:var(--tx2)">${esc(a.kind)}</small></td><td>${esc(a.object || "")}${c && a.website_id ? `<br><a href="#/app/site/${esc(a.website_id)}"><small>${t("open_")}</small></a>` : ""}</td>
    <td>${esc(a.detail || "")}${a.suggestion ? `<br><small style="color:var(--tx2)">→ ${esc(a.suggestion)}</small>` : ""}</td><td>${secSt(a.status)}</td>
    ${
      secW()
        ? `<td class="secact">${["fixed", "accepted", "false_positive"]
            .filter((r) => r !== a.status)
            .map((r) => secBtn("sec_fi", t("sec_st_" + r), `data-id="${a.id}" data-st="${r}"`))
            .join("")}</td>`
        : ""
    }</tr>`,
      ),
    )
  );
}
async function secScans(e) {
  const c = await secQ(sb.from("security_scans").select("*").in("kind", e).order("id", { ascending: !1 }).limit(8));
  return tbl(
    [t("when"), t("sec_kind"), t("sec_source"), t("status"), t("sec_summary")],
    c.map(
      (i) =>
        `<tr><td>${fmtD(i.started_at)}</td><td>${esc(i.kind)}</td><td>${esc(i.source)}</td><td>${secSt(i.status)}</td><td><small>${esc(
          i.summary
            ? Object.entries(i.summary)
                .map(([s, a]) => s + ": " + a)
                .join(" · ")
            : "",
        )}</small></td></tr>`,
    ),
  );
}
async function secScanner() {
  const [e, c] = await Promise.all([secFindingsTable(SEC_FIND_SCAN), secScans(SEC_SCAN_KINDS)]),
    i = secW()
      ? secCard(
          t("sec_import"),
          `<p style="color:var(--tx2);margin-top:0">${t("sec_import_d")}</p><div class="row2" style="flex-wrap:wrap"><select id="secTool"><option value="trivy">Trivy</option><option value="npm-audit">npm audit</option><option value="osv">OSV-Scanner</option><option value="zap">OWASP ZAP</option><option value="semgrep">Semgrep</option><option value="gitleaks">Gitleaks</option></select><input type="file" id="secSarif" accept=".sarif,.json,application/json">${secBtn("sec_sarif", t("sec_import_go"), "", "p")}</div>`,
        )
      : "";
  return `<div class="row2" style="margin-bottom:14px;flex-wrap:wrap">${secW() ? secBtn("sec_scan", t("sec_run_scan"), "", "p") : ""}<span class="sp"></span><small style="color:var(--tx2)">${t("sec_scanner_note")}</small></div>${e}<h3 style="margin:22px 0 8px">${t("sec_scans")}</h3>${c}<br>${i}`;
}
const SEC_SITE_RULES = [
  "site.service_role_key",
  "site.private_key",
  "site.secret_token",
  "site.eval",
  "site.javascript_url",
  "site.form_external",
  "site.script_untrusted_host",
  "site.mixed_content",
  "site.cookie_write",
  "site.document_write",
  "site.oversized",
];
async function secCode() {
  const [e, c] = await Promise.all([secFindingsTable(SEC_FIND_CODE, !0), secScans(["site", "code", "secrets"])]);
  return `<div class="card" style="margin-bottom:14px"><p style="margin-top:0">${t("sec_code_d")}</p><div class="row2" style="flex-wrap:wrap;gap:6px">${SEC_SITE_RULES.map((i) => `<span class="chip">${esc(i.slice(5))}</span>`).join("")}</div>
    <p style="color:var(--tx2);font-size:13px;margin-bottom:0">${t("sec_code_nofix")}</p>${secW() ? `<div class="row2" style="margin-top:10px">${secBtn("sec_sites", t("sec_run_sites"), "", "p")}</div>` : ""}</div>${e}<h3 style="margin:22px 0 8px">${t("sec_scans")}</h3>${c}`;
}
const SEC_WAF_RULES = [
  ["traversal", "waf_r_traversal"],
  ["probe", "waf_r_probe"],
  ["sqli", "waf_r_sqli"],
  ["xss", "waf_r_xss"],
  ["ssrf", "waf_r_ssrf"],
  ["cmd", "waf_r_cmd"],
  ["url_length", "waf_r_len"],
  ["rate", "waf_r_rate"],
];
async function secFirewall() {
  const [e, c, i] = await Promise.all([
      secQ(
        sb
          .from("security_events")
          .select("kind,ip,path,hits,at,verified,detail")
          .like("kind", "waf.%")
          .order("at", { ascending: !1 })
          .limit(300),
      ),
      secQ(sb.from("security_blocks").select("*").order("created_at", { ascending: !1 }).limit(40)),
      secRpc("sec_settings_get"),
    ]),
    s = (l, n) => {
      const u = {};
      return (
        e.forEach((d) => {
          const _ = d[l];
          _ && (u[_] = (u[_] || 0) + (d.hits || 1));
        }),
        Object.entries(u)
          .sort((d, _) => _[1] - d[1])
          .slice(0, n)
      );
    },
    a = {};
  e.forEach((l) => {
    const n = (l.detail && l.detail.rule) || l.kind;
    a[n] = (a[n] || 0) + (l.hits || 1);
  });
  const r = Date.now(),
    o = c.filter((l) => !l.lifted_at && new Date(l.expires_at) > r);
  return `${i.report_key_set ? "" : `<div class="card" style="border-color:var(--wa);margin-bottom:14px">⚠ ${t("sec_nokey")}</div>`}
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr))">
  ${secCard(
    t("sec_waf_rules"),
    tbl(
      [t("sec_rule"), t("sec_detail"), t("sec_hits")],
      SEC_WAF_RULES.map(([l, n]) => `<tr><td><b>${l}</b></td><td><small>${t("sec_" + n)}</small></td><td>${a[l] || 0}</td></tr>`),
    ),
  )}
  ${secCard(
    t("sec_top_ips"),
    tbl(
      ["IP", t("sec_hits")],
      s("ip", 8).map(
        ([l, n]) => `<tr><td dir="ltr" style="text-align:start"><span class="secmono">${esc(l)}</span></td><td>${n}</td></tr>`,
      ),
    ),
  )}
  ${secCard(
    t("sec_top_paths"),
    tbl(
      ["Path", t("sec_hits")],
      s("path", 8).map(
        ([l, n]) => `<tr><td dir="ltr" style="text-align:start"><span class="secmono">${esc(l)}</span></td><td>${n}</td></tr>`,
      ),
    ),
  )}</div>
  <h3 style="margin:22px 0 8px">${t("sec_blocks")} <small style="color:var(--tx2)">(${o.length} ${t("sec_active")})</small></h3>
  ${secW() ? `<div class="row2" style="flex-wrap:wrap;margin-bottom:10px"><input id="secIp" placeholder="IP" dir="ltr" style="width:170px"><input id="secMin" type="number" min="1" max="10080" value="60" style="width:100px" title="${t("sec_minutes")}"><input id="secWhy" placeholder="${t("sec_reason")}" style="flex:1;min-width:160px">${secBtn("sec_blk_form", t("sec_block"), "", "d")}</div>` : ""}
  ${tbl(
    ["IP", t("sec_reason"), t("when"), t("sec_expires"), t("status"), secW() ? "" : null].filter((l) => l !== null),
    c.map((l) => {
      const n = !l.lifted_at && new Date(l.expires_at) > r;
      return `<tr><td dir="ltr" style="text-align:start"><span class="secmono">${esc(l.ip)}</span></td><td>${esc(l.reason || "")}${l.automatic ? ` <span class="chip">${t("sec_auto")}</span>` : ""}</td><td>${fmtD(l.created_at)}</td><td>${fmtD(l.expires_at)}</td><td>${secSt(n ? "active" : "handled")}</td>${secW() ? `<td>${n ? secBtn("sec_unblk", t("sec_unblock"), `data-id="${l.id}"`) : ""}</td>` : ""}</tr>`;
    }),
  )}
  <p style="color:var(--tx2);font-size:13px;margin-top:10px">${t("sec_fw_note")}</p>`;
}
const SEC_MATRIX = [
  ["super_admin", 1, 1, 1, 1, 1],
  ["security_admin", 1, 1, 0, 0, 0],
  ["auditor", 1, 0, 0, 0, 0],
  ["admin", 0, 0, 0, 0, 0],
  ["support_agent", 0, 0, 0, 0, 0],
];
async function secAccess() {
  const e = await secRpc("sec_access_overview");
  let c = null;
  try {
    const s = await sb.auth.mfa.listFactors();
    c = (s.data && s.data.totp) || [];
  } catch {
    c = [];
  }
  const i = c.find((s) => s.status === "verified");
  return `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
  ${secCard(
    t("sec_my"),
    `<p>${t("sec_mfa")}: ${i ? `<span class="chip ok">${t("sec_mfa_on")}</span>` : `<span class="chip er">${t("sec_mfa_off")}</span>`}</p>
    ${i ? "" : `<div id="secEnroll">${secBtn("sec_mfa_enroll", t("sec_mfa_enroll"), "", "p")}</div>`}
    <div class="row2" style="margin-top:12px;flex-wrap:wrap">${secBtn("sec_logout_all", t("sec_logout_all"))}</div><small style="color:var(--tx2);display:block;margin-top:8px">${t("sec_idle_note")}</small>`,
  )}
  ${secCard(
    t("sec_matrix"),
    tbl(
      [t("role"), t("sec_m_read"), t("sec_m_write"), t("sec_m_crit"), t("sec_m_export"), t("sec_m_roles")],
      SEC_MATRIX.map(
        (s) =>
          `<tr><td>${esc(ROLE(s[0]))}</td>${s
            .slice(1)
            .map((a) => `<td>${a ? "✓" : "—"}</td>`)
            .join("")}</tr>`,
      ),
    ) + `<small style="color:var(--tx2)">${t("sec_matrix_note")}</small>`,
  )}</div>
  <h3 style="margin:22px 0 8px">${t("sec_staff")} <small style="color:var(--tx2)">(MFA: ${e.mfa_required === "on" ? t("sec_required") : t("sec_optional")})</small></h3>
  ${tbl(
    [t("name"), t("role"), t("status"), "MFA", t("sec_last_in"), t("sec_sessions"), ""],
    e.staff.map(
      (
        s,
      ) => `<tr><td>${esc(s.name)}</td><td>${isSuper() && s.role !== "super_admin" ? `<select data-chg="role" data-id="${s.id}">${ROLES.map((a) => `<option ${a === s.role ? "selected" : ""}>${a}</option>`).join("")}</select>` : esc(ROLE(s.role))}</td><td>${secSt(s.status)}</td><td>${secYes(s.mfa_enrolled)}</td><td>${s.last_sign_in_at ? secAgo(s.last_sign_in_at) : "—"}</td><td>${s.sessions}</td>
    <td class="secact"><a class="btn s sm" href="#/admin/security/user/${s.id}">${t("sec_panel")}</a></td></tr>`,
    ),
  )}
  <h3 style="margin:22px 0 8px">${t("sec_recent_changes")}</h3>${tbl(
    [t("when"), t("sec_sev"), t("sec_detail")],
    e.recent_changes.map((s) => `<tr><td>${fmtD(s.at)}</td><td>${secSev(s.severity)}</td><td>${esc(s.summary || s.kind)}</td></tr>`),
  )}`;
}
const SEC_EDGE_FN = [
  ["bookings", "public", "bk"],
  ["orders", "public", "od"],
  ["track", "public", "tr"],
  ["ai-gateway", "jwt", "ai"],
  ["contract-center", "jwt", "cc"],
  ["ops-ai", "super", "op"],
];
async function secApi() {
  const e = await secRpc("sec_api_overview");
  return `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
  ${secCard(t("sec_anon_fn"), `<p style="color:var(--tx2);margin-top:0">${t("sec_anon_fn_d")}</p><div class="row2" style="flex-wrap:wrap;gap:6px">${e.anon_functions.map((c) => `<span class="chip secmono">${esc(c)}</span>`).join("") || "—"}</div>`)}
  ${secCard(
    t("sec_anon_tb"),
    e.anon_tables.length
      ? tbl(
          [t("sec_table"), t("sec_priv")],
          e.anon_tables.map(
            (c) =>
              `<tr><td><span class="secmono">${esc(c.table)}</span></td><td><span class="chip ${/[IUD]/.test(c.priv) ? "er" : "ok"}">${esc(c.priv)}</span></td></tr>`,
          ),
        )
      : `<p>${t("sec_none_anon")}</p>`,
  )}
  ${secCard(t("sec_definer"), `<p><b>${e.definer_for_users}</b> ${t("sec_definer_d")}</p>`)}</div>
  <h3 style="margin:22px 0 8px">${t("sec_edge")}</h3>${tbl(
    ["Function", t("sec_auth"), t("sec_protect")],
    SEC_EDGE_FN.map(
      ([c, i, s]) =>
        `<tr><td><span class="secmono">${c}</span></td><td><span class="chip ${i === "public" ? "wa" : "ok"}">${t("sec_auth_" + i)}</span></td><td><small>${t("sec_fn_" + s)}</small></td></tr>`,
    ),
  )}
  <h3 style="margin:22px 0 8px">${t("sec_7d")}</h3>${tbl(
    [t("when"), t("sec_k_auth"), "WAF", t("sec_k_client"), t("sec_k_app")],
    e.by_day.map((c) => `<tr><td>${esc(c.day)}</td><td>${c.auth}</td><td>${c.waf}</td><td>${c.client}</td><td>${c.app}</td></tr>`),
  )}
  <p style="color:var(--tx2);font-size:13px">${t("sec_api_note")}</p>`;
}
async function secDatabase() {
  const [e, c] = await Promise.all([secRpc("sec_db_matrix"), secFindingsTable(["db"])]),
    i = (s) => !s.rls || /[IUD]/.test(s.anon);
  return `<div class="row2" style="margin-bottom:12px;flex-wrap:wrap"><span class="chip ${e.every((s) => s.rls) ? "ok" : "er"}">RLS ${e.filter((s) => s.rls).length}/${e.length}</span><span class="chip ${e.some((s) => /[IUD]/.test(s.anon)) ? "er" : "ok"}">${t("sec_anon_write")}: ${e.filter((s) => /[IUD]/.test(s.anon)).length}</span><span class="sp"></span>${secW() ? secBtn("sec_scan", t("sec_run_scan"), "", "p") : ""}</div>
  <h3 style="margin:0 0 8px">${t("sec_findings")}</h3>${c}
  <h3 style="margin:22px 0 8px">${t("sec_matrix_db")}</h3>${tbl(
    [t("sec_table"), "RLS", t("sec_policies"), "anon", "authenticated", t("sec_rows")],
    e
      .sort((s, a) => i(a) - i(s))
      .map(
        (s) =>
          `<tr><td><span class="secmono">${esc(s.table)}</span></td><td>${secYes(s.rls)}</td><td>${s.policies}</td><td><span class="chip ${/[IUD]/.test(s.anon) ? "er" : s.anon ? "wa" : "ok"}">${esc(s.anon || "—")}</span></td><td>${esc(s.authenticated || "—")}</td><td>${s.rows}</td></tr>`,
      ),
  )}
  <p style="color:var(--tx2);font-size:13px">${t("sec_db_note")}</p>`;
}
async function secBackup() {
  const [e, c] = await Promise.all([
      secQ(sb.from("backup_runs").select("*").order("id", { ascending: !1 }).limit(15)),
      secRpc("sec_settings_get"),
    ]),
    i = e.find((r) => r.status === "ok" && r.verified_at),
    s = (c.jobs || []).find((r) => r.name === "ibtikar-sec-backup"),
    a = (r) => (r == null ? "—" : r / 1024 < 1024 ? Math.round(r / 1024) + " KB" : (r / 1048576).toFixed(1) + " MB");
  return `<div class="row2" style="flex-wrap:wrap;gap:8px;margin-bottom:14px"><span class="chip ${i ? "ok" : "er"}">${t("sec_last_ok")}: ${i ? secAgo(i.verified_at) : t("sec_none")}</span><span class="chip">${t("sec_schedule")}: ${s ? esc(s.schedule) + " UTC" : "—"}</span><span class="sp"></span>
    ${secW() ? secBtn("sec_backup", t("sec_backup_now"), "", "p") + (i ? secBtn("sec_verify", t("sec_verify_last"), `data-id="${i.id}"`) : "") : ""}${isSuper() && i ? secBtn("sec_export", t("sec_export"), `data-id="${i.id}"`) + secBtn("sec_key", t("sec_key"), "", "d") : ""}</div>
  ${tbl(
    [
      t("when"),
      t("sec_trigger"),
      t("status"),
      t("sec_tables"),
      t("sec_rows"),
      t("sec_size"),
      t("sec_verified"),
      t("sec_restore_test"),
      t("sec_dur"),
    ],
    e.map(
      (r) =>
        `<tr><td>${fmtD(r.started_at)}</td><td>${esc(r.trigger)}</td><td>${secSt(r.status)}${r.error ? `<br><small style="color:var(--er)">${esc(r.error)}</small>` : ""}</td><td>${r.tables ?? "—"}</td><td>${r.rows ?? "—"}</td><td>${a(r.bytes)}</td><td>${r.verified_at ? secYes(!0) : secYes(!1)}</td><td>${r.restore_ok == null ? "—" : secYes(r.restore_ok)}</td><td>${r.finished_at ? ((new Date(r.finished_at) - new Date(r.started_at)) / 1e3).toFixed(1) + "s" : "…"}</td></tr>`,
    ),
  )}
  <div class="card" style="margin-top:14px"><b>${t("sec_bk_how")}</b><ul style="margin:8px 0 0;padding-inline-start:20px;color:var(--tx2);font-size:13.5px"><li>${t("sec_bk_1")}</li><li>${t("sec_bk_2")}</li><li>${t("sec_bk_3")}</li><li>${t("sec_bk_4")}</li></ul></div>`;
}
async function secIncident() {
  const [e, c] = await Promise.all([
    secQ(sb.from("security_actions").select("*").order("at", { ascending: !1 }).limit(60)),
    secQ(sb.from("site_quarantine").select("id,website_id,slug,quarantined_at,restored_at").order("id", { ascending: !1 }).limit(15)),
  ]);
  return (
    (secW()
      ? secCard(
          t("sec_propose"),
          `<div class="row2" style="flex-wrap:wrap"><select id="secPA">${["block_ip", "suspend_site", "quarantine_site", "lock_user", "revoke_sessions"].map((s) => `<option value="${s}">${t("sec_act_" + s)}</option>`).join("")}</select><input id="secPT" placeholder="${t("sec_target_ph")}" dir="ltr" style="flex:1;min-width:220px"><input id="secPW" placeholder="${t("sec_reason")}" style="flex:1;min-width:160px">${secBtn("sec_prop_form", t("sec_propose_go"), "", "p")}</div><small style="color:var(--tx2)">${t("sec_propose_note")}</small>`,
        )
      : "") +
    `<h3 style="margin:22px 0 8px">${t("sec_actions")}</h3>` +
    tbl(
      [t("when"), t("sec_action"), t("sec_target"), t("sec_reason"), t("status"), t("sec_result"), ""],
      e.map(
        (
          s,
        ) => `<tr><td>${fmtD(s.at)}</td><td><b>${esc(T[L]["sec_act_" + s.action] || s.action)}</b>${s.automatic ? ` <span class="chip">${t("sec_auto")}</span>` : ""}<br>${secSev(s.severity)}</td><td dir="ltr" style="text-align:start"><span class="secmono">${esc(s.target_id)}</span></td><td>${esc(s.reason || "")}</td><td>${secSt(s.status)}</td><td><small>${esc(s.result || "")}</small></td>
    <td class="secact">${secW() && s.status === "proposed" ? secBtn("sec_dec", t("sec_approve"), `data-id="${s.id}" data-ok="1"`, "p") + secBtn("sec_dec", t("sec_reject"), `data-id="${s.id}" data-ok="0"`, "d") : ""}${secW() && s.status === "executed" && s.undo ? secBtn("sec_rb", t("sec_rollback"), `data-id="${s.id}"`) : ""}</td></tr>`,
      ),
    ) +
    `<h3 style="margin:22px 0 8px">${t("sec_quarantine")}</h3>` +
    tbl(
      ["Slug", t("when"), t("status")],
      c.map(
        (s) =>
          `<tr><td><span class="secmono">${esc(s.slug)}</span></td><td>${fmtD(s.quarantined_at)}</td><td>${secSt(s.restored_at ? "handled" : "active")}</td></tr>`,
      ),
    ) +
    `<p style="color:var(--tx2);font-size:13px;margin-top:10px">${t("sec_ir_note")}</p>`
  );
}
async function secIsolation() {
  const e = await secRpc("sec_sites_overview");
  return (
    `<p style="color:var(--tx2);margin-top:0">${t("sec_iso_d")}</p>` +
    tbl(
      [t("sname"), t("customer"), t("status"), t("sec_events7"), t("sec_quar"), ""],
      e.map(
        (
          c,
        ) => `<tr><td>${esc(c.name)}</td><td>${c.owner_id ? `<a href="#/admin/security/user/${esc(c.owner_id)}">${esc(c.owner_name || "—")}</a>` : "—"}</td><td>${stChip(c.status)}</td><td>${c.events_7d || 0}</td><td>${c.quarantined ? `<span class="chip er">${t("sec_quar")}</span>` : "—"}</td>
    <td class="secact">${secW() ? secBtn("sec_prop", t("sec_act_suspend_site"), `data-a="suspend_site" data-t="${esc(c.id)}"`) + secBtn("sec_prop", t("sec_act_quarantine_site"), `data-a="quarantine_site" data-t="${esc(c.id)}"`, "d") : ""}</td></tr>`,
      ),
    )
  );
}
async function secAudit() {
  const [e, c] = await Promise.all([
    secQ(sb.from("security_events").select("*").like("kind", "admin.%").order("at", { ascending: !1 }).limit(80)),
    secQ(sb.from("audit_logs").select("*").order("created_at", { ascending: !1 }).limit(60)),
  ]);
  return `<div class="row2" style="margin-bottom:10px"><h3 style="margin:0">${t("sec_admin_log")}</h3><span class="sp"></span>${secBtn("sec_csv", t("sec_csv"), 'data-what="audit"')}</div>
  ${tbl(
    [t("when"), t("sec_sev"), t("sec_event"), "IP"],
    e.map(
      (i) =>
        `<tr><td>${fmtD(i.at)}</td><td>${secSev(i.severity)}</td><td><b>${esc(secKind(i.kind))}</b><br><small style="color:var(--tx2)">${esc((i.detail && i.detail.summary) || "")}</small></td><td dir="ltr" style="text-align:start"><span class="secmono">${esc(i.ip || "")}</span></td></tr>`,
    ),
  )}
  <h3 style="margin:22px 0 8px">${t("sec_platform_log")}</h3>${tbl(
    [t("when"), t("sec_action"), t("sec_target"), t("sec_detail")],
    c.map(
      (i) =>
        `<tr><td>${fmtD(i.created_at)}</td><td>${esc(i.action)}</td><td>${esc(i.entity || "")}</td><td><small class="secmono">${esc(JSON.stringify(i.meta || {}).slice(0, 140))}</small></td></tr>`,
    ),
  )}
  <p style="color:var(--tx2);font-size:13px">${t("sec_audit_note")}</p>`;
}
async function secReports() {
  const e = SECST.rep,
    c = `<div class="row2 secnoprint" style="flex-wrap:wrap;margin-bottom:14px"><select id="secDays">${[7, 30, 90].map((s) => `<option value="${s}" ${e && e.period_days === s ? "selected" : ""}>${s} ${t("sec_day")}</option>`).join("")}</select>${secBtn("sec_rep", t("sec_gen"), "", "p")}${e ? secBtn("sec_print", t("sec_print")) + secBtn("sec_csv", t("sec_csv_ev"), 'data-what="events"') + secBtn("sec_csv", t("sec_csv_fi"), 'data-what="findings"') + secBtn("sec_csv", t("sec_csv_ac"), 'data-what="actions"') : ""}</div>`;
  if (!e) return c + `<div class="empty">${t("sec_rep_empty")}</div>`;
  const i = e.overview;
  return (
    c +
    `<div class="secrep card"><h2 style="margin-top:0">${t("sec_rep_title")} — ${e.period_days} ${t("sec_day")}</h2><p style="color:var(--tx2)">${fmtD(e.generated_at)} · IBTIKAR</p>
  <p><b>${t("sec_risk")}:</b> <span style="color:${secLvl(i.risk.level)}">${t("sec_lvl_" + i.risk.level)} (${i.risk.score}/100)</span> ${i.risk.reasons.map((s) => `<span class="chip wa">${esc(s)}</span>`).join(" ")}</p>
  <h3>${t("sec_rep_events")}</h3><p>${
    Object.entries(e.events_by_severity)
      .map(([s, a]) => `${secSev(s)} ${a}`)
      .join(" &nbsp; ") || "—"
  }</p>
  ${tbl(
    [t("sec_event"), t("sec_hits")],
    e.top_kinds.map((s) => `<tr><td>${esc(secKind(s.kind))}</td><td>${s.n}</td></tr>`),
  )}
  <h3>${t("sec_top_ips")}</h3>${tbl(
    ["IP", t("sec_hits")],
    e.top_ips.map((s) => `<tr><td dir="ltr" style="text-align:start">${esc(s.ip)}</td><td>${s.n}</td></tr>`),
  )}
  <h3>${t("sec_findings")} (${e.findings.length})</h3>${tbl(
    [t("sec_sev"), t("sec_rule"), t("sec_object"), t("status")],
    e.findings
      .slice(0, 40)
      .map(
        (s) => `<tr><td>${secSev(s.severity)}</td><td>${esc(s.rule)}</td><td>${esc(s.object || "")}</td><td>${secSt(s.status)}</td></tr>`,
      ),
  )}
  <h3>${t("sec_actions")} (${e.actions.length})</h3>${tbl(
    [t("when"), t("sec_action"), t("status")],
    e.actions
      .slice(0, 30)
      .map(
        (s) =>
          `<tr><td>${fmtD(s.at)}</td><td>${esc(T[L]["sec_act_" + s.action] || s.action)} → ${esc(String(s.target_id).slice(0, 36))}</td><td>${secSt(s.status)}</td></tr>`,
      ),
  )}
  <h3>${t("sec_backup")}</h3>${tbl(
    [t("when"), t("status"), t("sec_tables"), t("sec_rows"), t("sec_verified"), t("sec_restore_test")],
    e.backups
      .slice(0, 6)
      .map(
        (s) =>
          `<tr><td>${fmtD(s.started_at)}</td><td>${secSt(s.status)}</td><td>${s.tables ?? "—"}</td><td>${s.rows ?? "—"}</td><td>${secYes(!!s.verified_at)}</td><td>${s.restore_ok == null ? "—" : secYes(s.restore_ok)}</td></tr>`,
      ),
  )}
  <p style="color:var(--tx2);font-size:13px;margin-bottom:0">${t("sec_rep_disclaimer")}</p></div>`
  );
}
async function secSettings() {
  const e = await secRpc("sec_settings_get"),
    c = isSuper(),
    i = c ? "" : " disabled";
  return `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr))">
  ${secCard(t("sec_set_mfa"), `<label class="apsw"><input type="checkbox" data-chg="secmfa" ${e.require_mfa === "on" ? "checked" : ""}${i}> ${t("sec_set_mfa_l")}</label><small style="display:block;color:var(--tx2);margin-top:8px">${t("sec_set_mfa_d")}</small>`)}
  ${secCard(t("sec_set_allow"), `<input id="secAllow" value="${esc(e.ip_allow)}" dir="ltr" placeholder="203.0.113.5, 198.51.100.0/24"${i}><div class="row2" style="margin-top:8px">${c ? secBtn("sec_set", t("save"), 'data-k="security.ip_allow" data-in="secAllow"', "p") : ""}</div><small style="display:block;color:var(--tx2);margin-top:8px">${t("sec_set_allow_d")}</small>`)}
  ${secCard(t("sec_set_wkey"), `<p>${e.report_key_set ? `<span class="chip ok">${t("sec_set_on")}</span>` : `<span class="chip er">${t("sec_set_off")}</span>`}</p><input id="secWk" type="password" autocomplete="new-password" placeholder="${t("sec_set_newkey")} (16+)" dir="ltr"${i}><div class="row2" style="margin-top:8px">${c ? secBtn("sec_set", t("save"), 'data-k="security.report_key" data-in="secWk"', "p") + secBtn("sec_set", t("sec_set_clear"), 'data-k="security.report_key" data-clear="1"') : ""}</div><small style="display:block;color:var(--tx2);margin-top:8px">${t("sec_set_wkey_d")}</small>`)}
  ${secCard(t("sec_set_ikey"), `<p>${e.ingest_key_set ? `<span class="chip ok">${t("sec_set_on")}</span>` : `<span class="chip er">${t("sec_set_off")}</span>`}</p><input id="secIk" type="password" autocomplete="new-password" placeholder="${t("sec_set_newkey")} (24+)" dir="ltr"${i}><div class="row2" style="margin-top:8px">${c ? secBtn("sec_set", t("save"), 'data-k="security.ingest_key" data-in="secIk"', "p") + secBtn("sec_set", t("sec_set_clear"), 'data-k="security.ingest_key" data-clear="1"') : ""}</div><small style="display:block;color:var(--tx2);margin-top:8px">${t("sec_set_ikey_d")}</small>`)}</div>
  <h3 style="margin:22px 0 8px">${t("sec_jobs")}</h3>${tbl(
    [t("sec_job"), t("sec_schedule"), t("status"), t("sec_last_run")],
    (e.jobs || []).map(
      (s) =>
        `<tr><td><span class="secmono">${esc(s.name)}</span></td><td dir="ltr" style="text-align:start">${esc(s.schedule)}</td><td>${secSt(s.last_status === "succeeded" ? "ok" : s.last_status ? "failed" : "open")}</td><td>${s.last_run ? secAgo(s.last_run) : "—"}</td></tr>`,
    ),
  )}
  <div class="card" style="margin-top:14px"><b>${t("sec_set_notify")}</b><p style="color:var(--tx2);margin:6px 0 0;font-size:13.5px">${t("sec_set_notify_d")}</p></div>`;
}
async function secAttacks() {
  const A = (a, b) => (L === "en" ? b : a),
    since = new Date(Date.now() - 6048e5).toISOString(),
    [ev, ov] = await Promise.all([
      secQ(
        sb
          .from("security_events")
          .select("id,kind,severity,ip,path,hits,at,status")
          .neq("severity", "info")
          .gte("at", since)
          .order("at", { ascending: !1 })
          .limit(2e3),
      ),
      secRpc("sec_overview").catch(() => null),
    ]),
    now = Date.now(),
    d24 = ev.filter((x) => now - new Date(x.at) < 864e5),
    w = (x) => x.hits || 1,
    sum = (l) => l.reduce((n, x) => n + w(x), 0),
    hi = d24.filter((x) => x.severity === "critical" || x.severity === "high"),
    ips = new Set(d24.map((x) => x.ip).filter(Boolean)),
    grp = (l, k) => {
      const m = {};
      l.forEach((x) => {
        const v = k(x);
        v && (m[v] = (m[v] || 0) + w(x));
      });
      return Object.entries(m).sort((a, b) => b[1] - a[1]);
    },
    kinds = grp(ev, (x) => x.kind),
    ipTop = grp(d24, (x) => x.ip).slice(0, 8),
    pathTop = grp(d24, (x) => x.path).slice(0, 8),
    pal = ["#ff4d5e", "#ff9f43", "#ffd166", "#4cc3ff", "#0a5cff", "#9b8cff", "#2fe58a", "#8aa0c8"],
    tot = kinds.reduce((n, [, v]) => n + v, 0) || 1,
    top = kinds.slice(0, 7),
    rest = tot - top.reduce((n, [, v]) => n + v, 0);
  rest > 0 && top.push(["__o", rest]);
  let acc = 0;
  const stops =
      top
        .map(([, v], i) => {
          const f = (acc / tot) * 100;
          acc += v;
          return `${pal[i]} ${f}% ${(acc / tot) * 100}%`;
        })
        .join(",") || "var(--bd) 0 100%",
    lab = (k) => (k === "__o" ? A("أخرى", "Other") : secKind(k)),
    heat = Array.from({ length: 168 }, () => 0);
  ev.forEach((x) => {
    const dt = new Date(x.at),
      dd = Math.floor((now - dt) / 864e5),
      h = dt.getHours();
    dd < 7 && (heat[(6 - dd) * 24 + h] += w(x));
  });
  const hm = Math.max(1, ...heat),
    blips = d24
      .slice(0, 9)
      .map((x, i) => {
        const an = (((i * 137.5) % 360) * Math.PI) / 180,
          r = 18 + ((i * 29) % 58);
        return `<i style="--x:${(50 + Math.cos(an) * r).toFixed(1)}%;--y:${(50 + Math.sin(an) * r).toFixed(1)}%;--d:${(i * 0.27).toFixed(2)}s;--c:${x.severity === "critical" || x.severity === "high" ? "#ff4d5e" : "#ffb347"}"></i>`;
      })
      .join(""),
    lvl = ov && ov.risk ? ov.risk.level : "low",
    lt =
      lvl === "low"
        ? A("الوضع آمن", "Under control")
        : lvl === "medium"
          ? A("نشاط مشبوه", "Suspicious activity")
          : A("هجوم نشط", "Active attack"),
    bar = (l, mx) =>
      l.length
        ? l
            .map(
              ([k, v]) =>
                `<div class="atk-row"><span class="n" title="${esc(k)}">${esc(k)}</span><span class="atk-bar"><i style="--w:${Math.max(4, Math.round((v / mx) * 100))}%"></i></span><b>${v}</b></div>`,
            )
            .join("")
        : secClear(A("لا شيء", "Nothing here")),
    dayN = [0, 1, 2, 3, 4, 5, 6].map((i) =>
      new Date(now - (6 - i) * 864e5).toLocaleDateString(L === "en" ? "en" : "ar", { weekday: "short" }),
    ),
    feed = ev
      .slice(0, 20)
      .map((x) => {
        const c = x.severity === "critical" || x.severity === "high" ? "var(--er)" : x.severity === "medium" ? "var(--wa)" : "var(--ac)";
        return `<div class="atk-ev"${secNew(x)} style="--c:${c}"><span class="ic">${x.severity === "critical" || x.severity === "high" ? "!" : "•"}</span><div><b>${esc(secKind(x.kind))}</b><small>${esc(x.ip || "")} ${esc(x.path || "")}</small></div><time>${secAgo(x.at)}</time></div>`;
      })
      .join("");
  return `<div class="atk"><section class="atk-hero"><div class="atk-radar" aria-hidden="true">${blips}</div><div><span class="atk-live"><i></i>${A("مراقبة حية", "Live monitoring")}</span><h2>${lt}</h2><p>${A("كل محاولة اختراق على المنصة والمواقع تظهر هنا لحظة حدوثها.", "Every intrusion attempt on the platform and sites shows up here as it happens.")}</p><div class="atk-kp"><div class="${hi.length ? "hot" : ""}"><b>${sum(d24)}</b><span>${A("هجمات 24 ساعة", "Attacks · 24h")}</span></div><div class="${hi.length ? "hot" : ""}"><b>${sum(hi)}</b><span>${A("خطيرة", "Severe")}</span></div><div><b>${ips.size}</b><span>${A("مصادر مختلفة", "Unique sources")}</span></div><div><b>${ov ? ov.blocks.active : 0}</b><span>${A("محجوبة الآن", "Blocked now")}</span></div><div><b>${sum(ev)}</b><span>${A("آخر 7 أيام", "Last 7 days")}</span></div></div></div></section>
<div class="atk-g2">${secCard(A("أنواع الهجمات", "Attack types"), `<div class="atk-donut"><div class="atk-ring" style="--g:${stops}"><b>${tot === 1 && !kinds.length ? 0 : tot}</b></div><div class="atk-lg">${top.map(([k, v], i) => `<div><i style="--c:${pal[i]}"></i>${esc(lab(k))}<b>${v}</b></div>`).join("") || secClear(A("لا هجمات", "No attacks"))}</div></div>`)}${secCard(A("خريطة الحرارة · 7 أيام × 24 ساعة", "Heatmap · 7 days × 24h"), `<div class="atk-heat" role="img" aria-label="heatmap">${heat.map((v, i) => `<i style="--v:${Math.round((v / hm) * 100)}" title="${dayN[Math.floor(i / 24)]} ${String(i % 24).padStart(2, "0")}:00 · ${v}"></i>`).join("")}</div><div class="atk-hd"><span>00:00</span><span>12:00</span><span>23:00</span></div>`)}</div>
<div class="atk-g2">${secCard(A("أكثر المهاجمين (IP)", "Top attacking IPs"), `<div class="atk-rows">${bar(ipTop, ipTop.length ? ipTop[0][1] : 1)}</div>${secW() ? `<p style="margin:12px 0 0"><a class="btn s sm" href="#/admin/security/firewall">${A("إدارة الحظر", "Manage blocks")} →</a></p>` : ""}`)}${secCard(A("أكثر المسارات المستهدفة", "Most targeted paths"), `<div class="atk-rows">${bar(pathTop, pathTop.length ? pathTop[0][1] : 1)}</div>`)}</div>
${secCard(A("البث المباشر للهجمات", "Live attack feed"), `<div class="atk-feed">${feed || secClear(A("لا هجمات مسجلة. كل شيء هادئ.", "No attacks recorded. All quiet."))}</div>`)}</div>`;
}
const SECV = {
  attacks: secAttacks,
  overview: secOverview,
  threats: secThreats,
  scanner: secScanner,
  code: secCode,
  firewall: secFirewall,
  access: secAccess,
  api: secApi,
  database: secDatabase,
  backup: secBackup,
  incident: secIncident,
  isolation: secIsolation,
  audit: secAudit,
  reports: secReports,
  settings: secSettings,
};
async function secMfaGate() {
  let e = null,
    c = [];
  try {
    ((e = (await sb.auth.mfa.getAuthenticatorAssuranceLevel()).data), (c = ((await sb.auth.mfa.listFactors()).data || {}).totp || []));
  } catch {}
  const i = c.find((s) => s.status === "verified");
  return e && e.currentLevel === "aal2"
    ? `<div class="empty">${t("noaccess")}</div>`
    : `<div class="card" style="max-width:480px;margin:24px auto"><h3 style="margin-top:0">🔐 ${t("sec_gate_t")}</h3><p style="color:var(--tx2)">${t("sec_gate_d")}</p>
    ${i ? `<input id="secCode6" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="000000" dir="ltr" style="font-size:22px;letter-spacing:6px;text-align:center"><div class="row2" style="margin-top:10px">${secBtn("sec_mfa_verify", t("sec_verify_code"), `data-f="${i.id}"`, "p")}</div>` : `<div id="secEnroll">${secBtn("sec_mfa_enroll", t("sec_mfa_enroll"), "", "p")}</div>`}</div>`;
}
async function vASec(e) {
  if ((secI18n(), (SECST.nx = new Map()), (SECST.seen = null), !me)) return `<div class="wrap sec">${t("loginreq")}</div>`;
  const c = /^user\/([0-9a-f-]{36})$/.exec(e || "");
  if (c && (isSec() || isAdm())) return vASecUser(c[1]);
  if (!isSec()) return `<div class="wrap sec">${t("noaccess")}</div>`;
  const i = SEC_SECTIONS.includes(e) ? e : "overview",
    s = "#/admin/security" + (i === "overview" ? "" : "/" + i);
  let a;
  try {
    a = await SECV[i]();
  } catch (r) {
    a = r && r.message === "forbidden" ? await secMfaGate() : `<div class="empty">${esc(secErr(r))}</div>`;
  }
  return shell(
    SIDE_SEC(),
    s,
    `<div class="secp"><div class="ph"><h1>${ic("shield")} ${t("sec_s_" + i)}</h1><p style="color:var(--tx2);margin:4px 0 0">${t("sec_d_" + i)}</p></div><br>${secBar(i)}<div id="secBody">${a}</div></div>`,
  );
}
async function vASecUser(e) {
  secI18n();
  const c = isSec() ? SIDE_SEC() : SIDE_A(),
    i = isSec() ? "#/admin/security/access" : "#/admin/users";
  let s;
  try {
    s = await secRpc("sec_customer_overview", { p_user: e });
  } catch (n) {
    return shell(c, i, `<div class="empty">${n && n.message === "forbidden" && isSec() ? await secMfaGate() : esc(secErr(n))}</div>`);
  }
  const a = s.customer,
    r = s.risk,
    o = s.events,
    l = secW();
  return shell(
    c,
    i,
    `<div class="secp"><div class="row2" style="flex-wrap:wrap"><a class="btn s sm" href="${isSec() ? "#/admin/security/access" : "#/admin/users"}">← ${t("back")}</a><h1 style="margin:0">${ic("shield")} ${esc(a.name || "—")}</h1><span class="chip">${esc(ROLE(a.role))}</span>${secSt(a.status)}</div>
  <p style="color:var(--tx2);margin:6px 0 16px">${t("sec_user_d")}</p>
  <div class="card secrisk" style="--c:${secLvl(r.level)}"><div class="row2" style="gap:22px;flex-wrap:wrap">${secGauge(r)}<div style="flex:1;min-width:240px"><h2 style="margin:0">${t("sec_risk")}: <span style="color:${secLvl(r.level)}">${t("sec_lvl_" + r.level)}</span></h2>
    <p style="margin:6px 0">${r.reasons.length ? r.reasons.map((n) => `<span class="chip wa" style="margin-inline-end:6px">${esc(n)}</span>`).join("") : t("sec_no_reasons")}</p>
    <table class="secmini"><tr><td>MFA</td><td>${secYes(a.mfa_enrolled)}</td><td>${t("sec_sessions")}</td><td>${a.sessions}</td></tr><tr><td>${t("sec_last_in")}</td><td>${a.last_sign_in_at ? fmtD(a.last_sign_in_at) : "—"}</td><td>${t("sec_email_ok")}</td><td>${secYes(a.email_confirmed)}</td></tr>
    <tr><td>${t("sec_susp_sites")}</td><td>${s.isolation.suspended_sites}</td><td>${t("sec_quar")}</td><td>${s.isolation.quarantined_versions}</td></tr><tr><td>${t("sec_events7")}</td><td colspan="3">${["critical", "high", "medium", "low"].map((n) => `${secSev(n)} ${o.open_7d[n]}`).join(" &nbsp; ")}</td></tr></table></div>
    ${l && a.role !== "super_admin" ? `<div class="secact" style="display:flex;gap:8px;flex-wrap:wrap">${secBtn("sec_prop", t("sec_act_lock_user"), `data-a="lock_user" data-t="${esc(a.id)}"`, "d")}${secBtn("sec_prop", t("sec_act_revoke_sessions"), `data-a="revoke_sessions" data-t="${esc(a.id)}"`)}</div>` : ""}</div></div>
  <h3 style="margin:22px 0 8px">${t("sec_sites")} (${s.sites.length})</h3>${tbl(
    [t("sname"), t("sec_type"), t("status"), t("sec_pub"), t("sec_uptime"), "ms", t("sec_events7"), t("sec_findings"), ""],
    s.sites.map(
      (
        n,
      ) => `<tr><td><b>${esc(n.name)}</b></td><td>${esc(n.type || "")}</td><td>${stChip(n.status)}${n.quarantined ? ` <span class="chip er">${t("sec_quar")}</span>` : ""}</td><td>${n.published ? secYes(!0) : "—"}${n.hash ? `<br><small class="secmono">${esc(n.hash)}</small>` : ""}</td><td>${n.uptime_24h == null ? "—" : n.uptime_24h + "%"}${n.last_ok === !1 ? ` <span class="chip er">${t("sec_down")}</span>` : ""}</td><td>${n.latency_ms_24h ?? "—"}</td><td>${n.events_7d}</td><td>${n.open_findings}</td>
    <td class="secact"><a class="btn s sm" href="#/app/site/${esc(n.id)}">${t("open_")}</a>${l ? secBtn("sec_prop", t("sec_act_suspend_site"), `data-a="suspend_site" data-t="${esc(n.id)}"`) + secBtn("sec_prop", t("sec_act_quarantine_site"), `data-a="quarantine_site" data-t="${esc(n.id)}"`, "d") : ""}</td></tr>`,
    ),
  )}
  <h3 style="margin:22px 0 8px">${t("sec_s_threats")} (${o.total_30d} / 30 ${t("sec_day")})</h3>${tbl(secEvHead(!1), [secEvRows(o.recent)])}
  <h3 style="margin:22px 0 8px">${t("sec_findings")}</h3>${tbl(
    [t("sec_sev"), t("sec_rule"), t("sec_object"), t("sec_detail")],
    s.findings.map(
      (n) => `<tr><td>${secSev(n.severity)}</td><td>${esc(n.rule)}</td><td>${esc(n.object || "")}</td><td>${esc(n.detail || "")}</td></tr>`,
    ),
  )}
  <h3 style="margin:22px 0 8px">${t("sec_actions")}</h3>${tbl(
    [t("when"), t("sec_action"), t("sec_reason"), t("status"), ""],
    s.actions.map(
      (n) =>
        `<tr><td>${fmtD(n.at)}</td><td>${esc(T[L]["sec_act_" + n.action] || n.action)}</td><td>${esc(n.reason || "")}</td><td>${secSt(n.status)}</td><td>${l && n.status === "executed" ? secBtn("sec_rb", t("sec_rollback"), `data-id="${n.id}"`) : ""}</td></tr>`,
    ),
  )}
  <h3 style="margin:22px 0 8px">${t("sec_admin_log")}</h3>${tbl(
    [t("when"), t("sec_sev"), t("sec_detail")],
    s.admin_changes.map((n) => `<tr><td>${fmtD(n.at)}</td><td>${secSev(n.severity)}</td><td>${esc(n.summary || n.kind)}</td></tr>`),
  )}
  <p style="color:var(--tx2);font-size:13px">${t("sec_backup")}: ${s.backup.last_verified_at ? secAgo(s.backup.last_verified_at) : t("sec_none")} — ${esc(s.backup.scope)}</p></div>`,
  );
}
const secCsvCell = (e) => {
    let c = e == null ? "" : typeof e == "object" ? JSON.stringify(e) : String(e);
    return (/^[=+\-@\t\r]/.test(c) && (c = "'" + c), '"' + c.replace(/"/g, '""') + '"');
  },
  secCsv = (e, c) =>
    "\uFEFF" +
    [c.join(",")].concat(e.map((i) => c.map((s) => secCsvCell(i[s])).join(","))).join(`\r
`);
function secDownload(e, c, i) {
  const s = document.createElement("a"),
    a = URL.createObjectURL(new Blob([c], { type: i || "text/csv;charset=utf-8" }));
  ((s.href = a), (s.download = e), document.body.append(s), s.click(), s.remove(), setTimeout(() => URL.revokeObjectURL(a), 2e3));
}
function sarifToFindings(e) {
  const c = [];
  for (const i of (e && e.runs) || []) {
    const s = {};
    ((i.tool && i.tool.driver && i.tool.driver.rules) || []).forEach((a) => {
      s[a.id] = a;
    });
    for (const a of i.results || []) {
      const r = s[a.ruleId] || {},
        o = parseFloat((r.properties && r.properties["security-severity"]) || (a.properties && a.properties["security-severity"])),
        l = isNaN(o)
          ? { error: "high", warning: "medium", note: "low", none: "info" }[a.level || "warning"] || "low"
          : o >= 9
            ? "critical"
            : o >= 7
              ? "high"
              : o >= 4
                ? "medium"
                : "low",
        n = a.locations && a.locations[0] && a.locations[0].physicalLocation,
        u = n && n.artifactLocation && n.artifactLocation.uri,
        d = n && n.region && n.region.startLine;
      if (
        (c.push({
          rule: String(a.ruleId || "unknown").slice(0, 120),
          severity: l,
          object: ((u || "") + (d ? ":" + d : "")).slice(0, 300),
          detail: String((a.message && (a.message.text || a.message.markdown)) || "").slice(0, 600),
          suggestion: String((r.help && r.help.text) || (r.shortDescription && r.shortDescription.text) || "").slice(0, 400),
        }),
        c.length >= 500)
      )
        return c;
    }
  }
  return c;
}
async function secAct(e, c) {
  try {
    await secDo(e, c);
  } catch (i) {
    fail(new Error(secErr(i)));
  }
}
async function secDo(e, c) {
  const i = c.dataset.id,
    s = async (a) => {
      (a && toast(a), await render({ keep: !0 }));
    };
  if (e === "sec_refresh") {
    ((SECST.next = 0), await secRefresh());
    return;
  }
  if (e === "sec_live") {
    secLiveSet(!secLiveOn());
    return;
  }
  if (e === "sec_f") return ((SECF[c.dataset.k] = c.dataset.v), render({ keep: !0 }));
  if (e === "sec_scan") {
    const a = await secRpc("sec_run_scan", { p_kind: "db", p_source: "manual" });
    return s(t("sec_done") + " #" + a);
  }
  if (e === "sec_sites") {
    const a = await secRpc("sec_audit_sites");
    return s(`${t("sec_done")}: ${a.sites} ${t("sec_sites")} · ${a.findings} ${t("sec_findings")} (+${a.new})`);
  }
  if (e === "sec_backup") {
    if (!(await ibkAsk(t("sec_backup_q"), c))) return;
    toast(t("sec_working"));
    const a = await secRpc("sec_backup_run", { p_trigger: "manual" });
    if (!a.ok) throw new Error(a.error || "failed");
    return s(`${t("sec_bk_ok")}: ${a.tables} ${t("sec_tables")} · ${a.rows} ${t("sec_rows")}`);
  }
  if (e === "sec_verify") {
    toast(t("sec_working"));
    const a = await secRpc("sec_backup_verify", { p_run: +i });
    if (!a.ok) throw new Error(a.error || "failed");
    return s(t("sec_bk_ok"));
  }
  if (e === "sec_export") {
    if (!(await ibkAsk(t("sec_export_q"), c))) return;
    const a = await secRpc("sec_backup_export", { p_run: +i });
    return (secDownload("ibtikar-backup-" + i + ".json", a, "application/json"), s(t("sec_export_done")));
  }
  if (e === "sec_key") {
    if (!(await ibkAsk(t("sec_key_q"), c))) return;
    const a = await secRpc("sec_backup_key_export");
    ctModal(
      `<h3 style="margin-top:0">🔑 ${t("sec_key")}</h3><p style="color:var(--tx2);font-size:13px">${t("sec_key_d")}</p><input readonly dir="ltr" value="${esc(a)}" onclick="this.select()" style="width:100%;font-family:monospace"><div class="row2" style="margin-top:12px"><button class="btn p" data-act="ctclose">${t("close")}</button></div>`,
    );
    return;
  }
  if (e === "sec_ev") return (await secRpc("sec_event_update", { p_id: +i, p_status: c.dataset.st }), s());
  if (e === "sec_fi") {
    const a = ((c.dataset.st === "accepted" || c.dataset.st === "false_positive") && (await ibkPrompt(t("sec_note_q"), void 0, c))) || null;
    return (await secRpc("sec_finding_update", { p_id: +i, p_status: c.dataset.st, p_note: a }), s());
  }
  if (e === "sec_blk") {
    const a = await ibkPrompt(t("sec_minutes_q"), "60", c);
    return a === null
      ? void 0
      : (await secRpc("sec_block_ip", {
          p_ip: c.dataset.ip,
          p_minutes: parseInt(a, 10) || 60,
          p_reason: "manual from event",
          p_event: +c.dataset.ev || null,
          p_auto: !1,
        }),
        s(t("sec_blocked")));
  }
  if (e === "sec_blk_form") {
    const a = $("#secIp").value.trim();
    if (!a) throw new Error("bad_ip");
    return (
      await secRpc("sec_block_ip", {
        p_ip: a,
        p_minutes: parseInt($("#secMin").value, 10) || 60,
        p_reason: $("#secWhy").value.trim() || "manual",
        p_event: null,
        p_auto: !1,
      }),
      s(t("sec_blocked"))
    );
  }
  if (e === "sec_unblk") return (await secRpc("sec_unblock", { p_id: +i }), s(t("sec_unblocked")));
  if (e === "sec_prop" || e === "sec_prop_form") {
    const a = e === "sec_prop" ? c.dataset.a : $("#secPA").value,
      r = e === "sec_prop" ? c.dataset.t : $("#secPT").value.trim();
    if (!r) throw new Error("bad_ip");
    const o = e === "sec_prop" ? await ibkPrompt(t("sec_reason_q"), void 0, c) : $("#secPW").value.trim() || "—";
    if (o === null || !String(o).trim()) return;
    const l = a === "block_ip" ? { minutes: parseInt(await ibkPrompt(t("sec_minutes_q"), "60", c), 10) || 60 } : {},
      n = await secRpc("sec_action_propose", { p_action: a, p_target: r, p_reason: o, p_event: null, p_evidence: l, p_auto: !1 });
    if (isSuper() && (await ibkAsk(t("sec_exec_now_q"), c))) {
      const u = await secRpc("sec_action_decide", { p_id: n, p_approve: !0, p_note: null });
      if (/^failed/.test(u)) throw new Error(u);
      return s(t("sec_executed") + ": " + u);
    }
    return s(t("sec_proposed") + " #" + n);
  }
  if (e === "sec_dec") {
    const a = c.dataset.ok === "1";
    if (a && !(await ibkAsk(t("sec_approve_q"), c))) return;
    const r = await secRpc("sec_action_decide", {
      p_id: +i,
      p_approve: a,
      p_note: a ? null : (await ibkPrompt(t("sec_note_q"), void 0, c)) || null,
    });
    if (/^failed/.test(r)) throw new Error(r);
    return s(r);
  }
  if (e === "sec_rb") {
    if (!(await ibkAsk(t("sec_rollback_q"), c))) return;
    const a = await secRpc("sec_action_rollback", { p_id: +i, p_note: null });
    return s(a);
  }
  if (e === "sec_set") {
    const a = c.dataset.k,
      r = c.dataset.clear ? "" : ($("#" + c.dataset.in) || {}).value || "";
    return (await secRpc("sec_setting_set", { p_key: a, p_value: r }), s(t("saved")));
  }
  if (e === "sec_rep")
    return ((SECST.rep = await secRpc("sec_report_pack", { p_days: parseInt($("#secDays").value, 10) || 30 })), render({ keep: !0 }));
  if (e === "sec_print") {
    (document.body.classList.add("secprint"), window.print(), setTimeout(() => document.body.classList.remove("secprint"), 500));
    return;
  }
  if (e === "sec_csv") {
    const a = c.dataset.what;
    if (a === "audit") {
      const o = await secQ(sb.from("security_events").select("*").like("kind", "admin.%").order("at", { ascending: !1 }).limit(1e3));
      return secDownload(
        "ibtikar-audit.csv",
        secCsv(
          o.map((l) => ({ ...l, summary: l.detail && l.detail.summary })),
          ["at", "kind", "severity", "actor_id", "ip", "summary"],
        ),
      );
    }
    if (!SECST.rep) return;
    const r = {
      events: ["at", "kind", "severity", "source", "ip", "path", "hits", "status", "summary"],
      findings: ["kind", "rule", "severity", "object", "detail", "suggestion", "status", "first_seen", "last_seen"],
      actions: ["at", "action", "target_type", "target_id", "severity", "status", "automatic", "reason", "result"],
    };
    return secDownload("ibtikar-security-" + a + ".csv", secCsv(SECST.rep[a], r[a]));
  }
  if (e === "sec_sarif") {
    const a = $("#secSarif").files[0];
    if (!a) throw new Error(t("sec_pick_file"));
    if (a.size > 5e6) throw new Error(t("sec_too_big"));
    const r = JSON.parse(await a.text()),
      o = sarifToFindings(r),
      l = await secRpc("sec_ingest_findings", { p_key: null, p_tool: $("#secTool").value, p_findings: o, p_complete: !0 });
    if (!l.ok) throw new Error("forbidden");
    return s(`${t("sec_done")}: ${l.findings} (+${l.new} / −${l.fixed})`);
  }
  if (e === "sec_mfa_enroll") {
    const a = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "IBTIKAR " + new Date().toISOString().slice(0, 10) });
    if (a.error) throw a.error;
    const r = a.data,
      o = $("#secEnroll");
    o.innerHTML = `<p style="color:var(--tx2)">${t("sec_mfa_scan")}</p><img alt="QR" src="${esc(r.totp.qr_code)}" style="width:180px;height:180px;background:#fff;border-radius:8px"><p><small dir="ltr" class="secmono" style="word-break:break-all">${esc(r.totp.secret)}</small></p><input id="secCode6" inputmode="numeric" maxlength="6" placeholder="000000" dir="ltr" style="font-size:20px;letter-spacing:5px;text-align:center;width:180px"><div class="row2" style="margin-top:8px">${secBtn("sec_mfa_verify", t("sec_verify_code"), `data-f="${esc(r.id)}"`, "p")}</div>`;
    return;
  }
  if (e === "sec_mfa_verify") {
    const a = ($("#secCode6").value || "").replace(/\D/g, "");
    if (a.length !== 6) throw new Error(t("sec_code_bad"));
    const r = await sb.auth.mfa.challenge({ factorId: c.dataset.f });
    if (r.error) throw r.error;
    const o = await sb.auth.mfa.verify({ factorId: c.dataset.f, challengeId: r.data.id, code: a });
    if (o.error) throw o.error;
    return (await loadMe(), s(t("sec_mfa_done")));
  }
  if (e === "sec_logout_all")
    return (await ibkAsk(t("sec_logout_all_q"), c))
      ? (await sb.auth.signOut({ scope: "global" }), (me = prof = null), invalidateCache(), go("#/login", { replace: !0 }))
      : void 0;
}
async function secChg(e) {
  e.disabled = !0;
  try {
    (await secRpc("sec_setting_set", { p_key: "security.require_mfa", p_value: e.checked ? "on" : "off" }), toast(t("saved")));
  } catch (c) {
    ((e.checked = !e.checked), fail(new Error(secErr(c))));
  }
  e.disabled = !1;
}
function secBusyUi() {
  if (document.querySelector("#ctov,.dlg-bg,.ck-bg")) return !0;
  const e = document.activeElement,
    c = $("#secBody"),
    i = getSelection();
  return c && e && /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && c.contains(e)
    ? !0
    : !!(c && i && !i.isCollapsed && i.anchorNode && c.contains(i.anchorNode));
}
function secTick() {
  if (!SECST.k || !$("#secBody")) {
    (clearInterval(SECST.tmr), (SECST.tmr = 0));
    return;
  }
  const c = $("#secAgo"),
    i = t("sec_updated") + ": " + secAgoS(SECST.at);
  (c && c.textContent !== i && (c.textContent = i),
    secLiveOn() && !document.hidden && !SECST.busy && Date.now() >= SECST.next && !secBusyUi() && secRefresh().catch(() => {}));
}
async function secRefresh() {
  const e = SECST.k;
  if (!e || SECST.busy) return;
  SECST.busy = 1;
  const c = (SECST.nx = new Map());
  try {
    const i = await SECV[e](),
      s = $("#secBody");
    if (!s || SECST.k !== e) return;
    const a = document.createElement("template");
    ((a.innerHTML = i),
      a.content.querySelectorAll("[data-count]").forEach((u) => {
        u.textContent = u.dataset.count;
      }));
    const r = [...a.content.children],
      o = [...s.children],
      l = (u) => u.replace(/ style="--i: ?\d+;?"/g, "");
    r.length !== o.length
      ? s.replaceChildren(...r)
      : r.forEach((u, d) => {
          l(o[d].outerHTML) !== u.outerHTML && o[d].replaceWith(u);
        });
    const n = SECST.seen ? [...c].filter(([u, d]) => !SECST.seen.has(u) && ["critical", "high", "medium"].includes(d)).length : 0;
    ((SECST.seen = c), (SECST.at = Date.now()), n && toast("⚠ " + n + " " + t("sec_new_ev"), 1));
  } catch (i) {
    i && i.message === "forbidden" && ((SECST.k = null), render({ keep: !0 }));
  } finally {
    ((SECST.busy = 0), (SECST.next = Date.now() + (SEC_LIVE[e] || 30) * 1e3));
  }
}
function secWire() {
  (clearInterval(SECST.tmr), (SECST.tmr = 0));
  const e = /^#\/admin\/security(?:\/([a-z]+))?$/.exec(location.hash || ""),
    c = e && (e[1] || "overview");
  ((SECST.k = SEC_LIVE[c] ? c : null),
    (SECST.seen = SECST.nx),
    SECST.k && ((SECST.at = Date.now()), (SECST.next = SECST.at + SEC_LIVE[c] * 1e3), secTick(), (SECST.tmr = setInterval(secTick, 1e3))));
}
const opsRiskChip = (e) => `<span class="chip ${e === "read" ? "ok" : e === "change" ? "wa" : "er"}">${t("ops_risk_" + e)}</span>`,
  opsStChip = (e) =>
    `<span class="chip ${e === "online" || e === "done" ? "ok" : e === "offline" || e === "error" || e === "failed" || e === "rejected" ? "er" : "wa"}">${t("ops_st_" + e)}</span>`;
function opsRun(e) {
  const c = e.status === "pending_approval";
  return `<div class="oprun"><div class="row2" style="flex-wrap:wrap"><code>${esc(e.command)}</code><span class="sp"></span>${esc(e.server_name || "")} ${opsRiskChip(e.risk)} ${opsStChip(e.status)}</div>${e.why ? `<small style="color:var(--tx2)">${esc(e.why)}</small>` : ""}
  ${e.output ? `<details><summary style="cursor:pointer;font-size:13px">${t("ops_output")}${e.exit_code != null ? " · exit " + esc(e.exit_code) : ""}</summary><pre>${esc(e.output)}</pre></details>` : ""}
  ${c ? `<div class="row2" style="margin-top:8px"><button class="btn p sm" data-act="opsapprove" data-id="${e.id}">${t("ops_approve")}</button><button class="btn d sm" data-act="opsreject" data-id="${e.id}">${t("ops_reject")}</button></div>` : ""}</div>`;
}
async function vAOps() {
  if (!isSuper()) return shell(SIDE_A(), "#/admin/ops", `<div class="empty">${t("noaccess")}</div>`);
  const [e, c, i] = await Promise.all([
      sb.from("ops_servers").select("*").order("created_at"),
      sb.from("ops_runs").select("*").order("created_at", { ascending: !1 }).limit(60),
      sb.from("ops_chat").select("*").order("id", { ascending: !1 }).limit(30),
    ]),
    s = e.data || [],
    a = c.data || [],
    r = (i.data || []).reverse(),
    o = Object.fromEntries(a.map((d) => [d.id, d])),
    l = a.filter((d) => d.status === "pending_approval"),
    n = (d) => `<div class="card opsrv"><div class="row2"><b>${esc(d.name)}</b><span class="sp"></span>${opsStChip(d.status)}</div>
    <p dir="ltr" style="text-align:start;color:var(--tx2);margin:6px 0">${esc(d.ssh_user)}@${esc(d.host)}:${esc(d.port)}</p>
    ${
      d.os_info
        ? `<small style="color:var(--tx2);white-space:pre-line">${esc(
            d.os_info
              .split(
                `
`,
              )
              .slice(0, 3).join(`
`),
          )}</small>`
        : ""
    }
    ${d.last_error ? `<p style="color:var(--er,#dc2626);font-size:13px;margin:6px 0 0">${esc(d.last_error)}</p>` : ""}
    <small style="display:block;margin-top:6px;color:var(--tx2)">${d.last_seen ? t("ops_seen") + " " + fmtD(d.last_seen) : ""}${(d.watch_services || []).length ? " · " + t("ops_watch") + ": " + esc(d.watch_services.join(", ")) : ""}</small>
    <label class="apsw" style="margin:10px 0 4px"><input type="checkbox" data-chg="opsauto" data-id="${d.id}" ${d.autonomy === "full_auto" ? "checked" : ""}> ${t("ops_full_auto")}</label>
    <div class="row2" style="flex-wrap:wrap;margin-top:8px"><button class="btn s sm" data-act="opstest" data-id="${d.id}">${t("ops_test")}</button><button class="btn s sm" data-act="opssecret" data-id="${d.id}">${t("ops_new_secret")}</button><button class="btn s sm" data-act="opswatch" data-id="${d.id}" data-cur="${esc((d.watch_services || []).join(","))}">${t("ops_watch_edit")}</button><button class="btn s sm" data-act="opsfp" data-id="${d.id}">${t("ops_fp")}</button><button class="btn d sm" data-act="opsdel" data-id="${d.id}" data-name="${esc(d.name)}">${t("del")}</button></div></div>`,
    u = r
      .map((d) =>
        d.role === "user"
          ? `<div class="opb u">${esc(d.content)}</div>`
          : `<div class="opb a">${esc(d.content).replace(/\n/g, "<br>")}${(d.run_ids || []).map((_) => (o[_] ? opsRun(o[_]) : "")).join("")}</div>`,
      )
      .join("");
  return shell(
    SIDE_A(),
    "#/admin/ops",
    `<div id="opsroot"><h2>${t("ops_title")}</h2><p style="color:var(--tx2);margin:6px 0 16px;max-width:70ch">${t("ops_intro")}</p>
  ${l.length ? `<div class="card" style="border-color:var(--wa);margin-bottom:16px"><h3 style="margin-top:0">${t("ops_pending")} (${l.length})</h3>${l.map(opsRun).join("")}</div>` : ""}
  <div class="grid" style="margin-bottom:18px">${s.map(n).join("") || `<div class="empty">${t("ops_none")}</div>`}</div>
  <details class="card" style="margin-bottom:18px" ${s.length ? "" : "open"}><summary style="cursor:pointer;font-weight:700">${t("ops_add")}</summary>
  <form data-form="opsadd" autocomplete="off" style="margin-top:12px"><div class="fg"><div><label>${t("ops_name")}</label><input name="name" required maxlength="60"></div><div><label>${t("ops_host")}</label><input name="host" required dir="ltr" placeholder="203.0.113.10"></div><div><label>${t("ops_port")}</label><input name="port" type="number" value="22" min="1" max="65535" dir="ltr"></div><div><label>${t("ops_user")}</label><input name="user" value="root" dir="ltr"></div></div>
  <div class="fg"><div><label>${t("ops_auth")}</label><select name="auth" id="opsauth"><option value="password">${t("ops_auth_pw")}</option><option value="key">${t("ops_auth_key")}</option></select></div><div><label>${t("ops_watch")} (${t("optional")})</label><input name="watch" dir="ltr" placeholder="ibtikar-deploy-agent, ibtikar-caddy"></div></div>
  <label>${t("ops_secret")}</label><textarea name="secret" required rows="3" dir="ltr" autocomplete="new-password" spellcheck="false" style="font-family:monospace" placeholder="password / -----BEGIN OPENSSH PRIVATE KEY-----"></textarea>
  <p style="color:var(--tx2);font-size:13px;margin:6px 0 12px">🔒 ${t("ops_secret_note")}</p><button class="btn p">${t("ops_add_btn")}</button></form></details>
  <div class="card"><h3 style="margin-top:0">${t("ops_chat")}</h3><div class="opschat" id="opsmsgs">${u || `<div class="opb a">${t("ops_hello")}</div>`}</div>
  <form data-form="opschat" class="ac-in" style="margin-top:12px"><select name="server" style="max-width:180px"><option value="">${t("ops_any_server")}</option>${s.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join("")}</select><textarea name="m" required maxlength="4000" rows="2" placeholder="${esc(t("ops_ph"))}"></textarea><button class="btn p">${t("c_send")}</button></form>
  <div class="row2" style="margin-top:8px;flex-wrap:wrap">${["ops_ex1", "ops_ex2", "ops_ex3"].map((d) => `<button type="button" class="chip pk" data-act="opsex">${t(d)}</button>`).join("")}<button type="button" class="chip pk" data-act="opsex" data-m="${esc(t("ops_continue"))}">${t("ops_continue")}</button></div></div>
  <h3 style="margin:22px 0 10px">${t("ops_log")}</h3>${tbl(
    [t("ops_server"), t("ops_cmd"), t("ops_risk"), t("ct_status"), t("ct_when")],
    a.map(
      (d) =>
        `<tr><td>${esc(d.server_name || "")}</td><td dir="ltr" style="text-align:start"><code style="font-size:12px;word-break:break-all">${esc(String(d.command).slice(0, 120))}</code></td><td>${opsRiskChip(d.risk)}</td><td>${opsStChip(d.status)}</td><td>${fmtD(d.created_at)}</td></tr>`,
    ),
  )}</div>`,
  );
}
async function vAPayments() {
  const e = isSuper(),
    [c, i, s, a] = await Promise.all([
      sb.from("site_payments").select("*").order("created_at", { ascending: !1 }).limit(300),
      sb.from("websites").select("id,name").neq("site_type", "app").order("created_at", { ascending: !1 }).limit(500),
      sb.from("profiles").select("id,full_name").limit(2e3),
      sb.from("platform_settings").select("value").eq("key", "edit.require_payment").maybeSingle(),
    ]),
    r = c.data || [],
    o = Object.fromEntries((i.data || []).map((_) => [_.id, _.name])),
    l = Object.fromEntries((s.data || []).map((_) => [_.id, _.full_name])),
    n = !(a.data && a.data.value === "false"),
    u = (_) => `<span class="chip ${_ === "approved" ? "ok" : _ === "rejected" ? "er" : "wa"}">${t("pay_" + _)}</span>`,
    d = (
      _,
    ) => `<tr><td>${esc(o[_.website_id] || "")}${_.modification_id ? ` <span class="chip">${t("ed_pay_edit")}</span>` : ""}</td><td>${esc(l[_.customer_id] || "")}</td><td dir="ltr" style="text-align:start">${esc(_.amount_received)} ${esc(_.currency)}</td><td dir="ltr" style="text-align:start">${_.approved_amount == null ? "—" : esc(_.approved_amount) + " " + esc(_.currency)}</td><td>${esc(_.method || "")}${_.reference ? " · " + esc(_.reference) : ""}</td><td>${u(_.status)}</td><td>${fmtD(_.created_at)}</td>
  <td>${_.status === "pending" && e ? `<div class="row2"><button class="btn p sm" data-act="payrev" data-k="approve" data-id="${_.id}" data-amt="${esc(_.amount_received)}">${t("ct_approve")}</button><button class="btn d sm" data-act="payrev" data-k="reject" data-id="${_.id}">${t("ct_reject_a")}</button></div>` : ""}</td></tr>`;
  return shell(
    SIDE_A(),
    "#/admin/payments",
    `<h2>${t("ct_pay_title")}</h2><p style="color:var(--tx2);margin:6px 0 16px">${t("ct_pay_intro")}</p>
  <div class="card" style="margin-bottom:18px"><label class="apsw"><input type="checkbox" data-chg="pset" data-k="edit.require_payment" ${n ? "checked" : ""} ${e ? "" : "disabled"}> ${t("ct_pay_require")}</label><p style="color:var(--tx2);font-size:13px;margin:8px 0 0">${t("ct_pay_require_h")}</p></div>
  ${tbl([t("ct_site"), t("ct_customer"), t("ct_pay_received"), t("ct_pay_approved"), t("ct_pay_method"), t("ct_status"), t("ct_when"), ""], r.map(d))}`,
  );
}
async function vAContracts(e) {
  if (e) return vCContract(e, !0);
  const c = isSuper(),
    [i, s, a, r, o, l] = await Promise.all([
      sb.from("contract_templates").select("*").maybeSingle(),
      sb.from("contract_template_versions").select("id,version,pages,created_at,original_sha256").order("version", { ascending: !1 }),
      sb.from("project_contracts").select("*").order("created_at", { ascending: !1 }).limit(300),
      sb.from("contract_delivery_logs").select("*").eq("status", "failed").order("created_at", { ascending: !1 }).limit(20),
      sb.rpc("ct_stats"),
      sb.from("platform_settings").select("value").eq("key", "publish.require_contract").maybeSingle(),
    ]),
    n = i.data,
    u = s.data || [],
    d = a.data || [],
    _ = o.data || {},
    h = u.find((m) => n && m.id === n.active_version_id);
  let f = [];
  if (h) {
    const m = await fx("contract-center", { action: "urls", version_id: h.id }, 3e4);
    m.ok && (f = m.pages || []);
  }
  const g = [...new Set(d.map((m) => m.customer_id))],
    v = [
      ...new Set(
        d
          .map((m) => m.website_id)
          .concat((r.data || []).map((m) => m.website_id))
          .filter(Boolean),
      ),
    ],
    [p, b] = await Promise.all([
      g.length ? sb.from("profiles").select("id,full_name").in("id", g) : { data: [] },
      v.length ? sb.from("websites").select("id,name").in("id", v) : { data: [] },
    ]),
    w = Object.fromEntries((p.data || []).map((m) => [m.id, m.full_name])),
    k = Object.fromEntries((b.data || []).map((m) => [m.id, m.name])),
    S = new Set(d.filter((m) => ["awaiting_signature", "viewed", "signed", "approved"].includes(m.status)).map((m) => m.website_id)),
    y = [...new Map((r.data || []).filter((m) => m.website_id && !S.has(m.website_id)).map((m) => [m.website_id, m])).values()],
    x =
      ["awaiting_signature", "viewed", "signed", "approved", "rejected"]
        .map((m) => `<div class="card"><small style="color:var(--tx2)">${t("cts_" + m)}</small><h2 data-count="${+_[m] || 0}">0</h2></div>`)
        .join("") +
      `<div class="card"><small style="color:var(--tx2)">${t("ct_failed_del")}</small><h2 data-count="${+_.failed_deliveries || 0}">0</h2></div>`,
    A = (m) => {
      const q = ["awaiting_signature", "viewed"].includes(m.status);
      return `<tr><td dir="ltr" style="text-align:start">${esc(m.contract_number)}</td><td>${esc(w[m.customer_id] || "")}</td><td>${esc(k[m.website_id] || "")}</td><td>${ctChip(m.status)}</td><td>${fmtD(m.delivered_at)}</td><td>${m.signed_at ? fmtD(m.signed_at) : "—"}</td>
  <td><div class="row2" style="flex-wrap:wrap"><a class="btn s sm" href="#/admin/contracts/${m.id}">${t("ctc_open")}</a><button class="btn s sm" data-act="ctlog" data-id="${m.id}">${t("ct_log")}</button>${["signed", "approved"].includes(m.status) ? `<button class="btn s sm" data-act="ctfinal" data-id="${m.id}">${t("ct_dl_signed")}</button>` : ""}${m.status === "signed" ? `<button class="btn p sm" data-act="ctact" data-k="approve" data-id="${m.id}">${t("ct_approve")}</button><button class="btn d sm" data-act="ctact" data-k="reject" data-id="${m.id}">${t("ct_reject_a")}</button>` : ""}${q ? `<button class="btn s sm" data-act="ctact" data-k="resend" data-id="${m.id}">${t("ct_resend")}</button>` : ""}${["awaiting_signature", "viewed", "signed", "approved"].includes(m.status) ? `<button class="btn d sm" data-act="ctact" data-k="cancel" data-id="${m.id}">${t("ct_cancel")}</button>` : ""}</div></td></tr>`;
    },
    j = `<div class="card" style="margin-bottom:18px"><label class="apsw"><input type="checkbox" data-chg="pset" data-k="publish.require_contract" ${l.data && l.data.value === "false" ? "" : "checked"} ${c ? "" : "disabled"}> ${t("ctr_req")}</label><p style="color:var(--tx2);font-size:13px;margin:8px 0 0">${t("ctr_req_h")}</p></div><div class="card" style="margin-bottom:18px"><h3 style="margin-top:0">${t("ct_official")}</h3>
  ${
    h
      ? `<p style="color:var(--tx2)">${t("ct_active_v")} <b>v${h.version}</b> · ${h.pages.length} ${t("ct_pages_n")} · ${fmtD(h.created_at)} · <span dir="ltr">SHA-256 ${esc(String(h.original_sha256).slice(0, 16))}…</span></p>
  <div class="ctthumbs">${f.map((m, q) => `<div class="ctth">${m.url ? `<img src="${esc(m.url)}" alt="">` : ""}<b>${q + 1}</b></div>`).join("")}</div>
  <div class="row2" style="gap:18px;flex-wrap:wrap;margin-top:14px"><label class="apsw"><input type="checkbox" data-chg="ctflag" data-k="active" ${n && n.active ? "checked" : ""} ${c ? "" : "disabled"}> ${t("ct_active")}</label><label class="apsw"><input type="checkbox" data-chg="ctflag" data-k="auto" ${n && n.auto_send ? "checked" : ""} ${c ? "" : "disabled"}> ${t("ct_auto")}</label></div>
  <p style="color:var(--tx2);font-size:13px;margin:8px 0 0">${t("ct_auto_h")}</p>`
      : `<div class="empty" style="padding:18px">${t("ct_none_yet")}</div>`
  }
  ${
    c
      ? `<hr style="margin:18px 0;border:0;border-top:1px solid var(--bd)"><h4 style="margin:0 0 6px">${t(h ? "ct_up_new" : "ct_up_first")}</h4><p style="color:var(--tx2);font-size:13px;margin:0 0 10px">${t("ct_up_h")}</p>
  <input type="file" id="ctfiles" accept="image/png,image/jpeg" multiple><div id="ctupui" style="margin-top:14px"></div>`
      : `<p style="color:var(--tx2);font-size:13px">${t("ct_super_only")}</p>`
  }</div>`;
  return shell(
    SIDE_A(),
    "#/admin/contracts",
    `<div id="ctadm"><h2>${t("contractsT")}</h2><br><div class="grid" style="margin-bottom:18px">${x}</div>${j}
  ${y.length ? `<div class="card" style="margin-bottom:18px;border-color:var(--er,#dc2626)"><h3 style="margin-top:0">${t("ct_failed_t")}</h3>${y.map((m) => `<div class="row2" style="margin:6px 0"><span>${esc(k[m.website_id] || m.website_id)} · <small style="color:var(--tx2)">${esc(m.error || "")} · ${fmtD(m.created_at)}</small></span><span class="sp"></span><button class="btn s sm" data-act="ctissue" data-site="${m.website_id}">${t("ct_retry")}</button></div>`).join("")}</div>` : ""}
  ${tbl([t("ct_no"), t("ct_customer"), t("ct_site"), t("ct_status"), t("ct_delivered"), t("ct_signed_at"), ""], d.map(A))}</div>`,
  );
}
__ibkOK("admin");
if (!window.__rcvW) {
  window.__rcvW = 1;
  document.addEventListener("click", async (e) => {
    const b = e.target.closest && e.target.closest("[data-rcview]");
    if (!b) return;
    const w = window.open("", "_blank");
    w && (w.opener = null);
    const r = await sb.storage.from("payment-receipts").createSignedUrl(b.dataset.rcview, 120);
    if (r.error || !r.data) {
      w && w.close();
      return toast(t("err"), 1);
    }
    w ? (w.location.href = r.data.signedUrl) : (location.href = r.data.signedUrl);
  });
}

/* ---- مفاتيح الخدمات ووضع الصيانة ---- */
function svcCard() {
  const S = (k, v) => `<option value="${v[0]}" ${SVC[k] === v[0] ? "selected" : ""}>${v[1]}</option>`,
    o = [
      ["soon", L === "ar" ? "قريبًا (مقفلة للعملاء)" : "Coming soon (locked)"],
      ["open", L === "ar" ? "مفتوحة للجميع" : "Open to everyone"],
    ];
  return `<div class="card" style="max-width:640px;margin-bottom:16px"><h3>${L === "ar" ? "الخدمات ووضع الصيانة" : "Services & maintenance"}</h3><p class="mut">${L === "ar" ? "الإدارة ترى كل الخدمات دائمًا، حتى وهي مقفلة للعملاء (عدا ChatGPT). ولفتح خدمة لمستخدم واحد فقط: صفحة المستخدمين ← زر «خدمات» عنده." : "Admins always see every service, even when locked for customers (except ChatGPT). To open a service for one user only: Users page → the Services button on his row."}</p><label>${L === "ar" ? "بوت ابتكار" : "Ibtikar Bot"}<select data-svc="svc_bot">${o.map((x) => S("bot", x)).join("")}</select></label><label>${L === "ar" ? "بناء التطبيقات" : "App building"}<select data-svc="svc_apps">${o.map((x) => S("apps", x)).join("")}</select></label><label>${L === "ar" ? "ربط موقعي" : "Link my site"}<select data-svc="svc_link">${o.map((x) => S("link", x)).join("")}</select></label><label>${L === "ar" ? "المساعدات الذكية (Claude وChatGPT)" : "Smart assistants (Claude and ChatGPT)"}<select data-svc="svc_assistants">${o.map((x) => S("assistants", x)).join("")}</select></label><label>${L === "ar" ? "ChatGPT (طريقة الربط): قريباً للكل حتى تفتحه، ولا تتجاوزه الإدارة" : "ChatGPT (how to link): soon for everyone until opened, staff included"}<select data-svc="svc_chatgpt">${o.map((x) => S("chatgpt", x)).join("")}</select></label><label>${L === "ar" ? "ختمات (khatm.ibtkar.ly)" : "Khatmat (khatm.ibtkar.ly)"}<select data-svc="svc_khatm">${[["soon", L === "ar" ? "مخفية عن العملاء" : "Hidden from customers"], ["open", L === "ar" ? "ظاهرة للجميع" : "Visible to everyone"]].map((x) => S("khatm", x)).join("")}</select></label><label>${L === "ar" ? "وضع الصيانة (يُغلق المنصة أمام غير الإدارة)" : "Maintenance mode (locks the platform for non-admins)"}<select data-svc="maintenance"><option value="off" ${SVC.maint !== "on" ? "selected" : ""}>${L === "ar" ? "متوقف" : "Off"}</option><option value="on" ${SVC.maint === "on" ? "selected" : ""}>${L === "ar" ? "مفعّل" : "On"}</option></select></label><label>${L === "ar" ? "رسالة الصيانة" : "Maintenance message"}<textarea data-svc="maintenance_msg" rows="3" maxlength="300" style="width:100%">${esc(SVC.msg || "")}</textarea></label></div>`;
}
document.addEventListener("change", async (e) => {
  const s = e.target.closest("[data-svc]");
  if (!s || !isSuper()) return;
  const k = s.dataset.svc,
    { error } = await sb.from("platform_settings").upsert({ key: "public." + k, value: String(s.value).slice(0, 300), updated_by: me.id });
  if (error) return toast(t("pay_fail"), "err");
  await audit("settings.service_switch", "platform_settings", { key: k, value: s.value });
  await loadSvc();
  toast(t("saved"));
});

/* ===== WhatsApp broadcast lists (manual sending: the platform prepares message + recipients, the admin sends from WhatsApp) ===== */
const WA_T = {
  ar: { maint: "صيانة مجدولة", upd: "تحديث جديد", off: "عرض / إعلان", custom: "رسالة حرة" },
  en: { maint: "Scheduled maintenance", upd: "New update", off: "Offer / announcement", custom: "Free message" },
};
const WA_TXT = {
  ar: {
    maint:
      "مرحباً {name}،\nنفيدكم بأن منصة ابتكار ستخضع لصيانة مجدولة بتاريخ ____ من الساعة ____ إلى ____. قد تتوقف الخدمة مؤقتاً، ومواقعكم المنشورة لن تتأثر. نعتذر عن أي إزعاج.\nفريق ابتكار",
    upd: "مرحباً {name}،\nأضفنا ميزات جديدة إلى منصة ابتكار: ____. جرّبوها الآن من لوحة التحكم.\nفريق ابتكار",
    off: "مرحباً {name}،\n____\nفريق ابتكار",
    custom: "مرحباً {name}،\n",
  },
  en: {
    maint:
      "Hi {name},\nIBTIKAR will undergo scheduled maintenance on ____ from ____ to ____. The service may be briefly unavailable; your published sites will not be affected. Sorry for any inconvenience.\nIBTIKAR team",
    upd: "Hi {name},\nWe added new features to IBTIKAR: ____. Try them from your dashboard.\nIBTIKAR team",
    off: "Hi {name},\n____\nIBTIKAR team",
    custom: "Hi {name},\n",
  },
};
const WA_AUD = {
  ar: {
    all: "كل العملاء",
    owners: "أصحاب المواقع",
    published: "أصحاب مواقع منشورة",
    no_site: "عملاء بلا موقع",
    subscribers: "مشتركون فعّالون",
  },
  en: {
    all: "All customers",
    owners: "Site owners",
    published: "Owners of published sites",
    no_site: "Customers without a site",
    subscribers: "Active subscribers",
  },
};
const waE = (s) =>
  String(s == null ? "" : s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[m]);
window.__wa = window.__wa || { bid: null, rows: [], body: "", counts: null, hist: [] };
function waL() {
  return (typeof L !== "undefined" ? L : "ar") === "ar" ? "ar" : "en";
}
function waMsg(name) {
  return (window.__wa.body || "").replace(/\{name\}/g, (name || "").trim().split(/\s+/)[0] || "");
}
function waDigits(p) {
  return String(p || "").replace(/\D/g, "");
}
function waCsvCell(v) {
  v = String(v == null ? "" : v);
  if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;
  return '"' + v.replace(/"/g, '""') + '"';
}
async function vAWa() {
  if (!isSuper()) return shell(SIDE_A(), "#/admin/wa", `<div class="empty">${t("noaccess")}</div>`);
  if (!window.__waBound) {
    window.__waBound = 1;
    document.addEventListener("click", waClick);
    document.addEventListener("input", (e) => {
      if (e.target && e.target.id === "wabody") {
        window.__wa.body = e.target.value;
      }
    });
  }
  setTimeout(waLoad, 30);
  return shell(SIDE_A(), "#/admin/wa", `<div id="waroot"><div class="empty">…</div></div>`);
}
async function waLoad(n) {
  const root = document.getElementById("waroot");
  if (!root) {
    if ((n || 0) < 40) setTimeout(() => waLoad((n || 0) + 1), 50);
    return;
  }
  try {
    const [c, h, r] = await Promise.all([
      sb.rpc("admin_wa_counts"),
      sb.from("wa_broadcasts").select("id,title,body,audience,created_at,total").order("created_at", { ascending: false }).limit(20),
      sb.from("wa_recipients").select("broadcast_id,confirmed_at").limit(5000),
    ]);
    if (c.error) throw c.error;
    if (h.error) throw h.error;
    window.__wa.counts = c.data;
    const sent = {};
    (r.data || []).forEach((x) => {
      if (x.confirmed_at) sent[x.broadcast_id] = (sent[x.broadcast_id] || 0) + 1;
    });
    window.__wa.hist = (h.data || []).map((x) => ({ ...x, sent: sent[x.id] || 0 }));
  } catch (e) {
    root.innerHTML = `<div class="empty">${waE(e.message || e)}</div>`;
    return;
  }
  waRender();
}
function waRender() {
  const root = document.getElementById("waroot");
  if (!root) return;
  const l = waL(),
    W = window.__wa,
    ar = l === "ar";
  const aud = (document.getElementById("waaud") || {}).value || "all";
  const opts = Object.keys(WA_AUD[l])
    .map((k) => {
      const c = (W.counts || {})[k] || {};
      return `<option value="${k}"${k === aud ? " selected" : ""}>${WA_AUD[l][k]} — ${c.ready || 0} ${ar ? "جاهز" : "ready"}${c.no_phone ? ` · ${c.no_phone} ${ar ? "بلا رقم" : "no phone"}` : ""}${c.opted_out ? ` · ${c.opted_out} ${ar ? "رفضوا" : "opted out"}` : ""}</option>`;
    })
    .join("");
  const tpl = Object.keys(WA_T[l])
    .map((k) => `<button type="button" class="btn s sm" data-wa="tpl" data-k="${k}">${WA_T[l][k]}</button>`)
    .join(" ");
  let list = "";
  if (W.bid) {
    const done = W.rows.filter((x) => x.confirmed_at).length;
    list = `<div class="card" style="margin-top:16px"><div class="row2"><h3>${ar ? "قائمة الإرسال" : "Send list"} — ${done}/${W.rows.length}</h3><span class="sp"></span><button class="btn p sm" data-wa="next">${ar ? "التالي ←" : "Next →"}</button> <button class="btn s sm" data-wa="copymsg">${ar ? "نسخ الرسالة" : "Copy message"}</button> <button class="btn s sm" data-wa="copynums">${ar ? "نسخ الأرقام" : "Copy numbers"}</button> <button class="btn s sm" data-wa="csv">CSV</button></div>
    <div style="height:8px;border-radius:99px;background:var(--bg2);margin:12px 0;overflow:hidden"><div style="height:100%;width:${W.rows.length ? Math.round((done * 100) / W.rows.length) : 0}%;background:linear-gradient(90deg,#0a5cff,#4cc3ff)"></div></div>
    ${W.rows.length ? `<div style="overflow:auto"><table class="tbl"><thead><tr><th>${ar ? "الاسم" : "Name"}</th><th>${ar ? "الرقم" : "Phone"}</th><th></th></tr></thead><tbody>${W.rows.map((x) => `<tr style="${x.confirmed_at ? "opacity:.5" : ""}"><td>${waE(x.name)}</td><td dir="ltr" style="text-align:start">${waE(x.phone)}</td><td style="white-space:nowrap">${x.confirmed_at ? `<span class="chip ok">${ar ? "أكدتُّ الإرسال" : "Confirmed sent"}</span> <button class="btn s sm" data-wa="undo" data-uid="${waE(x.user_id)}">${ar ? "تراجع" : "Undo"}</button>` : x.opened_at ? `<span class="chip wa">${ar ? "فُتحت المحادثة (لم يُؤكَّد)" : "Opened (not confirmed)"}</span> <button class="btn p sm" data-wa="confirm" data-uid="${waE(x.user_id)}">${ar ? "أكّد أني أرسلت" : "I sent it"}</button> <a class="btn s sm" target="_blank" rel="noopener noreferrer" href="https://wa.me/${waDigits(x.phone)}?text=${encodeURIComponent(waMsg(x.name))}">${ar ? "فتح ثانية" : "Reopen"}</a> <button class="btn s sm" data-wa="undo" data-uid="${waE(x.user_id)}">${ar ? "إعادة" : "Reset"}</button>` : `<a class="btn p sm" target="_blank" rel="noopener noreferrer" href="https://wa.me/${waDigits(x.phone)}?text=${encodeURIComponent(waMsg(x.name))}" data-wa="open" data-uid="${waE(x.user_id)}">${ar ? "فتح واتساب" : "Open WhatsApp"}</a>`}</td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">${ar ? "لا يوجد عملاء لديهم رقم في هذه الفئة." : "No customers with a phone number in this audience."}</div>`}</div>`;
  }
  const hist = W.hist.length
    ? `<div class="card" style="margin-top:16px"><h3>${ar ? "الحملات السابقة" : "Previous campaigns"}</h3>${W.hist.map((x) => `<div class="row2" style="padding:10px 0;border-top:1px solid var(--bd)"><div><b>${waE(x.title)}</b><div style="color:var(--tx2);font-size:12px">${new Date(x.created_at).toLocaleString(ar ? "ar" : "en")} · ${waE(WA_AUD[l][x.audience] || x.audience)} · ${x.sent}/${x.total}</div></div><span class="sp"></span><button class="btn s sm" data-wa="resume" data-id="${waE(x.id)}">${ar ? "فتح" : "Open"}</button></div>`).join("")}</div>`
    : "";
  root.innerHTML = `<h2>${ar ? "رسائل واتساب" : "WhatsApp messages"}</h2><p style="color:var(--tx2);margin:6px 0 16px;max-width:70ch">${ar ? "اكتب الرسالة، اختر الفئة، ثم اضغط «جهّز القائمة». إرسال يدوي بمساعدة المنصة: ترسل أنت من واتساب بنفسك. يفتح الزر المحادثة والرسالة جاهزة فقط (حالة «فُتحت»)، ولا نعرف إن أُرسلت أم لا حتى تضغط «أكّد أني أرسلت». لا يوجد إرسال تلقائي ولا تقارير تسليم. العملاء الذين رفضوا الإشعارات أو بلا رقم لا يظهرون في القائمة." : "Write the message, pick an audience, press “Prepare list”. You send from WhatsApp yourself: assisted manual sending: each button only opens the chat with the message ready (status “opened”); nothing counts as sent until you press “I sent it”. There is no automatic sending and no delivery receipts. Customers who opted out or have no number are not listed."}</p>
  <div class="card"><label>${ar ? "قالب" : "Template"}</label><div class="row2" style="gap:8px;flex-wrap:wrap">${tpl}</div>
  <label>${ar ? "الرسالة (استخدم {name} للاسم الأول)" : "Message (use {name} for the first name)"}</label><textarea id="wabody" rows="7" maxlength="1500" style="width:100%">${waE(W.body)}</textarea>
  <label>${ar ? "العنوان (لك فقط)" : "Title (for you only)"}</label><input id="watitle" maxlength="120" value="${ar ? "حملة" : "Campaign"} ${new Date().toLocaleDateString(ar ? "ar" : "en")}">
  <label>${ar ? "الفئة" : "Audience"}</label><select id="waaud">${opts}</select><br><br>
  <button class="btn p" data-wa="create">${ar ? "جهّز القائمة" : "Prepare list"}</button></div>${list}${hist}`;
}
async function waClick(e) {
  const b = e.target.closest && e.target.closest("[data-wa]");
  if (!b || !document.getElementById("waroot")) return;
  const W = window.__wa,
    ar = waL() === "ar",
    k = b.dataset.wa;
  try {
    if (k === "tpl") {
      W.body = WA_TXT[waL()][b.dataset.k];
      waRender();
    } else if (k === "create") {
      const body = (document.getElementById("wabody").value || "").trim(),
        title = (document.getElementById("watitle").value || "").trim() || "—",
        aud = document.getElementById("waaud").value;
      if (!body) {
        toast(ar ? "اكتب الرسالة أولاً" : "Write the message first", 1);
        return;
      }
      if (
        /____/.test(body) &&
        !confirm(ar ? "الرسالة تحتوي فراغات (____) لم تُعبَّأ. متابعة؟" : "The message still has blanks (____). Continue?")
      )
        return;
      W.body = body;
      const r = await sb.rpc("admin_wa_create", { p_title: title, p_body: body, p_aud: aud });
      if (r.error) throw r.error;
      W.bid = r.data;
      await waOpen(W.bid, true);
      await waLoad();
    } else if (k === "resume") {
      const h = W.hist.find((x) => x.id === b.dataset.id);
      if (h) {
        W.body = h.body;
        W.bid = h.id;
        await waOpen(h.id, false);
      }
    } else if (k === "open") {
      const uid = b.dataset.uid;
      sb.rpc("admin_wa_status", { p_bid: W.bid, p_uid: uid, p_status: "opened" }).then((r) => {
        if (r.error) return toast(String(r.error.message), 1);
        const x = W.rows.find((y) => y.user_id === uid);
        if (x) x.opened_at = new Date().toISOString();
        setTimeout(waRender, 300);
      });
    } else if (k === "confirm") {
      const uid = b.dataset.uid;
      const r = await sb.rpc("admin_wa_status", { p_bid: W.bid, p_uid: uid, p_status: "confirmed" });
      if (r.error) throw r.error;
      const x = W.rows.find((y) => y.user_id === uid);
      if (x) {
        x.opened_at = x.opened_at || new Date().toISOString();
        x.confirmed_at = new Date().toISOString();
      }
      waRender();
    } else if (k === "undo") {
      const uid = b.dataset.uid;
      const r = await sb.rpc("admin_wa_status", { p_bid: W.bid, p_uid: uid, p_status: "pending" });
      if (r.error) throw r.error;
      const x = W.rows.find((y) => y.user_id === uid);
      if (x) {
        x.opened_at = null;
        x.confirmed_at = null;
      }
      waRender();
    } else if (k === "next") {
      const x = W.rows.find((y) => !y.opened_at && !y.confirmed_at);
      if (!x) {
        toast(ar ? "لا يوجد من لم تُفتح محادثته. راجع من فُتحت ولم تؤكد." : "Nobody left un-opened. Check the opened-but-unconfirmed rows.");
        return;
      }
      window.open("https://wa.me/" + waDigits(x.phone) + "?text=" + encodeURIComponent(waMsg(x.name)), "_blank", "noopener,noreferrer");
      const rr = await sb.rpc("admin_wa_status", { p_bid: W.bid, p_uid: x.user_id, p_status: "opened" });
      if (rr.error) throw rr.error;
      x.opened_at = new Date().toISOString();
      setTimeout(waRender, 300);
    } else if (k === "copymsg") {
      await navigator.clipboard.writeText(W.body);
      toast(ar ? "تم نسخ الرسالة" : "Message copied");
    } else if (k === "copynums") {
      sb.rpc("admin_wa_log", { p_action: "wa.copy_numbers", p_bid: W.bid }).then(
        () => {},
        () => {},
      );
      await navigator.clipboard.writeText(W.rows.map((x) => x.phone).join("\n"));
      toast(ar ? "تم نسخ الأرقام" : "Numbers copied");
    } else if (k === "csv") {
      sb.rpc("admin_wa_log", { p_action: "wa.csv_export", p_bid: W.bid }).then(
        () => {},
        () => {},
      );
      const csv =
        "﻿" +
        ["name,phone,message"]
          .concat(W.rows.map((x) => [waCsvCell(x.name), waCsvCell(x.phone), waCsvCell(waMsg(x.name))].join(",")))
          .join("\n");
      const u = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })),
        a = document.createElement("a");
      a.href = u;
      a.download = "whatsapp-list.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 2000);
    }
  } catch (err) {
    toast(String((err && err.message) || err), 1);
  }
}
async function waOpen(bid) {
  const r = await sb.from("wa_recipients").select("user_id,name,phone,opened_at,confirmed_at").eq("broadcast_id", bid).order("name");
  if (r.error) throw r.error;
  window.__wa.rows = r.data || [];
  waRender();
}
