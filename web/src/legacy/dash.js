const BIZ_AR = {
  tab_biz: "الأعمال",
  biz_cust: "عملاء مسجّلون",
  biz_team: "فريق",
  biz_tables: "طاولات",
  biz_coupons: "أكواد خصم فعّالة",
  biz_billed: "مفوتَر",
  biz_paid: "مدفوع",
  biz_due: "المتبقي",
  biz_total: "الإجمالي",
  biz_set: "إعدادات الأعمال",
  biz_set_d: "تحدد ما يظهر لعملائك في الموقع المنشور وكيف تُصدر الفواتير.",
  biz_acc: "حسابات للعملاء (دخول برقم الهاتف وكلمة مرور)",
  biz_acc_h: "يرى العميل طلباته وفواتيره. لا يوجد تحقق برسالة؛ لذلك لا نعرض سجلاً لا ينشئه العميل وهو مسجّل الدخول.",
  biz_qf: "السماح بإرفاق صور/PDF مع طلب عرض السعر",
  biz_qf_h: "حتى 3 ملفات (5 ميغابايت لكل ملف)، تُفحص محتوياتها في الخادم وتُحفظ في مخزن خاص لا يراه أحد غيرك.",
  biz_tax: "نسبة الضريبة على الفواتير (%)",
  biz_prefix: "بادئة رقم الفاتورة",
  biz_paylink: "رابط الدفع الإلكتروني (اختياري)",
  biz_paylink_h:
    "رابط https من مزوّد الدفع الذي تتعامل معه. يمكنك وضع {amount} و{ref} و{currency} فيُملآن تلقائياً. تأكيد الدفع يدوي منك (نسجّله في الفاتورة).",
  biz_paynote: "تعليمات الدفع (تحويل بنكي، محفظة…)",
  biz_team_t: "الفريق (الموظفون)",
  biz_team_d: "لكل موظف أيامه وساعاته والخدمات التي يقدّمها؛ يختار العميل موظفاً أو «أي موظف» والموعد يُحجز على الموظف نفسه.",
  biz_need_book: "فعّل الحجز أولاً من «تفاصيل الموقع» (ساعات العمل) ثم أضف فريقك هنا.",
  biz_tables_t: "الطاولات",
  biz_tables_d: "عدد الأشخاص لكل طاولة؛ نختار أصغر طاولة تكفي ضيوف الحجز وأقلها ازدحاماً. بلا طاولات يعمل الحجز بسعة الموقع الواحدة.",
  biz_member: "الموظف",
  biz_table: "الطاولة",
  biz_hours: "الساعات",
  biz_maxday: "أقصى حجوزات/يوم",
  biz_seats: "مقاعد",
  biz_seats_l: "عدد المقاعد",
  biz_add_member: "إضافة موظف",
  biz_add_table: "إضافة طاولة",
  biz_services: "الخدمات (فارغ = كلها)",
  biz_services_h: "تنظيف شامل، زيارة سريعة",
  biz_from: "يبدأ",
  biz_to: "ينتهي",
  biz_on: "فعّال",
  biz_off: "موقوف",
  biz_pause: "إيقاف",
  biz_resume: "تفعيل",
  biz_cp_t: "أكواد الخصم",
  biz_cp_d:
    "تُحسب على الخادم من جديد عند الطلب أو الحجز، ولا يمكن للعميل تغيير القيمة. إن انتهى الكود لحظة الطلب يُحفظ الطلب بدون خصم مع ملاحظة لك.",
  biz_code: "الكود",
  biz_value: "القيمة",
  biz_scope: "يسري على",
  biz_uses: "الاستخدام",
  biz_valid: "الصلاحية",
  biz_cp_add: "إضافة كود",
  biz_kind: "النوع",
  biz_pct: "نسبة %",
  biz_fixed: "مبلغ ثابت",
  biz_min: "حد أدنى للمجموع",
  biz_maxuses: "أقصى استخدامات",
  biz_sc_all: "الطلبات والحجوزات",
  biz_sc_orders: "الطلبات",
  biz_sc_bookings: "الحجوزات",
  biz_vfrom: "من تاريخ",
  biz_vto: "إلى تاريخ",
  biz_per_phone: "مرة واحدة لكل رقم هاتف",
  biz_once: "مرة لكل هاتف",
  biz_inv_t: "الفواتير",
  biz_inv_d:
    "أنشئ فاتورة من حجز أو طلب أو عرض سعر مقبول (زر «إنشاء فاتورة» في تبويباتها) أو يدوياً. الدفعات تُسجَّل في سجل لا يُعدَّل، والفاتورة المدفوعة لا تُلغى.",
  biz_inv_cust: "العميل",
  biz_src: "المصدر",
  biz_paid_l: "المدفوع",
  biz_src_booking: "حجز",
  biz_src_order: "طلب",
  biz_src_quote: "عرض سعر",
  biz_src_manual: "يدوية",
  biz_is_issued: "مستحقة",
  biz_is_partial: "مدفوعة جزئياً",
  biz_is_paid: "مدفوعة",
  biz_is_void: "ملغاة",
  biz_tax_in: "منها ضريبة",
  biz_pay: "تسجيل دفعة",
  biz_record: "سجّل",
  biz_ref: "مرجع (اختياري)",
  biz_m_cash: "نقداً",
  biz_m_bank: "تحويل",
  biz_m_card: "بطاقة",
  biz_m_link: "رابط دفع",
  biz_m_other: "أخرى",
  biz_print: "طباعة",
  biz_void: "إلغاء",
  biz_inv_add: "فاتورة يدوية",
  biz_discount: "خصم",
  biz_due_date: "تاريخ الاستحقاق",
  biz_lines: "البنود (سطر لكل بند: الاسم | الكمية | سعر الوحدة)",
  biz_lines_h: `تنظيف شقة | 1 | 150
مواد | 2 | 20`,
  biz_inv_make: "إنشاء الفاتورة",
  biz_mkinv: "إنشاء فاتورة",
  biz_made: "أُنشئت الفاتورة",
  biz_subtotal: "قبل الخصم",
  biz_tax_l: "الضريبة",
  biz_payments: "الدفعات",
  biz_cust_t: "عملاء الموقع",
  biz_cust_d: "من أنشأ حساباً في موقعك. تظهر هنا بياناته الأساسية فقط؛ كلمة المرور مشفّرة ولا يراها أحد.",
  biz_cust_none: "لم يسجّل أحد بعد. فعّل «حسابات للعملاء» أعلاه.",
  biz_joined: "تاريخ التسجيل",
  biz_last: "آخر دخول",
  biz_dup: "هذا الاسم أو الكود موجود مسبقاً.",
  q_files: "مرفقات العميل",
  q_open: "فتح",
  q_to_order_ok: "تحوّل العرض إلى طلب",
  biz_inv_exists: "للمصدر فاتورة مسبقاً",
  overpay: "المبلغ أكبر من المتبقي على الفاتورة.",
  invoice_void: "هذه الفاتورة ملغاة.",
  bad_amount: "المبلغ غير صحيح.",
  bad_method: "طريقة الدفع غير صحيحة.",
  has_payments: "عليها دفعات: لا تُلغى.",
  convert_needs_acceptance: "لا يتحوّل العرض إلى طلب قبل أن يقبله العميل.",
  no_price: "حدّد سعراً للعرض أولاً.",
  bad_lines: "بنود الفاتورة غير صحيحة (الاسم | الكمية | السعر).",
  bad_discount: "الخصم غير صحيح.",
  too_many_resources: "وصلتَ إلى الحد الأقصى (60).",
  source_not_billable: "لا يمكن إصدار فاتورة لهذا السجل (لا سعر له).",
  bad_source: "سجل غير صحيح.",
  bad_name: "الاسم مطلوب.",
  not_billable: "لا يمكن إصدار فاتورة لهذا السجل.",
  invoice_exists: "يوجد فاتورة لهذا السجل.",
};
function bizLang() {
  Object.assign(T.ar, BIZ_AR);
}
const CTN = {
    contract_v2: ["#/app/contracts/", "ctr_tap_sign"],
    contract_approved_v2: ["#/app/contracts/", "ctr_tap_view"],
    contract_ready: ["#/app/contracts", ""],
    contract_approved: ["#/app/contracts", "ctr_tap_view"],
    contract_signed_admin: ["#/admin/contracts", ""],
    contract_delivered_admin: ["#/admin/contracts", ""],
    contract_rejected_admin: ["#/admin/contracts", ""],
    contract_delivery_failed: ["#/admin/contracts", ""],
    contract_signed: ["#/admin/contracts", ""],
    payment_approved: ["#/app/sites", ""],
    new_order: ["#/app/site/", "ord_tap_open", "/orders"],
    new_booking: ["#/app/site/", "bk_tap_open", "/bookings"],
    new_quote: ["#/app/site/", "bk_tap_open", "/bookings"],
    quote_response: ["#/app/site/", "bk_tap_open", "/bookings"],
    edit_paid: ["#/app/site/", "ed_tap_open", "/requests"],
    edit_quoted: ["#/app/site/", "ed_tap_open", "/requests"],
    edit_rejected: ["#/app/site/", "ed_tap_open", "/requests"],
    edit_needs_price: ["#/admin/requests", "ed_tap_admin"],
    edit_awaiting_payment: ["#/admin/requests", "ed_tap_admin"],
    server_down: ["#/admin/ops", ""],
    server_recovered: ["#/admin/ops", ""],
    server_healed: ["#/admin/ops", ""],
    service_down: ["#/admin/ops", ""],
    sub_order_new: ["#/admin/subs", ""],
    sub_receipt_new: ["#/admin/subs", ""],
    service_receipt_new: ["#/admin/services", ""],
    service_paid: ["#/app/services", ""],
    service_receipt_bad: ["#/app/services", ""],
    service_done: ["#/app/services", ""],
    service_rejected: ["#/app/services", ""],
    sub_activated: ["#/app/billing", ""],
    sub_expiring: ["#/app/billing", "sub_renew_tap"],
    sub_expired: ["#/app/billing", "sub_renew_tap"],
    sub_switch_new: ["#/admin/subs", ""],
    sub_switched: ["#/app/billing", ""],
    sub_order_rejected: ["#/app/billing", ""],
  },
  SIDE_C = () => [
    ["#/app", t("dashT")],
    ["#/app/sites", t("mysites")],
    ["#/app/new", t("newsite")],
    ...(svcOpen("link") ? [["#/app/link", L === "ar" ? "ربط موقعي" : "Link my site"]] : []),
    ["#/app/analytics", t("navAnalytics")],
    ["#/app/requests", t("requests")],
    ["#/app/support", L === "ar" ? "الدعم والشكاوى" : "Support & complaints"],
    ["#/app/notes", t("notes")],
    ...(svcOpen("bot") ? [["#/app/bot", L === "ar" ? "بوت ابتكار" : "Ibtikar Bot"]] : []),
    ["#/app/apps", t("apps")],
    ["#/app/billing", L === "ar" ? "الاشتراك والفواتير" : "Plan & billing"],
    ["#/app/contracts", t("contracts")],
    ["#/app/settings", t("profile")],
  ],
  typeCards = (e) =>
    `<h3>${t("pick_type")}</h3><div class="tcards">${TYPE4.map(([i, s]) => `<label class="tc"><input type="radio" name="type" value="${i}" ${(TYPE4.some((n) => n[0] === e) ? e : "company") === i ? "checked" : ""}><div><span class="te">${s}</span><b>${t("ty_" + i)}</b><small>${t("tyd_" + i)}</small></div></label>`).join("")}</div>`;
function ordersTab(e, i, s, n, c) {
  const d = i.filter((u) => OPEN_ST.includes(u.status)).length,
    l = i.filter((u) => u.status !== "cancelled").reduce((u, S) => u + (Number(S.total) || 0), 0),
    b = (i[0] && i[0].currency) || (n && n.cur) || "",
    v = (u) => (Array.isArray(u.items) ? u.items : []).map((S) => esc(S.n) + " × " + (+S.q || 1)).join("<br>"),
    h = `<div class="stats"><div class="card stat"><b>${i.length}</b><span>${t("ord_total")}</span></div><div class="card stat"><b>${d}</b><span>${t("ord_open")}</span></div><div class="card stat"><b>${Math.round(l * 100) / 100} ${esc(b)}</b><span>${t("ord_rev")}</span></div></div>`,
    j = i.length
      ? tbl(
          ["#", t("when"), t("ord_cust"), t("ord_items"), t("amount"), "", t("status")],
          i.map(
            (u) =>
              `<tr data-order="${esc(u.id)}"><td><b>#${esc(u.order_no)}</b>${u.ref ? `<br><small dir="ltr">${esc(u.ref)}</small>` : ""}</td><td>${fmtD(u.created_at)}</td><td>${esc(u.customer_name || "—")}${u.customer_phone ? `<br><small dir="ltr">${esc(u.customer_phone)}</small>` : ""}${u.note ? `<br><small style="color:var(--tx2)">${esc(u.note)}</small>` : ""}</td><td>${v(u)}</td><td>${Number(u.total) || 0} ${esc(u.currency || b)}${Number(u.discount) > 0 ? `<br><small style="color:var(--tx2)">${t("biz_discount")} −${esc(u.discount)}${u.coupon ? " (" + esc(u.coupon) + ")" : ""}</small>` : ""}${u.source === "quote" ? `<br><small style="color:var(--tx2)">${t("biz_src_quote")}</small>` : ""}${(Number(u.total) || 0) > 0 ? "<br>" + invBtn(e, "order", u.id, c) : ""}</td><td>${u.stock_short ? `<span class="chip er">${t("ord_short")}</span>` : ""}</td><td><select data-ost="${esc(u.id)}">${ORS.map((S) => `<option value="${S}"${S === u.status ? " selected" : ""}>${t("ost_" + S)}</option>`).join("")}</select></td></tr>`,
          ),
        )
      : `<div class="empty">${t("ord_empty")}</div>`,
    p = {};
  (s || []).forEach((u) => {
    p[u.item_key] = u.qty;
  });
  const _ = {},
    m = ((n && n.items) || [])
      .map((u) => String(u.n || "").trim())
      .filter((u) => {
        const S = u.toLowerCase();
        return !u || _[S] ? !1 : ((_[S] = 1), !0);
      }),
    y = m.length
      ? `<form data-form="stock" data-id="${esc(e)}" class="card" style="margin-top:18px;max-width:640px"><h3>${t("stk_t")}</h3><p style="color:var(--tx2);font-size:13.5px;margin:4px 0 12px">${t("stk_d")}</p><div style="display:grid;gap:8px">${m
          .map((u) => {
            const S = p[u.toLowerCase()];
            return `<label class="row2" style="margin:0"><span style="flex:1">${esc(u)}</span><input type="number" min="0" max="1000000" step="1" data-sn="${esc(u)}" value="${S ?? ""}" placeholder="∞" style="width:120px"></label>`;
          })
          .join(
            "",
          )}</div><div class="row2" style="margin-top:14px"><span class="sp"></span><button class="btn p">${t("stk_save")}</button></div></form>`
      : `<div class="empty" style="margin-top:18px">${t("stk_none")}</div>`;
  return h + "<br>" + j + y;
}
const BKS = ["pending", "confirmed", "in_progress", "completed", "cancelled", "rejected"],
  hmStr = (e) => String(Math.floor(e / 60)).padStart(2, "0") + ":" + String(e % 60).padStart(2, "0");
function bookingsTab(e, i, s, n, c, d, l) {
  ((c = c || []), (d = d || []), (l = l || []));
  const b = (o) => {
      const w = l.find((r) => r.id === o);
      return w ? w.name : "";
    },
    v = (o) => {
      const w = c.filter((r) => r.quote_id === o.id);
      return w.length
        ? `<div style="margin-top:8px"><b style="font-size:13px">${t("q_files")}</b><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">${w.map((r) => `<button type="button" class="btn s sm" data-act="qfile" data-path="${esc(r.path)}" data-name="${esc(r.file_name)}">${esc(r.file_name)} · ${Math.max(1, Math.round(r.size / 1024))} KB</button>`).join("")}</div></div>`
        : "";
    },
    h = (i[0] && i[0].currency) || (n && n.cur) || "",
    j = (o) => i.filter((w) => w.status === o).length,
    p = i.filter((o) => o.status === "completed").reduce((o, w) => o + (Number(w.price) || 0), 0),
    _ = {};
  i.filter((o) => o.status !== "cancelled" && o.status !== "rejected").forEach((o) => {
    _[o.service] = (_[o.service] || 0) + 1;
  });
  const m = Object.entries(_).sort((o, w) => w[1] - o[1])[0],
    y = (o, w, r) => `<div class="card stat"><b${r ? "" : ` data-count="${o}"`}>${r ? o : 0}</b><span>${t(w)}</span></div>`,
    u = `<div class="stats">${y(i.length, "bk_total")}${y(j("pending"), "bk_pend")}${y(j("confirmed"), "bk_conf")}${y(j("completed"), "bk_done")}${y(Math.round(p * 100) / 100 + " " + esc(h), "bk_rev", 1)}${m ? y(esc(m[0]) + " (" + m[1] + ")", "bk_pop", 1) : ""}</div>`,
    S = (o) =>
      Array.isArray(o.options) && o.options.length ? `<br><small style="color:var(--tx2)">${esc(o.options.join("، "))}</small>` : "",
    P = i.length
      ? tbl(
          ["#", t("bk_when"), t("bk_svc"), t("bk_cust"), t("amount"), t("status")],
          i.map(
            (o) =>
              `<tr><td><b>#${esc(o.booking_no)}</b><br><small>${fmtD(o.created_at)}</small></td><td dir="ltr">${esc(o.slot_date)}<br>${hmStr(o.start_min)}–${hmStr(Math.min(1440, o.start_min + o.dur_min))}</td><td>${o.service === "__table" ? t("bk_table_name") : esc(o.service)}${o.party ? ` · ${esc(o.party)} ${t("biz_seats")}` : ""}${o.resource_id && b(o.resource_id) ? `<br><small style="color:var(--tx2)">${esc(b(o.resource_id))}</small>` : ""}${S(o)}</td><td>${esc(o.customer_name)}<br><small dir="ltr">${esc(o.customer_phone)}</small>${o.address ? `<br><small style="color:var(--tx2)">${esc(o.address)}</small>` : ""}${o.note ? `<br><small style="color:var(--tx2)">${esc(o.note)}</small>` : ""}</td><td>${o.price == null ? "—" : esc(o.price) + " " + esc(o.currency || h)}${Number(o.discount) > 0 ? `<br><small style="color:var(--tx2)">${t("biz_discount")} −${esc(o.discount)}${o.coupon ? " (" + esc(o.coupon) + ")" : ""}</small>` : ""}${o.price == null ? "" : "<br>" + invBtn(e, "booking", o.id, d)}</td><td><select data-bst="${esc(o.id)}">${BKS.map((w) => `<option value="${w}"${w === o.status ? " selected" : ""}>${t("bs_" + w)}</option>`).join("")}</select></td></tr>`,
          ),
        )
      : `<div class="empty">${t("bk_empty")}</div>`,
    N = (o) => {
      const r =
        o.status === "new" || o.status === "quoted"
          ? `<form data-form="quote" data-qid="${esc(o.id)}" style="display:grid;gap:8px;margin-top:10px"><input type="hidden" name="cur" value="${esc(o.currency || h)}"><div class="fg"><div><label>${t("q_price")}</label><input name="price" type="number" min="0" max="100000000" step="0.01" value="${o.price == null ? "" : esc(o.price)}"></div><div><label>${t("q_eta")}</label><input name="eta" maxlength="80" value="${esc(o.eta || "")}"></div></div><label>${t("q_reply")}</label><textarea name="reply" maxlength="1000" style="min-height:64px">${esc(o.reply || "")}</textarea><div class="row2"><button class="btn p sm">${t("q_send")}</button></div></form>`
          : `<div style="margin-top:8px;color:var(--tx2);font-size:14px">${o.price == null ? "" : `<b>${esc(o.price)} ${esc(o.currency || h)}</b> `}${o.eta ? esc(o.eta) + " · " : ""}${esc(o.reply || "")}</div>${o.status === "accepted" ? `<div class="row2" style="margin-top:10px"><button class="btn p sm" data-act="qconvert" data-qid="${esc(o.id)}">${t("q_convert")}</button><small style="color:var(--tx2)">${t("q_convert_h")}</small></div>` : ""}`;
      return `<div class="card" style="margin-bottom:12px"><div class="row2"><b>#${esc(o.quote_no)}</b><span>${o.service ? esc(o.service) : ""}</span><span class="sp"></span><span class="chip ${o.status === "accepted" || o.status === "converted" ? "ok" : o.status === "rejected" ? "er" : "wa"}">${t("qs_" + o.status)}</span></div><p style="margin:8px 0 2px">${esc(o.details)}</p><small style="color:var(--tx2)">${esc(o.customer_name)} · <span dir="ltr">${esc(o.customer_phone)}</span>${o.address ? " · " + esc(o.address) : ""} · ${fmtD(o.created_at)}</small>${v(o)}${r}${o.price != null && (o.status === "accepted" || o.status === "converted") ? `<div style="margin-top:8px">${invBtn(e, "quote", o.id, d)}</div>` : ""}</div>`;
    },
    D = n && n.quote ? `<br><h3>${t("q_t")}</h3><br>${s.length ? s.map(N).join("") : `<div class="empty">${t("q_empty")}</div>`}` : "";
  return u + "<br>" + P + D;
}
const INV_ST = { issued: "wa", partial: "wa", paid: "ok", void: "er" },
  invBtn = (e, i, s, n) => {
    const c = (n || []).find((d) => d.source === i && d.source_id === s && d.status !== "void");
    return c
      ? `<a class="chip ok" href="#/app/site/${esc(e)}/biz">${invCode(c)}</a>`
      : `<button type="button" class="btn s sm" data-act="mkinv" data-id="${esc(e)}" data-src="${i}" data-rid="${esc(s)}">${t("biz_mkinv")}</button>`;
  };
function bizTab(e, i, s, n, c, d, l) {
  i = i || {};
  const b = (l && l.cur) || "",
    v = !!(l && l.book),
    h = !!(l && l.book && l.book.tbl),
    j = c.filter((a) => a.status !== "void"),
    p = j.reduce((a, g) => a + Number(g.total), 0),
    _ = j.reduce((a, g) => a + Number(g.paid), 0),
    m = (a, g) => `<div class="card stat"><b>${a}</b><span>${t(g)}</span></div>`,
    y = `<div class="stats">${m(d.length, "biz_cust")}${m(s.filter((a) => a.active).length, h ? "biz_tables" : "biz_team")}${m(n.filter((a) => a.active).length, "biz_coupons")}${m(money2(p) + " " + esc(b), "biz_billed")}${m(money2(_) + " " + esc(b), "biz_paid")}${m(money2(p - _) + " " + esc(b), "biz_due")}</div>`,
    u = (a, g, z, q) =>
      `<label style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" name="${a}" value="1" ${g ? "checked" : ""}>${t(z)}</label><small style="color:var(--tx2);display:block;margin:2px 0 0">${t(q)}</small>`,
    S = `<form data-form="biz_feat" data-id="${esc(e)}" class="card" style="max-width:780px;margin-top:16px"><h3>${t("biz_set")}</h3><p style="color:var(--tx2);font-size:13.5px;margin:4px 0 6px">${t("biz_set_d")}</p>
    ${u("accounts", i.accounts, "biz_acc", "biz_acc_h")}${l && l.quote ? u("quote_files", i.quote_files, "biz_qf", "biz_qf_h") : ""}
    <div class="fg" style="margin-top:12px"><div><label>${t("biz_tax")}</label><input type="number" name="tax_pct" min="0" max="100" step="0.01" value="${esc(i.tax_pct == null ? 0 : i.tax_pct)}"></div><div><label>${t("biz_prefix")}</label><input name="inv_prefix" maxlength="6" dir="ltr" pattern="[A-Za-z0-9]{1,6}" value="${esc(i.inv_prefix || "INV")}"></div></div>
    <label style="margin-top:12px">${t("biz_paylink")}</label><input name="pay_link" maxlength="300" dir="ltr" placeholder="https://pay.example.com/?amount={amount}&ref={ref}" value="${esc(i.pay_link || "")}"><small style="color:var(--tx2);display:block;margin-top:2px">${t("biz_paylink_h")}</small>
    <label style="margin-top:12px">${t("biz_paynote")}</label><textarea name="pay_note" maxlength="500" style="min-height:64px">${esc(i.pay_note || "")}</textarea>
    <div class="row2" style="margin-top:12px"><span class="sp"></span><button class="btn p">${t("save")}</button></div></form>`,
    P = s.map(
      (a) =>
        `<tr><td><b>${esc(a.name)}</b>${a.kind === "table" ? ` · ${esc(a.seats)} ${t("biz_seats")}` : ""}${a.services && a.services.length ? `<br><small style="color:var(--tx2)">${esc(a.services.join("، "))}</small>` : ""}</td><td>${(a.days || []).map((g) => t("wd" + g)).join("، ")}</td><td dir="ltr">${a.from_min == null ? "—" : hmStr(a.from_min) + "–" + hmStr(a.to_min)}</td><td>${a.max_per_day || "—"}</td><td><span class="chip ${a.active ? "ok" : "wa"}">${t(a.active ? "biz_on" : "biz_off")}</span></td><td style="white-space:nowrap"><button type="button" class="btn s sm" data-act="restog" data-id="${esc(a.id)}" data-to="${a.active ? 0 : 1}">${t(a.active ? "biz_pause" : "biz_resume")}</button> <button type="button" class="btn d sm" data-act="resdel" data-id="${esc(a.id)}">${t("del")}</button></td></tr>`,
    ),
    N = h ? "table" : "staff",
    D = v
      ? `<div class="card" style="margin-top:16px"><h3>${t(h ? "biz_tables_t" : "biz_team_t")}</h3><p style="color:var(--tx2);font-size:13.5px;margin:4px 0 12px">${t(h ? "biz_tables_d" : "biz_team_d")}</p>${tbl([t(h ? "biz_table" : "biz_member"), t("bkc_days"), t("biz_hours"), t("biz_maxday"), t("status"), ""], P)}
      <form data-form="biz_res" data-id="${esc(e)}" data-kind="${N}" style="margin-top:14px"><h4 style="margin-bottom:6px">${t(h ? "biz_add_table" : "biz_add_member")}</h4>
      <div class="fg"><div><label>${t("name")}</label><input name="name" required maxlength="60"></div>${h ? `<div><label>${t("biz_seats_l")}</label><input type="number" name="seats" min="1" max="50" value="4" required></div>` : `<div><label>${t("biz_services")}</label><input name="services" maxlength="400" placeholder="${esc(t("biz_services_h"))}"></div>`}
      <div><label>${t("biz_from")}</label><input type="time" name="from"></div><div><label>${t("biz_to")}</label><input type="time" name="to"></div>${h ? "" : `<div><label>${t("biz_maxday")}</label><input type="number" name="maxd" min="1" max="200" placeholder="∞"></div>`}</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px 14px;margin:10px 0">${[0, 1, 2, 3, 4, 5, 6].map((a) => `<label style="display:flex;gap:5px;align-items:center;margin:0"><input type="checkbox" name="d${a}" value="1" checked>${t("wd" + a)}</label>`).join("")}</div>
      <button class="btn p sm">${t("add")}</button></form></div>`
      : `<div class="card" style="margin-top:16px"><h3>${t("biz_team_t")}</h3><p style="color:var(--tx2);margin-top:6px">${t("biz_need_book")}</p></div>`,
    o = n.map(
      (a) =>
        `<tr><td dir="ltr"><b>${esc(a.code)}</b></td><td>${a.kind === "pct" ? esc(a.value) + "%" : esc(a.value) + " " + esc(b)}${Number(a.min_total) > 0 ? `<br><small style="color:var(--tx2)">${t("biz_min")} ${esc(a.min_total)}</small>` : ""}</td><td>${t("biz_sc_" + a.scope)}</td><td>${esc(a.used)}${a.max_uses ? " / " + esc(a.max_uses) : ""}${a.per_phone ? `<br><small style="color:var(--tx2)">${t("biz_once")}</small>` : ""}</td><td dir="ltr">${a.valid_from || a.valid_to ? esc(a.valid_from || "…") + " → " + esc(a.valid_to || "…") : "—"}</td><td><span class="chip ${a.active ? "ok" : "wa"}">${t(a.active ? "biz_on" : "biz_off")}</span></td><td style="white-space:nowrap"><button type="button" class="btn s sm" data-act="cptog" data-id="${esc(a.id)}" data-to="${a.active ? 0 : 1}">${t(a.active ? "biz_pause" : "biz_resume")}</button> <button type="button" class="btn d sm" data-act="cpdel" data-id="${esc(a.id)}">${t("del")}</button></td></tr>`,
    ),
    w = `<div class="card" style="margin-top:16px"><h3>${t("biz_cp_t")}</h3><p style="color:var(--tx2);font-size:13.5px;margin:4px 0 12px">${t("biz_cp_d")}</p>${tbl([t("biz_code"), t("biz_value"), t("biz_scope"), t("biz_uses"), t("biz_valid"), t("status"), ""], o)}
    <form data-form="biz_cp" data-id="${esc(e)}" style="margin-top:14px"><h4 style="margin-bottom:6px">${t("biz_cp_add")}</h4>
    <div class="fg"><div><label>${t("biz_code")}</label><input name="code" required maxlength="20" dir="ltr" pattern="[A-Za-z0-9_-]{3,20}" style="text-transform:uppercase" placeholder="RAMADAN10"></div>
    <div><label>${t("biz_kind")}</label><select name="kind"><option value="pct">${t("biz_pct")}</option><option value="fixed">${t("biz_fixed")}</option></select></div>
    <div><label>${t("biz_value")}</label><input type="number" name="value" min="0.01" step="0.01" required></div><div><label>${t("biz_min")}</label><input type="number" name="min_total" min="0" step="0.01" value="0"></div>
    <div><label>${t("biz_maxuses")}</label><input type="number" name="max_uses" min="1" max="1000000" placeholder="∞"></div>
    <div><label>${t("biz_scope")}</label><select name="scope"><option value="all">${t("biz_sc_all")}</option><option value="orders">${t("biz_sc_orders")}</option><option value="bookings">${t("biz_sc_bookings")}</option></select></div>
    <div><label>${t("biz_vfrom")}</label><input type="date" name="valid_from"></div><div><label>${t("biz_vto")}</label><input type="date" name="valid_to"></div></div>
    <label style="display:flex;gap:8px;align-items:center;margin:10px 0"><input type="checkbox" name="per_phone" value="1" checked>${t("biz_per_phone")}</label><button class="btn p sm">${t("add")}</button></form></div>`,
    r = c.map((a) => {
      const g = money2(Number(a.total) - Number(a.paid)),
        z =
          a.status === "issued" || a.status === "partial"
            ? `<details style="margin-top:6px"><summary style="cursor:pointer;color:var(--ac)">${t("biz_pay")}</summary><form data-form="biz_pay" data-inv="${esc(a.id)}" class="row2" style="margin-top:6px;flex-wrap:wrap"><input type="number" name="amount" min="0.01" max="${g}" step="0.01" value="${g}" required style="width:110px"><select name="method">${["cash", "bank", "card", "link", "other"].map((q) => `<option value="${q}">${t("biz_m_" + q)}</option>`).join("")}</select><input name="ref" maxlength="80" placeholder="${esc(t("biz_ref"))}" style="width:130px"><button class="btn p sm">${t("biz_record")}</button></form></details>`
            : "";
      return `<tr><td dir="ltr"><b>${invCode(a)}</b><br><small style="color:var(--tx2)">${fmtD(a.created_at)}</small></td><td>${esc(a.customer_name)}${a.customer_phone ? `<br><small dir="ltr" style="color:var(--tx2)">${esc(a.customer_phone)}</small>` : ""}</td><td>${t("biz_src_" + a.source)}</td><td>${money2(a.total)} ${esc(a.currency || b)}${Number(a.tax) > 0 ? `<br><small style="color:var(--tx2)">${t("biz_tax_in")} ${money2(a.tax)}</small>` : ""}</td><td>${money2(a.paid)}${a.status === "issued" || a.status === "partial" ? `<br><small style="color:var(--tx2)">${t("biz_due")}: ${g}</small>` : ""}</td><td><span class="chip ${INV_ST[a.status] || "wa"}">${t("biz_is_" + a.status)}</span>${a.due_date ? `<br><small dir="ltr" style="color:var(--tx2)">${esc(a.due_date)}</small>` : ""}</td><td>${z}<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn s sm" data-act="invprint" data-id="${esc(a.id)}">${t("biz_print")}</button>${a.status === "issued" ? `<button type="button" class="btn d sm" data-act="invvoid" data-id="${esc(a.id)}">${t("biz_void")}</button>` : ""}</div></td></tr>`;
    }),
    k = `<div class="card" style="margin-top:16px"><h3>${t("biz_inv_t")}</h3><p style="color:var(--tx2);font-size:13.5px;margin:4px 0 12px">${t("biz_inv_d")}</p>${tbl(["#", t("biz_inv_cust"), t("biz_src"), t("amount"), t("biz_paid_l"), t("status"), ""], r)}
    <form data-form="biz_inv" data-id="${esc(e)}" data-cur="${esc(b)}" style="margin-top:14px"><h4 style="margin-bottom:6px">${t("biz_inv_add")}</h4>
    <div class="fg"><div><label>${t("ord_cust")}</label><input name="name" required maxlength="80"></div><div><label>${t("phone")}</label><input name="phone" maxlength="30" dir="ltr" type="tel"></div><div><label>${t("biz_discount")}</label><input type="number" name="discount" min="0" step="0.01" value="0"></div><div><label>${t("biz_due_date")}</label><input type="date" name="due"></div></div>
    <label style="margin-top:8px">${t("biz_lines")}</label><textarea name="lines" required style="min-height:84px" placeholder="${esc(t("biz_lines_h"))}"></textarea>
    <label style="margin-top:8px">${t("note")}</label><input name="note" maxlength="500"><div class="row2" style="margin-top:10px"><span class="sp"></span><button class="btn p sm">${t("biz_inv_make")}</button></div></form></div>`,
    x = `<div class="card" style="margin-top:16px"><h3>${t("biz_cust_t")} (${d.length})</h3><p style="color:var(--tx2);font-size:13.5px;margin:4px 0 12px">${t("biz_cust_d")}</p>${
      d.length
        ? tbl(
            [t("name"), t("phone"), t("biz_joined"), t("biz_last")],
            d
              .slice(0, 100)
              .map(
                (a) =>
                  `<tr><td>${esc(a.name)}</td><td dir="ltr">${esc(a.phone)}</td><td>${fmtD(a.created_at)}</td><td>${a.last_login ? fmtD(a.last_login) : "—"}</td></tr>`,
              ),
          )
        : `<div class="empty">${t("biz_cust_none")}</div>`
    }</div>`;
  return y + S + D + w + k + x;
}
const secRow = (e) =>
    `<div class="row2 card secr" data-sk="${e}" style="padding:8px 12px;margin:0"><b style="flex:1">${t("sec_" + e)}</b><button type="button" class="btn s sm" data-act="secup" aria-label="up">↑</button><button type="button" class="btn s sm" data-act="secdn" aria-label="down">↓</button></div>`,
  secOrdCard = (e, i) => {
    const s = normSec(e).filter((n) => i || n !== "book");
    return `<div class="card" style="margin-bottom:14px"><h3>${t("so_t")}</h3><p style="color:var(--tx2);font-size:13.5px;margin:4px 0 10px">${t("so_d")}</p><input type="hidden" id="secOrd" value="${esc(JSON.stringify(s))}" data-dirty="0"><div id="secrows" style="display:grid;gap:6px">${s.map(secRow).join("")}</div></div>`;
  };
async function vCDash() {
  const [e, i, s, n] = await Promise.all([
      sb
        .from("websites")
        .select("id,name,status,site_type,created_at,updated_at")
        .neq("site_type", "app")
        .order("updated_at", { ascending: !1 }),
      sb.from("support_tickets").select("id,status").neq("status", "closed"),
      sb.from("subscriptions").select("plans(name_ar,name_en,websites_limit)").eq("status", "active").limit(1),
      sb.from("notifications").select("*").order("created_at", { ascending: !1 }).limit(5),
    ]),
    c = e.data || [],
    d = c.map((p) => p.id);
  let l = [];
  // the dashboard only counts visits and draws a daily series, so only the timestamp is fetched (the full row is ~8x heavier and
  // up to 10,000 of them were downloaded before the page could show)
  d.length && (l = (await sb.from("site_events").select("created_at").in("website_id", d).gte("created_at", since(90)).limit(1e4)).data || []);
  const b = series(l, 90),
    v = lbls(90),
    h = s.data && s.data[0] && s.data[0].plans,
    j = (h && h.websites_limit) || 0;
  return shell(
    SIDE_C(),
    "#/app",
    `${helloBand({
      name: prof.full_name || "",
      plan: h ? planName(h) : "",
      used: c.length,
      limit: j,
      kpi: [
        ["#/app/sites", "globe", t("totalS"), c.length, series(c, 14)],
        ["#/app/sites", "bolt", t("pubN"), c.filter((p) => p.status === "published").length, series(c.filter((p) => p.status === "published"), 14, null, "updated_at")],
        ["#/app/analytics", "chart", t("visits30"), l.length, b.slice(-14)],
        ["#/app/support", "chat", t("openT"), (i.data || []).length, null],
      ],
    })}
  <nav class="qk" aria-label="${AQ("إجراءات سريعة", "Quick actions")}">${[
    ["#/app/new", "plus", AQ("موقع جديد", "New site")],
    ...(svcOpen("link") ? [["#/app/link", "link", AQ("ربط موقعي", "Link site")]] : []),
    ["#/app/analytics", "chart", AQ("التحليلات", "Analytics")],
    ["#/app/requests", "list", AQ("التعديلات", "Edits")],
    ["#/app/support", "chat", AQ("الدعم", "Support")],
  ]
    .map(([h, i, l]) => `<a class="qk-i" href="${h}"><span>${ic(i)}</span>${l}</a>`)
    .join("")}</nav>
  ${(() => {
    const pb = c.some((p) => p.status === "published");
    if (pb) return "";
    const hs = c.length > 0,
      ed = hs && c.some((p) => p.updated_at && p.created_at && new Date(p.updated_at) - new Date(p.created_at) > 6e4),
      go = hs ? "#/app/site/" + c[0].id : "#/app/new",
      st = [
        [hs, L === "ar" ? "أنشئ موقعك" : "Create your site", "#/app/new"],
        [ed, L === "ar" ? "عدّل التصميم والمحتوى" : "Edit design & content", go],
        [pb, L === "ar" ? "انشر موقعك" : "Publish it", go],
      ],
      dn = st.filter((x) => x[0]).length,
      nx = st.find((x) => !x[0]);
    return `<div class="card onb"><div class="row2"><h3>${L === "ar" ? "ابدأ في 3 خطوات" : "Get started in 3 steps"}</h3><span class="sp"></span><b>${dn}/3</b></div><div class="meter"><i style="width:${Math.round((dn / 3) * 100)}%"></i></div><ol>${st.map((x) => `<li class="${x[0] ? "ok" : ""}"><span>${x[1]}</span></li>`).join("")}</ol>${nx ? `<a class="btn p" href="${nx[2]}">${nx[1]}</a>` : ""}</div>`;
  })()}<div class="dgrid d2"><div class="c3 card"><div class="row2"><h3>${t("mysites")}</h3><span class="sp"></span><a class="more" href="#/app/sites">${t("viewAll")}</a></div>${
    c.length
      ? c
          .slice(0, 4)
          .map(
            (p) =>
              `<a class="li" href="#/app/site/${p.id}"><div class="ico">${ic("globe")}</div><div style="flex:1"><b>${esc(p.name)}</b><small>${fmtD(p.updated_at)}</small></div></a>`,
          )
          .join("")
      : `<div class="empty">${t("nosites")}</div>`
  }</div><div class="c6">${chartBox("cv", b, v, t("visits"), 7)}</div><div class="c3 card"><h3>${t("byStatus")}</h3><br>${donut(statusItems(c), c.length, t("mysites"))}</div>
  <div class="c12 card"><div class="row2"><h3>${t("notes")}</h3><span class="sp"></span><a class="more" href="#/app/notes">${t("viewAll")}</a></div>${(n.data || []).length ? (n.data || []).map((p) => `<div class="li"><div class="ico">${ic("bell")}</div><div style="flex:1">${esc(t(p.title))}<small>${fmtD(p.created_at)}</small></div></div>`).join("") : `<div class="empty">${t("nonotes")}</div>`}</div>
  <div class="c3 promo"><h3>${t("planUse")}</h3>${h ? `<b>${esc(planName(h))}</b><small>${t("mysites")}: ${c.length}/${j}</small><div class="meter"><i style="width:${j ? Math.min(100, (c.length / j) * 100) : 0}%"></i></div>` : `<small>${t("noplan")}</small>`}<a class="btn" href="#/app/billing">${L === "ar" ? "ترقية الباقة" : "Upgrade plan"}</a></div></div>${hubCards()}`,
  );
}
async function vCAnalytics(e) {
  const { data: i } = await sb.from("websites").select("id,name").order("name"),
    s = i || [],
    n = e && s.find((b) => b.id === e),
    c = n ? [e] : s.map((b) => b.id);
  let d = [];
  c.length && (d = (await sb.from("site_events").select(EVSEL).in("website_id", c).gte("created_at", since(90)).limit(1e4)).data || []);
  const l = `<div class="rg" style="margin-bottom:18px"><a class="${n ? "" : "on"}" href="#/app/analytics">${t("allsitesf")}</a>${s.map((b) => `<a class="${b.id === e ? "on" : ""}" href="#/app/analytics/${b.id}">${esc(b.name)}</a>`).join("")}</div>`;
  return shell(
    SIDE_C(),
    "#/app/analytics",
    `<div class="ph"><h1>${t("navAnalytics")}</h1></div>${l}${d.length ? analyticsBlock(d) : `<div class="empty">${t("nodata")}</div>`}`,
  );
}
async function vSites() {
  const { data: e } = await sb
    .from("websites")
    .select("id,name,slug,site_type,status,updated_at,created_at")
    .neq("site_type", "app")
    .order("created_at", { ascending: !1 })
    .limit(60);
  return shell(
    SIDE_C(),
    "#/app/sites",
    `<div class="ph"><h1>${t("mysites")}</h1><span class="sp"></span><a class="btn p" href="#/app/new">${t("newsite")}</a></div>` +
      (e && e.length
        ? `<div class="grid sgrid">${e
            .map((i) => {
              const s = TYPE4.find((n) => n[0] === i.site_type);
              return `<a class="card h scard" href="#/app/site/${i.id}" data-st="${esc(i.status)}"><div class="sthumb"><div class="fr" data-thumb="${i.id}" data-lazy="1"></div></div><div class="row2"><h3>${esc(i.name)}</h3><span class="sp"></span>${stChip(i.status)}</div><p>${s ? t("ty_" + s[0]) : esc(i.site_type || "")}</p><div class="row2" style="margin-top:10px"><span style="font-size:12px;color:var(--tx2)">${fmtD(i.updated_at)}</span><span class="sp"></span><button type="button" class="btn s sm sdel" data-sdel="${i.id}" aria-label="${t("delsite")}">${ic("trash") || "🗑"} ${t("delsite")}</button></div></a>`;
            })
            .join("")}</div>`
        : `<div class="empty">${t("nosites")}<br><br><a class="btn p" href="#/app/new">${t("newsite")}</a></div>`),
  );
}
async function vCRequests() {
  const { data: e } = await sb.from("modification_requests").select("*,websites(name)").order("created_at", { ascending: !1 }).limit(100);
  return shell(
    SIDE_C(),
    "#/app/requests",
    `<div class="ph"><h1>${t("requests")}</h1></div><p style="color:var(--tx2);margin-bottom:14px">${t("ed_page_d")}</p>` + edTable(e, !1),
  );
}
function aiSupportCard() {
  if (!isSuper()) return soonCard(t("bot_soon_t"), t("bot_soon_d"));
  const e = supLoad();
  return `<div class="card ac-chat supc" style="margin:14px 0;max-width:760px"><div class="row2"><h3 style="margin:0">${t("sup_t")}</h3><span class="sp"></span>${e.length ? `<button type="button" class="btn s sm" data-act="supclear">${t("sup_clear")}</button>` : ""}</div><p style="color:var(--tx2);font-size:13px;margin:6px 0 10px">${t("sup_d")}</p>
  <div class="ac-msgs" id="supm" style="min-height:120px;max-height:46vh">${e.length ? e.map(supBubble).join("") : `<div class="row2">${["sup_ex1", "sup_ex2", "sup_ex3"].map((i) => `<button type="button" class="chip pk" data-act="supex">${t(i)}</button>`).join("")}</div>`}</div>
  <form data-form="supmsg" class="ac-in"><textarea name="m" required maxlength="1500" rows="2" placeholder="${esc(t("sup_ph"))}"></textarea><button class="btn p">${t("c_send")}</button></form></div>`;
}
function vSettings() {
  return shell(
    SIDE_C(),
    "#/app/settings",
    `<div class="ph"><h1>${t("profile")}</h1></div><div class="grid">
  <form data-form="profile" class="card"><label style="margin-top:0">${t("name")}</label><input name="name" value="${esc(prof.full_name || "")}" required maxlength="80"><br><br><button class="btn p">${t("save")}</button></form>
  <form data-form="password" class="card"><label style="margin-top:0">${t("changepw")}</label><input type="password" name="pass" required minlength="8" autocomplete="new-password"><br><br><button class="btn p">${t("save")}</button></form>
  <div class="card" id="acctSec" style="min-height:150px;grid-column:1/-1"></div>
  ${typeof pushCard === "function" ? pushCard() : ""}
  <div class="card"><button class="btn s" data-act="logoutall">${t("logoutall")}</button><br><br><p style="font-size:13px;color:var(--tx2);margin-bottom:10px">${t("delreqd")}</p><button class="btn d" data-act="delreq">${t("delreq")}</button></div></div>`,
  );
}
async function vApp0(e) {
  if (!me) return `<div class="wrap sec">${t("loginreq")}</div>`;
  if (e === "new")
    return shell(
      SIDE_C(),
      "#/app/new",
      `<h2>${t("newsite")}</h2><form data-form="newsite" class="card" style="max-width:520px;margin-top:14px">
    <label>${t("sname")}</label><input name="name" required maxlength="80"><label>${t("stype")}</label>
    <select name="type"><option>store</option><option>portfolio</option><option>company</option><option>blog</option><option>landing</option></select><br><br><button class="btn p">${t("create")}</button></form>`,
    );
  if (e && e.startsWith("site/")) {
    const s = e.slice(5),
      { data: n } = await sb.from("websites").select("*").eq("id", s).maybeSingle();
    if (!n) return '<div class="wrap sec">404</div>';
    const c = n.config?.html;
    return shell(
      SIDE_C(),
      "",
      `<div class="row2"><h2>${esc(n.name)}</h2>${stChip(n.status)}<span class="sp"></span>${n.status === "published" && n.url ? `<a class="btn s" href="${esc(safeUrl(n.url))}" target="_blank" rel="noopener">${t("openlive")}</a><button class="btn d" data-act="unpublish" data-id="${s}">${t("unpublish")}</button>` : ""}<button class="btn p" data-act="publish" data-id="${s}" ${hostOk && c ? "" : "disabled"} title="${esc(hostOk ? "" : t("hostna"))}">${t("publish")}</button></div>
    <p style="color:var(--tx2);font-size:13px;margin:4px 0 14px">${t("pubna")}</p>
    <form data-form="build" data-id="${n.id}"><label>${t("desc")}</label><textarea name="prompt" required maxlength="4000"></textarea><br><br><button class="btn p" id="bb">${t("build")}</button></form>
    <br><h3>${t("preview")}</h3><br>${c ? `<iframe sandbox srcdoc="${esc(c)}"></iframe>` : '<div class="empty">—</div>'}`,
    );
  }
  const { data: i } = await sb.from("websites").select("*").order("created_at", { ascending: !1 });
  return shell(
    SIDE_C(),
    "#/app",
    `<h2>${t("mysites")}</h2><br>${i && i.length ? `<div class="grid">${i.map((s) => `<a class="card h" href="#/app/site/${s.id}"><h3>${esc(s.name)}</h3><p>${esc(s.site_type || "")}</p><br>${stChip(s.status)}</a>`).join("")}</div>` : `<div class="empty">${t("nosites")}<br><br><a class="btn p" href="#/app/new">${t("newsite")}</a></div>`}`,
  );
}
const pubLabel = (e, i, s) => (e ? (i ? e + "." + i : s ? s.replace(/^https?:\/\//, "").replace(/\/$/, "") + "/" + e : "—") : "—");
async function vSite(e, i) {
  i === "chat" && (i = "requests");
  const { data: s } = await sb.from("websites").select("*").eq("id", e).maybeSingle();
  bizLang();
  const n = SIDE_C();
  if (!s) return shell(n, "#/app/sites", '<div class="empty">404</div>');
  if (s.site_type === "app") return (location.replace("#/admin/apps/" + e), "");
  const c = isAdm() && s.owner_id !== me.id;
  let d = "";
  if (c) {
    const { data: a } = await sb.from("profiles").select("full_name").eq("id", s.owner_id).maybeSingle();
    d = `<div class="card" style="margin-bottom:14px;border-color:var(--ac);display:flex;align-items:center;gap:10px;flex-wrap:wrap"><span>${t("admin_viewing")}<b>${esc(s.name)}${a?.full_name ? " — " + esc(a.full_name) : ""}</b>${t("admin_viewing_s")}</span><span class="sp"></span>${s.owner_id ? `<a class="btn s sm" href="#/admin/security/user/${s.owner_id}">${ic("shield")} ${t("sec_panel")}</a>` : ""}<a class="btn s sm" href="#/admin/sites">${t("admin_back")}</a></div>`;
  }
  const l = s.config?.html || "",
    b = readSD(l),
    v = s.site_type === "services" || !!(b && (b.book || b.quote)),
    h = s.site_type !== "services",
    j = [
      "overview",
      "qr",
      "items",
      ...(h ? ["orders"] : []),
      ...(v ? ["bookings"] : []),
      "biz",
      "requests",
      "details",
      "analytics",
      "versions",
      "domains",
    ],
    p = {
      overview: "globe",
      qr: "qr",
      items: "shop",
      orders: "card",
      bookings: "card",
      biz: "list",
      details: "list",
      analytics: "chart",
      versions: "pulse",
      requests: "bolt",
      chat: "chat",
      domains: "server",
    };
  SHEET_EXTRA = {
    title: s.name,
    cur: "#/app/site/" + e + "/" + i,
    items: j.map((a) => ["#/app/site/" + e + "/" + a, t("tab_" + a), p[a]]),
  };
  const { data: _ } = await sb
      .from("platform_settings")
      .select("key,value")
      .in("key", ["public.sites_base_url", "public.sites_root_domain"]),
    m = ((_ || []).find((a) => a.key === "public.sites_root_domain") || {}).value || "",
    y = ((_ || []).find((a) => a.key === "public.sites_base_url") || {}).value || "",
    u = !!(_ && _.length),
    S = s.status !== "published";
  let P = null;
  if (S) {
    const a = await sb.rpc("site_publish_block", { p_site: e });
    P = !a.error && typeof a.data == "string" ? a.data : null;
  }
  const N = P !== "contract_pending",
    D = !P || !N,
    o = P === "plan_limit" ? "plan_limit" : "payment_pending",
    w = u && !!l && !P,
    r = u ? (N ? (D ? "" : t(o)) : t("ctr_pending_tip")) : t("hostna"),
    k = `<div class="ph"><div><h1>${esc(s.name)}</h1><p>${esc(s.site_type || "")}</p></div>${stChip(s.status)}<span class="sp"></span>${s.status === "published" && s.url ? `<a class="btn s" href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">${t("openlive")}</a><button class="btn d" data-act="unpublish" data-id="${e}">${t("unpublish")}</button>` : ""}<button class="btn p" data-act="publish" data-id="${e}" ${w ? "" : "disabled"} title="${esc(r)}">${t("publish")}</button></div>
  <div class="tabs">${j.map((a) => `<a href="#/app/site/${e}/${a}" class="${a === i ? "on" : ""}">${t("tab_" + a)}</a>`).join("")}</div>`;
  let x = "";
  if (i === "overview") {
    const { data: a } = await sb.from("deployments").select("*").eq("website_id", e).order("created_at", { ascending: !1 }).limit(5),
      g = +((/name="ibtikar-tpl" content="(\d+)"/.exec(l) || [])[1] || 0);
    x =
      (!!l && s.site_type !== "app" && (g ? g < 8 : !/data-animated-bg="/.test(l))
        ? `<div class="card" style="margin-bottom:16px;border-color:var(--ac)"><h3>${t("upg_t")}</h3><p style="color:var(--tx2);margin:6px 0 12px">${t("upg_d")}</p><div class="row2"><button class="btn p" data-act="tplrefresh" data-id="${e}" data-pub="${s.status === "published" ? 1 : 0}">${t("upg_btn")}</button><a class="btn s" href="#/app/site/${e}/details">${t("upg_ai")}</a></div></div>`
        : "") +
      `${u ? "" : `<p style="color:var(--tx2);margin-bottom:16px">${t("hostna")}</p>`}${D ? "" : `<div class="card" style="margin-bottom:16px;border-color:var(--wa)"><p style="margin:0">${t(o)}</p>${P === "plan_limit" ? `<div style="margin-top:10px"><a class="btn p sm" href="#/app/billing">${t("plan_up")}</a></div>` : ""}</div>`}${S && !N ? `<div class="card" style="margin-bottom:16px;border-color:var(--wa)"><p style="margin:0">${t("ctr_pending_note")}</p><div style="margin-top:10px"><a class="btn p sm" href="#/app/contracts">${t("contractsT")}</a></div></div>` : ""}
    <div class="card row2"><span style="color:var(--tx2)">${t("yoursite")}</span><b dir="ltr">${esc(pubLabel(s.slug, m, y))}</b><span class="sp"></span><a class="btn s" href="#/app/site/${e}/details">${t("tab_details")}</a></div>
    ${g >= 6 ? `<div class="card row2" style="margin-top:12px"><div style="flex:1;min-width:220px"><b>${t("try_other_t")}</b><p style="color:var(--tx2);font-size:13.5px;margin-top:4px">${t("try_other_d")}</p></div><button class="btn s" data-act="tryother" data-id="${e}">${t("try_other")}</button></div>` : ""}
    <br><h3>${t("preview")}</h3><br>${l ? `<iframe sandbox srcdoc="${esc(l)}"></iframe>` : s.stack ? '<div class="empty">PHP/Node</div>' : '<div class="empty">—</div>'}
    ${s.stack && s.config?.admin_password ? `<br><h3>${t("adminpanel")}</h3><div class="card" style="margin-top:12px"><p style="color:var(--tx2);font-size:13px;margin-bottom:10px">${t("adminnote")}</p><div class="row2"><span style="color:var(--tx2)">${t("adminuser")}</span><b dir="ltr">${esc(s.config.admin_user || "admin")}</b></div><div class="row2" style="margin-top:6px"><span style="color:var(--tx2)">${t("adminpass")}</span><b dir="ltr" data-adminpass="${esc(s.config.admin_password)}" style="filter:blur(4px);cursor:pointer" title="${esc(t("showpass"))}" onclick="this.style.filter='none'">${esc(s.config.admin_password)}</b></div></div>` : ""}
    <br><h3>${t("settings")}</h3><form data-form="rename" data-id="${e}" class="card row2" style="margin:12px 0"><input name="name" value="${esc(s.name)}" required maxlength="80" style="width:260px"><button class="btn s">${t("rename")}</button><button type="button" class="btn d" data-act="delsite" data-id="${e}">${t("delsite")}</button></form><br><h3>${t("deploys")}</h3><br>${tbl(
      [t("status"), t("message"), t("when")],
      (a || []).map(
        (q) =>
          `<tr><td><span class="chip ${q.status === "live" ? "ok" : q.status === "failed" ? "er" : "wa"}">${t(q.status)}</span></td><td>${esc(q.log || "")}</td><td>${fmtD(q.created_at)}</td></tr>`,
      ),
    )}`;
  }
  if (i === "items") {
    const a = readSD(l);
    ITEM_SVC = s.site_type === "services" || !!(a && (a.quote || (a.book && !a.book.tbl)));
    const g = a ? await myPlan(1) : null,
      z = a && !g ? await sb.rpc("site_asset_bytes", { p_site: e }) : null,
      q = ((g ? +g.used_bytes : z && !z.error ? z.data : 0) / 1048576).toFixed(1),
      f = t("ctr_storage_of").replace("{g}", gbS(g ? +g.storage_mb : 20));
    x = l
      ? a
        ? `<form data-form="items" data-id="${e}" data-pub="${s.status === "published" ? 1 : 0}"><p style="color:var(--tx2);margin-bottom:4px">${t("it_hint")}</p><p style="color:var(--tx2);font-size:13px;margin-bottom:12px">${t("ctr_storage")}: <b id="storageUse">${q}</b> ${t("u_mb")} ${f}</p><div class="card irh" style="margin-bottom:14px"><label class="ipw" title="${esc(t("it_logo"))}"><img class="ip" id="logoPrev" alt="" ${a.logo ? `src="${esc(a.logo)}"` : "hidden"}><span class="ipp"${a.logo ? " hidden" : ""}>${ic("plus")}</span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-up="logo" hidden></label><input type="hidden" id="logoUrl" value="${esc(a.logo || "")}"><div style="flex:1"><b>${t("it_logo")}</b><div style="margin-top:6px"><label style="margin:0 0 4px">${t("it_cur")}</label><input name="cur" value="${esc(a.cur || "")}" maxlength="8" style="max-width:140px" placeholder="د.ل"></div></div></div><div class="card" style="margin-bottom:14px"><h3>${t("it_bn")}</h3><p style="color:var(--tx2);font-size:13.5px;margin:4px 0 10px">${t("it_bn_d")}</p><div id="bnrows" style="display:grid;gap:10px">${(a.banners || []).map((C) => bnRow(C)).join("")}</div><button type="button" class="btn s" data-act="bnadd" style="margin-top:10px">+ ${t("it_bn_add")}</button></div>${secOrdCard(s.config && s.config.brief && s.config.brief.sec_order, !!(a.book || a.quote))}<p style="color:var(--tx2);font-size:13.5px;margin-bottom:10px">${t("it_img_tip")}</p>${a.sample ? `<div class="card" style="margin-bottom:14px;border-color:var(--wa)"><b>${t("it_sample")}</b></div>` : ""}<div id="irows" style="display:grid;gap:12px">${a.items.map(itemRow).join("")}</div><div class="row2" style="margin-top:16px"><button type="button" class="btn s" data-act="itemadd">+ ${t("it_add")}</button><span class="sp"></span><button class="btn p">${t("it_save")}</button></div></form>`
        : `<div class="card"><h3>${t("it_none")}</h3><p style="color:var(--tx2);margin:8px 0 14px">${t("it_none_d")}</p><div class="row2"><button class="btn p" data-act="sdenable" data-id="${e}">${t("it_enable")}</button><a class="btn s" href="#/app/site/${e}/details">${t("rebuild")}</a></div></div>`
      : '<div class="empty">—</div>';
  }
  if (i === "bookings") {
    const [a, g, z, q, f] = await Promise.all([
      sb.from("site_bookings").select("*").eq("website_id", e).order("created_at", { ascending: !1 }).limit(300),
      sb.from("site_quotes").select("*").eq("website_id", e).order("created_at", { ascending: !1 }).limit(200),
      sb.from("site_quote_files").select("id,quote_id,file_name,mime,size,path").eq("website_id", e),
      sb.from("site_invoices").select("id,invoice_no,prefix,source,source_id,status").eq("website_id", e),
      sb.from("site_resources").select("id,name,kind").eq("website_id", e),
    ]);
    x = bookingsTab(e, a.data || [], g.data || [], readSD(l), z.data || [], q.data || [], f.data || []);
  }
  if (i === "orders") {
    const [a, g, z] = await Promise.all([
      sb.from("site_orders").select("*").eq("website_id", e).order("created_at", { ascending: !1 }).limit(200),
      sb.from("site_stock").select("item_key,qty").eq("website_id", e),
      sb.from("site_invoices").select("id,invoice_no,prefix,source,source_id,status").eq("website_id", e),
    ]);
    x = ordersTab(e, a.data || [], g.data || [], readSD(l), z.data || []);
  }
  if (i === "biz") {
    const [a, g, z, q, f] = await Promise.all([
      sb.from("site_features").select("*").eq("website_id", e).maybeSingle(),
      sb.from("site_resources").select("*").eq("website_id", e).order("created_at"),
      sb.from("site_coupons").select("*").eq("website_id", e).order("created_at", { ascending: !1 }),
      sb.from("site_invoices").select("*").eq("website_id", e).order("invoice_no", { ascending: !1 }).limit(300),
      sb
        .from("site_customers")
        .select("id,name,phone,created_at,last_login")
        .eq("website_id", e)
        .order("created_at", { ascending: !1 })
        .limit(300),
    ]);
    x = bizTab(e, a.data, g.data || [], z.data || [], q.data || [], f.data || [], readSD(l));
  }
  if (i === "details") {
    const a = (s.config && s.config.brief) || { name: s.name, type: s.site_type };
    x = `<form data-form="details" data-id="${e}" data-ty="${esc(a.type || "company")}" class="card fcard" style="max-width:900px"><div class="row2"><span style="color:var(--tx2)">${t("f_sub")}</span><b dir="ltr">${esc(pubLabel(s.slug, m, y))}</b></div>${briefFields(a)}<p style="color:var(--tx2);font-size:13px;margin-top:18px">${t("rebuildw")}</p><br><button class="btn p">${t("rebuild")}</button></form>`;
  }
  if (i === "analytics") {
    const { data: a } = await sb.from("site_events").select(EVSEL).eq("website_id", e).gte("created_at", since(90)).limit(1e4);
    x = a && a.length ? analyticsBlock(a) : `<div class="empty">${t("nodata")}</div>`;
  }
  if (i === "versions") {
    const { data: a } = await sb
      .from("website_versions")
      .select("version,note,created_at")
      .eq("website_id", e)
      .order("version", { ascending: !1 })
      .limit(30);
    x = tbl(
      ["#", t("message"), t("when"), ""],
      (a || []).map(
        (g) =>
          `<tr><td>${g.version}</td><td>${esc(g.note || "")}</td><td>${fmtD(g.created_at)}</td><td><button class="btn s sm" data-act="restore" data-site="${e}" data-v="${g.version}">${t("restore")}</button></td></tr>`,
      ),
    );
  }
  if (i === "requests") {
    const { data: a } = await sb
        .from("modification_requests")
        .select("*")
        .eq("website_id", e)
        .order("created_at", { ascending: !1 })
        .limit(40),
      g = Array.isArray(s.config?.ai_chat) ? s.config.ai_chat : [];
    EDREQ = {};
    for (const f of a || []) f.kind === "ai" && (EDREQ[f.id] = f);
    await Promise.all(
      Object.values(EDREQ)
        .filter((f) => f.status === "approved")
        .slice(0, 8)
        .map(async (f) => {
          const C = await sb.rpc("edit_applicable", { p_id: f.id });
          f.applicable = C.data === !0;
        }),
    );
    const z = c ? null : await myPlan(1),
      q = !!(z && z.sites != null && !z.ai);
    x =
      (z && z.sites != null
        ? `<div class="card edq row2">${q ? `<span>${t("plan_no_ai")}</span><span class="sp"></span><a class="btn p sm" href="#/app/billing">${t("plan_up")}</a>` : `<span>${t("edq").replace("{u}", Math.min(+z.used_edits, +z.edits)).replace("{n}", z.edits)}</span><span class="sp"></span><small class="mut">${t("edq_x").replace("{p}", fmtLYD(z.edit_price))}</small>`}</div>`
        : "") +
      `<div class="appchat sitechat"><div class="card ac-chat"><div class="ac-msgs" id="scm">${g.length ? g.map((f) => scBubble(f, e)).join("") : `<div class="ac-hello"><h3>${t("sc_hello")}</h3><p>${t("sc_hello_d")}</p><div class="row2">${["sc_ex1", "sc_ex2", "sc_ex3", "sc_ex4"].map((f) => `<button type="button" class="chip pk" data-act="scex">${t(f)}</button>`).join("")}</div></div>`}</div>
      ${q ? "" : `<form data-form="sitechat" data-id="${e}" class="ac-in">${typeof chxBar === "function" ? chxBar(e) : ""}<textarea name="m" required maxlength="1500" placeholder="${esc(t("sc_ph"))}" rows="2"></textarea>${typeof chxTools === "function" ? chxTools() : ""}<button class="btn p">${t("c_send")}</button></form>`}</div>
      <div class="card sc-pv"><iframe id="scprev" title="preview" sandbox="allow-scripts" srcdoc="${esc(l)}"></iframe></div></div>` +
      (a && a.length
        ? `<details class="edhist" style="margin-top:18px"${a.some((f) => f.kind === "ai" && ["proposed", "analyzing", "quoted", "approved", "paid"].includes(f.status)) ? " open" : ""}><summary style="cursor:pointer;font-weight:600">${t("ed_hist")} (${a.length})</summary><div style="display:grid;gap:10px;margin-top:12px">` +
          a
            .map((f) =>
              f.kind === "ai"
                ? `<div class="card rq"><div class="row2"><b>${esc(chxStrip(f.description).slice(0, 160))}</b></div>${f.ai_reason ? `<p style="color:var(--tx2);font-size:14px;margin-top:6px">${esc(f.ai_reason)}</p>` : ""}${f.status === "done" && !(Number(f.final_price) > 0) && !f.applied_version ? "" : edCard(f, e)}<small style="color:var(--tx2);display:block;margin-top:6px">${fmtD(f.created_at)}</small></div>`
                : `<div class="card rq"><div class="row2"><b>${esc(String(f.description).slice(0, 160))}</b><span class="sp"></span><span class="chip ${f.status === "done" ? "ok" : ""}">${f.status === "done" ? t("ed_done") : t("ed_pending")}</span></div>${f.status === "done" && f.ai_reason ? `<p style="color:var(--tx2);font-size:14px;margin-top:6px">${esc(f.ai_reason)}</p>` : ""}${f.status !== "done" && f.status !== "rejected" ? `<button class="btn s sm" style="margin-top:10px" data-act="edrun" data-id="${e}" data-text="${esc(f.description)}">${t("ed_runnow")}</button>` : ""}<small style="color:var(--tx2);display:block;margin-top:6px">${fmtD(f.created_at)}</small></div>`,
            )
            .join("") +
          "</div></details>"
        : "");
  }
  if (i === "qr") x = await qrTab(s);
  if (i === "domains") {
    const { data: a } = await sb.from("domains").select("*").eq("website_id", e).order("created_at");
    x =
      `<p style="color:var(--tx2);margin-bottom:14px">${t("domnote")}</p><form data-form="domain" data-id="${e}" class="card row2" style="margin-bottom:16px"><input name="host" required placeholder="example.com" pattern="[A-Za-z0-9.-]+\\.[A-Za-z]{2,}" style="width:280px;direction:ltr"><button class="btn p">${t("adddom")}</button></form>` +
      tbl(
        [t("domain"), t("status"), ""],
        (a || []).map(
          (g) =>
            `<tr><td dir="ltr" style="text-align:start">${esc(g.hostname)}</td><td><span class="chip wa">${esc(g.status)}</span></td><td><button class="btn d sm" data-act="deldom" data-id="${g.id}">${t("del")}</button></td></tr>`,
        ),
      );
  }
  return shell(n, "#/app/sites", d + k + x);
}
function bkFields(e) {
  e = e || {};
  const i = !!e.bk_from,
    s = (d) => (i ? !!e["bk_d" + d] : d <= 4),
    n = (d, l, b, v) =>
      `<div><label>${t(l)}</label><select name="${d}">${b.map((h) => `<option value="${h}" ${String(v) === String(h) ? "selected" : ""}>${h}</option>`).join("")}</select></div>`,
    c = (d, l, b, v, h) => `<div><label>${t(l)}</label><input type="number" name="${d}" min="${v}" max="${h}" value="${esc(b)}"></div>`;
  return `<div class="bkcfg card" style="margin-top:14px"><h3>${t("bkc_t")}</h3><p style="color:var(--tx2);font-size:13.5px;margin:4px 0 10px">${t("bkc_d")}</p><p class="bksvc" style="color:var(--tx2);font-size:13px;margin:0 0 10px">${t("bkc_items_h")}</p><div class="bktbl"><p style="color:var(--tx2);font-size:13px;margin:0 0 10px">${t("bkc_tbl_h")}</p><label>${t("bkc_tbl")}</label><input type="number" name="bk_tbl" min="0" max="480" step="15" value="${esc(e.bk_tbl || "")}" placeholder="90"></div>
  <label>${t("bkc_days")}</label><div style="display:flex;flex-wrap:wrap;gap:6px 16px;margin:6px 0 12px">${[0, 1, 2, 3, 4, 5, 6].map((d) => `<label style="display:flex;gap:6px;align-items:center;margin:0"><input type="checkbox" name="bk_d${d}" value="1" ${s(d) ? "checked" : ""}>${t("wd" + d)}</label>`).join("")}</div>
  <div class="fg"><div><label>${t("bkc_from")}</label><input type="time" name="bk_from" value="${esc(e.bk_from || "09:00")}"></div><div><label>${t("bkc_to")}</label><input type="time" name="bk_to" value="${esc(e.bk_to || "17:00")}"></div>${n("bk_step", "bkc_step", [15, 20, 30, 45, 60, 90, 120], e.bk_step || 30)}${c("bk_cap", "bkc_cap", e.bk_cap || 1, 1, 50)}${c("bk_lead", "bkc_lead", e.bk_lead == null || e.bk_lead === "" ? 1 : e.bk_lead, 0, 168)}${c("bk_ahead", "bkc_ahead", e.bk_ahead || 30, 1, 180)}${n("bk_tz", "bkc_tz", BK_TZ, e.bk_tz || "Africa/Tripoli")}</div>
  <label>${t("bkc_off")}</label><input name="bk_off" value="${esc(e.bk_off || "")}" maxlength="600" dir="ltr">
  <label class="bksvc" style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" name="bk_quote" value="1" ${e.bk_quote ? "checked" : ""}>${t("bkc_quote")}</label></div>`;
}
function briefFields(e) {
  e = e || {};
  const i = (n) => esc(e[n] || ""),
    s = (n, c, d, l, b) =>
      `<div><label>${t(c)}</label><input name="${n}" value="${i(n)}" ${b ? "required" : ""} ${l ? `type="${l}"` : ""} ${d ? `placeholder="${d}"` : ""} maxlength="200"></div>`;
  return `${typeCards(e.type)}<h3>${t("sec_basic")}</h3><div class="fg">${s("name", "f_name", "", "", 1)}${s("tag", "f_tag")}</div>
  <label>${t("f_desc")}</label><textarea name="desc" required maxlength="1200">${i("desc")}</textarea>
  <div class="fg"><div><label>${t("f_lang")}</label><select name="lang">${["ar", "en", "both"].map((n) => `<option value="${n}" ${(e.lang || L) === n ? "selected" : ""}>${t("l_" + n)}</option>`).join("")}</select></div></div>
  <h3>${t("sec_contact")}</h3><div class="fg">${s("phone", "f_phone", "", "tel", 1)}${s("wa", "f_wa", "", "tel")}${s("email", "f_email", "", "email")}${s("addr", "f_addr")}${s("hours", "f_hours")}</div>
  <h3>${t("sec_social")}</h3><div class="fg">${s("ig", "f_ig", "@")}${s("fb", "f_fb")}${s("tt", "f_tt", "@")}${s("tg", "f_tg", "@")}</div>
  <h3>${t("sec_content")}</h3><label>${t("f_items")}</label><textarea name="items" maxlength="4000" placeholder="${t("f_items_h")}">${i("items")}</textarea>${bkFields(e)}
  <h3>${t("wz_s5")} ${opt()}</h3><div class="fg"><div><label>${t("wz_aud")}</label><input name="aud" value="${i("aud")}" maxlength="160"></div><div><label>${t("wz_goal")}</label><select name="goal">${selOpts("goal", ["call", "order", "showcase", "info"]).replace('value="' + (e.goal || "") + '"', 'value="' + (e.goal || "") + '" selected')}</select></div><div><label>${t("wz_tone")}</label><select name="tone">${selOpts("tone", ["formal", "friendly", "luxury", "youth", "simple"]).replace('value="' + (e.tone || "") + '"', 'value="' + (e.tone || "") + '" selected')}</select></div></div><label>${t("wz_usp")}</label><textarea name="usp" maxlength="600" style="min-height:80px">${i("usp")}</textarea><label>${t("wz_insp")}</label><textarea name="insp" maxlength="500" style="min-height:60px">${i("insp")}</textarea><label>${t("wz_notes")}</label><textarea name="notes" maxlength="800" style="min-height:70px">${i("notes")}</textarea>
  <h3>${t("wz_fx")}</h3><div class="fg"><div><label>${t("wz_bg")}</label><select name="bg">${["aurora", "particles", "waves", "none"].map((n) => `<option value="${n}" ${(e.bg || "aurora") === n ? "selected" : ""}>${t("bg_" + n)}</option>`).join("")}</select></div><div><label>${t("wz_motion")}</label><select name="motion"><option value="strong" ${e.motion !== "none" ? "selected" : ""}>${t("motion_strong")}</option><option value="none" ${e.motion === "none" ? "selected" : ""}>${t("motion_none")}</option></select></div></div><label>${t("wz_banner")} ${opt()}</label><input name="banner" value="${i("banner")}" maxlength="140">
  <h3>${t("sec_look")}</h3><label>${t("f_color")}</label><div class="sw">${COLORS.map((n) => `<label><input type="radio" name="color" value="${n}" ${(e.color || COLORS[0]) === n ? "checked" : ""}><i style="background:${n}"></i></label>`).join("")}</div>
  <label>${t("f_style")}</label><select name="style">${["modern", "classic", "bold"].map((n) => `<option value="${n}" ${e.style === n ? "selected" : ""}>${t("st_" + n)}</option>`).join("")}</select>`;
}
const opt = () => `<span class="chip">${t("optional")}</span>`,
  selOpts = (e, i) =>
    `<option value="">${t("wz_pick")}</option>` + i.map((s) => `<option value="${s}">${t(e + "_" + s)}</option>`).join("");
async function nsRoot() {
  const [{ data: e }, { data: i }] = await Promise.all([
    sb.from("platform_settings").select("value").eq("key", "public.sites_root_domain").maybeSingle(),
    sb.from("platform_settings").select("value").eq("key", "public.sites_base_url").maybeSingle(),
  ]);
  return { root: (e && e.value) || "", base: ((i && i.value) || "").replace(/\/$/, "") };
}
const nsFull = (e) =>
  `<div class="lim"><div class="lim-ic">${ic("grid")}</div><h1>${t("nl_t")}</h1><p>${esc(t("nl_d").replace("{n}", plu(+e.sites, "u_site")))}</p><div class="row2"><a class="btn p lg" href="#/app/billing">${t("plan_up")}</a><a class="btn s lg" href="#/app/sites">${t("mysites")}</a></div></div>`;
async function vNewSite(e) {
  const i = isAdm() ? null : await myPlan(1),
    s = i && i.sites != null;
  if (s && +i.used_sites >= +i.sites) return shell(SIDE_C(), "#/app/new", nsFull(i));
  if (e || (s && !i.ai)) return vNewSiteForm(s && !i.ai);
  NS_URL = await nsRoot();
  const n = nsLoad(),
    c = n.chat.length,
    d = ["ns_ex1", "ns_ex2", "ns_ex3", "ns_ex4"];
  return shell(
    SIDE_C(),
    "#/app/new",
    `<div class="ph"><div><h1>${t("ns_title")}</h1><p>${t("ns_sub")}</p></div><span class="sp"></span>${c ? `<button class="btn s sm" data-act="nsreset">${t("ns_reset")}</button>` : ""}<a class="btn s sm" href="#/app/new/form">${t("ns_form")}</a></div>
  <div class="card nsw"><div class="ac-msgs" id="nsm">${c ? n.chat.map((l, b) => nsMsg(l, b === c - 1, n.draft)).join("") : `<div class="ac-hello"><h3>${t("ns_hello")}</h3><p>${t("ns_hello_d")}</p><div class="row2">${d.map((l) => `<button type="button" class="chip pk" data-act="nsex">${t(l)}</button>`).join("")}</div></div>`}</div>
  <form data-form="nsmsg" class="ac-in"><label class="nsatt" title="${esc(t("ns_logo"))}">${ic("plus")}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" id="nsLogo" hidden></label><textarea name="m" rows="3" required maxlength="3000" placeholder="${esc(t(c ? "ns_ph2" : "ns_ph"))}"></textarea><button class="btn p">${t("c_send")}</button></form>
  <small id="nsattn" class="nsattn">${NS_LOGO ? "📎 " + esc(NS_LOGO.name) : ""}</small></div>`,
  );
}
function nsPrefill(e) {
  const i = nsLoad(),
    s = i.draft;
  if (!s) return;
  const n = s.brief || {};
  for (const l of ["name", "tag", "desc", "phone", "wa", "email", "addr", "hours", "ig", "fb", "tt", "tg", "aud", "usp", "notes", "insp"])
    n[l] && e.elements[l] && (e.elements[l].value = n[l]);
  for (const l of ["goal", "tone", "lang", "style"]) n[l] && e.elements[l] && (e.elements[l].value = n[l]);
  if (n.type) {
    const l = e.querySelector('input[name="type"][value="' + n.type + '"]');
    l && ((l.checked = !0), (e.dataset.ty = n.type));
  }
  for (const l of ["bk_from", "bk_to", "bk_off", "bk_step", "bk_cap", "bk_lead", "bk_ahead", "bk_tz", "bk_tbl"])
    n[l] != null && n[l] !== "" && e.elements[l] && (e.elements[l].value = n[l]);
  if ("bk_d0" in n)
    for (let l = 0; l < 7; l++) {
      const b = e.elements["bk_d" + l];
      b && (b.checked = !!n["bk_d" + l]);
    }
  if (("bk_quote" in n && e.elements.bk_quote && (e.elements.bk_quote.checked = !!n.bk_quote), n.color)) {
    const l = e.querySelector('input[name="color"][value="' + n.color + '"]');
    if (l) l.checked = !0;
    else {
      $("#wzcolor").value = n.color;
      const b = $("#wzcustom");
      ((b.value = n.color), (b.checked = !0));
    }
  }
  if (s.slug) {
    const l = $("#sl");
    ((l.value = s.slug), l.dispatchEvent(new Event("input", { bubbles: !0 })));
  }
  const c = $("#wzitems"),
    d = s.items || [];
  for (; c.children.length < Math.min(d.length, 30);) c.insertAdjacentHTML("beforeend", wzItem());
  (d.slice(0, 30).forEach((l, b) => {
    const v = c.children[b];
    ["n", "p", "d", "m", "o"].forEach((h) => {
      const j = v.querySelector('[data-wi="' + h + '"]');
      j && (j.value = h === "o" && Array.isArray(l.o) ? fmtOpts(l.o) : l[h] || "");
    });
  }),
    wzCompile(e));
}
async function vNewSiteForm(e) {
  const i = await vNewSiteWizard(e),
    s = (n) => {
      const c = document.querySelector('form[data-form="wizard"]');
      if (c) {
        c.dataset.pf || ((c.dataset.pf = "1"), nsPrefill(c));
        return;
      }
      n < 80 && setTimeout(() => s(n + 1), 50);
    };
  return (s(0), i);
}
async function vNewSiteWizard(e) {
  const { data: i } = await sb.from("platform_settings").select("value").eq("key", "public.sites_root_domain").maybeSingle(),
    s = (i && i.value) || "",
    { data: n } = await sb.from("platform_settings").select("value").eq("key", "public.sites_base_url").maybeSingle(),
    c = ((n && n.value) || "").replace(/\/$/, ""),
    d = (l, b, v, h) => `<div class="wz-h"><span class="wz-n">${l}</span><div><h2>${b}${h ? " " + opt() : ""}</h2><p>${v}</p></div></div>`;
  return shell(
    SIDE_C(),
    "#/app/new",
    `<div class="ph"><div><h1>${t("wiz_title")}</h1><p>${t("wiz_sub")}</p></div><span class="sp"></span>${e ? "" : `<a class="btn s sm" href="#/app/new">${t("ns_back")}</a>`}</div>${e ? `<div class="card upc"><div><b>${t("nf_t")}</b><p class="mut">${t("nf_d")}</p></div><a class="btn p" href="#/app/billing">${t("plan_up")}</a></div>` : ""}
  <form data-form="wizard" class="card wz" data-step="1" data-ty="company" style="max-width:860px" novalidate>
  <div class="wz-bar"><i style="width:${100 / WZ_N}%"></i></div><div class="wz-steps">${[1, 2, 3, 4, 5, 6, 7].map((l) => `<span data-s="${l}" class="${l === 1 ? "on" : ""}">${t("wz_s" + l)}</span>`).join("")}</div>
  <section class="wz-s" data-step="1">${d(1, t("wz_s1_h"), t("wz_s1_d"))}
    <label>${t("wz_idea")}</label><textarea name="desc" required maxlength="1200" placeholder="${esc(t("wz_idea_ph"))}" style="min-height:130px"></textarea>
    ${typeCards("company")}</section>
  <section class="wz-s" data-step="2" hidden>${d(2, t("wz_s2_h"), t("wz_s2_d"))}
    <div class="fg"><div><label>${t("f_name")}</label><input name="name" required maxlength="80"></div><div><label>${t("f_tag")} ${opt()}</label><input name="tag" maxlength="120" placeholder="${esc(t("wz_tag_ph"))}"></div></div>
    <label>${t("f_sub")}</label><div class="dom"><input id="sl" name="sub" required minlength="3" maxlength="30" pattern="[a-z0-9\\-]{3,30}" placeholder="royal" autocomplete="off" autocapitalize="off"><span>${s ? "." + esc(s) : ""}</span></div>
    <div id="slst" style="font-size:13px;margin:6px 0 0;color:var(--tx2)">${t("sub_hint")}</div><div style="font-size:13px;margin-top:4px;color:var(--tx2)" dir="ltr">${s ? `https://<b id="slp">royal</b>.${esc(s)}` : `${esc(c)}/<b id="slp">royal</b>`}</div></section>
  <section class="wz-s" data-step="3" hidden>${d(3, t("wz_s3_h"), t("wz_s3_d"))}
    <div class="fg"><div><label>${t("f_phone")}</label><input name="phone" type="tel" required maxlength="40"></div><div><label>${t("f_wa")} ${opt()}</label><input name="wa" type="tel" maxlength="40"></div><div><label>${t("f_email")} ${opt()}</label><input name="email" type="email" maxlength="120"></div><div><label>${t("f_addr")} ${opt()}</label><input name="addr" maxlength="160"></div><div><label>${t("f_hours")} ${opt()}</label><input name="hours" maxlength="120"></div></div>
    <details style="margin-top:14px"><summary style="cursor:pointer;color:var(--ac);font-weight:500">${t("wz_social")}</summary><div class="fg"><div><label>Instagram</label><input name="ig" placeholder="@" maxlength="120"></div><div><label>Facebook</label><input name="fb" maxlength="160"></div><div><label>TikTok</label><input name="tt" placeholder="@" maxlength="120"></div><div><label>Telegram</label><input name="tg" placeholder="@" maxlength="120"></div></div></details></section>
  <section class="wz-s" data-step="4" hidden>${d(4, t("wz_s4_h"), t("wz_s4_d"), 1)}
    <div id="wzitems">${wzItem()}${wzItem()}${wzItem()}</div><button type="button" class="btn s sm" data-act="wzrowadd" style="margin-top:10px">+ ${t("it_add")}</button>
    <textarea name="items" hidden></textarea><p style="color:var(--tx2);font-size:13px;margin-top:12px">${t("wz_items_note")}</p>${bkFields({})}</section>
  <section class="wz-s" data-step="5" hidden>${d(5, t("wz_s5_h"), t("wz_s5_d"), 1)}
    <div class="fg"><div><label>${t("wz_aud")}</label><input name="aud" maxlength="160" placeholder="${esc(t("wz_aud_ph"))}"></div>
    <div><label>${t("wz_goal")}</label><select name="goal">${selOpts("goal", ["call", "order", "showcase", "info"])}</select></div>
    <div><label>${t("wz_tone")}</label><select name="tone">${selOpts("tone", ["formal", "friendly", "luxury", "youth", "simple"])}</select></div></div>
    <label>${t("wz_usp")}</label><textarea name="usp" maxlength="600" placeholder="${esc(t("wz_usp_ph"))}" style="min-height:90px"></textarea>
    <label>${t("wz_insp")}</label><textarea name="insp" maxlength="500" placeholder="${esc(t("wz_insp_ph"))}" style="min-height:70px"></textarea>
    <label>${t("wz_notes")}</label><textarea name="notes" maxlength="800" placeholder="${esc(t("wz_notes_ph"))}" style="min-height:80px"></textarea></section>
  <section class="wz-s" data-step="6" hidden>${d(6, t("wz_s6_h"), t("wz_s6_d"))}
    <label>${t("f_color")}</label><div class="sw">${COLORS.map((l, b) => `<label><input type="radio" name="color" value="${l}" ${b ? "" : "checked"}><i style="background:${l}"></i></label>`).join("")}<label title="${esc(t("wz_custom"))}"><input type="radio" name="color" value="" id="wzcustom"><i style="background:conic-gradient(red,orange,yellow,lime,cyan,blue,magenta,red);position:relative"><input type="color" id="wzcolor" value="#2433ff" style="position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer"></i></label></div>
    <div class="fg"><div><label>${t("f_style")}</label><select name="style">${["modern", "classic", "bold"].map((l) => `<option value="${l}">${t("st_" + l)}</option>`).join("")}</select></div><div><label>${t("f_lang")}</label><select name="lang">${["ar", "en", "both"].map((l) => `<option value="${l}" ${L === l ? "selected" : ""}>${t("l_" + l)}</option>`).join("")}</select></div></div>
    <h3 style="margin-top:22px">${t("wz_fx")}</h3><div class="fg"><div><label>${t("wz_bg")}</label><select name="bg">${["aurora", "particles", "waves", "none"].map((l) => `<option value="${l}">${t("bg_" + l)}</option>`).join("")}</select></div><div><label>${t("wz_motion")}</label><select name="motion"><option value="strong">${t("motion_strong")}</option><option value="none">${t("motion_none")}</option></select></div></div>
    <h3 style="margin-top:22px">${t("wz_logo")} ${opt()}</h3><div class="irh"><label class="ipw"><img class="ip" alt="" hidden><span class="ipp">${ic("plus")}</span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" id="wzLogo" data-pv="1" hidden></label><p style="color:var(--tx2);font-size:13px;margin-top:16px">${t("wz_logo_h")}</p></div>
    <h3 style="margin-top:22px">${t("wz_bn")} ${opt()}</h3><p style="color:var(--tx2);font-size:13px;margin:4px 0 10px">${t("wz_banner_h")}</p><div id="bnrows" style="display:grid;gap:10px">${bnRow({}, 1)}</div><button type="button" class="btn s" data-act="bnadd" data-wz="1" style="margin-top:10px">+ ${t("it_bn_add")}</button></section>
  <section class="wz-s" data-step="7" hidden>${d(7, t("wz_s7_h"), t("wz_s7_d"))}<div id="wzsum"></div>
    <ul class="wz-what"><li>${t("bo_s1")}</li><li>${t("bo_s2")}</li><li>${t("bo_s3")}</li></ul></section>
  <div class="wz-nav"><button type="button" class="btn s lg" data-act="wzprev" hidden>${t("wz_prev")}</button><span class="sp"></span><button type="button" class="btn p lg" data-act="wznext">${t("wz_next")}</button><button class="btn p lg" id="wzgo" hidden>${t("createSite")}</button></div>
  </form>`,
  );
}
function subL() {
  if (
    !T.ar.sub_t &&
    (Object.assign(T.ar, {
      sub_t: "الاشتراك والفواتير",
      sub_cur: "خطتك الحالية",
      sub_active: "فعّال",
      sub_none: "لا يوجد اشتراك مدفوع نشط حالياً",
      sub_ends: "ينتهي في {d}",
      sub_left: "متبقٍ {n} يوم",
      sub_rd_t: "عندك كود شهر مجاني؟",
      sub_rd_d: "اكتب الكود لتفعيل اشتراكك فوراً.",
      sub_code_ph: "اكتب الكود",
      sub_rd_btn: "تفعيل الكود",
      sub_redeemed: "تم تفعيل الكود 🎉 اشتراكك فعّال حتى {d}",
      sub_plans_t: "اختر خطتك ومدّتها",
      sub_save: "وفّر ‎{p}%",
      sub_apply: "تطبيق",
      sub_buy: "اطلب الاشتراك",
      sub_renew: "تمديد الاشتراك",
      sub_mine: "خطتك الحالية",
      sub_ord_t: "طلبك بانتظار الدفع",
      sub_ord_how: "ادفع المبلغ بالطريقة المتفق عليها وتتولى الإدارة تفعيل اشتراكك. يمكنك التواصل معنا من صفحة الدعم.",
      sub_cancel: "إلغاء الطلب",
      sub_cancel_q: "إلغاء هذا الطلب؟",
      sub_buy_q: "تأكيد طلب الاشتراك بمبلغ {p}؟",
      sub_ordered: "تم إنشاء الطلب. بانتظار الدفع وتفعيل الإدارة.",
      sub_done_free: "تم تفعيل اشتراكك 🎉",
      sub_free_code: "كود مجاني: يمنحك {n} — اضغط «اطلب» لتفعيله",
      sub_total: "الإجمالي",
      sub_disc: "خصم",
      sub_code_need: "اكتب الكود أولاً",
      sub_renew_tap: "جدّد الآن",
      sub_order_new: "طلب اشتراك جديد",
      sub_activated: "تم تفعيل اشتراكك",
      sub_expiring: "اشتراكك سينتهي قريباً",
      sub_expired: "انتهى اشتراكك",
      sub_noplans: "لا توجد خطط للشراء حالياً",
      sub_m1: "شهر",
      sub_m2: "شهران",
      sub_m3: "أشهر",
      sub_m4: "شهراً",
      sub_e_code_invalid: "الكود غير صحيح",
      sub_e_code_expired: "انتهت صلاحية الكود",
      sub_e_code_exhausted: "استُنفد عدد استخدامات الكود",
      sub_e_code_wrong_plan: "هذا الكود لا ينطبق على هذه الخطة",
      sub_e_code_used: "سبق أن استخدمت هذا الكود",
      sub_e_code_use_checkout: "هذا كود خصم: أدخله عند طلب الاشتراك في الخطة أدناه",
      sub_e_code_use_redeem: "هذا كود شهر مجاني: فعّله من خانة تفعيل الكود",
      sub_e_rate_limited: "محاولات كثيرة، انتظر قليلاً ثم أعد المحاولة",
      sub_e_bad_term: "هذه المدة غير متاحة",
      sub_e_not_found: "الطلب غير موجود",
      sub_e_not_pending: "الطلب لم يعد قيد الانتظار",
    }),
    Object.assign(T.en, {
      sub_t: "Plan & billing",
      sub_cur: "Your current plan",
      sub_active: "Active",
      sub_none: "No active paid plan right now",
      sub_ends: "Ends {d}",
      sub_left: "{n} days left",
      sub_rd_t: "Have a free-month code?",
      sub_rd_d: "Enter it to activate your plan right away.",
      sub_code_ph: "Enter code",
      sub_rd_btn: "Redeem code",
      sub_redeemed: "Code redeemed 🎉 Your plan is active until {d}",
      sub_plans_t: "Choose your plan and duration",
      sub_save: "Save {p}%",
      sub_apply: "Apply",
      sub_buy: "Order plan",
      sub_renew: "Extend plan",
      sub_mine: "Your plan",
      sub_ord_t: "Your order is waiting for payment",
      sub_ord_how: "Pay the amount the agreed way and our team will activate your plan. You can reach us from the Support page.",
      sub_cancel: "Cancel order",
      sub_cancel_q: "Cancel this order?",
      sub_buy_q: "Confirm the order for {p}?",
      sub_ordered: "Order created. Waiting for payment and activation.",
      sub_done_free: "Your plan is active 🎉",
      sub_free_code: "Free code: gives you {n} — press “Order” to redeem it",
      sub_total: "Total",
      sub_disc: "Discount",
      sub_code_need: "Enter the code first",
      sub_renew_tap: "Renew now",
      sub_order_new: "New plan order",
      sub_activated: "Your plan is active",
      sub_expiring: "Your plan ends soon",
      sub_expired: "Your plan has ended",
      sub_noplans: "No plans available to buy right now",
      sub_m1: "month",
      sub_m2: "months",
      sub_m3: "months",
      sub_m4: "months",
      sub_e_code_invalid: "Invalid code",
      sub_e_code_expired: "This code has expired",
      sub_e_code_exhausted: "This code has been fully used",
      sub_e_code_wrong_plan: "This code does not apply to this plan",
      sub_e_code_used: "You have already used this code",
      sub_e_code_use_checkout: "This is a discount code: enter it when ordering a plan below",
      sub_e_code_use_redeem: "This is a free-month code: redeem it in the code box",
      sub_e_rate_limited: "Too many attempts, wait a moment and try again",
      sub_e_bad_term: "That duration is not available",
      sub_e_not_found: "Order not found",
      sub_e_not_pending: "The order is no longer pending",
    }),
    Object.assign(T.ar, {
      sub_free_n: "المجانية",
      sub_wait_adm: "بانتظار موافقة الإدارة",
      sub_sw_ord_t: "طلب تبديل الباقة",
      sub_sw_how: "ادفع فرق السعر بالطريقة المتفق عليها، وتتم الترقية بعد موافقة الإدارة. باقتك الحالية تبقى تعمل حتى ذلك الوقت.",
      tl_1: "تم إرسال الطلب",
      tl_2: "دفع المبلغ",
      tl_2f: "لا يوجد مبلغ للدفع",
      tl_3: "موافقة الإدارة والتفعيل",
      sub_sw_to: "التبديل إلى هذه الباقة",
      sub_sw_q: "تدفع فرق السعر فقط: من {a} إلى {b} شهرياً، عن {n} متبقية، والمجموع {p}. يتم التبديل بعد موافقة الإدارة. هل ترسل الطلب؟",
      sub_sw_q0: "لا يوجد مبلغ إضافي لهذا التبديل، ويتم بعد موافقة الإدارة. هل ترسل الطلب؟",
      sub_sw_sent: "وصل طلب التبديل للإدارة. تتم الترقية بعد الموافقة.",
      sub_free_back: "تعود إلى المجانية تلقائياً عند انتهاء اشتراكك",
      um_of: "{a} من {b}",
      um_sites: "المواقع",
      um_store: "التخزين",
      um_edits: "تعديلات الذكاء هذا الشهر",
      um_noai: "باقتك تعمل بالقوالب الجاهزة. رقِّ باقتك لتستخدم الذكاء الاصطناعي.",
      u_site_t: "المواقع",
      cb_gb: "التخزين بالجيجا",
      u_edit_t: "تعديلات الذكاء كل شهر",
      cb_monthly: "السعر الشهري",
      cb_order: "اطلب الباقة المخصصة",
      cb_switch: "التبديل إلى هذه الكميات",
      sub_months: "المدة",
      sub_cel_t: "تم إرسال طلبك",
      sub_ok: "حسناً",
      sub_switch_new: "طلب تبديل باقة جديد",
      sub_switched: "تم تبديل باقتك",
      sub_order_rejected: "لم تتم الموافقة على طلبك",
      sub_e_use_switch: "عندك اشتراك فعّال في باقة أخرى. استخدم زر التبديل لتدفع فرق السعر فقط.",
      sub_e_same_plan: "هذه باقتك الحالية بنفس الكميات",
      sub_e_bad_plan: "لا يمكن التبديل إلى هذه الباقة",
      sub_e_bad_custom: "الكميات غير صحيحة",
      sub_e_no_subscription: "لا يوجد اشتراك فعّال للتبديل منه",
      sub_e_code_other_plan: "هذا الكود لباقة غير باقتك الحالية",
      sub_e_subscription_gone: "الاشتراك لم يعد فعّالاً",
      sub_e_forbidden: "غير مسموح",
      edq: "تعديلات الذكاء في باقتك هذا الشهر: {u} من {n}",
      edq_x: "بعدها {p} لكل تعديل",
      nl_t: "وصلت لعدد المواقع في باقتك",
      nl_d: "باقتك الحالية تسمح بـ{n}. رقِّ باقتك لتضيف موقعاً جديداً.",
      nf_t: "باقتك المجانية تعمل بالقوالب الجاهزة",
      nf_d: "اختر نوع موقعك واملأ بياناتك، ويُبنى موقعك فوراً من قالب احترافي. للبناء والتعديل بالذكاء الاصطناعي رقِّ باقتك.",
    }),
    Object.assign(T.en, {
      sub_free_n: "Free",
      sub_wait_adm: "Waiting for approval",
      sub_sw_ord_t: "Plan change request",
      sub_sw_how:
        "Pay the price difference the agreed way; the change happens once our team approves it. Your current plan keeps working until then.",
      tl_1: "Request sent",
      tl_2: "Payment",
      tl_2f: "Nothing to pay",
      tl_3: "Approval and activation",
      sub_sw_to: "Switch to this plan",
      sub_sw_q:
        "You pay only the difference: from {a} to {b} a month, for the {n} left, {p} in total. The change happens after our team approves it. Send the request?",
      sub_sw_q0: "This change costs nothing extra and happens after our team approves it. Send the request?",
      sub_sw_sent: "Your change request reached our team. The upgrade happens once it is approved.",
      sub_free_back: "You return to Free automatically when your plan ends",
      um_of: "{a} of {b}",
      um_sites: "Sites",
      um_store: "Storage",
      um_edits: "AI edits this month",
      um_noai: "Your plan works with ready templates. Upgrade to use AI.",
      u_site_t: "Sites",
      cb_gb: "Storage in GB",
      u_edit_t: "AI edits a month",
      cb_monthly: "Monthly price",
      cb_order: "Order the custom plan",
      cb_switch: "Switch to these amounts",
      sub_months: "Duration",
      sub_cel_t: "Your request is in",
      sub_ok: "OK",
      sub_switch_new: "New plan change request",
      sub_switched: "Your plan has changed",
      sub_order_rejected: "Your request was not approved",
      sub_e_use_switch: "You already have an active plan. Use the switch button to pay only the difference.",
      sub_e_same_plan: "This is already your plan with the same amounts",
      sub_e_bad_plan: "You cannot switch to this plan",
      sub_e_bad_custom: "The amounts are not valid",
      sub_e_no_subscription: "There is no active plan to switch from",
      sub_e_code_other_plan: "This code is for a different plan than yours",
      sub_e_subscription_gone: "The subscription is no longer active",
      sub_e_forbidden: "Not allowed",
      edq: "AI edits in your plan this month: {u} of {n}",
      edq_x: "then {p} per edit",
      nl_t: "You have reached your plan's site count",
      nl_d: "Your current plan allows {n}. Upgrade to add a new site.",
      nf_t: "Your free plan works with ready templates",
      nf_d: "Pick your site type and fill in your details; your site is built at once from a professional template. Upgrade to build and edit with AI.",
    }),
    !document.getElementById("sub9"))
  ) {
    const e = document.createElement("style");
    ((e.id = "sub9"),
      (e.textContent =
        '.sub-cur{grid-column:1/-1}.sub-pl{font-size:24px;font-weight:800;margin:4px 0}.sub-bar{height:8px;border-radius:99px;background:var(--bg2);overflow:hidden;margin-top:14px}.sub-bar i{display:block;height:100%;background:var(--ac);border-radius:99px;transform-origin:left;transform:scaleX(var(--w,1));animation:subbar .9s var(--e2,ease) both}html[dir=rtl] .sub-bar i{transform-origin:right}@keyframes subbar{from{transform:scaleX(0)}}.sub-terms{display:grid;gap:8px;margin:14px 0}.sub-t{position:relative;cursor:pointer;display:block}.sub-t input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer}.sub-t span{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 14px;border:1.5px solid var(--bd);border-radius:14px;transition:border-color .2s,background .2s,transform .2s}.sub-t:active span{transform:scale(.985)}.sub-t input:checked+span{border-color:var(--ac);background:color-mix(in srgb,var(--ac) 9%,transparent)}.sub-t input:focus-visible+span{outline:2px solid var(--ac);outline-offset:2px}.sub-t em,.sub-t i{font-style:normal}.sub-t em{font-weight:700}.sub-t small{color:var(--ok);font-weight:600;margin-inline-start:8px}.sub-code{display:flex;gap:8px;margin:6px 0}.sub-code input{flex:1;min-width:0;text-transform:uppercase;letter-spacing:.08em}.sub-q{min-height:22px;font-size:13.5px;margin:4px 0 12px;color:var(--tx2)}.sub-q b{color:var(--tx)}.sub-q s{opacity:.6}.sub-ord{border:1.5px solid var(--ac);margin-bottom:16px}.sub-plan.mine{border-color:var(--ac)}.bh{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:24px;padding:24px;background:linear-gradient(135deg,color-mix(in srgb,var(--ac) 9%,var(--card,#fff)),var(--card,#fff) 62%);border-color:color-mix(in srgb,var(--ac) 28%,var(--bd))}@media(max-width:760px){.bh{grid-template-columns:1fr}}.bh small{color:var(--tx2);font-weight:600}.bh-n{font-size:30px;font-weight:800;line-height:1.3;margin:4px 0 6px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}.bh-n .chip{font-size:12.5px}.gt{background:var(--g);-webkit-background-clip:text;background-clip:text;color:transparent}.bh p{color:var(--tx2);margin:0}.bh-u{display:grid;gap:14px;align-content:center}.um span,.um b{font-size:13.5px}.um span{color:var(--tx2)}.um .sub-bar{margin-top:6px;height:9px}.um.hi .sub-bar i{background:var(--wa)}.um-no{margin:0;padding:10px 12px;border-radius:12px;background:color-mix(in srgb,var(--wa) 13%,transparent);font-size:13.5px}.bh-r{margin-top:14px}.bh-r summary{cursor:pointer;font-weight:700;color:var(--ac)}.bsec{margin:28px 0 12px}.mut{color:var(--tx2)}.sub-ord{margin-top:16px}.sub-ord h3{margin:0}.tl{list-style:none;padding:0;margin:12px 0;display:flex;gap:8px;flex-wrap:wrap;counter-reset:tl}.tl li{counter-increment:tl;display:flex;align-items:center;gap:8px;padding:6px 12px 6px 8px;border-radius:99px;background:var(--bg2);font-size:13px;font-weight:600}.tl li::before{content:counter(tl);width:22px;height:22px;border-radius:50%;display:grid;place-items:center;background:var(--bd);font-size:12px}.tl li.ok::before{content:"✓";background:var(--ok);color:#fff}.pcs .plan{display:flex;flex-direction:column;gap:6px}.pcs .plan ul{flex:1;align-content:start}.pc-me{align-self:flex-start}.pd{color:var(--tx2);margin:4px 0 0;font-size:14px}.cb{padding:22px}.cb-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin:14px 0}.cb-r{padding:14px;border:1.5px solid var(--bd);border-radius:16px;display:grid;gap:10px;transition:border-color .2s}.cb-r:focus-within{border-color:var(--ac)}.cb-r label{margin:0;font-weight:700;display:grid;gap:2px}.cb-r small{color:var(--tx2);font-weight:500}.stp{display:flex;align-items:center;gap:8px}.stp input{text-align:center;font-size:20px;font-weight:800;font-variant-numeric:tabular-nums;min-width:0}.stp .btn{width:44px;height:44px;padding:0;font-size:20px;flex:none}.cb-t{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0;border-top:1px dashed var(--bd)}.cb-t label{margin:0}.cb-t b{font-size:22px;font-variant-numeric:tabular-nums}.cb-t b.pop{animation:okp .35s var(--e2,ease)}.edq{margin-bottom:14px;gap:10px;flex-wrap:wrap;border-color:color-mix(in srgb,var(--ac) 25%,var(--bd))}.upc{display:flex;align-items:center;gap:16px;flex-wrap:wrap;margin-bottom:16px;border:1.5px solid color-mix(in srgb,var(--ac) 35%,var(--bd));background:linear-gradient(135deg,color-mix(in srgb,var(--ac) 8%,var(--card,#fff)),var(--card,#fff))}.upc>div{flex:1;min-width:220px}.upc p{margin:4px 0 0}.lim{max-width:560px;margin:6vh auto;text-align:center;display:grid;gap:14px;justify-items:center}.lim .row2{justify-content:center}.lim p{color:var(--tx2);margin:0}.lim-ic{width:84px;height:84px;border-radius:28px;display:grid;place-items:center;background:var(--g);color:#fff;box-shadow:0 18px 40px -16px var(--ac);animation:popin .6s var(--e2,ease) backwards}.lim-ic svg{width:40px;height:40px}'),
      document.head.append(e));
  }
}
function subD(e) {
  return e && !isNaN(new Date(e)) ? new Date(e).toLocaleDateString(L === "ar" ? "ar-LY" : "en", { dateStyle: "medium" }) : "—";
}
function subM(e) {
  return L === "ar"
    ? e + " " + t(e === 1 ? "sub_m1" : e === 2 ? "sub_m2" : e <= 10 ? "sub_m3" : "sub_m4")
    : e + " " + t(e === 1 ? "sub_m1" : "sub_m2");
}
function subMeter(e, i, s, n) {
  const c = s > 0 ? Math.min(1, i / s) : 1;
  return `<div class="um${c >= 0.9 ? " hi" : ""}"><div class="row2"><span>${e}</span><span class="sp"></span><b>${esc(t("um_of").replace("{a}", n(i)).replace("{b}", n(s)))}</b></div><div class="sub-bar"><i style="--w:${Math.max(0.02, c).toFixed(3)}"></i></div></div>`;
}
function subMeters(e) {
  if (!e || e.sites == null) return "";
  const i = (s) => gbS(s);
  return (
    subMeter(t("um_sites"), +e.used_sites || 0, +e.sites || 0, String) +
    subMeter(t("um_store"), Math.round((+e.used_bytes || 0) / 1048576), +e.storage_mb || 0, i) +
    (e.ai ? subMeter(t("um_edits"), +e.used_edits || 0, +e.edits || 0, String) : `<p class="um-no">${t("um_noai")}</p>`)
  );
}
async function vSubsCust() {
  subL();
  const [e, i, s, n, c, d] = await Promise.all([
      sb.from("plans").select("*").order("sort"),
      sb.from("plan_terms").select("*").eq("active", !0).order("months"),
      sb.from("subscriptions").select("*").order("ends_at", { ascending: !1, nullsFirst: !0 }),
      sb.from("subscription_orders").select("*").eq("status", "pending").limit(1),
      sb.from("invoices").select("*").order("created_at", { ascending: !1 }),
      myPlan(1),
    ]),
    l = e.data || [],
    b = new Map(l.map((r) => [r.id, r])),
    v = l.filter((r) => r.active),
    h = i.data || [],
    j = Date.now(),
    p = (s.data || []).find((r) => r.status === "active" && (!r.ends_at || new Date(r.ends_at) > j)),
    _ = p && b.get(p.plan_id),
    m = (n.data || [])[0],
    y = v.find((r) => r.is_custom),
    u = L === "ar" ? " ← " : " → ",
    S = d && d.code ? (L === "ar" ? d.name_ar : d.name_en) : _ ? planName(_) : t("sub_free_n"),
    P = p && p.ends_at ? Math.max(0, Math.ceil((new Date(p.ends_at) - j) / 864e5)) : 0,
    N = (r, k) =>
      `<div class="sub-terms">${k.map((x, a) => `<label class="sub-t"><input type="radio" name="${r}" value="${x.months}"${a === 0 ? " checked" : ""}><span><b>${subM(x.months)}</b><i><em>${subP(x.price)}</em>${x.sv > 0 ? `<small>${esc(t("sub_save").replace("{p}", x.sv))}</small>` : ""}</i></span></label>`).join("")}</div>`,
    D = (r) => {
      const k = h.filter((a) => a.plan_id === r.id),
        x = k.find((a) => a.months === 1);
      return k.map((a) => ({
        months: a.months,
        price: a.price,
        sv: x && a.months > 1 ? Math.round((1 - Number(a.price) / (Number(x.price) * a.months)) * 100) : 0,
      }));
    },
    o = (r) =>
      `<div class="sub-code"><input id="sc${esc(r)}" dir="ltr" maxlength="32" autocomplete="off" spellcheck="false" placeholder="${esc(t("sub_code_ph"))}"><button class="btn s sm" data-act="sub_quote" data-id="${esc(r)}">${t("sub_apply")}</button></div><div class="sub-q" id="sq${esc(r)}" aria-live="polite"></div>`;
  let w = `<div class="ph"><h1>${t("sub_t")}</h1></div><div class="card bh"><div class="bh-l"><small>${t("sub_cur")}</small><div class="bh-n"><span class="gt">${esc(S)}</span>${p ? `<span class="chip ok">${t("sub_active")}</span>` : ""}</div>`;
  if (p) {
    const r = d && d.monthly != null ? d.monthly : p.monthly_price;
    if (
      ((w += `<p>${r != null ? subP(r) + " " + t("perMo") + " · " : ""}${p.ends_at ? esc(t("sub_ends").replace("{d}", subD(p.ends_at))) + " · " + esc(t("sub_left").replace("{n}", P)) : ""}</p>${p.ends_at ? `<div class="sub-bar"><i style="--w:${Math.max(0.04, Math.min(1, (new Date(p.ends_at) - j) / Math.max(1, new Date(p.ends_at) - new Date(p.started_at))))}"></i></div>` : ""}`),
      _ && !m)
    ) {
      const k = _.is_custom ? [1, 3, 6, 12].map((x) => ({ months: x, price: (r || 0) * x, sv: 0 })) : D(_);
      k.length &&
        (w += `<details class="bh-r"><summary>${t("sub_renew")}</summary>${N("tm" + esc(_.id), k)}${_.is_custom ? "" : o(_.id)}<button class="btn p" data-act="sub_buy" data-id="${esc(_.id)}" data-renew="1">${t("sub_renew")}</button></details>`);
    }
  } else w += `<p>${t("sub_none")}</p>`;
  if (((w += `</div><div class="bh-u">${subMeters(d)}</div></div>`), m)) {
    const r = b.get(m.plan_id),
      k = m.from_plan && b.get(m.from_plan),
      x = m.kind === "switch";
    w += `<div class="card sub-ord"><div class="row2"><h3>${t(x ? "sub_sw_ord_t" : "sub_ord_t")}</h3><span class="sp"></span><span class="chip wa">${t("sub_wait_adm")}</span></div><p><b>${x && k ? esc(planName(k)) + u : ""}${esc(r ? planName(r) : "")}</b>${subQty(m)}${x ? "" : " · " + subM(m.months)} · <b>${subP(m.total)}</b></p><ol class="tl"><li class="ok">${t("tl_1")}</li><li>${t(Number(m.total) > 0 ? "tl_2" : "tl_2f")}</li><li>${t("tl_3")}</li></ol><p class="mut">${t(x ? "sub_sw_how" : "sub_ord_how")}</p>${payBox(m)}<button class="btn d sm" data-act="sub_cancel" data-id="${esc(m.id)}">${t("sub_cancel")}</button></div>`;
  }
  if (
    ((w += `<h2 class="bsec">${t("sub_plans_t")}</h2><div class="grid pcs">${v
      .filter((r) => !r.is_custom)
      .map((r) => {
        const k = r.code === "free" || (!Number(r.price) && !h.some((q) => q.plan_id === r.id)),
          x = p ? p.plan_id === r.id : k,
          a = r.ai_enabled !== !1,
          g = [
            plu(r.websites_limit, "u_site"),
            gbS(r.storage_mb) + " " + t("pc_store"),
            a ? t("pc_ai") : t("pc_tpl"),
            ...(a && r.edits_per_month ? [t("pc_edits").replace("{x}", plu(r.edits_per_month, "u_edit"))] : []),
            ...((L === "ar" ? r.features_ar : r.features_en) || []),
          ];
        let z = "";
        if (x) z = `<span class="chip ok pc-me">${t("sub_mine")}</span>`;
        else if (k) z = `<small class="mut">${t("sub_free_back")}</small>`;
        else if (m) z = "";
        else if (p) z = `<button class="btn p" data-act="sub_sw" data-id="${esc(r.id)}" style="width:100%">${t("sub_sw_to")}</button>`;
        else {
          const q = D(r);
          z = q.length
            ? N("tm" + esc(r.id), q) +
              o(r.id) +
              `<button class="btn p" data-act="sub_buy" data-id="${esc(r.id)}" style="width:100%">${t("sub_buy")}</button>`
            : "";
        }
        return `<div class="card plan sub-plan${x ? " mine" : ""}${r.popular ? " pop" : ""}">${r.popular && !x ? `<span class="pill-pop">${t("popular")}</span>` : ""}<h3>${esc(planName(r))}</h3>${(L === "ar" ? r.description_ar : r.description_en) ? `<p class="pd">${esc(L === "ar" ? r.description_ar : r.description_en)}</p>` : ""}<div class="price">${Number(r.price) ? subP(r.price) + ` <small>${t("perMo")}</small>` : t("free")}</div><ul>${g.map((q) => `<li>${esc(q)}</li>`).join("")}</ul>${z}</div>`;
      })
      .join("")}</div>`),
    y)
  ) {
    const r = _ && _.is_custom,
      k = r ? { s: p.sites || 1, g: p.storage_gb || 1, e: p.edits || 0 } : { s: 1, g: 5, e: 3 },
      x = (a, g, z, q, f, C, A) =>
        `<div class="cb-r"><label for="cb_${a}">${t(g)}<small>${esc(t(A).replace("{p}", subP(C)))}</small></label><div class="stp"><button type="button" class="btn s" data-act="sub_step" data-k="${a}" data-d="-1" aria-label="−">−</button><input id="cb_${a}" data-cb type="number" min="${q}" max="${f}" step="1" value="${z}" inputmode="numeric"><button type="button" class="btn s" data-act="sub_step" data-k="${a}" data-d="1" aria-label="+">+</button></div></div>`;
    w +=
      `<h2 class="bsec">${esc(planName(y))}</h2><div class="card cb" id="cb" data-us="${Number(y.unit_site) || 0}" data-ug="${Number(y.unit_gb) || 0}" data-ue="${Number(y.unit_edit) || 0}"><p class="mut">${esc((L === "ar" ? y.description_ar : y.description_en) || "")}</p><div class="cb-g">${x("s", "u_site_t", k.s, 1, 100, y.unit_site, "pc_u_site")}${x("g", "cb_gb", k.g, 1, 2e3, y.unit_gb, "pc_u_gb")}${x("e", "u_edit_t", k.e, 0, 500, y.unit_edit, "pc_u_edit")}</div>
    <div class="cb-t"><span>${t("cb_monthly")}</span><b id="cb_m">${subP(k.s * y.unit_site + k.g * y.unit_gb + k.e * y.unit_edit)}</b></div>` +
      (m
        ? ""
        : p
          ? `<button class="btn p lg" data-act="sub_sw" data-id="${esc(y.id)}" data-cu="1" style="width:100%">${t("cb_switch")}</button>`
          : `<div class="cb-t"><label for="cb_mo">${t("sub_months")}</label><select id="cb_mo" data-cb style="width:auto">${[1, 3, 6, 12].map((a) => `<option value="${a}">${subM(a)}</option>`).join("")}</select></div><div class="cb-t"><span>${t("sub_total")}</span><b id="cb_t">${subP(k.s * y.unit_site + k.g * y.unit_gb + k.e * y.unit_edit)}</b></div><button class="btn p lg" data-act="sub_buy" data-id="${esc(y.id)}" data-cu="1" style="width:100%">${t("cb_order")}</button>`) +
      "</div>";
  }
  return (
    (w += `<div class="card" style="margin:18px 0"><h3 style="margin-top:0">${t("sub_rd_t")}</h3><p class="mut" style="margin:4px 0 12px">${t("sub_rd_d")}</p><div class="sub-code" style="max-width:440px"><input id="sredeem" dir="ltr" maxlength="32" autocomplete="off" spellcheck="false" placeholder="${esc(t("sub_code_ph"))}"><button class="btn p" data-act="sub_redeem">${t("sub_rd_btn")}</button></div></div>`),
    (w +=
      `<h2 class="bsec">${t("invoices")}</h2><p class="mut" style="margin:0 0 14px">${t("manualpay")}</p>` +
      tbl(
        [t("when"), t("amount"), t("status")],
        (c.data || []).map(
          (r) =>
            `<tr><td>${fmtD(r.created_at)}</td><td>${r.currency === "USD" ? "$" + Number(r.amount) : subP(r.amount)}</td><td><span class="chip ${r.status === "paid" ? "ok" : r.status === "failed" ? "er" : "wa"}">${t(r.status)}</span></td></tr>`,
        ),
      )),
    w
  );
}
function subCel(e, i) {
  (boOpen(t("sub_cel_t"), "", [t("tl_1"), t(Number(i) > 0 ? "tl_2" : "tl_2f"), t("tl_3")]),
    boDone(t("sub_cel_t"), t(e ? "sub_sw_sent" : "sub_ordered"), [`<button class="btn p lg" data-act="boclose">${t("sub_ok")}</button>`]),
    boStage(1));
}
async function subAct(e, i) {
  subL();
  const s = i.dataset.id,
    n = (p) => (($(p) || {}).value || "").trim(),
    c = async (p, _) => {
      const m = await sb.rpc(p, _);
      if (m.error) throw m.error;
      const y = m.data || {};
      return y.ok ? y : (toast(t("sub_e_" + y.error) || y.error, 1), null);
    },
    d = () => {
      const p = document.querySelector(`input[name="tm${CSS.escape(s || "")}"]:checked`);
      return p ? +p.value : +n("#cb_mo") || 0;
    },
    l = () => {
      const p = (_) => Math.round(+n("#cb_" + _) || 0);
      return { p_sites: p("s"), p_gb: p("g"), p_edits: p("e") };
    };
  if (e === "sub_step") {
    const p = $("#cb_" + i.dataset.k);
    p && ((p.value = Math.min(+p.max, Math.max(+p.min, (+p.value || 0) + +i.dataset.d))), subCalc());
    return;
  }
  if (e === "sub_redeem") {
    const p = n("#sredeem");
    if (!p) return toast(t("sub_code_need"), 1);
    const _ = await c("sub_redeem", { p_code: p });
    return _ ? ((MYP = null), toast(t("sub_redeemed").replace("{d}", subD(_.ends_at))), render({ keep: !0 })) : void 0;
  }
  if (e === "sub_cancel") {
    if (!(await ibkAsk(t("sub_cancel_q"), i))) return;
    (await c("sub_order_cancel", { p_order: s })) && (toast(t("saved")), render({ keep: !0 }));
    return;
  }
  if (e === "sub_sw") {
    const p = { p_plan: s, ...(i.dataset.cu ? l() : {}) },
      _ = await c("sub_switch_quote", p);
    if (
      !_ ||
      !(await ibkAsk(
        (Number(_.total) > 0 ? t("sub_sw_q") : t("sub_sw_q0"))
          .replace("{a}", subP(_.current_monthly))
          .replace("{b}", subP(_.new_monthly))
          .replace("{n}", subM(_.months_left))
          .replace("{p}", subP(_.total)),
        i,
      ))
    )
      return;
    const m = await c("sub_switch", p);
    return m ? ((MYP = null), await render({ keep: !0 }), subCel(1, m.total)) : void 0;
  }
  const b = n("#sc" + s),
    v = $("#sq" + s),
    h = i.dataset.cu ? l() : {},
    j = i.dataset.renew && MYP && MYP.is_custom ? { p_sites: MYP.q_sites, p_gb: MYP.q_gb, p_edits: MYP.q_edits } : {};
  if (e === "sub_quote") {
    if (!b) return (v && (v.textContent = ""), toast(t("sub_code_need"), 1));
    const p = await c("sub_quote", { p_plan: s, p_months: d(), p_code: b });
    if (!p || !v) return;
    v.innerHTML =
      p.kind === "free_months"
        ? esc(t("sub_free_code").replace("{n}", subM(p.months)))
        : `${esc(t("sub_disc"))} <b>${esc(subP(p.discount))}</b> · ${esc(t("sub_total"))}: <s>${esc(subP(p.list))}</s> <b>${esc(subP(p.total))}</b>`;
    return;
  }
  if (e === "sub_buy") {
    const p = { p_plan: s, p_months: d(), ...h, ...j };
    let _ = null;
    if (b) {
      if (((_ = await c("sub_quote", { ...p, p_code: b })), !_)) return;
      if (_.kind === "free_months") {
        const y = await c("sub_redeem", { p_code: b });
        return y ? ((MYP = null), toast(t("sub_redeemed").replace("{d}", subD(y.ends_at))), render({ keep: !0 })) : void 0;
      }
    } else if (((_ = await c("sub_quote", p)), !_)) return;
    if (!(await ibkAsk(t("sub_buy_q").replace("{p}", subP(_.total)), i))) return;
    const m = await c("sub_checkout", { ...p, p_code: b || null });
    return m
      ? ((MYP = null),
        m.status === "paid" ? (toast(t("sub_done_free")), render({ keep: !0 })) : (await render({ keep: !0 }), subCel(0, m.total)))
      : void 0;
  }
}
async function vApp(e) {
  if (!me) return vApp0(e);
  subL();
  const i = SIDE_C();
  if (e === "link" && !svcOpen("link")) return shell(i, "#/app/link", soonCard(t("link_soon_t"), t("link_soon_d")));
  if (e === "link")
    return shell(i, "#/app/link", `<iframe class="emb" src="/c/link/" title="${L === "ar" ? "ربط موقعي" : "Link my site"}"></iframe>`);
  if (e === "new" || e === "new/form") return vNewSite(e === "new/form");
  if (e === "apps") return shell(i, "#/app/apps", await appsBody("#/app/apps"));
  if (e && e.startsWith("apps/"))
    return canApps() ? shell(i, "#/app/apps", await appChat(e.slice(5), "#/app/apps")) : shell(i, "#/app/apps", await appsBody());
  if (!e) return vCDash();
  if (e === "sites") return vSites();
  if (e === "analytics" || e.startsWith("analytics/")) return vCAnalytics(e.slice(10));
  if (e === "requests") return vCRequests();
  if (e === "services") return vServices();
  if (e === "settings") return vSettings();
  if (e === "support") {
    const { data: s } = await sb.from("support_tickets").select("*").order("created_at", { ascending: !1 });
    return shell(
      i,
      "#/app/support",
      `<div class="ph"><h1>${L === "ar" ? "الدعم والشكاوى" : "Support & complaints"}</h1><p class="mut">${L === "ar" ? "اختار نوع طلبك واكتب التفاصيل. نرد عليك هنا، وتوصلك إشعار مع كل رد." : "Pick a type and tell us the details. We reply here and notify you on every answer."}</p></div><form data-form="ticket" class="card tkf"><div class="tk-types" role="radiogroup">${(L ===
      "ar"
        ? [
            ["support", "🎫", "دعم", "محتاج مساعدة"],
            ["complaint", "📣", "شكوى", "شي ما عجبكش"],
            ["platform_bug", "🛠️", "مشكلة تقنية", "شي ما يخدمش"],
            ["suggestion", "💡", "اقتراح", "فكرة نضيفوها"],
          ]
        : [
            ["support", "🎫", "Support", "Need help"],
            ["complaint", "📣", "Complaint", "Something wrong"],
            ["platform_bug", "🛠️", "Bug", "Not working"],
            ["suggestion", "💡", "Idea", "Suggest a feature"],
          ]
      )
        .map(
          (x, k) =>
            `<label><input type="radio" name="category" value="${x[0]}" ${k ? "" : "checked"}><span>${x[1]}</span><b>${x[2]}</b><small>${x[3]}</small></label>`,
        )
        .join(
          "",
        )}</div><label>${L === "ar" ? "عنوان قصير" : "Short title"}</label><input name="subject" required minlength="3" maxlength="90"><label>${L === "ar" ? "التفاصيل" : "Details"}</label><textarea name="body" required minlength="5" maxlength="4000" rows="5"></textarea><button class="btn p tk-go">${L === "ar" ? "إرسال الطلب" : "Send"}</button></form><h3 class="tk-h">${L === "ar" ? "طلباتي" : "My requests"}</h3>` +
        (s && s.length
          ? `<div class="tkl">${s.map((n) => `<a class="card" href="#/app/support/${n.id}"><span class="tk-i">${ic("chat")}</span><span class="tk-t"><b>${esc(n.subject)}</b><small>${fmtD(n.created_at)}</small></span><span class="chip ${n.status === "resolved" || n.status === "closed" ? "ok" : n.status === "waiting_customer" ? "er" : "wa"}">${t(n.status)}</span></a>`).join("")}</div>`
          : `<div class="empty">${L === "ar" ? "ما عندكش طلبات لين توا. أي سؤال أو شكوى، اكتبها فوق." : "No requests yet."}</div>`) +
        aiSupportCard(),
    );
  }
  if (e && e.startsWith("support/")) return shell(i, "#/app/support", await thread(e.slice(8), "#/app/support", !1));
  if (e === "notes") {
    const { data: s } = await sb.from("notifications").select("*").order("created_at", { ascending: !1 }).limit(50);
    return shell(
      i,
      "#/app/notes",
      `<div class="row2"><h2>${t("notes")}</h2><span class="sp"></span><button class="btn s sm" data-act="readall">${t("readall")}</button></div><br>` +
        (s && s.length
          ? `<div style="display:grid;gap:10px">${s
              .map((n) => {
                const c = CTN[n.type],
                  d = c ? c[0] + (c[0].endsWith("/") ? encodeURIComponent(n.body || "") : "") + (c[2] || "") : null,
                  l = c ? (c[1] ? t(c[1]) : esc(n.body || "")) : n.body ? esc(n.body) : "",
                  b = `<b>${esc(t(n.title))}</b> ${l ? "· " + l : ""}<br><small style="color:var(--tx2)">${fmtD(n.created_at)}</small>`;
                return d
                  ? `<a class="card" style="display:block;${n.read_at ? "opacity:.6" : ""}" href="${d}">${b}</a>`
                  : `<div class="card" style="${n.read_at ? "opacity:.6" : ""}">${b}</div>`;
              })
              .join("")}</div>`
          : `<div class="empty">${t("nonotes")}</div>`),
    );
  }
  if (e === "bot") return svcOpen("bot") ? vBot() : shell(i, "#/app/bot", soonCard(t("bot_soon_t"), t("bot_soon_d")));
  if (e === "billing") return shell(i, "#/app/billing", (await vSubsCust()) + (await appsAddonCard()));
  if (e === "contracts" || (e && e.startsWith("contracts/"))) return vCContracts(e === "contracts" ? "" : e.slice(10));
  if (e && e.startsWith("site/")) {
    const [s, n] = e.slice(5).split("/");
    return vSite(s, n || "overview");
  }
  return vApp0(e);
}
const CT_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function vCContracts(e) {
  if (e) return vCContract(e, !1);
  const { data: i } = await sb.from("project_contracts").select("*").order("created_at", { ascending: !1 }),
    s = [...new Set((i || []).map((d) => d.website_id))],
    { data: n } = s.length ? await sb.from("websites").select("id,name").in("id", s) : { data: [] },
    c = Object.fromEntries((n || []).map((d) => [d.id, d.name]));
  return shell(
    SIDE_C(),
    "#/app/contracts",
    `<h2>${t("contractsT")}</h2><p style="color:var(--tx2);margin:6px 0 16px">${t("ctc_intro")}</p>` +
      (i && i.length
        ? `<div style="display:grid;gap:10px">${i
            .map(
              (
                d,
              ) => `<div class="card ctcard"><div class="row2"><b dir="ltr">${esc(d.contract_number)}</b><span class="sp"></span>${ctChip(d.status)}</div>
  <p style="margin:8px 0 2px">${esc(c[d.website_id] || "")}</p><small style="color:var(--tx2)">${t("ct_delivered")}: ${fmtD(d.delivered_at)}${d.signed_at ? " · " + t("ct_signed_at") + ": " + fmtD(d.signed_at) : ""}</small><br><br>
  <div class="row2"><a class="btn ${["awaiting_signature", "viewed"].includes(d.status) ? "p" : "s"} sm" href="#/app/contracts/${d.id}">${["awaiting_signature", "viewed"].includes(d.status) ? t("ctc_open_sign") : t("ctc_open")}</a>${["signed", "approved"].includes(d.status) ? `<button class="btn s sm" data-act="ctfinal" data-id="${d.id}">${t("ct_dl_signed")}</button>` : ""}</div></div>`,
            )
            .join("")}</div>`
        : `<div class="empty">${t("ctc_none")}</div>`),
  );
}
async function vCContract(e, i) {
  const s = i ? SIDE_A() : SIDE_C(),
    n = i ? "#/admin/contracts" : "#/app/contracts",
    c = (r) => shell(s, n, `<div class="empty">${r}<br><br><a class="btn s" href="${n}">${t("ct_back")}</a></div>`);
  if (!CT_UUID.test(e)) return c(t("ctr_notfound"));
  const [d, l, b] = await Promise.all([
      sb.from("project_contracts").select("*").eq("id", e).maybeSingle(),
      sb.from("contract_events").select("id").eq("contract_id", e).eq("type", "all_pages_viewed").limit(1),
      sb.from("contract_signatures").select("*").eq("contract_id", e).maybeSingle(),
    ]),
    v = d.data;
  if (!v) return c(t("ctr_notfound"));
  const [h, j] = await Promise.all([
    fx("contract-center", { action: "urls", contract_id: e }, 3e4),
    sb.from("websites").select("name").eq("id", v.website_id).maybeSingle(),
  ]);
  if (!h.ok || !h.pages) return c(t("ctr_load_err") + '<br><br><button class="btn p" data-act="retry">' + t("retry") + "</button>");
  const p = !!me && v.customer_id === me.id,
    _ = p && ["awaiting_signature", "viewed"].includes(v.status),
    m = b.data,
    y = !!(l.data && l.data.length);
  _ &&
    v.status === "awaiting_signature" &&
    sb.rpc("ct_mark_viewed", { p_contract: e }).then(
      () => {},
      () => {},
    );
  const u = h.pages.length,
    S = h.pages
      .map(
        (r, k) =>
          `<div class="ctpg" data-i="${k}" style="aspect-ratio:${r.w}/${r.h}">${r.url ? `<img src="${esc(r.url)}" alt="${t("ct_page")} ${k + 1}" draggable="false">` : `<div class="empty">${t("err")}</div>`}</div>`,
      )
      .join(""),
    P = `<div class="ctbar"><button class="btn s sm" data-act="ctnav" data-d="-1">‹</button><b><span id="ctpg">1</span> / ${u}</b><button class="btn s sm" data-act="ctnav" data-d="1">›</button><span class="sp"></span><button class="btn s sm" data-act="ctzoom" data-d="-1" aria-label="zoom out">−</button><span id="ctzl" style="min-width:42px;text-align:center">100%</span><button class="btn s sm" data-act="ctzoom" data-d="1" aria-label="zoom in">+</button><button class="btn s sm" data-act="ctzoom" data-d="0">${t("ct_fit")}</button></div>`,
    N = m
      ? `<div class="card" style="margin-top:14px"><h3 style="margin-top:0">${t("ct_sig_info")}</h3><p><b>${esc(m.signer_name)}</b> · ${fmtD(m.signed_at)}</p><small dir="ltr" style="color:var(--tx2);word-break:break-all">SHA-256 ${esc(String(m.final_sha256 || "").slice(0, 32))}…</small><br><br>
  <div class="row2"><button class="btn p" data-act="ctfinal" data-id="${v.id}">${t("ct_dl_signed")}</button></div></div>`
      : "",
    D = _
      ? `<div class="card" id="ctsign" style="margin-top:14px"><p id="ctprog" style="color:var(--tx2);margin:0 0 10px"></p>
  <button class="btn p lg" id="ctgo" data-act="ctgo" disabled style="width:100%;justify-content:center">${t("ct_agree_btn")}</button>
  <div id="ctsignbox" hidden style="margin-top:14px"><label style="margin-top:0">${t("ctr_esign_name")}</label><input id="esignname" autocomplete="name" maxlength="120" value="">
  <p style="color:var(--tx2);font-size:13px;margin:12px 0 6px">${t("ctr_sign_here")}</p>
  <canvas id="esigncv" width="640" height="220" style="width:100%;max-width:640px;height:220px;border:1px dashed var(--bd);border-radius:12px;touch-action:none;background:#fff;cursor:crosshair"></canvas>
  <div class="row2" style="margin-top:8px"><button class="btn s sm" data-act="esignclear">${t("ctr_esign_clear")}</button></div>
  <label class="apsw" style="margin:14px 0"><input type="checkbox" id="ctconfirm"> ${t("ct_confirm_lbl")}</label>
  <button class="btn p lg" style="width:100%;justify-content:center" data-act="ctsign" data-id="${v.id}">${t("ct_sign_btn")}</button></div>
  <div class="row2" style="margin-top:14px"><span class="sp"></span><button class="btn d sm" data-act="ctreject" data-id="${v.id}">${t("ct_reject")}</button></div></div>`
      : "",
    o =
      !_ && p
        ? v.status === "signed"
          ? t("ct_wait_approve")
          : v.status === "approved"
            ? t("ct_is_approved")
            : v.status === "rejected"
              ? t("ct_is_rejected") + (v.rejected_reason ? ": " + esc(v.rejected_reason) : "")
              : ""
        : "",
    w =
      i && v.status === "signed"
        ? `<div class="row2" style="margin-top:14px"><button class="btn p" data-act="ctact" data-k="approve" data-id="${v.id}">${t("ct_approve")}</button><button class="btn d" data-act="ctact" data-k="reject" data-id="${v.id}">${t("ct_reject_a")}</button></div>`
        : "";
  return shell(
    s,
    n,
    `<div id="ctview" data-id="${v.id}" data-n="${u}" data-seen="${y || !_ ? 1 : 0}" data-can="${_ ? 1 : 0}">
  <div class="row2"><a class="btn s sm" href="${n}">${t("ct_back")}</a><b dir="ltr">${esc(v.contract_number)}</b><span class="sp"></span>${ctChip(v.status)}</div>
  <p style="color:var(--tx2);margin:8px 0 0">${esc((j.data && j.data.name) || "")} · v${esc(h.version)}</p>${o ? `<p class="card" style="margin-top:10px">${o}</p>` : ""}
  ${P}<div class="ctpages" id="ctpages">${S}</div>${D}${N}${w}</div>`,
  );
}
__ibkOK("dash");
Object.assign(T.ar, {
  pay_t: "بيانات الدفع",
  pay_bank: "المصرف",
  pay_holder: "اسم صاحب الحساب",
  pay_acc: "رقم الحساب",
  pay_iban: "الآيبان (IBAN)",
  pay_copy: "نسخ",
  pay_copied: "تم النسخ",
  pay_note: "حوّل المبلغ إلى الحساب أعلاه ثم ارفع صورة الواصل (الإيصال)، وسنراجعه ونفعّل اشتراكك.",
  pay_up: "رفع الواصل",
  pay_ref: "رقم الحوالة (اختياري)",
  pay_done: "تم رفع الواصل ✓ قيد المراجعة",
  pay_again: "استبدال الواصل",
  pay_bad: "ارفع صورة (JPG أو PNG أو WebP) أو ملف PDF لا يزيد عن 5 ميجا",
  pay_ok: "تم رفع الواصل بنجاح، سنراجعه قريباً",
  pay_fail: "تعذّر رفع الواصل، حاول مرة أخرى",
  sub_receipt_new: "واصل دفع جديد بانتظار المراجعة",
  pay_view: "عرض الواصل",
});
const PAY_BANK = { bank: "مصرف شمال أفريقيا", holder: "بن محمد رمضان بن غيث", acc: "014011726637013", iban: "LY16007014014011726637013" };
function payBox(m) {
  const r = (k, v, c) =>
    `<div class="pay-r"><span>${t(k)}</span><b dir="ltr">${esc(v)}</b>${c ? `<button type="button" class="btn s sm" data-copy="${esc(v)}">${t("pay_copy")}</button>` : ""}</div>`;
  return `<div class="payb"><h4>${t("pay_t")}</h4><div class="pay-l">${r("pay_bank", PAY_BANK.bank)}${r("pay_holder", PAY_BANK.holder)}${r("pay_acc", PAY_BANK.acc, 1)}${r("pay_iban", PAY_BANK.iban, 1)}</div><p class="mut">${t("pay_note")}</p>${m.receipt_path ? `<div class="chip ok">${t("pay_done")}</div>` : ""}<div class="row2" style="margin-top:10px;flex-wrap:wrap"><input class="pay-ref" maxlength="120" placeholder="${esc(t("pay_ref"))}" value="${esc(m.pay_ref || "")}"><label class="btn p">${t(m.receipt_path ? "pay_again" : "pay_up")}<input type="file" hidden accept="image/jpeg,image/png,image/webp,application/pdf" data-rcpt="${esc(m.id)}"></label></div></div>`;
}
if (!window.__rcptW) {
  window.__rcptW = 1;
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-copy]");
    if (!b) return;
    const v = b.dataset.copy,
      done = () => toast(t("pay_copied")),
      old = () => {
        const x = document.createElement("textarea");
        x.value = v;
        document.body.append(x);
        x.select();
        try {
          document.execCommand("copy");
        } catch {}
        x.remove();
        done();
      };
    navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(v).then(done, old) : old();
  });
  document.addEventListener("change", async (e) => {
    const i = e.target;
    if (!i.matches || !i.matches("input[data-rcpt]")) return;
    const f = i.files && i.files[0],
      oid = i.dataset.rcpt,
      box = i.closest(".payb"),
      lab = i.closest("label");
    i.value = "";
    if (!f) return;
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(f.type) || f.size > 5 * 1024 * 1024 || f.size < 500)
      return toast(t("pay_bad"), 1);
    lab && lab.classList.add("busy");
    try {
      const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" }[f.type],
        path = me.id + "/" + oid + "-" + Date.now() + "." + ext,
        up = await sb.storage.from("payment-receipts").upload(path, f, { contentType: f.type, upsert: !1 });
      if (up.error) throw up.error;
      const ref = ((box && box.querySelector(".pay-ref")) || {}).value || null,
        r = await sb.rpc("sub_order_receipt", { p_order: oid, p_path: path, p_ref: ref });
      if (r.error || !(r.data && r.data.ok)) throw r.error || new Error(r.data && r.data.error);
      (toast(t("pay_ok")), render({ keep: !0 }));
    } catch (x) {
      (console.error(x), toast(t("pay_fail"), 1));
    } finally {
      lab && lab.classList.remove("busy");
    }
  });
}

/* ---- بوت ابتكار ---- */
const BT = (a, e) => (L === "ar" ? a : e);
async function botFn(body) {
  const s = (await sb.auth.getSession()).data.session;
  const r = await fetch(SB_URL + "/functions/v1/bot-connect", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + (s ? s.access_token : ""), apikey: SB_KEY },
    body: JSON.stringify(body),
  });
  return r.json().catch(() => ({ error: "bad" }));
}
const BOT_ERR = {
  bad_token: ["الصيغة غير صحيحة. الصق التوكن كما أعطاك BotFather.", "Wrong format. Paste the token exactly as BotFather gave it."],
  token_rejected: ["تيليجرام رفض هذا التوكن. تأكد أنه صحيح وغير ملغى.", "Telegram rejected this token."],
  already_used: ["هذا البوت مربوط بحساب آخر.", "This bot is linked to another account."],
  rate_limited: ["محاولات كثيرة، انتظر قليلاً.", "Too many attempts, wait a moment."],
  webhook_failed: ["تعذّر ربط البوت بتيليجرام، حاول مرة أخرى.", "Could not set the Telegram webhook."],
};
const botMsg = (e) => {
  const m = BOT_ERR[e];
  return m ? BT(m[0], m[1]) : BT("حدث خطأ، حاول مرة أخرى.", "Something went wrong.");
};
const money = (n) =>
  (Math.round(+n * 100) / 100).toLocaleString(L === "ar" ? "ar-LY" : "en", { minimumFractionDigits: 2 }) + " " + BT("د.ل", "LYD");
async function vBot() {
  subL();
  const [a, w, l, tp, pr, pend] = await Promise.all([
    sb.from("bot_accounts").select("*").eq("user_id", me.id).maybeSingle(),
    sb.from("bot_wallets").select("balance").eq("user_id", me.id).maybeSingle(),
    sb.from("bot_ledger").select("*").eq("user_id", me.id).order("created_at", { ascending: !1 }).limit(12),
    sb.from("bot_topups").select("*").eq("user_id", me.id).order("created_at", { ascending: !1 }).limit(5),
    sb.from("platform_settings").select("value").eq("key", "public.bot_price").maybeSingle(),
    isAdm() ? sb.from("bot_topups").select("*").eq("status", "pending").order("created_at") : Promise.resolve({ data: [] }),
  ]);
  const bal = w.data ? +w.data.balance : 0,
    price = pr.data ? +pr.data.value : 0.5,
    acc = a.data;
  const ST = { pending: BT("قيد المراجعة", "Pending"), approved: BT("تمت الموافقة", "Approved"), rejected: BT("مرفوض", "Rejected") };
  const pay = `<div class="payb"><h4>${BT("اشحن المحفظة", "Top up wallet")}</h4><div class="pay-l">${[
    ["pay_bank", PAY_BANK.bank],
    ["pay_holder", PAY_BANK.holder],
    ["pay_acc", PAY_BANK.acc, 1],
    ["pay_iban", PAY_BANK.iban, 1],
  ]
    .map(
      ([k, v, c]) =>
        `<div class="pay-r"><span>${t(k)}</span><b dir="ltr">${esc(v)}</b>${c ? `<button type="button" class="btn s sm" data-copy="${esc(v)}">${t("pay_copy")}</button>` : ""}</div>`,
    )
    .join(
      "",
    )}</div><p class="mut">${BT("حوّل المبلغ ثم ارفع صورة الواصل. نراجعه ونضيف الرصيد لمحفظتك.", "Transfer the amount, then upload the receipt. We review it and add the balance.")}</p><div class="row2" style="margin-top:10px;flex-wrap:wrap"><input class="pay-ref" id="botAmt" type="number" min="1" step="0.5" inputmode="decimal" placeholder="${BT("المبلغ المحوّل (د.ل)", "Amount (LYD)")}"><input class="pay-ref" id="botRef" maxlength="80" placeholder="${esc(t("pay_ref"))}"><label class="btn p">${t("pay_up")}<input type="file" hidden accept="image/jpeg,image/png,image/webp,application/pdf" data-botrcpt="1"></label></div></div>`;
  const conn = acc
    ? `<div class="card"><div class="row2"><b>@${esc(acc.username || "")}</b><span class="chip ok">${BT("مربوط", "Connected")}</span><span class="sp"></span><button class="btn s sm" data-bot="off">${BT("فصل البوت", "Disconnect")}</button></div><label class="row2" style="margin-top:12px"><input type="checkbox" id="bEn" ${acc.enabled ? "checked" : ""}> ${BT("البوت يعمل", "Bot is on")}</label><label class="row2"><input type="checkbox" id="bDm" ${acc.reply_dm ? "checked" : ""}> ${BT("الرد على الرسائل الخاصة", "Reply to private messages")}</label><label class="row2"><input type="checkbox" id="bCm" ${acc.reply_comments ? "checked" : ""}> ${BT("الرد على التعليقات في المجموعات (عند ذكر البوت أو الرد عليه)", "Reply in groups (when mentioned or replied to)")}</label><label style="display:block;margin-top:12px">${BT("تعليمات البوت: عن نشاطك، الأسعار، نبرة الرد…", "Bot instructions: your business, prices, tone…")}<textarea id="bIns" rows="6" maxlength="4000" style="width:100%">${esc(acc.instructions || "")}</textarea></label><button class="btn p" data-bot="save" style="margin-top:10px">${BT("حفظ", "Save")}</button></div>`
    : `<div class="card"><h3>${BT("اربط بوت تيليجرام", "Connect a Telegram bot")}</h3><ol class="mut"><li>${BT("افتح @BotFather في تيليجرام وأرسل /newbot", "Open @BotFather in Telegram and send /newbot")}</li><li>${BT("اختر اسمًا للبوت وسيعطيك توكن", "Pick a name; it gives you a token")}</li><li>${BT("الصق التوكن هنا", "Paste the token here")}</li></ol><input id="bTok" dir="ltr" autocomplete="off" placeholder="123456789:AA…" style="width:100%"><button class="btn p" data-bot="on" style="margin-top:10px">${BT("ربط البوت", "Connect bot")}</button><p class="mut">${BT("التوكن يُحفظ مشفّرًا ولا يظهر لأحد بعد ذلك.", "The token is stored privately and never shown again.")}</p></div>`;
  const led = (l.data || []).length
    ? `<div class="card"><h3>${BT("آخر الحركات", "Recent activity")}</h3>${l.data.map((r) => `<div class="row2"><span>${r.kind === "topup" ? BT("شحن", "Top-up") : r.kind === "usage" ? BT("رد بوت", "Bot reply") : BT("تعديل", "Adjustment")}</span><span class="sp"></span><b dir="ltr" style="color:${+r.amount < 0 ? "var(--er,#c0392b)" : "var(--ok,#1a8f5a)"}">${+r.amount > 0 ? "+" : ""}${(+r.amount).toFixed(3)}</b></div>`).join("")}</div>`
    : "";
  const mine = (tp.data || []).length
    ? `<div class="card"><h3>${BT("طلبات الشحن", "Top-up requests")}</h3>${tp.data.map((r) => `<div class="row2"><span>${money(r.amount)}</span><span class="chip ${r.status === "approved" ? "ok" : r.status === "rejected" ? "er" : "wa"}">${ST[r.status]}</span></div>`).join("")}</div>`
    : "";
  const adm =
    isAdm() && (pend.data || []).length
      ? `<div class="card" style="border-color:var(--wa)"><h3>${BT("طلبات شحن بانتظار المراجعة", "Top-ups to review")}</h3>${pend.data.map((r) => `<div class="row2" style="flex-wrap:wrap"><b>${money(r.amount)}</b><small dir="ltr">${esc(r.pay_ref || "")}</small><span class="sp"></span><button class="btn s sm" data-botrv="${esc(r.receipt_path)}">${BT("عرض الواصل", "View receipt")}</button><button class="btn p sm" data-botap="${r.id}">${BT("موافقة وإضافة الرصيد", "Approve")}</button><button class="btn s sm" data-botrj="${r.id}">${BT("رفض", "Reject")}</button></div>`).join("")}</div>`
      : "";
  return shell(
    SIDE_C(),
    "#/app/bot",
    `<h1>${BT("بوت ابتكار", "Ibtikar Bot")}</h1><p class="mut">${BT("بوت يرد على رسائل عملائك تلقائيًا. تدفع فقط على الردود: ", "A bot that replies to your customers. You only pay per reply: ")}<b>${money(price)}</b> ${BT("لكل 100 كلمة من الرد.", "per 100 words of reply.")}</p><div class="card"><span class="mut">${BT("رصيد المحفظة", "Wallet balance")}</span><h2 dir="ltr">${money(bal)}</h2>${bal < price ? `<small class="mut">${BT("الرصيد غير كافٍ، البوت لن يرد حتى تشحن.", "Balance too low — the bot will not reply until you top up.")}</small>` : ""}</div>${adm}${await aaAdm()}${conn}${pay}${mine}${led}`,
  );
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-bot],[data-botrv],[data-botap],[data-botrj]");
  if (!b || b.dataset.busy) return;
  b.dataset.busy = 1;
  try {
    const k = b.dataset.bot;
    if (k === "on") {
      const v = (document.getElementById("bTok").value || "").trim(),
        r = await botFn({ action: "connect", token: v });
      r.ok ? (toast(BT("تم ربط البوت", "Bot connected")), render({ keep: !0 })) : toast(botMsg(r.error), "err");
    } else if (k === "off") {
      if (!confirm(BT("فصل البوت؟", "Disconnect the bot?"))) return;
      const r = await botFn({ action: "disconnect" });
      r.ok ? (toast(BT("تم الفصل", "Disconnected")), render({ keep: !0 })) : toast(botMsg(r.error), "err");
    } else if (k === "save") {
      const { error } = await sb
        .from("bot_accounts")
        .update({
          instructions: document.getElementById("bIns").value.slice(0, 4000),
          reply_dm: document.getElementById("bDm").checked,
          reply_comments: document.getElementById("bCm").checked,
          enabled: document.getElementById("bEn").checked,
        })
        .eq("user_id", me.id);
      error ? toast(botMsg(), "err") : toast(BT("تم الحفظ", "Saved"));
    } else if (b.dataset.botrv) {
      const { data } = await sb.storage.from("payment-receipts").createSignedUrl(b.dataset.botrv, 120);
      data && data.signedUrl && window.open(data.signedUrl, "_blank", "noopener");
    } else if (b.dataset.botap || b.dataset.botrj) {
      const id = b.dataset.botap || b.dataset.botrj;
      const { error } = await sb.rpc("bot_topup_review", { p_id: id, p_approve: !!b.dataset.botap });
      error ? toast(botMsg(), "err") : (toast(BT("تم", "Done")), render({ keep: !0 }));
    }
  } finally {
    delete b.dataset.busy;
  }
});
document.addEventListener("change", async (e) => {
  const f = e.target.closest("input[data-botrcpt]");
  if (!f || !f.files[0]) return;
  const x = f.files[0],
    ok = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" }[x.type],
    amt = parseFloat(document.getElementById("botAmt").value);
  if (!ok || x.size > 5242880) {
    toast(t("pay_bad"), "err");
    f.value = "";
    return;
  }
  if (!(amt > 0)) {
    toast(BT("اكتب المبلغ الذي حوّلته أولاً", "Enter the amount you transferred first"), "err");
    f.value = "";
    return;
  }
  try {
    const p = `${me.id}/bot-${Date.now()}.${ok}`,
      u = await sb.storage.from("payment-receipts").upload(p, x, { contentType: x.type, upsert: !1 });
    if (u.error) throw u.error;
    const { error } = await sb.rpc("bot_topup_request", {
      p_amount: amt,
      p_path: p,
      p_ref: document.getElementById("botRef").value || null,
    });
    if (error) throw error;
    toast(BT("تم رفع الواصل، سنراجعه قريبًا", "Receipt uploaded, we'll review it soon"));
    render({ keep: !0 });
  } catch (_) {
    toast(t("pay_fail"), "err");
  }
});

/* ---- إضافة التطبيقات للاشتراك ---- */
const AQ = (a, e) => (L === "ar" ? a : e);
const AQ_ERR = {
  plan_required: ["تتوفر التطبيقات مع باقتي برو وماكس النشطتين.", "Apps need an active Pro or Max plan."],
  already_pending: ["لديك طلب قيد الانتظار.", "You already have a pending request."],
  already_active: ["إضافة التطبيقات فعّالة ولا تحتاج تجديدًا بعد.", "Your apps add-on is still active."],
  rate_limited: ["محاولات كثيرة، انتظر قليلاً.", "Too many attempts."],
  bad_term: ["مدة غير صحيحة.", "Invalid term."],
};
const aqMsg = (e) => {
  const m = AQ_ERR[e];
  return m ? AQ(m[0], m[1]) : AQ("حدث خطأ، حاول مرة أخرى.", "Something went wrong.");
};
const aqDate = (d) =>
  d ? new Date(d).toLocaleDateString(L === "ar" ? "ar-LY" : "en", { year: "numeric", month: "long", day: "numeric" }) : "";
async function appsAddonCard() {
  if (!svcOpen("apps"))
    return soonCard(AQ("بناء التطبيقات", "App building"), AQ("بناء التطبيقات قادم قريبًا.", "App building is coming soon."));
  const { data: q, error } = await sb.rpc("my_apps_quota");
  if (error || !q) return "";
  const a = q.addon,
    money = (n) =>
      (Math.round(+n * 100) / 100).toLocaleString(L === "ar" ? "ar-LY" : "en", { minimumFractionDigits: 2 }) + " " + AQ("د.ل", "LYD");
  let b = "";
  if (a && a.status === "pending") {
    b = `<p>${AQ("طلبك:", "Your request:")} <b>${a.apps}</b> ${AQ("تطبيق", "app(s)")} · <b>${money(a.total)}</b></p>${payBox({ id: a.id, receipt_path: a.receipt ? "1" : "", pay_ref: "" }).replace('data-rcpt="', 'data-aarcpt="')}<button class="btn s sm" data-aa="cancel" data-id="${esc(a.id)}" style="margin-top:8px">${AQ("إلغاء الطلب", "Cancel request")}</button>`;
  } else if (+q.allowed > 0) {
    const soon = a && a.ends_at && new Date(a.ends_at) - Date.now() < 6048e5;
    b = `<p>${AQ("تطبيقاتك:", "Your apps:")} <b>${q.used}/${q.allowed}</b> · ${a && a.status === "cancelled" ? AQ("ملغاة، تعمل حتى", "cancelled, active until") : AQ("تنتهي في", "ends on")} <b>${aqDate(a && a.ends_at)}</b></p><div class="row2" style="flex-wrap:wrap"><a class="btn p" href="#/app/apps">${AQ("افتح صانع التطبيقات", "Open app builder")}</a>${a && a.status === "active" ? `<button class="btn s" data-aa="cancel" data-id="${esc(a.id)}">${AQ("إلغاء الإضافة", "Cancel add-on")}</button>` : ""}${soon && a.status === "active" ? `<button class="btn s" data-aa="req" data-m="1">${AQ("تجديد", "Renew")}</button>` : ""}</div>${a && a.status === "active" ? `<small class="mut">${AQ("عند الإلغاء تبقى تطبيقاتك تعمل حتى نهاية المدة المدفوعة.", "If you cancel, your apps keep working until the paid period ends.")}</small>` : ""}`;
  } else if (q.offer_apps) {
    b = `<p>${AQ("أضف", "Add")} <b>${q.offer_apps}</b> ${AQ("تطبيق جوال لاشتراكك بـ", "mobile app(s) to your plan for")} <b>${money(q.offer_price)}</b> ${AQ("شهريًا. يمكنك إلغاؤها في أي وقت.", "per month. Cancel any time.")}</p><div class="row2" style="flex-wrap:wrap"><select id="aaM">${[1, 3, 6, 12].map((m) => `<option value="${m}">${m} ${AQ("شهر", "mo")}</option>`).join("")}</select><button class="btn p" data-aa="req">${AQ("اطلب الإضافة", "Request add-on")}</button></div>`;
  } else
    b = `<p class="mut">${AQ("بناء التطبيقات متاح مع باقتي برو (تطبيق واحد) وماكس (3 تطبيقات). رقّ باقتك لتفعيله.", "App building comes with Pro (1 app) and Max (3 apps). Upgrade to enable it.")}</p>`;
  return `<div class="card" style="margin-top:16px"><h3>${AQ("بناء التطبيقات", "App building")}</h3>${b}</div>`;
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-aa]");
  if (!b || b.dataset.busy) return;
  b.dataset.busy = 1;
  try {
    if (b.dataset.aa === "req") {
      const m = +(b.dataset.m || (document.getElementById("aaM") || {}).value || 1),
        { data, error } = await sb.rpc("app_addon_request", { p_months: m });
      data && data.ok
        ? (toast(AQ("تم إنشاء الطلب، حوّل المبلغ وارفع الواصل", "Request created: transfer and upload the receipt")), render({ keep: !0 }))
        : toast(aqMsg(data && data.error), "err");
    } else if (b.dataset.aa === "cancel") {
      if (!confirm(AQ("تأكيد الإلغاء؟", "Confirm cancel?"))) return;
      const { data } = await sb.rpc("app_addon_cancel", { p_id: b.dataset.id });
      data && data.ok
        ? (toast(AQ("تم الإلغاء", "Cancelled")), loadMe().then(() => render({ keep: !0 })))
        : toast(aqMsg(data && data.error), "err");
    }
  } finally {
    delete b.dataset.busy;
  }
});
document.addEventListener("change", async (e) => {
  const f = e.target.closest("input[data-aarcpt]");
  if (!f || !f.files[0]) return;
  const x = f.files[0],
    ok = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" }[x.type];
  if (!ok || x.size > 5242880) {
    toast(t("pay_bad"), "err");
    f.value = "";
    return;
  }
  try {
    const p = `${me.id}/app-${Date.now()}.${ok}`,
      u = await sb.storage.from("payment-receipts").upload(p, x, { contentType: x.type, upsert: !1 });
    if (u.error) throw u.error;
    const { data } = await sb.rpc("app_addon_receipt", {
      p_id: f.dataset.aarcpt,
      p_path: p,
      p_ref: (document.querySelector(".pay-ref") || {}).value || null,
    });
    if (!data || !data.ok) throw 0;
    toast(t("pay_ok"));
    render({ keep: !0 });
  } catch (_) {
    toast(t("pay_fail"), "err");
  }
});

async function aaAdm() {
  if (!isAdm()) return "";
  const { data } = await sb.from("app_addons").select("*").eq("status", "pending").not("receipt_path", "is", null).order("created_at");
  if (!data || !data.length) return "";
  return `<div class="card" style="border-color:var(--wa)"><h3>${AQ("طلبات إضافة التطبيقات بانتظار المراجعة", "App add-on requests to review")}</h3>${data.map((r) => `<div class="row2" style="flex-wrap:wrap"><b>${(+r.total).toFixed(2)}</b><small>${r.apps_count} ${AQ("تطبيق", "app(s)")} · ${r.months} ${AQ("شهر", "mo")}</small><small dir="ltr">${esc(r.pay_ref || "")}</small><span class="sp"></span><button class="btn s sm" data-botrv="${esc(r.receipt_path)}">${AQ("عرض الواصل", "View receipt")}</button><button class="btn p sm" data-aaap="${r.id}">${AQ("موافقة وتفعيل", "Approve")}</button><button class="btn s sm" data-aarj="${r.id}">${AQ("رفض", "Reject")}</button></div>`).join("")}</div>`;
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-aaap],[data-aarj]");
  if (!b || b.dataset.busy) return;
  b.dataset.busy = 1;
  try {
    const { data } = await sb.rpc("app_addon_review", { p_id: b.dataset.aaap || b.dataset.aarj, p_approve: !!b.dataset.aaap });
    data && data.ok ? (toast(AQ("تم", "Done")), render({ keep: !0 })) : toast(aqMsg(data && data.error), "err");
  } finally {
    delete b.dataset.busy;
  }
});

document.addEventListener(
  "click",
  async (e) => {
    const b = e.target.closest("[data-sdel]");
    if (!b) return;
    (e.preventDefault(), e.stopPropagation());
    if (b.dataset.busy) return;
    b.dataset.busy = 1;
    try {
      if (!(await ibkAsk(t("delwarn"), b))) return;
      const { error } = await sb.from("websites").delete().eq("id", b.dataset.sdel);
      if (error) return toast(t("pay_fail"), "err");
      await audit("website.delete", "websites", { id: b.dataset.sdel });
      toast(t("saved") || "✓");
      render({ keep: !0 });
    } finally {
      delete b.dataset.busy;
    }
  },
  !0,
);
