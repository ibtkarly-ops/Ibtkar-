const FW = {
    "Readex Pro": "300;400;500;600;700",
    Tajawal: "400;500;700;800",
    Cairo: "400;600;700;800",
    Almarai: "400;700;800",
    "IBM Plex Sans Arabic": "400;500;600;700",
    "Noto Kufi Arabic": "400;600;700",
    "El Messiri": "400;600;700",
    Changa: "400;600;700",
    "Reem Kufi": "400;600;700",
    Lalezar: "400",
    Amiri: "400;700",
    "Noto Naskh Arabic": "400;600;700",
    Alexandria: "400;600;700",
  },
  SERIF_FONTS = [6, 8, 10],
  hx2hsl = (r) => {
    const l = parseInt(r.substr(1, 2), 16) / 255,
      H = parseInt(r.substr(3, 2), 16) / 255,
      E = parseInt(r.substr(5, 2), 16) / 255,
      N = Math.max(l, H, E),
      d = Math.min(l, H, E);
    let b = 0,
      W = 0;
    const tt = (N + d) / 2;
    if (N !== d) {
      const _ = N - d;
      ((W = tt > 0.5 ? _ / (2 - N - d) : _ / (N + d)),
        (b = (N === l ? (H - E) / _ + (H < E ? 6 : 0) : N === H ? (E - l) / _ + 2 : (l - H) / _ + 4) * 60));
    }
    return [b, W * 100, tt * 100];
  },
  hsl2hx = (r, l, H) => {
    ((r = ((r % 360) + 360) % 360), (l = Math.max(0, Math.min(100, l)) / 100), (H = Math.max(0, Math.min(100, H)) / 100));
    const E = (b) => (b + r / 30) % 12,
      N = l * Math.min(H, 1 - H),
      d = (b) => H - N * Math.max(-1, Math.min(E(b) - 3, Math.min(9 - E(b), 1)));
    return (
      "#" +
      [d(0), d(8), d(4)]
        .map((b) =>
          Math.round(b * 255)
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
    );
  },
  cleanCSS = (r) =>
    String(r || "")
      .slice(0, 2e3)
      .replace(/[<>]/g, "")
      .replace(/@import|url\s*\(|expression\s*\(|javascript:|behavior\s*:|-moz-binding/gi, ""),
  GALLERY_OK = (r) => /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/site-assets\/[^\s"'()<>]+$/i.test(String(r || ""));
// Arabic-Indic (٠-٩) and Persian (۰-۹) digits -> 0-9, so a number typed on an Arabic keyboard still works.
function nd(v) {
  return String(v ?? "")
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 1776));
}
function genSite(r) {
  const l = {
    ar: {
      about: "من نحن",
      contact: "تواصل معنا",
      call: "اتصل بنا",
      wa: "واتساب",
      hours: "ساعات العمل",
      addr: "العنوان",
      email: "البريد الإلكتروني",
      follow: "تابعنا",
      all: "الكل",
      price: "اتصل للسعر",
      order: "اطلب عبر واتساب",
      why: "لماذا نحن",
      how: "كيف تطلب",
      faq: "أسئلة شائعة",
      more: "تواصل الآن",
      it_company: "خدماتنا",
      it_store: "منتجاتنا",
      it_restaurant: "قائمة الطعام",
      it_landing: "ما نقدّمه",
      promo: "عروض خاصة — اطلب الآن عبر واتساب",
      home: "الرئيسية",
      search: "ابحث هنا…",
      w1: "خدمة بعناية",
      w1d: "نهتم بالتفاصيل في كل طلب.",
      w2: "تواصل سريع",
      w2d: "نرد على اتصالك ورسائلك في أقرب وقت.",
      w3: "وضوح كامل",
      w3d: "تعرف ما تحصل عليه قبل أن تبدأ.",
      h1: "تواصل معنا",
      h1d: "عبر الهاتف أو واتساب.",
      h2: "اختر ما يناسبك",
      h2d: "تصفّح ما نقدّمه واختر.",
      h3: "نؤكد التفاصيل",
      h3d: "نتفق على الطلب والموعد ونبدأ.",
      q1: "كيف أطلب؟",
      a1: "تواصل معنا عبر الهاتف أو واتساب وسنؤكد معك التفاصيل.",
      q2: "كيف أعرف السعر؟",
      a2: "اتصل بنا أو راسلنا وسنخبرك بالسعر المناسب لطلبك.",
      q3: "متى تردّون؟",
      a3: "نرد في أقرب وقت خلال ساعات العمل.",
    },
    en: {
      about: "About us",
      contact: "Contact us",
      call: "Call us",
      wa: "WhatsApp",
      hours: "Working hours",
      addr: "Address",
      email: "Email",
      follow: "Follow us",
      all: "All",
      price: "Call for price",
      order: "Order on WhatsApp",
      why: "Why us",
      how: "How to order",
      faq: "FAQ",
      more: "Contact now",
      it_company: "Our services",
      it_store: "Our products",
      it_restaurant: "Menu",
      it_landing: "What we offer",
      promo: "Special offers — order now on WhatsApp",
      home: "Home",
      search: "Search here…",
      w1: "Careful service",
      w1d: "We care about the details of every order.",
      w2: "Fast reply",
      w2d: "We answer your calls and messages as soon as we can.",
      w3: "Full clarity",
      w3d: "You know what you get before you start.",
      h1: "Get in touch",
      h1d: "By phone or WhatsApp.",
      h2: "Choose what suits you",
      h2d: "Browse what we offer and pick.",
      h3: "We confirm details",
      h3d: "We agree on the order and the time, then start.",
      q1: "How do I order?",
      a1: "Contact us by phone or WhatsApp and we will confirm the details with you.",
      q2: "How do I know the price?",
      a2: "Call or message us and we will tell you the right price for your request.",
      q3: "When do you reply?",
      a3: "As soon as possible during working hours.",
    },
  };
  (Object.assign(l.ar, {
    bnmore: "اكتشف الآن",
    add: "أضف للسلة",
    added: "في السلة",
    out: "نفد",
    oref: "رقم الطلب",
    cart: "سلة الطلب",
    cempty: "سلتك فارغة — أضف ما يعجبك.",
    total: "المجموع",
    send: "أرسل الطلب عبر واتساب",
    yname: "اسمك (اختياري)",
    ynote: "ملاحظات أو عنوان التوصيل (اختياري)",
    hello: "مرحباً، أود طلب:",
    onreq: "السعر عند الطلب",
    nm: "الاسم",
    nt: "ملاحظات",
    clear: "إفراغ السلة",
    service: "اطلب الخدمة",
    ready: "جاهز تبدأ؟",
    readyd: "تواصل معنا الآن ونرتّب كل التفاصيل معك.",
    cphone: "رقم هاتفك (لتطبيق الكود)",
    ccode: "كود الخصم (اختياري)",
    capply: "تطبيق",
    cdisc: "الخصم",
    cerr: "الكود غير صالح.",
    cerr_expired: "انتهت صلاحية الكود.",
    cerr_exhausted: "استُنفد هذا الكود.",
    cerr_used: "استخدمتَ هذا الكود من قبل.",
    cerr_min: "قيمة الطلب أقل من الحد الأدنى لهذا الكود.",
    cerr_needs_phone: "اكتب رقم هاتفك أولاً.",
    cnet: "تعذّر الاتصال.",
    closeb: "إغلاق",
    rmv: "حذف",
    qinc: "زيادة الكمية",
    qdec: "إنقاص الكمية",
    totalp: "المجموع (دون الأصناف التي بلا سعر)",
  }),
    Object.assign(l.en, {
      bnmore: "Discover now",
      add: "Add to cart",
      added: "In cart",
      out: "Sold out",
      oref: "Order ref",
      cart: "Your order",
      cempty: "Your cart is empty — add what you like.",
      total: "Total",
      send: "Send order on WhatsApp",
      yname: "Your name (optional)",
      ynote: "Notes or delivery address (optional)",
      hello: "Hello, I would like to order:",
      onreq: "price on request",
      nm: "Name",
      nt: "Notes",
      clear: "Clear cart",
      service: "Request",
      ready: "Ready to start?",
      readyd: "Get in touch now and we will arrange every detail with you.",
      cphone: "Your phone (to apply the code)",
      ccode: "Discount code (optional)",
      capply: "Apply",
      cdisc: "Discount",
      cerr: "The code is not valid.",
      cerr_expired: "The code has expired.",
      cerr_exhausted: "This code is used up.",
      cerr_used: "You already used this code.",
      cerr_min: "The total is below this code's minimum.",
      cerr_needs_phone: "Write your phone number first.",
      cnet: "Could not connect.",
      closeb: "Close",
      rmv: "Remove",
      qinc: "Increase quantity",
      qdec: "Decrease quantity",
      totalp: "Total (items with no price not included)",
    }),
    Object.assign(l.ar, {
      book: "احجز",
      bookT: "احجز موعدك",
      bookTb: "احجز طاولة",
      bookTbT: "احجز طاولتك",
      quoteBtn: "اطلب عرض سعر",
      track: "تتبّع طلبك",
      min: "دقيقة",
    }),
    Object.assign(l.en, {
      book: "Book",
      bookT: "Book an appointment",
      bookTb: "Book a table",
      bookTbT: "Reserve your table",
      quoteBtn: "Request a quote",
      track: "Track your request",
      min: "min",
    }));
  const H = {
    ar: {
      t_book: "حجز موعد",
      t_quote: "طلب عرض سعر",
      t_track: "تتبّع طلبك",
      close: "إغلاق",
      fewer: "أقل",
      more: "أكثر",
      rmfile: "إزالة الملف",
      back: "رجوع",
      next: "التالي",
      confirm: "تأكيد الحجز",
      submit: "إرسال الطلب",
      sending: "جارٍ الإرسال…",
      find: "بحث",
      retry: "إعادة المحاولة",
      s_service: "اختر الخدمة",
      s_opts: "خيارات إضافية",
      s_date: "اختر اليوم",
      s_time: "اختر الوقت",
      s_you: "بياناتك",
      s_review: "راجع حجزك",
      min: "دقيقة",
      total: "الإجمالي",
      when: "الموعد",
      name: "الاسم",
      phone: "رقم الهاتف",
      addr: "العنوان (اختياري)",
      note: "ملاحظات (اختياري)",
      details: "اكتب ما تحتاجه",
      other: "خدمة أخرى",
      none: "لا توجد أوقات متاحة في هذا اليوم.",
      taken: "محجوز",
      preview: "هذه معاينة: الحجز الفعلي يعمل بعد نشر الموقع.",
      wa_send: "أرسل الحجز عبر واتساب",
      wa_hello: "مرحباً، أودّ حجز موعد:",
      done_b: "تم استلام حجزك",
      done_q: "تم استلام طلبك",
      no: "رقم الطلب",
      keep: "احتفظ بالرقم؛ تتابع به طلبك مع رقم هاتفك من «تتبّع طلبك».",
      kind: "نوع الطلب",
      k_book: "حجز",
      k_quote: "عرض سعر",
      nf: "لم نجد طلباً بهذه البيانات.",
      q_price: "السعر",
      q_eta: "المدة المتوقعة",
      q_msg: "رسالة مقدّم الخدمة",
      accept: "قبول العرض",
      reject: "رفض العرض",
      s_pending: "بانتظار التأكيد",
      s_confirmed: "مؤكد",
      s_in_progress: "قيد التنفيذ",
      s_completed: "مكتمل",
      s_cancelled: "ملغى",
      s_rejected: "مرفوض",
      q_new: "قيد المراجعة",
      q_quoted: "وصلك عرض سعر",
      q_accepted: "قبلتَ العرض",
      q_rejected: "رفضتَ العرض",
      q_converted: "تحوّل إلى طلب",
      e_name: "اكتب اسمك (حرفان على الأقل).",
      e_phone: "اكتب رقم هاتف صحيح.",
      e_details: "اكتب تفاصيل الطلب (5 أحرف على الأقل).",
      e_slot: "عذراً، هذا الوقت لم يعد متاحاً. اختر وقتاً آخر.",
      e_rate: "محاولات كثيرة، حاول بعد قليل.",
      e_gen: "تعذّر إتمام الطلب. حاول مرة أخرى.",
      e_net: "تعذّر الاتصال. تحقق من الإنترنت وحاول مرة أخرى.",
      e_off: "هذه الخدمة غير متاحة الآن.",
      e_open: "لا يمكن الرد على هذا العرض الآن.",
    },
    en: {
      t_book: "Book an appointment",
      t_quote: "Request a quote",
      t_track: "Track your request",
      close: "Close",
      fewer: "Fewer",
      more: "More",
      rmfile: "Remove file",
      back: "Back",
      next: "Next",
      confirm: "Confirm booking",
      submit: "Send request",
      sending: "Sending…",
      find: "Search",
      retry: "Try again",
      s_service: "Choose a service",
      s_opts: "Extra options",
      s_date: "Pick a day",
      s_time: "Pick a time",
      s_you: "Your details",
      s_review: "Review your booking",
      min: "min",
      total: "Total",
      when: "Appointment",
      name: "Name",
      phone: "Phone number",
      addr: "Address (optional)",
      note: "Notes (optional)",
      details: "Describe what you need",
      other: "Other service",
      none: "No times are available on this day.",
      taken: "Booked",
      preview: "This is a preview: real bookings work once the site is published.",
      wa_send: "Send booking on WhatsApp",
      wa_hello: "Hello, I would like to book:",
      done_b: "Your booking was received",
      done_q: "Your request was received",
      no: "Request number",
      keep: 'Keep this number; follow your request with your phone number under "Track your request".',
      kind: "Request type",
      k_book: "Booking",
      k_quote: "Quote",
      nf: "No request was found with these details.",
      q_price: "Price",
      q_eta: "Estimated time",
      q_msg: "Message from the provider",
      accept: "Accept quote",
      reject: "Reject quote",
      s_pending: "Waiting for confirmation",
      s_confirmed: "Confirmed",
      s_in_progress: "In progress",
      s_completed: "Completed",
      s_cancelled: "Cancelled",
      s_rejected: "Rejected",
      q_new: "Under review",
      q_quoted: "A quote was sent to you",
      q_accepted: "You accepted the quote",
      q_rejected: "You rejected the quote",
      q_converted: "Converted to an order",
      e_name: "Write your name (2 letters at least).",
      e_phone: "Write a valid phone number.",
      e_details: "Write the request details (5 characters at least).",
      e_slot: "Sorry, this time is no longer available. Pick another time.",
      e_rate: "Too many attempts, try again shortly.",
      e_gen: "The request could not be completed. Try again.",
      e_net: "Could not connect. Check your internet and try again.",
      e_off: "This service is not available right now.",
      e_open: "This quote cannot be answered now.",
    },
  };
  (Object.assign(H.ar, {
    t_table: "حجز طاولة",
    t_acct: "حسابي",
    t_signup: "إنشاء حساب",
    t_login: "تسجيل الدخول",
    t_del: "حذف الحساب",
    s_party: "عدد الأشخاص",
    party_h: "نستقبل حتى {n} أشخاص للطاولة الواحدة. لمجموعة أكبر تواصل معنا مباشرة.",
    s_staff: "الموظف",
    any_staff: "أي موظف متاح",
    any_staff_h: "نختار لك الأنسب وقتاً",
    none_t: "لا توجد طاولات متاحة في هذا اليوم.",
    done_t: "تم استلام حجز طاولتك",
    confirm_t: "تأكيد حجز الطاولة",
    k_table: "حجز طاولة",
    k_inv: "فاتورة",
    k_order: "طلبات",
    signed_as: "مسجّل باسم {n}",
    my_acct: "حسابي",
    logout: "تسجيل الخروج",
    have_acct: "لديك حساب؟ سجّل الدخول لتتابع طلباتك",
    login: "دخول",
    signup: "إنشاء الحساب",
    password: "كلمة المرور",
    to_login: "لديّ حساب",
    to_signup: "إنشاء حساب جديد",
    login_h: "ندخل برقم هاتفك وكلمة مرورك.",
    signup_h: "كلمة المرور 8 أحرف على الأقل. الحساب يجمع الطلبات التي تنشئها وأنت مسجّل الدخول.",
    del_h: "سيُحذف حسابك ويبقى سجل طلباتك عند مقدّم الخدمة بلا ربط بحسابك. اكتب كلمة المرور للتأكيد.",
    del_acct: "حذف حسابي",
    acct_empty: "لا طلبات بعد. ما تنشئه وأنت مسجّل الدخول يظهر هنا.",
    acct_note: "تظهر هنا الطلبات التي أنشأتها وأنت مسجّل الدخول فقط.",
    subtotal: "قبل الخصم",
    discount: "الخصم",
    tax: "الضريبة",
    paid: "المدفوع",
    due: "المتبقي",
    due_date: "تاريخ الاستحقاق",
    payments: "الدفعات",
    pay_now: "ادفع الآن",
    print: "طباعة",
    view_inv: "عرض الفاتورة",
    coupon: "كود الخصم (اختياري)",
    apply: "تطبيق",
    cp_ok: "تم تطبيق الخصم: {d}",
    files: "مرفقات",
    files_h: "حتى 3 ملفات (صور أو PDF) وكل ملف حتى 5 ميغابايت.",
    files_ok: "تم رفع {n} مرفق(ات).",
    files_fail: "استلمنا طلبك لكن تعذّر رفع {n} ملف(ات).",
    uploading: "جارٍ رفع الملف {i} من {n}…",
    i_issued: "مستحقة",
    i_partial: "مدفوعة جزئياً",
    i_paid: "مدفوعة",
    i_void: "ملغاة",
    m_cash: "نقداً",
    m_bank: "تحويل بنكي",
    m_card: "بطاقة",
    m_link: "رابط دفع",
    m_other: "أخرى",
    o_new: "جديد",
    o_confirmed: "مؤكد",
    o_preparing: "قيد التجهيز",
    o_delivered: "تم التسليم",
    o_cancelled: "ملغى",
    e_sess: "انتهت جلستك. سجّل الدخول من جديد.",
    e_cred: "رقم الهاتف أو كلمة المرور غير صحيحة.",
    e_lock: "تم إيقاف الدخول مؤقتاً بعد محاولات خاطئة. حاول بعد ربع ساعة.",
    e_taken: "يوجد حساب بهذا الرقم. سجّل الدخول.",
    e_pw: "كلمة المرور 8 أحرف على الأقل.",
    e_party: "اختر عدد أشخاص صحيحاً.",
    e_big: "حجم الملف أكبر من 5 ميغابايت.",
    e_type: "نوع الملف غير مدعوم (صور أو PDF فقط).",
    e_many: "الحد الأقصى 3 ملفات.",
    e_coupon: "الكود غير صالح.",
    e_coupon_invalid: "الكود غير صحيح.",
    e_coupon_expired: "انتهت صلاحية الكود.",
    e_coupon_exhausted: "استُنفد هذا الكود.",
    e_coupon_used: "استخدمتَ هذا الكود من قبل.",
    e_coupon_min: "قيمة الطلب أقل من الحد الأدنى لهذا الكود.",
    e_coupon_needs_phone: "اكتب رقم هاتفك أولاً لتطبيق الكود.",
  }),
    Object.assign(H.en, {
      t_table: "Book a table",
      t_acct: "My account",
      t_signup: "Create an account",
      t_login: "Sign in",
      t_del: "Delete account",
      s_party: "Party size",
      party_h: "Up to {n} guests per table. For a bigger group please contact us directly.",
      s_staff: "Staff member",
      any_staff: "Anyone available",
      any_staff_h: "We pick the best fit for the time",
      none_t: "No tables are available on this day.",
      done_t: "Your table booking was received",
      confirm_t: "Confirm table booking",
      k_table: "Table booking",
      k_inv: "Invoice",
      k_order: "Orders",
      signed_as: "Signed in as {n}",
      my_acct: "My account",
      logout: "Sign out",
      have_acct: "Have an account? Sign in to follow your requests",
      login: "Sign in",
      signup: "Create account",
      password: "Password",
      to_login: "I have an account",
      to_signup: "Create a new account",
      login_h: "Sign in with your phone number and password.",
      signup_h: "Password: 8 characters at least. The account collects the requests you make while signed in.",
      del_h:
        "Your account will be deleted. Your past requests stay with the provider, no longer linked to you. Type your password to confirm.",
      del_acct: "Delete my account",
      acct_empty: "No requests yet. What you create while signed in shows here.",
      acct_note: "Only requests made while signed in are listed here.",
      subtotal: "Before discount",
      discount: "Discount",
      tax: "Tax",
      paid: "Paid",
      due: "Balance due",
      due_date: "Due date",
      payments: "Payments",
      pay_now: "Pay now",
      print: "Print",
      view_inv: "View invoice",
      coupon: "Discount code (optional)",
      apply: "Apply",
      cp_ok: "Discount applied: {d}",
      files: "Attachments",
      files_h: "Up to 3 files (images or PDF), 5 MB each.",
      files_ok: "{n} attachment(s) uploaded.",
      files_fail: "We got your request but {n} file(s) could not be uploaded.",
      uploading: "Uploading file {i} of {n}…",
      i_issued: "Due",
      i_partial: "Partly paid",
      i_paid: "Paid",
      i_void: "Void",
      m_cash: "Cash",
      m_bank: "Bank transfer",
      m_card: "Card",
      m_link: "Payment link",
      m_other: "Other",
      o_new: "New",
      o_confirmed: "Confirmed",
      o_preparing: "Preparing",
      o_delivered: "Delivered",
      o_cancelled: "Cancelled",
      e_sess: "Your session ended. Sign in again.",
      e_cred: "Wrong phone number or password.",
      e_lock: "Sign-in is paused after wrong attempts. Try again in 15 minutes.",
      e_taken: "An account with this number exists. Sign in.",
      e_pw: "Password must be 8 characters at least.",
      e_party: "Choose a valid party size.",
      e_big: "The file is larger than 5 MB.",
      e_type: "This file type is not supported (images or PDF only).",
      e_many: "3 files at most.",
      e_coupon: "The code is not valid.",
      e_coupon_invalid: "The code is not correct.",
      e_coupon_expired: "The code has expired.",
      e_coupon_exhausted: "This code is used up.",
      e_coupon_used: "You already used this code.",
      e_coupon_min: "The total is below this code's minimum.",
      e_coupon_needs_phone: "Write your phone number first to apply the code.",
    }));
  const E = r.lang === "both",
    N = r.lang === "en" ? "en" : "ar",
    d = esc,
    b = /^#[0-9a-f]{6}$/i.test(r.color || "") ? r.color : "#2433ff",
    W = (i, m) =>
      "#" +
      [1, 3, 5]
        .map((D) =>
          Math.round(parseInt(i.substr(D, 2), 16) * m)
            .toString(16)
            .padStart(2, "0"),
        )
        .join(""),
    tt = (i, m) =>
      "#" +
      [1, 3, 5]
        .map((D) => {
          const T = parseInt(i.substr(D, 2), 16);
          return Math.min(255, Math.round(T + (255 - T) * m))
            .toString(16)
            .padStart(2, "0");
        })
        .join(""),
    _ = (i) => (E ? `<span data-ar="${d(l.ar[i])}" data-en="${d(l.en[i])}">${d(l[N][i])}</span>` : d(l[N][i])),
    lt = (i) => {
      let m = nd(i)
        .trim()
        .replace(/[^\d+]/g, "");
      return m
        ? m[0] === "+"
          ? m.slice(1)
          : m.startsWith("00")
            ? m.slice(2)
            : m[0] === "0"
              ? "218" + m.slice(1)
              : m.length <= 9
                ? "218" + m
                : m
        : "";
    },
    ot = (i) => (lt(i) ? "tel:+" + lt(i) : ""),
    at = (i) => lt(i),
    vt = (i, m) => (
      (i = String(i || "").trim()),
      i
        ? /^https?:\/\//i.test(i)
          ? i
          : /^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+\/\S*$/i.test(i)
            ? "https://" + i
            : m + encodeURIComponent(i.replace(/^@/, ""))
        : ""
    ),
    ct = [
      ["Instagram", vt(r.ig, "https://instagram.com/")],
      ["Facebook", vt(r.fb, "https://facebook.com/")],
      ["TikTok", vt(r.tt, "https://tiktok.com/@")],
      ["Telegram", vt(r.tg, "https://t.me/")],
    ].filter((i) => i[1]),
    g = { ...siteItems(r) };
  (r.logo && (g.logo = r.logo), r.cur && (g.cur = r.cur));
  const t = r.type === "services",
    A = t ? "company" : ["company", "store", "restaurant", "landing"].includes(r.type) ? r.type : "company";
  (delete g.book, delete g.quote);
  const V = at(r.wa) || at(r.phone),
    $t = at(r.phone);
  let I = null;
  if ((t || r.type === "restaurant") && !g.sample) {
    const i = (pt) => {
        const Ct = /^(\d{1,2}):(\d{2})$/.exec(nd(pt).trim());
        return Ct && +Ct[1] <= 24 && +Ct[2] < 60 && (+Ct[1] < 24 || +Ct[2] == 0) ? +Ct[1] * 60 + +Ct[2] : null;
      },
      m = (pt) => String(Math.floor(pt / 60)).padStart(2, "0") + ":" + String(pt % 60).padStart(2, "0"),
      D = i(r.bk_from),
      T = i(r.bk_to),
      yt = [0, 1, 2, 3, 4, 5, 6].filter((pt) => r["bk_d" + pt]),
      Bt = (pt, Ct, ye, we) => {
        const pe = Math.floor(Number(nd(pt)));
        return isFinite(pe) && String(pt).trim() !== "" ? Math.max(Ct, Math.min(ye, pe)) : we;
      };
    if (
      (D !== null &&
        T !== null &&
        T > D &&
        yt.length &&
        (I = {
          days: yt,
          from: m(D),
          to: m(T),
          step: Bt(r.bk_step, 5, 240, 30),
          cap: Bt(r.bk_cap, 1, 50, 1),
          ahead: Bt(r.bk_ahead, 1, 180, 30),
          lead: Bt(r.bk_lead, 0, 168, 1),
          off: nd(r.bk_off)
            .split(/[\s,;،]+/)
            .filter((pt) => /^\d{4}-\d{2}-\d{2}$/.test(pt))
            .slice(0, 400),
          tz: BK_TZ.includes(r.bk_tz) ? r.bk_tz : "Africa/Tripoli",
        }),
      I && !t)
    ) {
      const pt = Bt(r.bk_tbl, 15, 480, 0);
      pt >= 15 ? (I.tbl = pt) : (I = null);
    }
  }
  const C = !!I,
    Y = t && !g.sample && !!r.bk_quote,
    c = C && I.tbl ? "bookTb" : "book",
    y = C && I.tbl ? "bookTbT" : "bookT";
  (C && (g.book = I), Y && (g.quote = !0));
  let G = { store: "cards", restaurant: "menu", company: "svc", landing: "bento" }[A];
  (A === "landing" && r.dna && r.dna.feat && r.dna.feat !== "bento" && (G = "svc"), (g.layout = G));
  const ut = (i) => ((i = String(i || "").trim()), /^https?:\/\/[^\s"'<>]+$/i.test(i) || /^#[\w-]{1,40}$/.test(i) ? i : ""),
    it = (
      Array.isArray(r.banners) && r.banners.length
        ? r.banners
        : r._data && Array.isArray(r._data.banners) && r._data.banners.length
          ? r._data.banners
          : String(r.banner || "")
              .split(
                `
`,
              )
              .map((i) => ({ t: i }))
    )
      .map((i) => ({
        t: String((i && i.t) || "")
          .trim()
          .slice(0, 140),
        img: /^https:\/\/[^\s"'()<>]+$/.test((i && i.img) || "") ? i.img : "",
        u: ut(i && i.u),
      }))
      .filter((i) => i.t || i.img)
      .slice(0, 6);
  it.length
    ? (g.banners = it.map((i) => {
        const m = { t: i.t };
        return (i.img && (m.img = i.img), i.u && (m.u = i.u), m);
      }))
    : delete g.banners;
  const K = [r.desc, r.notes, r.tag, r.usp].join(" "),
    Tt = (i) => i.test(K),
    xt = (it.find((i) => i.t) || {}).t || "",
    dt = !!xt || Tt(/بانر|إعلان|اعلان|عروض|banner|promo/i) || A === "store",
    Z = ["aurora", "particles", "waves", "none"].includes(r.bg) ? r.bg : "aurora",
    kt = r.motion !== "none",
    ft = r.float !== "0" && !!V,
    k = (i, m) => `rgba(${[1, 3, 5].map((D) => parseInt(i.substr(D, 2), 16)).join(",")},${m})`,
    w = r.dna ? cleanDNA(r.dna, A) : null,
    O = r.copy && typeof r.copy == "object" ? r.copy : {},
    [U, mt, et] = hx2hsl(b),
    Q = { mono: [0, 0], ana: [32, -32], comp: [180, 165], tri: [120, 240], split: [150, 210] }[w ? w.pal : "mono"],
    L = w
      ? w.pal === "mono"
        ? hsl2hx(U, Math.max(mt, 55), Math.min(et + 22, 72))
        : hsl2hx(U + Q[0], Math.max(mt, 60), Math.min(Math.max(et, 42), 58))
      : "#00c2a8",
    At = w
      ? w.pal === "mono"
        ? hsl2hx(U, Math.max(mt, 45), Math.max(et - 20, 18))
        : hsl2hx(U + Q[1], Math.max(mt, 55), Math.min(Math.max(et, 45), 62))
      : "#ff5ea8",
    $ = w
      ? r.style === "classic" && !SERIF_FONTS.includes(w.font)
        ? FONTS[SERIF_FONTS[w.font % SERIF_FONTS.length]]
        : FONTS[w.font]
      : ["Readex Pro", "Readex Pro"],
    x = `'${$[0]}'`,
    q = `'${$[1]}','IBM Plex Sans Arabic',system-ui,sans-serif`,
    P = $[0] === "Lalezar" ? 400 : 700,
    X = w ? (r.style === "classic" ? "light" : r.style === "bold" ? "dark" : w.ht) : null,
    nt = w ? w.hero : "",
    F = nt === "editorial" || nt === "minimal",
    J = (i) => {
      const m = (D) => {
        const T = parseInt(i.substr(D, 2), 16) / 255;
        return T <= 0.03928 ? T / 12.92 : Math.pow((T + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * m(1) + 0.7152 * m(3) + 0.0722 * m(5);
    },
    j =
      (w &&
        (() => {
          const i = w.shape + "px";
          if (F)
            return {
              r: i,
              h: x,
              hero: "transparent",
              ink: "var(--ink)",
              sub: "var(--mut)",
              word: k(b, 0.16),
              cls: w.page === "dark" ? "dark" : "light",
            };
          if (X === "light")
            return {
              r: i,
              h: x,
              hero: `linear-gradient(135deg,${hsl2hx(U, 70, 96)},${k(L, 0.3)})`,
              ink: "#111318",
              sub: "#3f4350",
              word: k(b, 0.2),
              cls: "light",
            };
          if (X === "tint") {
            let m = b,
              D = L;
            const T = () => 1.05 / (Math.max(J(m), J(D)) + 0.05),
              yt = () => (Math.min(J(m), J(D)) + 0.05) / 0.0575,
              Bt = yt() > T();
            for (let pt = 0; pt < 8 && (Bt ? yt() : T()) < 4.5; pt++)
              Bt ? ((m = tt(m, 0.22)), (D = tt(D, 0.22))) : ((m = W(m, 0.8)), (D = W(D, 0.8)));
            return {
              r: i,
              h: x,
              hero: `linear-gradient(135deg,${m},${D})`,
              ink: Bt ? "#111318" : "#fff",
              sub: Bt ? "#1f2430" : "#ffffffde",
              word: Bt ? "rgba(0,0,0,.14)" : "rgba(255,255,255,.22)",
              cls: Bt ? "light" : "dark",
            };
          }
          return {
            r: i,
            h: x,
            hero: `radial-gradient(120% 120% at 20% 0%,${W(b, 0.55)} 0%,${hsl2hx(U, 30, 5)} 70%)`,
            ink: "#fff",
            sub: "#ffffffd9",
            word: "rgba(255,255,255,.2)",
            cls: "dark",
          };
        })()) ||
      (r.style === "classic"
        ? {
            r: "18px",
            h: 'Georgia,"Amiri",serif',
            hero: `linear-gradient(135deg,#f6f1e7,${k(b, 0.18)})`,
            ink: "#1a1a1a",
            sub: "#444",
            word: k(b, 0.22),
            cls: "light",
          }
        : r.style === "bold"
          ? { r: "14px", h: "inherit", hero: "#000", ink: "#fff", sub: "#cfd3dd", word: "rgba(255,255,255,.2)", cls: "dark" }
          : {
              r: "28px",
              h: "inherit",
              hero: `radial-gradient(120% 120% at 20% 0%,${W(b, 0.55)} 0%,#05060d 70%)`,
              ink: "#fff",
              sub: "#ffffffd9",
              word: "rgba(255,255,255,.22)",
              cls: "dark",
            }),
    wt = w ? (w.shape >= 22 ? "99px" : w.shape + "px") : "99px",
    s = X === "light" ? hsl2hx(U, 60, 96) : hsl2hx(U, 35, 7),
    u = w
      ? `:root{--bg:${hsl2hx(U, w.pal === "mono" ? 30 : 18, 99)};--soft:${hsl2hx(U, 40, 95)};--bd:${hsl2hx(U, 25, 89)};--card:#fff;--ink:${hsl2hx(U, 25, 8)};--mut:${hsl2hx(U, 10, 40)}}[data-theme=dark]{--bg:${hsl2hx(U, 28, 6)};--card:${hsl2hx(U, 24, 10)};--soft:${hsl2hx(U, 22, 12)};--bd:${hsl2hx(U, 18, 19)};--ink:${hsl2hx(U, 20, 95)};--mut:${hsl2hx(U, 10, 68)}}`
      : "",
    h = w
      ? `
${u}
h1,h2,h3,.brand,.mcat{font-weight:${P}}
.btn,.add,.item .go a{border-radius:${wt}}
.hero.h-mega{min-height:clamp(460px,82vh,780px);align-items:center;text-align:center}.h-mega .slide{max-width:820px;margin:0 auto}.h-mega .slide p{margin-inline:auto}.h-mega .slide h1{font-size:clamp(40px,8.4vw,96px)}
.hero.h-splitL,.hero.h-splitR{align-items:center}.h-splitL .hgrid,.h-splitR .hgrid{grid-template-columns:1.1fr .9fr;align-items:center}.h-splitR .hart{order:-1}
.hart{position:relative;min-height:320px;display:grid;place-items:center}.ha-main{--rot:-6deg;width:min(260px,62%);aspect-ratio:1;border-radius:calc(var(--r) + 8px);background:linear-gradient(135deg,var(--c),var(--a2));display:grid;place-items:center;box-shadow:0 40px 80px -30px ${k(b, 0.8)};transform:rotate(-6deg);animation:fl 7s ease-in-out infinite}.ha-main b{font:700 clamp(70px,12vw,140px)/1 var(--fh);color:#fff}.ha-main img{width:62%;height:62%;object-fit:cover;border-radius:22%}
.ha-c{position:absolute;display:flex;align-items:center;gap:10px;background:var(--card);color:var(--ink);border:1px solid var(--bd);border-radius:calc(var(--r)/1.6 + 6px);padding:10px 16px;font-size:14px;font-weight:600;box-shadow:0 20px 40px -24px rgba(0,0,0,.45);max-width:220px;animation:fl 8s ease-in-out infinite}.ha-c i{width:12px;height:12px;border-radius:50%;background:var(--a2);flex:none}.ha-c span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ha-c1{top:6%;inset-inline-start:2%}.ha-c2{bottom:12%;inset-inline-end:0;animation-delay:-2s}.ha-c3{bottom:-2%;inset-inline-start:14%;animation-delay:-4s}.ha-c3 i{background:var(--a3)}
@keyframes fl{50%{transform:translateY(-10px) rotate(var(--rot,0deg))}}
.hero.h-editorial,.hero.h-minimal{margin:0;border-radius:0;box-shadow:none;background:transparent;color:var(--ink);border-bottom:1px solid var(--bd)}
.hero.h-editorial{min-height:clamp(420px,70vh,700px);align-items:flex-end}.h-editorial .slide{max-width:1100px}.h-editorial .slide h1{font-size:clamp(48px,10.5vw,150px);line-height:.98;letter-spacing:-.035em}.h-editorial .slide p{color:var(--mut);font-size:clamp(16px,2vw,21px);border-inline-start:3px solid var(--c);padding-inline-start:16px}.h-editorial .bigword{top:auto;bottom:-4%;-webkit-text-stroke:0;color:${k(b, 0.07)}}
.hero.h-minimal{min-height:clamp(380px,62vh,620px);align-items:center;text-align:center}.h-minimal .slide{max-width:860px;margin:0 auto}.h-minimal .slide p{margin-inline:auto}.h-minimal .slide h1{font-size:clamp(42px,8vw,104px);background:linear-gradient(120deg,var(--c),var(--a2),var(--a3));-webkit-background-clip:text;background-clip:text;color:transparent}.h-minimal .bigword{display:none}
.hero.h-stack{align-items:center;text-align:center;flex-direction:column;justify-content:center;padding-bottom:32px}.h-stack .slides{max-width:820px;margin:0 auto}.h-stack .slide p{margin-inline:auto}.h-stack .hart{min-height:0;display:flex;flex-wrap:wrap;justify-content:center;gap:12px;padding:0 20px 8px}.h-stack .ha-main{display:none}.h-stack .ha-c{position:static;animation:none;transform:rotate(var(--t,0deg))}.h-stack .ha-c1{--t:-4deg}.h-stack .ha-c3{--t:4deg}
.h-mega .hlogo,.h-minimal .hlogo,.h-stack .hlogo{margin-inline:auto}
.hero.h-diag{margin:0;border-radius:0;clip-path:polygon(0 0,100% 0,100% 88%,0 100%);min-height:clamp(440px,76vh,740px);align-items:center;padding-bottom:4vw}
.hero.h-mesh{background:radial-gradient(at 12% 18%,${k(b, 0.9)} 0,transparent 46%),radial-gradient(at 88% 8%,${k(L, 0.85)} 0,transparent 44%),radial-gradient(at 62% 100%,${k(At, 0.75)} 0,transparent 52%),${s};align-items:center;justify-content:center}.h-mesh .slides{max-width:760px;margin:clamp(20px,5vw,60px);background:${X === "light" ? "rgba(255,255,255,.62)" : "rgba(10,10,20,.28)"};border:1px solid rgba(255,255,255,.28);border-radius:calc(var(--r) + 4px);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}.h-mesh .bigword{display:none}
.fz{display:grid;gap:22px}.fz .item.svc{display:grid;grid-template-columns:120px 1fr;gap:22px;align-items:center}.fz .item.svc:nth-child(even){grid-template-columns:1fr 120px}.fz .item.svc:nth-child(even)>:first-child{order:2}.fz .item.svc .sic{width:120px;height:120px;border-radius:calc(var(--r) + 6px);margin:0}.fz .item.svc .sic svg{width:46px;height:46px}.fz .item.svc .im{width:120px;height:120px;aspect-ratio:1;margin:0}
.fn{display:grid;counter-reset:fn}.fn .item.svc{counter-increment:fn;border:0;border-bottom:1px solid var(--bd);border-radius:0;background:none;display:grid;grid-template-columns:96px 1fr;gap:18px;padding:26px 4px;box-shadow:none}.fn .item.svc::after{content:counter(fn,decimal-leading-zero);grid-row:1;grid-column:1;font:${P} 54px/1 var(--fh);color:var(--c)}.fn .item.svc .sic,.fn .item.svc .im,.fn .item.svc::before{display:none}.fn .item.svc .bd{grid-column:2;grid-row:1}.fn .item.svc:hover{transform:none;box-shadow:none}
.fi{grid-template-columns:repeat(auto-fill,minmax(240px,1fr))}.fi .item.svc{text-align:center;align-items:center}.fi .item.svc .sic{margin-inline:auto;border-radius:50%}.fi .item.svc .tp{justify-content:center}
.fb{grid-template-columns:repeat(2,1fr)}.fb .item.svc{padding:34px;min-height:240px;background:linear-gradient(160deg,${k(b, 0.12)},var(--card) 55%)}.fb .item.svc:nth-child(3n+2){background:linear-gradient(160deg,${k(L, 0.16)},var(--card) 55%)}.fb .item.svc h3{font-size:24px}
.ft{display:grid;gap:18px;position:relative;padding-inline-start:34px}.ft::before{content:"";position:absolute;inset-block:8px;inset-inline-start:10px;width:2px;background:linear-gradient(var(--c),var(--a2))}.ft .item.svc{position:relative;overflow:visible}.ft .item.svc::after{content:"";position:absolute;top:28px;inset-inline-start:-31px;width:16px;height:16px;border-radius:50%;background:var(--c);box-shadow:0 0 0 6px ${k(b, 0.16)}}
#items-list.cards.ftall .item .im{aspect-ratio:3/4}#items-list.cards.fflat .item{border-radius:calc(var(--r)/2)}#items-list.cards.fflat .item .im{aspect-ratio:16/10}
.menu.fone{grid-template-columns:1fr;max-width:760px;margin:0 auto}.menu.fbox{gap:0 18px}.menu.fbox .item.row{background:var(--card);border:1px solid var(--bd);border-radius:var(--r);padding:16px;margin-bottom:12px}
${w.btn === "solid" ? ".btn:not(.o){background:var(--c);background-image:none;color:#fff;border-color:var(--c)}.hero.ht-tint .btn:not(.o),.band .btn:not(.o){background:#fff;color:#111;border-color:#fff}" : ""}
${w.btn === "grad" ? ".btn:not(.o){background-image:linear-gradient(120deg,var(--c),var(--a2));color:#fff;border-color:transparent}.hero.ht-tint .btn:not(.o),.band .btn:not(.o){background:#fff;background-image:none;color:#111}" : ""}
${w.btn === "outline" ? ".btn:not(.o){background:transparent;background-image:none;color:inherit;border-color:currentColor}.s .btn:not(.o){color:var(--c)}" : ""}
${w.btn === "glass" ? `.btn:not(.o){background:${k(b, 0.14)};background-image:none;color:inherit;border-color:${k(b, 0.35)}}.hero:not(.ht-light):not(.h-editorial):not(.h-minimal) .btn:not(.o){background:rgba(255,255,255,.16);border-color:rgba(255,255,255,.4);color:#fff}` : ""}
${w.head === "end" ? ".hd .pill{margin:0;margin-inline-start:auto}.hd>.ic{margin-inline-start:10px}" : ""}
${w.head === "center" ? "@media(min-width:821px){.hd{flex-wrap:wrap;justify-content:center;row-gap:4px;position:sticky}.hd .brand{flex:1 1 100%;justify-content:center;font-size:24px}.hd .pill{margin:0}.hd>.ic{position:absolute;inset-inline-end:20px;top:12px}}" : ""}
${w.head === "bar" ? ".hd.hd{background:var(--c);color:#fff;border-color:transparent}.hd .pill a{color:#ffffffc8}.hd .pill a:hover,.hd .pill a.on{background:#ffffff26;color:#fff}.hd .ic button,.hd .ic a{color:#fff}.hd .ic button:hover,.hd .ic a:hover{background:#ffffff22}#lt{border-color:#ffffff55}" : ""}
.deco{position:fixed;inset:0;z-index:-1;pointer-events:none}
${w.deco === "grid" ? `.deco{background-image:linear-gradient(${k(b, 0.07)} 1px,transparent 1px),linear-gradient(90deg,${k(b, 0.07)} 1px,transparent 1px);background-size:44px 44px;-webkit-mask:radial-gradient(ellipse at 50% 0,#000,transparent 75%);mask:radial-gradient(ellipse at 50% 0,#000,transparent 75%)}` : ""}
${w.deco === "dots" ? `.deco{background-image:radial-gradient(${k(b, 0.16)} 1.4px,transparent 1.6px);background-size:22px 22px;-webkit-mask:linear-gradient(180deg,#000,transparent 80%);mask:linear-gradient(180deg,#000,transparent 80%)}` : ""}
${w.deco === "rings" ? `.deco::before,.deco::after{content:"";position:absolute;border-radius:50%;border:1.5px solid ${k(b, 0.14)};width:70vmax;height:70vmax;top:-30vmax;inset-inline-end:-25vmax}.deco::after{width:50vmax;height:50vmax;top:auto;bottom:-25vmax;inset-inline-end:auto;inset-inline-start:-20vmax;border-color:${k(L, 0.16)}}` : ""}
${w.deco === "lines" ? `.deco{background:repeating-linear-gradient(135deg,${k(b, 0.045)} 0 2px,transparent 2px 26px)}` : ""}
${["grid", "dots", "lines", "none"].includes(w.deco) ? ".amb{display:none}" : ""}
@media(max-width:820px){.h-splitL .hgrid,.h-splitR .hgrid{grid-template-columns:1fr}.hart{min-height:220px}.h-splitR .hart{order:0}.fz .item.svc,.fz .item.svc:nth-child(even){grid-template-columns:1fr}.fz .item.svc:nth-child(even)>:first-child{order:0}.fb{grid-template-columns:1fr}.fn .item.svc{grid-template-columns:64px 1fr}.fn .item.svc::after{font-size:38px}}
${cleanCSS(r.custom_css)}`
      : "",
    S = `
.card.bkbox{display:flex;flex-wrap:wrap;gap:12px;align-items:center;padding:26px}.card.bkbox .btn{background:var(--c);background-image:none;color:#fff;border-color:var(--c);margin:0}.card.bkbox .btn.o{background:transparent;color:var(--c)}
.du{color:var(--mut);font-size:13px}.add.bkq{background:transparent;background-image:none;color:var(--c);border:1.5px solid var(--c);margin-inline-start:6px}.item .go{display:flex;flex-wrap:wrap;gap:6px}
.btn:active,.add:active{transform:scale(.96)}
#bk-ov{position:fixed;inset:0;z-index:70;background:rgba(5,6,13,.55);opacity:0;transition:opacity .3s}#bk-ov.on{opacity:1}#bk-ov[hidden]{display:none}
#bk{position:fixed;z-index:71;inset-inline:0;bottom:0;margin-inline:auto;width:min(580px,100%);max-height:92vh;display:flex;flex-direction:column;background:var(--bg);color:var(--ink);border-radius:var(--r) var(--r) 0 0;box-shadow:0 -20px 60px -10px rgba(0,0,0,.45);transform:translateY(105%);visibility:hidden;transition:transform .42s cubic-bezier(.2,.8,.2,1),visibility 0s .42s}
#bk.on{transform:none;visibility:visible;transition:transform .42s cubic-bezier(.2,.8,.2,1)}
@media(min-width:700px){#bk{top:0;bottom:0;margin-block:auto;height:fit-content;max-height:88vh;border-radius:var(--r);opacity:0;transform:translateY(26px) scale(.96);transition:transform .38s cubic-bezier(.2,.8,.2,1),opacity .3s,visibility 0s .38s}#bk.on{opacity:1;transform:none}}
.bk-h{display:flex;align-items:center;gap:10px;padding:16px 20px}.bk-h h3{flex:1;font-size:19px;font-family:${j.h}}.bk-x{border:0;background:var(--soft);color:var(--ink);width:36px;height:36px;border-radius:50%;font-size:22px;line-height:1;cursor:pointer;transition:transform .2s,background .2s}.bk-x:hover{transform:rotate(90deg);background:var(--bd)}
.bk-p{height:3px;background:var(--bd)}.bk-p i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--c),var(--a2));transition:width .5s cubic-bezier(.2,.8,.2,1)}
.bk-b{padding:18px 20px;overflow:auto;flex:1}.bk-b.bk-in{animation:bkin .38s both}@keyframes bkin{from{opacity:0;transform:translateY(12px)}}
.bk-b h4{font-size:16px;margin:0 0 10px;font-weight:700}.bk-b h4:not(:first-child){margin-top:18px}.bk-n{color:var(--mut);font-size:14.5px;margin:10px 0}
.bk-opt{display:flex;gap:12px;align-items:center;padding:12px 14px;border:1.5px solid var(--bd);border-radius:calc(var(--r)/1.6 + 2px);cursor:pointer;margin-bottom:8px;background:var(--card);transition:border-color .2s,transform .18s,background .2s,box-shadow .2s}.bk-opt:hover{border-color:var(--c);transform:translateY(-1px)}.bk-opt:focus-visible,.bk-c:focus-visible,#bk .btn:focus-visible,.bk-x:focus-visible{outline:2px solid var(--c);outline-offset:2px}
.bk-opt.on{border-color:var(--c);background:color-mix(in srgb,var(--c) 10%,var(--card));box-shadow:0 8px 20px -14px var(--c)}.bk-opt b{flex:1;font-weight:600}.bk-opt small{display:block;color:var(--mut);font-weight:400;font-size:12.5px}.bk-opt span{color:var(--c);font-weight:700;white-space:nowrap}
.bk-tot{display:flex;justify-content:space-between;align-items:center;margin-top:14px;padding:12px 14px;border-radius:calc(var(--r)/1.6);background:var(--soft)}.bk-tot b{color:var(--c);font-size:18px}
.bk-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:8px}.bk-g2{grid-template-columns:repeat(auto-fill,minmax(86px,1fr))}
.bk-c{display:grid;justify-items:center;gap:0;padding:8px 4px;border:1.5px solid var(--bd);border-radius:calc(var(--r)/1.8 + 2px);background:var(--card);color:var(--ink);cursor:pointer;font:inherit;transition:border-color .2s,background .2s,transform .15s}.bk-c b{font-size:20px;line-height:1.2}.bk-c small{color:var(--mut);font-size:11.5px}.bk-c:hover{border-color:var(--c);transform:translateY(-2px)}.bk-c.on{background:var(--c);border-color:var(--c);color:#fff}.bk-c.on small{color:#ffffffcc}
.bk-t{padding:11px 4px;font-weight:600}.bk-c.x{opacity:.4;text-decoration:line-through;cursor:not-allowed}.bk-c.x:hover{transform:none;border-color:var(--bd)}
.bk-sk{height:44px;border-radius:calc(var(--r)/1.8 + 2px);background:linear-gradient(90deg,var(--soft) 25%,var(--bd) 50%,var(--soft) 75%);background-size:200% 100%;animation:bksk 1.2s linear infinite}@keyframes bksk{to{background-position:-200% 0}}
#bk label{display:block;font-size:13.5px;color:var(--mut);margin:12px 0 4px}#bk input,#bk textarea,#bk select{width:100%;padding:10px 14px;border-radius:14px;border:1px solid var(--bd);background:var(--card);color:var(--ink);font:inherit;font-size:15px;transition:border-color .2s,box-shadow .2s}#bk input:focus,#bk textarea:focus,#bk select:focus{outline:0;border-color:var(--c);box-shadow:0 0 0 3px ${k(b, 0.2)}}
.bk-e{color:#dc2626;font-size:14.5px;margin-top:12px;animation:bkin .3s both}
.bk-f{display:flex;gap:10px;padding:14px 20px calc(14px + env(safe-area-inset-bottom));border-top:1px solid var(--bd)}.bk-f:empty{display:none}#bk .btn{flex:1;justify-content:center;margin:0;background:var(--c);background-image:none;color:#fff;border-color:var(--c)}#bk .btn.o{background:transparent;color:var(--c)}#bk .btn[disabled]{opacity:.45;pointer-events:none}
.bk-sum{display:grid;gap:8px;margin:0}.bk-sum div{display:flex;gap:12px;justify-content:space-between;padding:10px 0;border-bottom:1px dashed var(--bd)}.bk-sum dt{color:var(--mut);flex:none}.bk-sum dd{margin:0;font-weight:600;text-align:end;overflow-wrap:anywhere}
.bk-done{text-align:center;padding:10px 0}.bk-ck{width:72px;height:72px;border-radius:50%;background:var(--c);display:grid;place-items:center;margin:4px auto 14px;animation:bkpop .55s cubic-bezier(.2,1.4,.4,1) both}.bk-ck svg{width:36px;height:36px;stroke:#fff;fill:none;stroke-width:3;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:30;stroke-dashoffset:30;animation:bkdr .5s .28s forwards}@keyframes bkpop{from{transform:scale(.3);opacity:0}}@keyframes bkdr{to{stroke-dashoffset:0}}
.bk-no{display:inline-flex;gap:10px;align-items:baseline;margin:6px 0;padding:8px 18px;border-radius:99px;background:var(--soft)}.bk-no b{font-size:22px;color:var(--c)}
.bk-res{margin-top:16px;padding:14px;border:1.5px solid var(--bd);border-radius:calc(var(--r)/1.6 + 2px);animation:bkin .35s both}.bk-res p{margin:6px 0}.bk-rh{display:flex;justify-content:space-between;align-items:center;gap:10px}.bk-st{padding:3px 12px;border-radius:99px;font-size:13px;font-weight:600;background:${k(b, 0.14)};color:var(--c)}.bk-st.s-completed,.bk-st.s-confirmed,.bk-st.s-accepted{background:#16a34a22;color:#15803d}.bk-st.s-cancelled,.bk-st.s-rejected{background:#dc262622;color:#b91c1c}
.bk-two{display:flex;gap:10px;margin-top:12px}
.bk-acct{margin:0 0 10px;font-size:13.5px;color:var(--mut)}.bk-lnk{border:0;background:none;color:var(--c);font:inherit;font-size:13.5px;font-weight:600;cursor:pointer;padding:2px 4px;text-decoration:underline;text-underline-offset:3px}
.bk-step{display:flex;align-items:center;justify-content:center;gap:22px;margin:14px 0}.bk-step b{font-size:44px;min-width:2ch;text-align:center;color:var(--c);line-height:1}.bk-step .bk-c{width:52px;height:52px;font-size:26px;display:grid;place-items:center;padding:0}.bk-step .bk-c[disabled]{opacity:.35;cursor:not-allowed}
.bk-cp{display:flex;gap:8px}.bk-cp input{flex:1;text-transform:uppercase}#bk .bk-cp .btn{flex:none;padding:8px 18px}.bk-ok{color:#15803d;font-size:14.5px;margin:8px 0;font-weight:600}
.bk-fl{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 12px;margin-top:6px;border:1px dashed var(--bd);border-radius:12px;font-size:14px}.bk-fl span{overflow-wrap:anywhere}
.bk-inv{margin-top:16px;padding:14px;border:1.5px solid var(--bd);border-radius:calc(var(--r)/1.6 + 2px);animation:bkin .35s both}.bk-it{width:100%;border-collapse:collapse;margin:8px 0}.bk-it td{padding:7px 0;border-bottom:1px dashed var(--bd);font-size:14.5px}.bk-it td:last-child{text-align:end;white-space:nowrap;font-weight:600}.bk-st.s-paid{background:#16a34a22;color:#15803d}.bk-st.s-void{background:#dc262622;color:#b91c1c}.bk-st.s-partial,.bk-st.s-issued{background:#f59e0b22;color:#b45309}
.bk-two a.btn{flex:1;justify-content:center;text-decoration:none;display:inline-flex;align-items:center}
@media print{body>*:not(#bk){display:none!important}#bk{position:static!important;transform:none!important;visibility:visible!important;opacity:1!important;width:100%!important;max-height:none!important;box-shadow:none!important;height:auto!important}#bk .bk-h .bk-x,#bk .bk-p,#bk .bk-f,#bk .bk-two,#bk .bk-acct,#bk .bk-lnk,#bk label,#bk input,#bk select{display:none!important}.bk-b{overflow:visible!important}}
@media(prefers-reduced-motion:reduce){.bk-ck svg{stroke-dashoffset:0}.bk-sk{background:var(--soft)}}`,
    rt = `*{box-sizing:border-box;margin:0}html{scroll-behavior:smooth}
:root{--c:${b};--a2:${L};--a3:${At};--fh:${w ? x : "'Readex Pro'"};--fb:${w ? q : "'Readex Pro','IBM Plex Sans Arabic',system-ui,sans-serif"};--ink:#0b0b0f;--mut:#6b7280;--bg:#fff;--card:#fff;--bd:#ececf1;--soft:#f4f4f8;--r:${j.r}}
[data-theme=dark]{--ink:#f4f4f7;--mut:#a3a3b2;--bg:#0b0b10;--card:#14141c;--bd:#26262f;--soft:#1b1b25}
body{font:400 16px/1.8 var(--fb);color:var(--ink);background:var(--bg);padding-bottom:0}a{color:inherit;text-decoration:none}button{font:inherit;color:inherit}
section,footer,#cart{overflow-wrap:anywhere}
.hd{position:sticky;top:0;z-index:30;background:var(--bg);border-bottom:1px solid var(--bd);display:flex;align-items:center;gap:14px;padding:10px 20px}
.brand{display:flex;align-items:center;gap:10px;font-weight:700;font-size:20px;font-family:${j.h};white-space:nowrap;min-width:0}.brand img{height:38px;width:38px;flex:none;border-radius:50%;object-fit:cover}.brand span{min-width:0;overflow:hidden;text-overflow:ellipsis}
@media(max-width:700px){.brand{white-space:normal;line-height:1.3}.brand span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere}}
.pill{display:flex;gap:4px;margin:0 auto;font-size:15px}.pill a{padding:7px 16px;border-radius:99px;color:var(--mut);font-weight:500;transition:.2s}.pill a:hover,.pill a.on{background:var(--soft);color:var(--ink)}
.ic{display:flex;gap:6px;align-items:center}.ic button,.ic a{width:38px;height:38px;border-radius:50%;border:0;background:none;display:grid;place-items:center;cursor:pointer;color:var(--ink)}.ic button:hover,.ic a:hover{background:var(--soft)}.ic svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
#lt{border:1px solid var(--bd);border-radius:99px;padding:3px 12px;width:auto;height:auto;font-size:13px}
.hero{position:relative;overflow:hidden;isolation:isolate;margin:16px 20px 0;border-radius:var(--r);background:${j.hero};color:${j.ink};min-height:clamp(380px,64vh,580px);display:flex;align-items:flex-end;box-shadow:0 30px 60px -36px rgba(0,0,0,.6)}
.hero>*:not(.bg-anim){position:relative;z-index:1}
.bigword{position:absolute!important;inset-inline:0;top:2%;text-align:center;font:700 clamp(90px,20vw,280px)/1 var(--fh),sans-serif;color:transparent;-webkit-text-stroke:1.5px ${j.word};white-space:nowrap;overflow:hidden;pointer-events:none;letter-spacing:-.02em;z-index:0!important}
.slides{padding:clamp(24px,5vw,56px);width:100%}.slide{display:none;max-width:560px;animation:up .8s both}.slide.on{display:block}
.slide h1,.slide h2{font-size:clamp(34px,6vw,64px);line-height:1.1;font-family:${j.h};letter-spacing:-.02em;margin-bottom:10px}.slide p{font-size:clamp(15px,2vw,19px);color:${j.sub};margin-bottom:22px;max-width:46ch}
.btn{display:inline-flex;align-items:center;gap:8px;padding:11px 26px;border-radius:99px;font-weight:600;margin:4px 0;margin-inline-end:8px;background:${j.cls === "light" ? "var(--c)" : "#fff"};color:${j.cls === "light" ? "#fff" : "#0b0b0f"};border:2px solid ${j.cls === "light" ? "var(--c)" : "#fff"};cursor:pointer;transition:transform .2s,box-shadow .2s}.btn:hover{transform:translateY(-2px);box-shadow:0 14px 30px -14px rgba(0,0,0,.6)}
.btn.o{background:transparent;color:${j.ink};border-color:currentColor}
.dots{position:absolute!important;bottom:20px;inset-inline-end:24px;display:flex;gap:6px;z-index:2}.dots i{width:7px;height:7px;border-radius:99px;background:${j.cls === "light" ? "#00000033" : "#ffffff66"};cursor:pointer;transition:.3s}.dots i.on{width:26px;background:${j.cls === "light" ? "var(--c)" : "#fff"}}
.promo{background:#0b0b0f;color:#fff;font-size:14px;display:flex;align-items:center;gap:12px;padding:8px 20px;position:relative;overflow:hidden}.promo .mq{flex:1;text-align:center;font-weight:600;position:relative;z-index:1}.promo a,.promo button{position:relative;z-index:1}.promo a{background:#fff;color:#0b0b0f;padding:3px 14px;border-radius:99px;font-weight:700;font-size:13px;white-space:nowrap}.promo button{all:unset;cursor:pointer;opacity:.85;padding:0 6px;font-size:18px;position:relative;z-index:1}
.promo::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.22) 50%,transparent 70%);transform:translateX(-100%);animation:shine 3.6s ease-in-out infinite}@keyframes shine{to{transform:translateX(100%)}}
.bg-anim{position:absolute;inset:0;z-index:0;overflow:hidden;pointer-events:none}
.bg-anim[data-animated-bg=aurora]{background:linear-gradient(115deg,${k(b, 0)},${k(b, 0.38)},${k(L, 0.26)},${k(b, 0)});background-size:300% 300%;animation:gs 14s ease infinite}
.bg-anim i{position:absolute;border-radius:50%;filter:blur(64px);opacity:.5;will-change:transform}
.bg-anim i:nth-child(1){width:46vw;height:46vw;background:${b};top:-14vw;inset-inline-start:-8vw;animation:fa 16s ease-in-out infinite}
.bg-anim i:nth-child(2){width:36vw;height:36vw;background:${L};bottom:-14vw;inset-inline-end:-6vw;animation:fb 19s ease-in-out infinite}
.bg-anim i:nth-child(3){width:26vw;height:26vw;background:${At};top:20%;inset-inline-end:28%;opacity:.28;animation:fa 23s ease-in-out infinite reverse}
.bg-anim canvas{position:absolute;inset:0;width:100%;height:100%}
.bg-anim svg{position:absolute;bottom:0;left:0;width:200%;height:46%;animation:wv 12s linear infinite}.bg-anim svg+svg{height:36%;opacity:.7;animation-duration:18s;animation-direction:reverse}
@keyframes gs{50%{background-position:100% 50%}}@keyframes fa{50%{transform:translate(8vw,6vw) scale(1.15)}}@keyframes fb{50%{transform:translate(-8vw,-5vw) scale(1.2)}}@keyframes wv{to{transform:translateX(-50%)}}@keyframes up{from{opacity:0;transform:translateY(24px)}}
.s{padding:clamp(32px,6vw,64px) 20px;max-width:1280px;margin:auto}.sh{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;margin-bottom:18px}.sh h2{font-size:clamp(24px,3.4vw,34px);line-height:1.2;font-family:${j.h};letter-spacing:-.01em}.sh p{color:var(--mut);font-size:15px}
.cats{display:flex;gap:14px;overflow-x:auto;padding:6px 2px 14px;margin-bottom:6px;scrollbar-width:none}.cats::-webkit-scrollbar{display:none}
.cats button{flex:none;display:grid;justify-items:center;gap:8px;border:0;background:none;cursor:pointer;font-size:13.5px;font-weight:500;color:var(--ink)}.cats button i{width:76px;height:76px;border-radius:50%;background:var(--soft);display:grid;place-items:center;font:700 26px var(--fh),sans-serif;font-style:normal;color:var(--c);border:2px solid transparent;transition:.25s}.cats button:hover i{transform:translateY(-3px)}.cats button.on i{border-color:var(--c);background:${k(b, 0.1)}}
.srch{margin-bottom:14px}.srch input{width:100%;max-width:460px;padding:11px 18px;border-radius:99px;border:1px solid var(--bd);background:var(--card);color:var(--ink);font:inherit;font-size:14.5px}.srch input:focus{outline:2px solid ${k(b, 0.4)}}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:18px}
.card{border:1px solid var(--bd);border-radius:var(--r);padding:22px;background:var(--card);transition:transform .25s,box-shadow .25s,border-color .25s}.card:hover{transform:translateY(-4px);box-shadow:0 22px 48px -28px ${b};border-color:${k(b, 0.4)}}.card h3{font-size:18px;margin-bottom:6px}.card p{color:var(--mut);font-size:15px}
.item{padding:0;overflow:hidden;display:flex;flex-direction:column}.item .im{width:100%;aspect-ratio:4/4.4;object-fit:cover;display:block}.item .ph{display:grid;place-items:center;background:radial-gradient(circle at 30% 20%,${k(b, 0.22)},var(--soft) 70%);}.item .ph b{font:700 clamp(54px,9vw,84px)/1 var(--fh),sans-serif;color:${k(b, 0.55)}}
.item .bd{padding:14px 18px 18px;display:flex;flex-direction:column;gap:6px;flex:1}.item small.ct{color:var(--mut);font-size:12.5px;letter-spacing:.04em}.item .tp{display:flex;justify-content:space-between;gap:10px;align-items:baseline}.item .tp h3{margin:0}.item b.pr{color:var(--c);white-space:nowrap;font-weight:700}.item .ask{color:var(--c);font-size:13.5px;font-weight:600}
.item .go{margin-top:auto;padding-top:8px}.item .go a{display:inline-block;border:1.5px solid var(--c);color:var(--c);border-radius:99px;padding:6px 18px;font-size:14px;font-weight:600;transition:.2s}.item .go a:hover{background:var(--c);color:#fff}
.num{width:38px;height:38px;border-radius:50%;background:var(--c);color:#fff;display:grid;place-items:center;font-weight:700;margin-bottom:10px}
.alt{background:var(--soft)}.rvw{border-radius:var(--r)}
.ct li{list-style:none;padding:12px 0;border-bottom:1px solid var(--bd);display:flex;gap:12px;flex-wrap:wrap}.ct li b{min-width:130px}.ct li span{min-width:0;overflow-wrap:anywhere}
details{border-bottom:1px solid var(--bd);padding:14px 0}summary{cursor:pointer;font-weight:600;font-size:17px}details p{color:var(--mut);margin-top:8px}
footer{margin:20px;border-radius:var(--r);background:#0b0b0f;color:#cfd3dd;text-align:center;padding:30px 5vw;font-size:14px}footer a{margin:0 8px;color:#fff}
.js .rv{opacity:0;transform:translateY(26px);transition:opacity .7s ease,transform .7s ease}.js .rv.in{opacity:1;transform:none}
.item img{transition:transform .7s cubic-bezier(.2,.8,.2,1)}.item:hover img.im{transform:scale(1.05)}
.js .item img:not(.imok){background:linear-gradient(90deg,var(--soft) 25%,var(--bd) 50%,var(--soft) 75%);background-size:200% 100%;animation:imsk 1.3s linear infinite}.js .item img.imok{animation:imin .65s ease}
@keyframes imsk{to{background-position:-200% 0}}@keyframes imin{from{opacity:0;transform:scale(1.05)}}
.btn,.add{position:relative;overflow:hidden}.btn.rp::after,.add.rp::after{content:"";position:absolute;left:var(--rx,50%);top:var(--ry,50%);width:10px;height:10px;margin:-5px;border-radius:50%;background:currentColor;opacity:.28;pointer-events:none;animation:rip .55s ease-out forwards}@keyframes rip{to{transform:scale(28);opacity:0}}
.tabs a svg{transition:transform .25s}.tabs a.on svg{transform:translateY(-2px) scale(1.12)}
#wa-float{position:fixed;bottom:84px;inset-inline-start:18px;z-index:40;width:58px;height:58px;border-radius:50%;background:#25d366;display:grid;place-items:center;box-shadow:0 12px 28px -8px #0007;animation:pl 2.6s infinite}#wa-float svg{width:30px;height:30px;fill:#fff}@keyframes pl{0%{box-shadow:0 0 0 0 #25d36680,0 12px 28px -8px #0007}70%,100%{box-shadow:0 0 0 18px #25d36600,0 12px 28px -8px #0007}}
.tabs{display:none;position:fixed;bottom:0;inset-inline:0;z-index:35;background:var(--bg);border-top:1px solid var(--bd);padding:6px 6px calc(6px + env(safe-area-inset-bottom))}.tabs a{flex:1;display:grid;justify-items:center;gap:2px;font-size:11.5px;color:var(--mut);padding:4px 0;font-weight:500}.tabs a.on{color:var(--ink)}.tabs svg{width:22px;height:22px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}.js .rv{opacity:1;transform:none}.slide{display:none}.slide.on{display:block}}
@media(max-width:820px){#items-list.cards{grid-template-columns:1fr 1fr;gap:12px}.item .bd{padding:10px 12px 14px}.item .tp{flex-direction:column;gap:2px}.item .tp h3{font-size:15px}.item .go a{padding:5px 12px;font-size:12.5px}.item .ph b{font-size:56px}.pill{display:none}.hd{padding:10px 14px}.hero{margin:12px 12px 0;min-height:420px}.s{padding:34px 14px}.tabs{display:flex}#wa-float{bottom:78px}body{padding-bottom:64px}footer{margin:14px 12px 76px}.cats button i{width:64px;height:64px;font-size:22px}}
.hero>.himg.himg{position:absolute;inset:0;z-index:0;background-size:cover;background-position:center;opacity:0;transform:scale(1.08);transition:opacity 1s ease,transform 7s ease}.hero>.himg.on{opacity:1;transform:scale(1)}.himg::after{content:"";position:absolute;inset:0;background:linear-gradient(0deg,rgba(0,0,0,.75),rgba(0,0,0,.2) 65%,rgba(0,0,0,.05))}
.bigword{transition:opacity .6s}.hero.imgon .bigword{opacity:0}.slide.bn{color:#fff}.slide.bn p{color:#ffffffd9}.slide.bn .btn{background:#fff;color:#0b0b0f;border-color:#fff}.slide.bn .btn.o{background:transparent;color:#fff;border-color:#fff}
.hlogo{width:74px;height:74px;border-radius:22px;object-fit:cover;background:#fff;margin-bottom:16px;box-shadow:0 18px 40px -16px rgba(0,0,0,.6);display:block}.hero.big .hlogo{margin-inline:auto}
.promo .mq span{display:inline-block;transition:opacity .35s,transform .35s}.promo .mq span.out{opacity:0;transform:translateY(-8px)}
.amb{position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden}.amb i{position:absolute;width:44vmax;height:44vmax;border-radius:50%;filter:blur(90px);opacity:.16;animation:ab1 26s ease-in-out infinite alternate}.amb i:nth-child(1){background:var(--c);top:-12vmax;inset-inline-end:-12vmax}.amb i:nth-child(2){background:${L};bottom:-16vmax;inset-inline-start:-12vmax;animation-name:ab2;animation-duration:32s}.amb i:nth-child(3){background:${At};width:30vmax;height:30vmax;top:38%;inset-inline-start:34%;opacity:.09;animation-duration:38s}[data-theme=dark] .amb i{opacity:.22}@keyframes ab1{to{transform:translate(-9vmax,11vmax) scale(1.15)}}@keyframes ab2{to{transform:translate(11vmax,-9vmax) scale(1.2)}}
.alt{background:color-mix(in srgb,var(--soft) 74%,transparent)}
.hd{transition:box-shadow .3s,padding .3s}.hd.sc{box-shadow:0 12px 30px -22px rgba(0,0,0,.45);padding-block:6px}
.hero::after{content:"";position:absolute;inset:0;z-index:0;pointer-events:none;background:radial-gradient(420px circle at var(--mx,50%) var(--my,40%),${j.cls === "light" ? k(b, 0.2) : "rgba(255,255,255,.14)"},transparent 65%);opacity:0;transition:opacity .4s}.hero:hover::after{opacity:1}
.bigword{animation:bw 22s ease-in-out infinite alternate}@keyframes bw{to{transform:translateX(-5%)}}
.slide{animation:none}.slide.on>*{animation:up .8s both}.slide.on>*:nth-child(2){animation-delay:.12s}.slide.on>*:nth-child(3){animation-delay:.24s}
.hchips{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.hchips span{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.24);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border-radius:99px;padding:5px 14px;font-size:13.5px}
.hero.big{min-height:clamp(460px,80vh,760px);align-items:center;text-align:center}.hero.big .slide{max-width:800px;margin:0 auto}.hero.big .slide p{margin-inline:auto}.hero.big .slide h1{font-size:clamp(40px,8vw,92px)}
.hgrid{display:grid;grid-template-columns:1.25fr .75fr;gap:22px;align-items:end;width:100%;padding:clamp(24px,5vw,56px)}.hgrid .slides{padding:0}
.glass{background:rgba(255,255,255,${j.cls === "light" ? ".7" : ".08"});border:1px solid rgba(255,255,255,.22);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border-radius:calc(var(--r) - 6px);padding:22px;animation:up 1s .3s both}.glass img,.glass .mono{width:58px;height:58px;border-radius:16px;object-fit:cover;display:grid;place-items:center;background:var(--c);color:#fff;font:700 26px var(--fh),sans-serif;font-style:normal;margin-bottom:12px}.glass h3{font-size:18px;margin-bottom:8px}.glass ul{list-style:none;padding:0;display:grid;gap:8px}.glass li{display:flex;gap:10px;font-size:14.5px;line-height:1.6}.glass li::before{content:"✓";flex:none;width:20px;height:20px;border-radius:50%;background:var(--c);color:#fff;display:grid;place-items:center;font-size:11px;margin-top:3px}
.cats.mt{position:sticky;top:60px;z-index:6;background:var(--soft);padding:10px 2px;gap:8px;margin-bottom:10px}.cats.mt button{display:inline-flex;align-items:center;padding:8px 18px;border-radius:99px;background:var(--card);border:1px solid var(--bd);font-size:14px}.cats.mt button i{display:none}.cats.mt button.on{background:var(--c);color:#fff;border-color:var(--c)}
.menu{display:grid;grid-template-columns:1fr 1fr;gap:0 44px}.mcat{grid-column:1/-1;display:flex;align-items:center;gap:14px;font-size:21px;font-family:${j.h};margin:22px 0 4px}.mcat::after{content:"";flex:1;height:1px;background:var(--bd)}
.item.row{display:flex;flex-direction:row;gap:14px;align-items:flex-start;padding:16px 0;border-bottom:1px dashed var(--bd);background:none;overflow:visible}.row .th{width:68px;height:68px;border-radius:50%;object-fit:cover;flex:none}.row .th.ph{display:grid;place-items:center;background:${k(b, 0.12)};color:var(--c);font-weight:700;font-size:24px}.row .bd{flex:1;min-width:0;padding:0;gap:2px}.row .tp{display:flex;flex-direction:row;align-items:baseline;gap:8px;justify-content:flex-start}.row h3{font-size:17px;margin:0}.row .ld{flex:1;min-width:16px;border-bottom:2px dotted ${k(b, 0.35)}}.row p{color:var(--mut);font-size:14px}.row .go{padding-top:6px}
.svc{padding:26px}.svc .bd{padding:0;gap:6px}.svc .sic{width:56px;height:56px;border-radius:18px;display:grid;place-items:center;background:linear-gradient(135deg,var(--c),${W(b, 0.6)});margin-bottom:16px;box-shadow:0 14px 26px -14px var(--c);transition:transform .3s}.svc:hover .sic{transform:rotate(-8deg) scale(1.06)}.svc .sic svg{width:26px;height:26px;stroke:#fff;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.item.svc .im{border-radius:calc(var(--r) - 10px);aspect-ratio:16/10;margin-bottom:14px}
.bento{grid-template-columns:repeat(3,1fr)}.bento .item:nth-child(4n+1),.bento .item:nth-child(4n){grid-column:span 2;background:linear-gradient(135deg,${k(b, 0.14)},var(--card) 60%)}
.add{border:0;background:var(--c);color:#fff;border-radius:99px;padding:8px 16px;font-weight:600;font-size:13.5px;cursor:pointer;display:inline-flex;gap:6px;align-items:center;transition:transform .15s,background .2s}.add.so,.add.so:hover{background:#9ca3af!important;background-image:none!important;cursor:not-allowed;transform:none}.add svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:2.2;stroke-linecap:round}.add:active{transform:scale(.94)}.add.ok{background:#16a34a}.row .add{padding:5px 12px;font-size:12.5px}
.js .rv{transition-delay:var(--d,0ms)}.item.rv.in.done{transition:transform .2s ease,box-shadow .25s,border-color .25s}
.tl{list-style:none;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:20px;position:relative}.tl::before{content:"";position:absolute;top:24px;inset-inline:12%;height:2px;background:linear-gradient(90deg,transparent,var(--c),transparent)}.tl li{text-align:center;position:relative}.tl span{width:48px;height:48px;border-radius:50%;background:var(--c);color:#fff;display:grid;place-items:center;font-weight:700;font-size:18px;margin:0 auto 14px;box-shadow:0 0 0 8px ${k(b, 0.14)}}.tl h3{font-size:18px;margin-bottom:4px}.tl p{color:var(--mut);font-size:15px}
footer .fw{font:700 clamp(46px,11vw,150px)/1 var(--fh),sans-serif;color:transparent;-webkit-text-stroke:1px rgba(255,255,255,.28);white-space:nowrap;overflow:hidden;margin-bottom:16px;letter-spacing:-.02em}
#cart-btn{position:fixed;bottom:24px;inset-inline-end:22px;z-index:41;width:60px;height:60px;border-radius:50%;border:0;background:var(--ink);color:var(--bg);display:grid;place-items:center;cursor:pointer;box-shadow:0 16px 34px -12px rgba(0,0,0,.55);transition:transform .2s}#cart-btn[hidden]{display:none}#cart-btn:hover{transform:translateY(-3px)}#cart-btn svg{width:26px;height:26px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linejoin:round}#cart-btn b{position:absolute;top:-3px;inset-inline-end:-3px;min-width:22px;height:22px;padding:0 6px;border-radius:99px;background:var(--c);color:#fff;font-size:12px;display:grid;place-items:center;border:2px solid var(--bg)}#cart-btn:not(.has) b{display:none}#cart-btn.bump{animation:bump .5s}@keyframes bump{30%{transform:scale(1.18)}60%{transform:scale(.94)}}
#cart-ov{position:fixed;inset:0;z-index:60;background:rgba(5,6,13,.5);opacity:0;transition:opacity .3s}#cart-ov.on{opacity:1}#cart-ov[hidden]{display:none}
#cart{position:fixed;top:0;bottom:0;inset-inline-end:0;width:min(420px,100%);z-index:61;background:var(--bg);color:var(--ink);display:flex;flex-direction:column;transform:translateX(105%);visibility:hidden;transition:transform .38s cubic-bezier(.2,.8,.2,1),visibility 0s .38s;box-shadow:0 0 60px -10px rgba(0,0,0,.4)}[dir=rtl] #cart{transform:translateX(-105%)}#cart.on{transform:none;visibility:visible;transition:transform .38s cubic-bezier(.2,.8,.2,1)}
#cart .ch{display:flex;align-items:center;justify-content:space-between;padding:18px 20px;border-bottom:1px solid var(--bd)}#cart .ch h3{font-size:19px}#cart .ch button{border:0;background:var(--soft);width:36px;height:36px;border-radius:50%;font-size:20px;cursor:pointer;color:var(--ink)}
#cart-list{flex:1;overflow:auto;padding:8px 20px}.ci{display:flex;align-items:center;gap:10px;padding:12px 0;border-bottom:1px solid var(--bd)}.ci .cn{flex:1;min-width:0}.ci .cn b{display:block;font-size:15px}.ci .cn small{color:var(--mut)}.qt{display:flex;align-items:center;gap:6px;background:var(--soft);border-radius:99px;padding:3px}.qt button{width:28px;height:28px;border-radius:50%;border:0;background:var(--card);cursor:pointer;font-weight:700;color:var(--ink)}.qt button:disabled{opacity:.35;cursor:not-allowed}.qt span{min-width:20px;text-align:center;font-weight:600}.ci .rm{border:0;background:none;color:var(--mut);font-size:20px;cursor:pointer}.ce{color:var(--mut);text-align:center;padding:40px 0}
#cart .cpw{display:grid;gap:8px}#cart .cpr{display:flex;gap:8px}#cart .cpr input{flex:1;text-transform:uppercase}#cart .cpr .btn{flex:none;padding:6px 16px;margin:0}#cart-cpm{font-size:13px;color:var(--mut)}#cart-cpm.ok{color:#15803d;font-weight:600}#cart-cpm.er{color:#dc2626}
#cart .cf{padding:16px 20px calc(16px + env(safe-area-inset-bottom));border-top:1px solid var(--bd);display:grid;gap:10px}#cart .tot{display:flex;justify-content:space-between;font-size:17px}#cart .tot b{color:var(--c)}#cart input,#cart textarea{width:100%;padding:10px 14px;border-radius:14px;border:1px solid var(--bd);background:var(--card);color:var(--ink);font:inherit;font-size:14.5px;resize:vertical}#cart-send{justify-content:center;background:#25d366;border-color:#25d366;color:#fff;margin:0;width:100%}#cart-send svg{width:20px;height:20px;fill:#fff}#cart-send.off{opacity:.5;pointer-events:none}.lnk{border:0;background:none;color:var(--mut);font-size:13px;cursor:pointer;text-decoration:underline}
@media(max-width:820px){.hgrid{grid-template-columns:1fr}.menu{grid-template-columns:1fr}.svcg,.bento{grid-template-columns:1fr}.bento .item:nth-child(4n+1),.bento .item:nth-child(4n){grid-column:auto}.row .tp{flex-direction:row}.row .bd,.svc .bd{padding:0}.tl{grid-template-columns:1fr}.tl::before{display:none}.tl li{display:grid;grid-template-columns:48px 1fr;column-gap:14px;text-align:start}.tl li span{margin:0;grid-row:span 2}.mqc{margin:12px 12px 0}#cart-btn{bottom:78px;inset-inline-end:18px;width:56px;height:56px}#totop{display:none}.cats.mt{top:56px}.hero.big{min-height:480px}}
.hd{backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);background:color-mix(in srgb,var(--bg) 80%,transparent)}.hd>.ic{margin-inline-start:auto}
[data-theme=dark] .card,[data-theme=dark] .item{background:${k("#ffffff", 0.045)}}
.card::before,.item::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;background:linear-gradient(180deg,${k("#ffffff", 0.5)},${k("#ffffff", 0)} 55%);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude;opacity:.35}
[data-theme=dark] .card::before,[data-theme=dark] .item::before{opacity:.16}
.card,.item{isolation:isolate}
.hero{box-shadow:0 30px 60px -36px rgba(0,0,0,.6),0 0 90px -30px ${k(b, 0.55)}}
.btn:not(.o){background-image:linear-gradient(120deg,${b},${tt(b, 0.35)});border-color:transparent}
.item .go a,.add{background-image:linear-gradient(120deg,${b},${tt(b, 0.3)})}.item .go a{border-color:transparent;color:#fff}.item .go a:hover{filter:brightness(1.08)}
.bg-anim[data-animated-bg=aurora]{background:linear-gradient(115deg,${k(b, 0.08)},${k(b, 0.5)},${k(L, 0.34)},${k(b, 0.08)});background-size:300% 300%}
@media(prefers-reduced-motion:reduce){.card,.item,.hd{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}}
.xstats{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:16px}.xstats div{text-align:center;padding:22px;border-radius:var(--r);background:var(--soft)}.xstats b{display:block;font:700 clamp(30px,5vw,46px)/1.1 var(--fh);color:var(--c)}.xstats span{color:var(--mut);font-size:14.5px}
.xprice .card{display:flex;flex-direction:column;gap:8px}.xprice .xp{font:700 30px var(--fh);color:var(--c)}.xprice ul{list-style:none;padding:0;display:grid;gap:6px;margin:6px 0 10px}.xprice li::before{content:"✓ ";color:var(--c)}.xprice .btn{margin-top:auto;align-self:flex-start}
.xlist{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}.xlist li{display:flex;gap:10px;padding:14px 16px;border:1px solid var(--bd);border-radius:calc(var(--r)/1.5);background:var(--card)}.xlist li::before{content:"✦";color:var(--c)}
.xgal{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}.xgal img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:var(--r)}
.xtext{max-width:75ch;color:var(--mut);font-size:17px;white-space:pre-line}
.xb{border-radius:var(--r);padding:clamp(28px,5vw,56px);background:linear-gradient(120deg,var(--c),var(--a2));color:#fff;display:flex;flex-wrap:wrap;gap:18px;align-items:center;justify-content:space-between}.xb h2{font-size:clamp(24px,3.6vw,38px);font-family:var(--fh)}.xb p{opacity:.9;margin-top:6px}.xb .btn{background:#fff;background-image:none;color:#0b0b0f;border-color:#fff}.xb .btn.o{background:transparent;color:#fff}
.item.noimg .im.ph{aspect-ratio:auto;height:84px}.item.noimg .ph b{font-size:34px}
.lead{font-size:clamp(17px,2.2vw,21px);line-height:1.95;color:var(--ink);max-width:62ch;margin-bottom:22px}
.hero.hb{min-height:clamp(220px,44vh,440px);align-items:center;justify-content:center;text-align:center}.hero.hb.hb0{min-height:clamp(140px,24vh,220px)}
.hero.hb .slides{padding:clamp(18px,4vw,40px);width:100%;display:flex;justify-content:center}.hero.hb .slide{max-width:none;width:100%}.hero.hb .slide.on{display:flex;align-items:center;justify-content:center}
.hlogo.hb{width:auto;height:auto;max-width:min(72%,420px);max-height:240px;border-radius:24px;object-fit:contain;margin:0;background:transparent;box-shadow:none}
.hero.hb .bnl{position:absolute;inset:0;z-index:2}.sr{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.hero.imgon .slide h1,.hero.imgon .slide h2,.hero.imgon .slide p{color:#fff;text-shadow:0 2px 18px rgba(0,0,0,.45)}.hero.imgon .slide p{opacity:.95}.hero.imgon .btn.o{color:#fff;border-color:#fff}
.cc{max-width:820px}.cc .ct{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:0 28px}
${h}${t ? S : ""}`,
    z = (i, m) =>
      String(i ?? "")
        .trim()
        .slice(0, m),
    M = z(O.items_title, 60) ? d(z(O.items_title, 60)) : _("it_" + A),
    gt = {
      home: '<svg viewBox="0 0 24 24"><path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10"/></svg>',
      grid: '<svg viewBox="0 0 24 24"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/></svg>',
      info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/></svg>',
      phone:
        '<svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>',
      search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.300-4.300"/></svg>',
      moon: '<svg viewBox="0 0 24 24"><path d="M21 12.800A9 9 0 1 1 11.200 3a7 7 0 0 0 9.800 9.800z"/></svg>',
    },
    ht = !!(z(O.about, 900) || (Array.isArray(O.why) && O.why.length) || String(r.usp || "").trim()),
    jt = !!(r.phone || V || r.email || r.addr || r.hours),
    ne = `<a href="#top" class="on">${_("home")}</a><a href="#items">${M}</a>${ht ? `<a href="#about">${_("about")}</a>` : ""}${C || Y ? `<a href="#book">${_(C ? c : "quoteBtn")}</a>` : ""}${jt ? `<a href="#contact">${_("contact")}</a>` : ""}`,
    Mt = `${C ? `<button type="button" class="btn" data-bk="book">${_(c)}</button>` : ""}${r.phone ? `<a class="btn" href="${d(ot(r.phone))}">${_("call")}</a>` : ""}${V ? `<a class="btn o" href="https://wa.me/${V}" target="_blank" rel="noopener">${_("wa")}</a>` : ""}`,
    ae = [
      [r.phone, "call", `<a href="${d(ot(r.phone))}" dir="ltr">${d(r.phone)}</a>`],
      [
        at(r.wa) && at(r.wa) !== at(r.phone) ? at(r.wa) : "",
        "wa",
        `<a href="https://wa.me/${at(r.wa)}" target="_blank" rel="noopener" dir="ltr">${d(r.wa)}</a>`,
      ],
      [r.email, "email", `<a href="mailto:${d(r.email)}">${d(r.email)}</a>`],
      [r.addr, "addr", d(r.addr)],
      [r.hours, "hours", d(r.hours)],
    ]
      .filter((i) => i[0])
      .map((i) => `<li><b>${_(i[1])}</b><span>${i[2]}</span></li>`)
      .join(""),
    Ut = [
      "all",
      "price",
      "order",
      "search",
      "add",
      "added",
      "out",
      "oref",
      "cart",
      "cempty",
      "total",
      "send",
      "hello",
      "onreq",
      "nm",
      "nt",
      "service",
      "clear",
      "yname",
      "ynote",
      "book",
      "quoteBtn",
      "min",
      "cphone",
      "ccode",
      "capply",
      "cdisc",
      "cerr",
      "cerr_expired",
      "cerr_exhausted",
      "cerr_used",
      "cerr_min",
      "cerr_needs_phone",
      "cnet",
      "closeb",
      "rmv",
      "qinc",
      "qdec",
      "totalp",
    ],
    oe = { ar: Object.fromEntries(Ut.map((i) => [i, l.ar[i]])), en: Object.fromEntries(Ut.map((i) => [i, l.en[i]])) },
    Pt =
      Z === "aurora"
        ? "<i></i><i></i><i></i>"
        : Z === "waves"
          ? `<svg viewBox="0 0 1200 120" preserveAspectRatio="none"><path fill="${k(j.cls === "light" ? b : "#ffffff", 0.16)}" d="M0 60 C150 120 350 0 600 60 S1050 120 1200 60 V120 H0Z"/></svg><svg viewBox="0 0 1200 120" preserveAspectRatio="none"><path fill="${k(j.cls === "light" ? b : "#ffffff", 0.1)}" d="M0 70 C200 10 400 110 600 60 S1000 20 1200 70 V120 H0Z"/></svg>`
          : Z === "particles"
            ? "<canvas></canvas>"
            : "",
    ie = "",
    re = "",
    It = String(r.usp || "")
      .split(
        `
`,
      )
      .map((i) => i.trim())
      .filter(Boolean)
      .slice(0, 6),
    v = It.slice(0, 4),
    Lt = O.hero && typeof O.hero == "object" ? O.hero : {},
    bm = !z(Lt.t, 120),
    _t = bm
      ? it.length
        ? it.map((i) => ({ h: i.t, p: "", k: 0, img: i.img, u: i.u })).slice(0, 7)
        : g.logo
          ? [{ h: "", p: "", k: 0, logo: 1 }]
          : [{ h: r.name, p: "", k: 1 }]
      : [{ h: z(Lt.t, 120), p: z(Lt.s, 220) || r.tag || "", k: 1 }, ...it.map((i) => ({ h: i.t || r.name, p: "", k: 0, img: i.img, u: i.u }))].slice(0, 7),
    Wt = _t
      .map(
        (i, m) =>
          bm
            ? `<div class="slide bn${m ? "" : " on"}">${i.logo ? `<img class="hlogo hb" src="${d(g.logo)}" alt="${d(r.name)}">` : ""}${i.h ? (i.k ? `<h1>${d(i.h)}</h1>` : `<h2>${d(i.h)}</h2>`) : ""}${i.u ? `<a class="bnl" href="${d(i.u)}"${/^https?:/.test(i.u) ? ' target="_blank" rel="noopener"' : ""} aria-label="${d(i.h || r.name)}"></a>` : ""}</div>`
            : `<div class="slide${m ? "" : " on"}${i.img ? " bn" : ""}">${!m && g.logo && A !== "company" ? `<img class="hlogo" src="${d(g.logo)}" alt="">` : ""}${i.k ? `<h1>${d(i.h)}</h1>` : `<h2>${d(i.h)}</h2>`}${i.p ? `<p>${d(String(i.p).slice(0, 160))}</p>` : ""}<div class="cta">${i.u ? `<a class="btn" href="${d(i.u)}"${/^https?:/.test(i.u) ? ' target="_blank" rel="noopener"' : ""}>${_("bnmore")}</a>` : ""}${Mt}</div></div>`,
      )
      .join(""),
    Nt = F && !bm ? "" : (it.find((i) => i.img) || {}).img || "",
    Ht = _t
      .map((i, m) => {
        const D = i.img || (!bm && m === 0 ? Nt : "");
        return D ? `<div class="himg${m === 0 ? " on" : ""}" data-k="${m}" style="background-image:url('${d(D)}')"></div>` : "";
      })
      .join(""),
    Yt = (i, m) => (Array.isArray(O[i]) ? O[i] : []).filter((D) => D && typeof D == "object").slice(0, m),
    Ot = Yt("why", 4)
      .map((i) => ({ t: z(i.t, 80), d: z(i.d, 240) }))
      .filter((i) => i.t),
    Dt = Yt("steps", 4)
      .map((i) => ({ t: z(i.t, 80), d: z(i.d, 240) }))
      .filter((i) => i.t),
    Kt = Yt("faq", 6)
      .map((i) => ({ q: z(i.q, 140), a: z(i.a, 500) }))
      .filter((i) => i.q && i.a),
    Zt = (i) => {
      const m = i ? Dt : Ot;
      return m.length
        ? `<div class="grid">${m.map((D, T) => `<div class="card rv" style="--d:${T * 110}ms">${i ? `<div class="num">${T + 1}</div>` : ""}<h3>${d(D.t)}</h3>${D.d ? `<p>${d(D.d)}</p>` : ""}</div>`).join("")}</div>`
        : "";
    },
    ce = () =>
      `<ol class="tl">${Dt.slice(0, 4)
        .map(
          (i, m) => `<li class="rv" style="--d:${m * 140}ms"><span>${m + 1}</span><h3>${d(i.t)}</h3>${i.d ? `<p>${d(i.d)}</p>` : ""}</li>`,
        )
        .join("")}</ol>`,
    Rt = z(O.about, 900),
    Xt =
      Zt(!1) ||
      (v.length
        ? `<div class="grid">${v.map((i, m) => `<div class="card rv" style="--d:${m * 110}ms"><h3>${d(i)}</h3></div>`).join("")}</div>`
        : ""),
    Jt =
      Rt || Xt
        ? `<section class="s rv" id="about"><div class="sh"><div><h2>${_("about")}</h2></div></div>${Rt ? `<p class="lead">${d(Rt)}</p>` : ""}${Xt}</section>`
        : "",
    n =
      (w &&
        {
          zig: "svcg fz",
          num: "svcg fn",
          icons: "grid svcg fi",
          big: "grid svcg fb",
          tl: "svcg ft",
          tall: "grid cards ftall",
          flat: "grid cards fflat",
          one: "menu fone",
          box: "menu fbox",
        }[w.feat]) ||
      { cards: "grid cards", menu: "menu", svc: "grid svcg", bento: "grid svcg bento" }[G],
    a = (Array.isArray(O.sections) ? O.sections : [])
      .filter((i) => i && typeof i == "object")
      .slice(0, 4)
      .map((i) => {
        const m = z(i.title, 80) ? `<div class="sh"><div><h2>${d(z(i.title, 80))}</h2></div></div>` : "",
          D = (Array.isArray(i.items) ? i.items : []).slice(0, 8);
        if (i.type === "stats")
          return `<section class="s rv">${m}<div class="xstats">${D.map((T) => `<div><b>${d(z(T && T.v, 14))}</b><span>${d(z(T && T.l, 50))}</span></div>`).join("")}</div></section>`;
        if (i.type === "pricing")
          return `<section class="s rv">${m}<div class="grid xprice">${D.filter((T) => T && T.n)
            .map(
              (T) =>
                `<div class="card"><h3>${d(z(T.n, 60))}</h3>${T.p ? `<b class="xp">${d(z(T.p, 30))}</b>` : ""}${T.d ? `<p>${d(z(T.d, 200))}</p>` : ""}${
                  Array.isArray(T.f) && T.f.length
                    ? `<ul>${T.f
                        .slice(0, 8)
                        .map((yt) => `<li>${d(z(yt, 80))}</li>`)
                        .join("")}</ul>`
                    : ""
                }${V ? `<a class="btn" href="https://wa.me/${V}?text=${encodeURIComponent(z(T.n, 60))}" target="_blank" rel="noopener">${_("more")}</a>` : ""}</div>`,
            )
            .join("")}</div></section>`;
        if (i.type === "list")
          return `<section class="s rv">${m}<ul class="xlist">${D.map((T) => `<li>${d(z(typeof T == "string" ? T : T && T.t, 140))}</li>`).join("")}</ul></section>`;
        if (i.type === "gallery") {
          const T = D.map((yt) => (typeof yt == "string" ? yt : yt && yt.img)).filter(GALLERY_OK);
          return T.length
            ? `<section class="s rv">${m}<div class="xgal">${T.map((yt) => `<img loading="lazy" src="${d(yt)}" alt="">`).join("")}</div></section>`
            : "";
        }
        return i.type === "cta"
          ? `<section class="s"><div class="xb rv"><div><h2>${d(z(i.title, 80))}</h2>${i.body ? `<p>${d(z(i.body, 240))}</p>` : ""}</div><div class="cta">${Mt}</div></div></section>`
          : z(i.body, 1200)
            ? `<section class="s rv">${m}<p class="xtext">${d(z(i.body, 1200))}</p></section>`
            : "";
      })
      .join(""),
    o = `<div class="alt"><section class="s" id="items"><div class="sh"><div><h2>${M}</h2></div></div><div id="filters" class="cats${G === "cards" ? "" : " mt"}"></div><div class="srch"><input id="q" type="search" placeholder="${_("search").replace(/<[^>]+>/g, "")}" aria-label="search"></div><div class="${n}" id="items-list"><!--sd-->${sdStatic(g)}<!--/sd--></div></section></div>`,
    f =
      A === "restaurant"
        ? [r.hours, r.addr]
            .filter(Boolean)
            .map((i) => `<span>${d(i)}</span>`)
            .join("")
        : "",
    p =
      !bm && A === "company" && (!w || nt === "split")
        ? `<div class="glass">${g.logo ? `<img src="${d(g.logo)}" alt="">` : `<i class="mono">${d(firstCh(r.name))}</i>`}<h3>${d(r.name)}</h3>${
            It.length
              ? `<ul>${It.slice(0, 4)
                  .map((i) => `<li>${d(i)}</li>`)
                  .join("")}</ul>`
              : ""
          }</div>`
        : "",
    B = `<div class="slides">${Wt}${f && !bm ? `<div class="hchips">${f}</div>` : ""}</div>`,
    R = !bm && ["splitL", "splitR", "stack"].includes(nt)
      ? `<div class="hart" aria-hidden="true"><div class="ha-main">${g.logo ? `<img src="${d(g.logo)}" alt="">` : `<b>${d(firstCh(r.name))}</b>`}</div>${(g.sample
          ? It.map((i) => ({ n: i }))
          : g.items || []
        )
          .slice(0, 3)
          .map((i, m) => `<div class="ha-c ha-c${m + 1}"><i></i><span>${d(i.n)}</span></div>`)
          .join("")}</div>`
      : "",
    bt = bm
      ? " hb" + (_t.some((i) => i.img) ? " imgon" : "") + (_t.length === 1 && !_t[0].logo && !_t[0].img && _t[0].k ? " hb0" : "")
      : (w
        ? ` h-${nt} ht-${F ? (w.page === "dark" ? "dark" : "light") : X}${nt === "mega" ? " big" : ""}${nt === "split" ? " split" : ""}`
        : `${A === "landing" ? " big" : ""}${A === "company" ? " split" : ""}`) + (Nt ? " imgon" : ""),
    Et = p ? `<div class="hgrid">${B}${p}</div>` : R && nt !== "stack" ? `<div class="hgrid">${B}${R}</div>` : B + R,
    de = `<section class="hero${bt}" id="top">${Z !== "none" && kt ? `<div class="bg-anim" data-animated-bg="${Z}">${Pt}</div>` : ""}${Ht}${bm ? "" : `<div class="bigword" aria-hidden="true">${d(String(r.name).slice(0, 14))}</div>`}${bm && !_t.some((i) => i.k) ? `<h1 class="sr">${d(r.name)}</h1>` : ""}${Et}${_t.length > 1 ? `<div class="dots">${_t.map((i, m) => `<i class="${m ? "" : "on"}"></i>`).join("")}</div>` : ""}</section>`,
    Vt = Dt.length
      ? `<section class="s rv"><div class="sh"><div><h2>${_("how")}</h2></div></div>${A === "company" || A === "landing" ? ce() : Zt(!0)}</section>`
      : "",
    le = Kt.length
      ? `<div class="alt"><section class="s rv" style="max-width:820px"><div class="sh"><div><h2>${_("faq")}</h2></div></div>${Kt.map((i) => `<details><summary>${d(i.q)}</summary><p>${d(i.a)}</p></details>`).join("")}</section></div>`
      : "",
    Gt =
      C || Y
        ? `<section class="s rv" id="book"><div class="sh"><div><h2>${_(C ? y : "quoteBtn")}</h2></div></div><div class="card bkbox">${C ? `<button type="button" class="btn" data-bk="book">${_(c)}</button>` : ""}${Y ? `<button type="button" class="btn${C ? " o" : ""}" data-bk="quote">${_("quoteBtn")}</button>` : ""}<button type="button" class="btn o" data-bk="track">${_("track")}</button></div></section>`
        : "",
    te = { items: o, about: Jt, secs: a, how: Vt, faq: le, book: Gt },
    Ft = ["items", "about", "secs", "how", "faq"],
    ue = normSec(r.sec_order, Gt ? Ft.reduce((i, m) => (i.push(m), m === "items" && i.push("book"), i), []) : Ft).map((i) => te[i]).join(`
`),
    fe =
      V && !t
        ? `<button type="button" id="cart-btn" hidden aria-label="cart">${SITE_IC.bag}<b id="cart-n">0</b></button><div id="cart-ov" hidden></div><aside id="cart" aria-hidden="true" role="dialog" aria-modal="true" aria-labelledby="cart-t"><div class="ch"><h3 id="cart-t"></h3><button type="button" id="cart-x" aria-label="close">&times;</button></div><div id="cart-list"></div><div class="cf"><div class="tot"><span id="cart-tl"></span><b id="cart-total"></b></div><input id="cart-name" autocomplete="name"><textarea id="cart-note" rows="2"></textarea><div id="cart-cpw" class="cpw" hidden><input id="cart-phone" type="tel" inputmode="tel" autocomplete="tel" dir="ltr" maxlength="30"><div class="cpr"><input id="cart-cp" maxlength="20" dir="ltr" autocapitalize="characters" autocomplete="off"><button type="button" id="cart-cpb" class="btn o"></button></div><small id="cart-cpm" aria-live="polite"></small></div><a id="cart-send" class="btn off" aria-disabled="true" target="_blank" rel="noopener">${SITE_IC.wa}<span id="cart-sl"></span></a><button type="button" id="cart-clear" class="lnk"></button></div></aside>`
        : "",
    ee = (i) => JSON.stringify(i).replace(/</g, "\\u003c"),
    be = {
      wa: V,
      ph: $t,
      lb: oe,
      ic: { plus: SITE_IC.plus, svc: SITE_IC.svc },
      ty: A,
      lay: G,
      mv: kt,
      name: String(r.name || ""),
      sv: t,
      bk: C,
      q: Y,
    },
    me = {
      mv: kt,
      pc: j.cls === "light" ? k(b, 0.8) : "rgba(255,255,255,.8)",
      pl: j.cls === "light" ? k(b, 0.18) : "rgba(255,255,255,.18)",
    },
    ge = C || Y ? `<script>(${siteBook})(${ee({ lb: H, wa: V })})<\/script>` : "",
    he = `<script>(${siteRT})(${ee(be)})<\/script>`,
    ve = `<script>(${siteFX})(${ee(me)})<\/script>`,
    xe = E
      ? `<script>(function(){var l="${N}";document.getElementById("lt").onclick=function(){l=l==="ar"?"en":"ar";document.documentElement.lang=l;document.documentElement.dir=l==="ar"?"rtl":"ltr";document.querySelectorAll("[data-ar]").forEach(function(x){x.textContent=x.getAttribute("data-"+l)});if(window.__draw)window.__draw()}})()<\/script>`
      : "",
    ke =
      "https://fonts.googleapis.com/css2?" +
      [...new Set($)].map((i) => "family=" + i.replace(/ /g, "+") + ":wght@" + FW[i]).join("&") +
      "&display=swap";
  return `<!doctype html><html lang="${N}" dir="${N === "ar" ? "rtl" : "ltr"}"${w && w.page === "dark" ? ' data-theme="dark"' : ""}><head><meta charset="utf-8"><script>document.documentElement.classList.add("js")<\/script><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="ibtikar-tpl" content="8"><title>${d(r.name)}</title><meta name="description" content="${d(String(r.desc || "").slice(0, 150))}"><meta property="og:title" content="${d(r.name)}"><meta property="og:description" content="${d(String(r.desc || "").slice(0, 150))}"><meta property="og:type" content="website">${g.logo ? `<meta property="og:image" content="${d(g.logo)}">` : ""}<meta name="theme-color" content="${b}"><link href="${ke}" rel="stylesheet"><style>${rt}</style><script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": t ? "ProfessionalService" : A === "restaurant" ? "Restaurant" : A === "store" ? "Store" : "LocalBusiness", name: r.name, description: String(r.desc || "").slice(0, 300), ...(r.phone ? { telephone: "+" + lt(r.phone) } : {}), ...(r.email ? { email: r.email } : {}), ...(r.addr ? { address: r.addr } : {}), ...(g.logo ? { image: g.logo } : {}) }).replace(/</g, "\\u003c")}<\/script></head><body>
${ie}<header class="hd"><a class="brand" href="#top">${g.logo ? `<img id="site-logo" src="${d(g.logo)}" alt="">` : ""}<span>${d(r.name)}</span></a><nav class="pill">${ne}</nav><div class="ic"><button type="button" id="sbtn" aria-label="search">${gt.search}</button><button type="button" id="th" aria-label="theme">${gt.moon}</button>${V ? `<a href="https://wa.me/${V}" target="_blank" rel="noopener" aria-label="WhatsApp">${gt.phone}</a>` : ""}${E ? '<button id="lt" type="button">EN / ع</button>' : ""}</div></header>
${w && w.deco !== "blobs" && w.deco !== "none" ? '<div class="deco" aria-hidden="true"></div>' : ""}${de}
${ue}
${jt ? `<section class="s rv" id="contact"><div class="sh"><div><h2>${_("contact")}</h2></div></div><div class="card cc"><ul class="ct">${ae}</ul><div class="cta" style="margin-top:14px">${Mt.replace(/class="btn( o)?"/g, 'class="btn$1" style="background:var(--c);color:#fff;border-color:var(--c)"')}</div></div></section>` : ""}
<footer><div class="fw" aria-hidden="true">${d(String(r.name).slice(0, 18))}</div>${ct.length ? `<p style="margin-bottom:10px">${_("follow")}: ${ct.map((i) => `<a href="${d(i[1])}" target="_blank" rel="noopener">${i[0]}</a>`).join("")}</p>` : ""}© ${new Date().getFullYear()} ${d(r.name)}</footer>
<nav class="tabs"><a href="#top" class="on">${gt.home}${_("home")}</a><a href="#items">${gt.grid}${M}</a>${ht ? `<a href="#about">${gt.info}${_("about")}</a>` : ""}${jt ? `<a href="#contact">${gt.phone}${_("contact")}</a>` : ""}</nav>
${kt && Z !== "none" ? '<div class="amb" aria-hidden="true"><i></i><i></i><i></i></div>' : ""}
${re}${fe}<script type="application/json" id="site-data">${ee(g)}<\/script>${ve}${he}${ge}${xe}</body></html>`;
}
function siteRT(r) {
  var l = document,
    H = l.getElementById("site-data"),
    E = l.getElementById("items-list");
  if (!H || !E) return;
  var N = {};
  try {
    N = JSON.parse(H.textContent);
  } catch {}
  var d = N.items || [],
    b = N.cur || "",
    W = N.layout || r.lay || "cards",
    tt = l.getElementById("filters"),
    _ = l.getElementById("q"),
    lt = "",
    ot = "",
    at = r.wa,
    vt = r.ph,
    ct = r.lb,
    g = r.ic,
    t =
      !!at &&
      !!l.getElementById("cart") &&
      (r.ty === "store" ||
        r.ty === "restaurant" ||
        d.some(function (s) {
          return s.p;
        })),
    A = {},
    V = "ibk-cart:" + location.pathname + ":" + r.name,
    $t = {},
    I = "",
    C = null;
  function Y(s, u, h) {
    try {
      window.__ibk && window.__ibk(s, u || null, h == null || isNaN(h) ? null : h);
    } catch {}
  }
  function c(s) {
    return String(s || "")
      .trim()
      .toLowerCase();
  }
  if (t)
    try {
      A = JSON.parse(localStorage.getItem(V) || "{}") || {};
    } catch {
      A = {};
    }
  function y(s) {
    return String(s ?? "").replace(/[&<>"']/g, function (u) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[u];
    });
  }
  function G() {
    return ct[l.documentElement.lang === "en" ? "en" : "ar"];
  }
  function ut(s) {
    var u = String(s ?? "")
        .replace(/[٠-٩]/g, function (S) {
          return String(S.charCodeAt(0) - 1632);
        })
        .replace(/[۰-۹]/g, function (S) {
          return String(S.charCodeAt(0) - 1776);
        })
        .replace(/٫/g, ".")
        .replace(/[,٬]/g, ""),
      h = u.match(/[0-9]+([.][0-9]+)?/);
    return h ? parseFloat(h[0]) : NaN;
  }
  function qt(s) {
    return s && b && /^[0-9.,٠-٩٫٬۰-۹]+$/.test(String(s)) ? s + " " + b : s;
  }
  function fc(s) {
    return Array.from(String(s == null ? "" : s))[0] || "";
  }
  function dg(s) {
    return String(s == null ? "" : s)
      .replace(/[٠-٩]/g, function (S) {
        return String(S.charCodeAt(0) - 1632);
      })
      .replace(/[۰-۹]/g, function (S) {
        return String(S.charCodeAt(0) - 1776);
      });
  }
  function nz(s) {
    return dg(s)
      .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ي")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }
  function hit(M) {
    for (var s = nz(M.n + " " + (M.d || "") + " " + (M.c || "")), u = ot.split(" "), h = 0; h < u.length; h++) if (u[h] && s.indexOf(u[h]) < 0) return !1;
    return !0;
  }
  function it() {
    if (b) return b;
    for (var s = 0; s < d.length; s++) {
      var u = String(d[s].p || "")
        .replace(/[0-9٠-٩۰-۹.,٫٬]/g, "")
        .trim();
      if (u && !isNaN(ut(d[s].p))) return u;
    }
    return "";
  }
  function K(s, u) {
    if (r.sv && (r.bk || r.q)) {
      var h = "";
      return (
        r.bk && (h += '<button type="button" class="add bkb" data-bk="book" data-n="' + y(s.n) + '">' + y(u.book) + "</button>"),
        r.q && (h += '<button type="button" class="add bkq" data-bk="quote" data-n="' + y(s.n) + '">' + y(u.quoteBtn) + "</button>"),
        h
      );
    }
    if (t)
      return $t[c(s.n)] === 0
        ? '<button type="button" class="add so" disabled data-n="' + y(s.n) + '">' + y(u.out) + "</button>"
        : '<button type="button" class="add" data-n="' + y(s.n) + '">' + g.plus + y(u.add) + "</button>";
    var S = at ? "https://wa.me/" + at + "?text=" + encodeURIComponent(s.n) : vt ? "tel:+" + vt : "";
    return S
      ? '<a href="' +
          y(S) +
          '" target="_blank" rel="noopener">' +
          y(at ? (r.ty === "company" || r.ty === "landing" ? u.service : u.order) : u.price) +
          "</a>"
      : "";
  }
  function Tt(s, u, h) {
    var S = s.m ? '<small class="du">' + s.m + " " + y(h.min) + "</small>" : "",
      rt = s.p ? '<b class="pr">' + y(qt(s.p)) + "</b>" : "",
      z = s.c ? '<small class="ct">' + y(s.c) + "</small>" : "",
      M = s.d ? "<p>" + y(s.d) + "</p>" : "",
      gt = K(s, h),
      ht = gt ? '<div class="go">' + gt + "</div>" : "";
    return W === "menu"
      ? '<div class="item row">' +
          (s.img
            ? '<img class="th" loading="lazy" src="' + y(s.img) + '" alt="' + y(s.n) + '">'
            : '<span class="th ph">' + y(fc(s.n)) + "</span>") +
          '<div class="bd"><div class="tp"><h3>' +
          y(s.n) +
          '</h3><i class="ld"></i>' +
          (rt || '<span class="ask">' + y(h.price) + "</span>") +
          "</div>" +
          M +
          ht +
          "</div></div>"
      : W === "svc" || W === "bento"
        ? '<div class="card item svc">' +
          (s.img
            ? '<img class="im" loading="lazy" src="' + y(s.img) + '" alt="' + y(s.n) + '">'
            : '<span class="sic">' + g.svc[u % g.svc.length] + "</span>") +
          '<div class="bd">' +
          z +
          '<div class="tp"><h3>' +
          y(s.n) +
          "</h3>" +
          rt +
          "</div>" +
          S +
          M +
          ht +
          "</div></div>"
        : '<div class="card item' +
          (s.img ? "" : " noimg") +
          '">' +
          (s.img
            ? '<img class="im" loading="lazy" src="' + y(s.img) + '" alt="' + y(s.n) + '">'
            : '<div class="im ph"><b>' + y(fc(s.n)) + "</b></div>") +
          '<div class="bd">' +
          z +
          '<div class="tp"><h3>' +
          y(s.n) +
          "</h3>" +
          rt +
          "</div>" +
          M +
          (s.p ? "" : '<span class="ask">' + y(h.price) + "</span>") +
          ht +
          "</div></div>";
  }
  function xt() {
    var s = G(),
      u = [];
    (d.forEach(function (M) {
      M.c && u.indexOf(M.c) < 0 && u.push(M.c);
    }),
      tt &&
        (tt.innerHTML =
          u.length > 1
            ? '<button type="button" data-c=""' +
              (lt ? "" : ' class="on"') +
              "><i>&#10022;</i>" +
              y(s.all) +
              "</button>" +
              u
                .map(function (M) {
                  return (
                    '<button type="button" data-c="' +
                    y(M) +
                    '"' +
                    (M === lt ? ' class="on"' : "") +
                    "><i>" +
                    y(fc(M)) +
                    "</i>" +
                    y(M) +
                    "</button>"
                  );
                })
                .join("")
            : ""));
    var h = d.filter(function (M) {
        return (!lt || M.c === lt) && (!ot || hit(M));
      }),
      S = "";
    if (
      (W === "menu" && !lt && u.length > 1
        ? [""].concat(u).forEach(function (M) {
            var gt = h.filter(function (ht) {
              return (ht.c || "") === M;
            });
            gt.length &&
              (M && (S += '<h4 class="mcat">' + y(M) + "</h4>"),
              gt.forEach(function (ht) {
                S += Tt(ht, d.indexOf(ht), s);
              }));
          })
        : h.forEach(function (M) {
            S += Tt(M, d.indexOf(M), s);
          }),
      (E.innerHTML = S),
      r.mv && window.__rv)
    ) {
      for (var rt = E.querySelectorAll(".item"), z = 0; z < rt.length; z++)
        (rt[z].classList.add("rv"), rt[z].style.setProperty("--d", (z % 8) * 70 + "ms"));
      window.__rv(E);
    }
    J();
  }
  var dt = l.getElementById("cart-btn"),
    Z = l.getElementById("cart"),
    kt = l.getElementById("cart-ov"),
    ft = l.getElementById("cart-list"),
    k = l.getElementById("cart-name"),
    w = l.getElementById("cart-note"),
    O = l.getElementById("cart-send"),
    U = l.getElementById("cart-cpw"),
    mt = l.getElementById("cart-phone"),
    et = l.getElementById("cart-cp"),
    Q = l.getElementById("cart-cpb"),
    L = l.getElementById("cart-cpm");
  function At() {
    try {
      localStorage.setItem(V, JSON.stringify(A));
    } catch {}
  }
  function $(s) {
    for (var u = 0; u < d.length; u++) if (d[u].n === s) return d[u];
    return null;
  }
  function x() {
    var s = [];
    for (var u in A) {
      var h = $(u);
      h && A[u] > 0 && s.push([h, A[u]]);
    }
    return s;
  }
  function q() {
    var s = 0,
      u = !1;
    return (
      x().forEach(function (h) {
        var S = ut(h[0].p);
        isNaN(S) || ((s += S * h[1]), (u = !0));
      }),
      u ? Math.round(s * 100) / 100 : null
    );
  }
  function pp() {
    var s = !1,
      u = !1;
    return (
      x().forEach(function (h) {
        isNaN(ut(h[0].p)) ? (u = !0) : (s = !0);
      }),
      s && u
    );
  }
  function P() {
    return JSON.stringify(
      x().map(function (s) {
        return [s[0].n, s[1]];
      }),
    );
  }
  function X() {
    return !!C && C.key === P();
  }
  function nt() {
    var s = G(),
      u = q(),
      h = it(),
      S =
        s.hello +
        `
`;
    return (
      window.__ibkOrder &&
        (I || (I = Math.random().toString(36).slice(2, 8).toUpperCase()),
        (S +=
          s.oref +
          ": " +
          I +
          `
`)),
      x().forEach(function (rt) {
        S +=
          "• " +
          rt[0].n +
          " × " +
          rt[1] +
          (rt[0].p ? " — " + qt(rt[0].p) : "") +
          `
`;
      }),
      u != null &&
        (S +=
          (pp() ? s.totalp : s.total) +
          ": " +
          u +
          (h ? " " + h : "") +
          `
`),
      C && X()
        ? (S +=
            s.cdisc +
            ": -" +
            C.discount +
            (h ? " " + h : "") +
            " (" +
            C.code +
            `)
`)
        : et &&
          et.value.trim() &&
          (S +=
            s.ccode +
            ": " +
            et.value.trim().toUpperCase() +
            `
`),
      k.value.trim() &&
        (S +=
          s.nm +
          ": " +
          k.value.trim() +
          `
`),
      w.value.trim() &&
        (S +=
          s.nt +
          ": " +
          w.value.trim() +
          `
`),
      S
    );
  }
  function F() {
    if (t) {
      var s = G(),
        u = x(),
        h = 0,
        S = q(),
        rt = it();
      (u.forEach(function (z) {
        h += z[1];
      }),
        (dt.hidden = !1),
        dt.setAttribute("aria-label", s.cart),
        l.getElementById("cart-x").setAttribute("aria-label", s.closeb),
        (l.getElementById("cart-n").textContent = h),
        dt.classList.toggle("has", h > 0),
        (l.getElementById("cart-t").textContent = s.cart),
        (l.getElementById("cart-tl").textContent = pp() ? s.totalp : s.total),
        (l.getElementById("cart-sl").textContent = s.send),
        (l.getElementById("cart-clear").textContent = s.clear),
        (k.placeholder = s.yname),
        (w.placeholder = s.ynote),
        U &&
          ((mt.placeholder = s.cphone),
          (et.placeholder = s.ccode),
          (Q.textContent = s.capply),
          C && !X() && ((C = null), (L.textContent = ""), (L.className = ""))),
        (ft.innerHTML = u.length
          ? u
              .map(function (z) {
                var M = z[0],
                  cp = $t[c(M.n)],
                  full = typeof cp == "number" && z[1] >= cp;
                return (
                  '<div class="ci"><div class="cn"><b>' +
                  y(M.n) +
                  "</b><small>" +
                  y(M.p ? qt(M.p) : s.onreq) +
                  '</small></div><div class="qt"><button type="button" data-q="-1" data-n="' +
                  y(M.n) +
                  '" aria-label="' +
                  y(s.qdec + ": " + M.n) +
                  '">&minus;</button><span>' +
                  z[1] +
                  '</span><button type="button" data-q="1" data-n="' +
                  y(M.n) +
                  '" aria-label="' +
                  y(s.qinc + ": " + M.n) +
                  '"' +
                  (full ? " disabled" : "") +
                  '>+</button></div><button type="button" class="rm" data-rm="' +
                  y(M.n) +
                  '" aria-label="' +
                  y(s.rmv + ": " + M.n) +
                  '">&times;</button></div>'
                );
              })
              .join("")
          : '<p class="ce">' + y(s.cempty) + "</p>"),
        (l.getElementById("cart-total").textContent = S != null ? (X() ? C.total : S) + (rt ? " " + rt : "") : "—"),
        u.length
          ? (O.setAttribute("href", "https://wa.me/" + at + "?text=" + encodeURIComponent(nt())), O.removeAttribute("aria-disabled"))
          : (O.removeAttribute("href"), O.setAttribute("aria-disabled", "true")),
        O.classList.toggle("off", !u.length));
    }
  }
  function J() {
    if (t)
      for (var s = G(), u = E.querySelectorAll(".add"), h = 0; h < u.length; h++) {
        var S = A[u[h].getAttribute("data-n")] || 0;
        (u[h].classList.toggle("ok", S > 0), (u[h].innerHTML = S > 0 ? "&#10003; " + y(s.added) + " · " + S : g.plus + y(s.add)));
      }
  }
  var rfo = null;
  function zt(s) {
    var was = Z.classList.contains("on");
    (Z.classList.toggle("on", s),
      Z.setAttribute("aria-hidden", s ? "false" : "true"),
      (kt.hidden = !s),
      setTimeout(function () {
        kt.classList.toggle("on", s);
      }, 10),
      (l.body.style.overflow = s ? "hidden" : ""));
    if (s && !was) {
      rfo = l.activeElement;
      try {
        l.getElementById("cart-x").focus({ preventScroll: !0 });
      } catch {}
    } else if (!s && was) {
      var bk = rfo && rfo !== l.body && l.contains(rfo) ? rfo : dt;
      rfo = null;
      try {
        bk.focus({ preventScroll: !0 });
      } catch {}
    }
  }
  function rf(s, u) {
    for (var h = ft.querySelectorAll("button:not([disabled])"), S = null, rt = 0; rt < h.length; rt++) {
      if (h[rt].getAttribute("data-n") === s && h[rt].getAttribute("data-q") === u) S = h[rt];
      else if (!S && h[rt].getAttribute("data-n") === s) S = h[rt];
    }
    (S || h[0] || l.getElementById("cart-x")).focus({ preventScroll: !0 });
  }
  function j(s, u) {
    var h = A[s] || 0,
      S = $t[c(s)];
    (typeof S == "number" && (u = Math.min(u, S)),
      u <= 0 ? delete A[s] : (A[s] = Math.min(u, 99)),
      At(),
      F(),
      J(),
      h > 0 && u <= 0 && Y("remove_from_cart", s));
  }
  if (t) {
    if (
      (E.addEventListener("click", function (s) {
        var u = s.target.closest(".add");
        if (!(!u || u.disabled)) {
          var h = u.getAttribute("data-n"),
            S = $(h),
            n0 = A[h] || 0;
          (j(h, n0 + 1),
            (A[h] || 0) > n0 &&
              (Y("add_to_cart", h, S ? ut(S.p) : null), dt.classList.remove("bump"), dt.offsetWidth, dt.classList.add("bump")));
        }
      }),
      (dt.onclick = function () {
        (zt(!0), x().length && Y("checkout_start", null, q()));
      }),
      (l.getElementById("cart-x").onclick = function () {
        zt(!1);
      }),
      (kt.onclick = function () {
        zt(!1);
      }),
      l.addEventListener("keydown", function (s) {
        if (Z.classList.contains("on")) {
          if (s.key === "Escape") zt(!1);
          else if (s.key === "Tab") {
            var u = Array.prototype.filter.call(
              Z.querySelectorAll("button:not([disabled]),input:not([disabled]),textarea:not([disabled]),a[href]"),
              function (h) {
                return h.getClientRects().length > 0;
              },
            );
            if (u.length) {
              var h = u[0],
                S = u[u.length - 1],
                rt = !Z.contains(l.activeElement);
              s.shiftKey && (l.activeElement === h || rt) ? (s.preventDefault(), S.focus()) : !s.shiftKey && (l.activeElement === S || rt) && (s.preventDefault(), h.focus());
            }
          }
        }
      }),
      ft.addEventListener("click", function (s) {
        var u = s.target.closest("button");
        if (u) {
          var h = u.hasAttribute("data-rm") ? u.getAttribute("data-rm") : u.getAttribute("data-n"),
            S = u.getAttribute("data-q");
          (u.hasAttribute("data-rm") ? j(h, 0) : j(h, (A[h] || 0) + Number(S)), rf(h, S));
        }
      }),
      k.addEventListener("input", F),
      w.addEventListener("input", F),
      Q &&
        (Q.onclick = function () {
          var s = G(),
            u = et.value.trim().toUpperCase(),
            h = x();
          if (((C = null), (L.className = ""), (L.textContent = ""), !u || !h.length || !window.__ibkBook)) {
            F();
            return;
          }
          ((Q.disabled = !0),
            window
              .__ibkBook({
                op: "coupon",
                scope: "orders",
                code: u,
                phone: dg(mt.value).trim(),
                items: h.map(function (S) {
                  return { n: S[0].n, q: S[1] };
                }),
              })
              .then(function (S) {
                ((Q.disabled = !1),
                  S && S.ok
                    ? ((C = { code: u, discount: S.discount, total: S.total, key: P() }),
                      (L.className = "ok"),
                      (L.textContent = s.cdisc + ": -" + S.discount + (it() ? " " + it() : "")))
                    : ((L.className = "er"), (L.textContent = s["cerr_" + String((S && S.error) || "").replace("coupon_", "")] || s.cerr)),
                  F());
              })
              .catch(function () {
                ((Q.disabled = !1), (L.className = "er"), (L.textContent = s.cnet));
              }));
        }),
      et &&
        et.addEventListener("input", function () {
          ((C = null), (L.textContent = ""), (L.className = ""), F());
        }),
      window.__ibkBook && U)
    )
      try {
        window
          .__ibkBook({ op: "info" })
          .then(function (s) {
            s && s.ok && (s.coupons || s.accounts) && ((U.hidden = !1), F());
          })
          .catch(function () {});
      } catch {}
    ((l.getElementById("cart-clear").onclick = function () {
      ((A = {}), At(), F(), J());
    }),
      O.addEventListener("click", function (s) {
        var u = x();
        if (!u.length) {
          s.preventDefault();
          return;
        }
        Y("order_sent", null, q());
        try {
          window.__ibkOrder &&
            window.__ibkOrder({
              items: u.map(function (h) {
                return { n: h[0].n, q: h[1] };
              }),
              name: k.value.trim(),
              note: w.value.trim(),
              ref: I,
              coupon: et && et.value.trim() ? et.value.trim().toUpperCase() : "",
              phone: (mt && dg(mt.value).trim()) || "",
            });
        } catch {}
        window.__ibkOrder &&
          ((I = ""),
          setTimeout(function () {
            ((A = {}), At(), F(), J());
          }, 400));
      }));
  }
  if (window.IntersectionObserver && E) {
    var wt = new IntersectionObserver(
      function (s) {
        s.some(function (u) {
          return u.isIntersecting;
        }) && (Y("item_view"), wt.disconnect());
      },
      { threshold: 0.25 },
    );
    wt.observe(E);
  }
  if (t && window.__ibkStock)
    try {
      window.__ibkStock().then(function (s) {
        s && typeof s == "object" && (($t = s), xt(), F());
      });
    } catch {}
  (tt &&
    tt.addEventListener("click", function (s) {
      var u = s.target.closest("button");
      u && ((lt = u.getAttribute("data-c") || ""), xt());
    }),
    _ &&
      _.addEventListener("input", function () {
        ((ot = nz(_.value)), xt());
      }),
    (window.__draw = function () {
      (xt(), F());
    }),
    xt(),
    F());
}
function siteFX(r) {
  var l = document,
    H = l.documentElement,
    E = window,
    N = !!(E.matchMedia && E.matchMedia("(prefers-reduced-motion:reduce)").matches);
  try {
    var d = localStorage.getItem("th");
    d && H.setAttribute("data-theme", d);
  } catch {}
  var b = l.getElementById("th");
  b &&
    (b.onclick = function () {
      var $ = H.getAttribute("data-theme") === "dark" ? "light" : "dark";
      H.setAttribute("data-theme", $);
      try {
        localStorage.setItem("th", $);
      } catch {}
    });
  var W = l.getElementById("sbtn");
  W &&
    (W.onclick = function () {
      var $ = l.getElementById("q");
      $ && ($.scrollIntoView({ behavior: "smooth", block: "center" }), $.focus());
    });
  var tt = l.querySelectorAll(".slide"),
    _ = l.querySelectorAll(".dots i"),
    lt = l.querySelectorAll(".himg"),
    ot = 0,
    at;
  function vt($) {
    if (tt.length) {
      (tt[ot].classList.remove("on"),
        _[ot] && _[ot].classList.remove("on"),
        (ot = ($ + tt.length) % tt.length),
        tt[ot].classList.add("on"),
        _[ot] && _[ot].classList.add("on"));
      for (var x = !1, q = 0; q < lt.length; q++) {
        var P = Number(lt[q].getAttribute("data-k")) === ot;
        (lt[q].classList.toggle("on", P), P && (x = !0));
      }
      var X = l.querySelector(".hero");
      X && X.classList.toggle("imgon", x);
    }
  }
  var ct = l.querySelector(".promo .px");
  ct &&
    (ct.onclick = function () {
      ct.parentNode.remove();
    });
  var g = {};
  try {
    g = JSON.parse(l.getElementById("site-data").textContent);
  } catch {}
  var t = (g.banners || [])
      .map(function ($) {
        return $.t;
      })
      .filter(Boolean),
    A = l.querySelector("#promo-banner .mq span");
  if (A && t.length > 1) {
    var V = 0;
    setInterval(function () {
      ((V = (V + 1) % t.length),
        A.classList.add("out"),
        setTimeout(function () {
          ((A.textContent = t[V]), A.classList.remove("out"));
        }, 350));
    }, 4500);
  }
  tt.length > 1 &&
    (_.forEach(function ($, x) {
      $.onclick = function () {
        (vt(x),
          clearInterval(at),
          (at = setInterval(function () {
            vt(ot + 1);
          }, 6e3)));
      };
    }),
    (at = setInterval(function () {
      vt(ot + 1);
    }, 6e3)));
  var $t =
    "IntersectionObserver" in E && !N
      ? new IntersectionObserver(
          function ($) {
            $.forEach(function (x) {
              if (x.isIntersecting) {
                var q = x.target;
                (q.classList.add("in"),
                  $t.unobserve(q),
                  setTimeout(function () {
                    q.classList.add("done");
                  }, 1300));
              }
            });
          },
          { threshold: 0.1, rootMargin: "0px 0px -30px 0px" },
        )
      : null;
  ((E.__rv = function ($) {
    for (var x = ($ || l).querySelectorAll(".rv:not(.in)"), q = 0; q < x.length; q++)
      $t ? $t.observe(x[q]) : x[q].classList.add("in", "done");
  }),
    E.__rv(l));
  var I = l.querySelector(".bg-anim canvas");
  if (I && !N) {
    let $ = function () {
      ((Y = I.width = I.offsetWidth), (c = I.height = I.offsetHeight));
    };
    var At = $,
      C = I.getContext("2d"),
      Y = 0,
      c = 0,
      y = [],
      G;
    for ($(), E.addEventListener("resize", $), G = 0; G < 56; G++)
      y.push({ x: Math.random() * Y, y: Math.random() * c, vx: (Math.random() - 0.5) * 0.6, vy: (Math.random() - 0.5) * 0.6 });
    (function x() {
      (C.clearRect(0, 0, Y, c),
        y.forEach(function (q, P) {
          ((q.x += q.vx),
            (q.y += q.vy),
            (q.x < 0 || q.x > Y) && (q.vx *= -1),
            (q.y < 0 || q.y > c) && (q.vy *= -1),
            (C.fillStyle = r.pc),
            C.beginPath(),
            C.arc(q.x, q.y, 2.2, 0, 6.3),
            C.fill());
          for (var X = P + 1; X < y.length; X++) {
            var nt = y[X],
              F = q.x - nt.x,
              J = q.y - nt.y;
            F * F + J * J < 16e3 && ((C.strokeStyle = r.pl), C.beginPath(), C.moveTo(q.x, q.y), C.lineTo(nt.x, nt.y), C.stroke());
          }
        }),
        requestAnimationFrame(x));
    })();
  }
  function ut($) {
    var x = $.target;
    x && x.tagName === "IMG" && x.classList.add("imok");
  }
  (l.addEventListener("load", ut, !0), l.addEventListener("error", ut, !0));
  for (var qt = l.querySelectorAll(".item img"), it = 0; it < qt.length; it++) qt[it].complete && qt[it].classList.add("imok");
  var K = l.querySelectorAll(".xstats b");
  if (K.length && !N && "IntersectionObserver" in E && E.requestAnimationFrame)
    for (
      var Tt = [],
        xt = new IntersectionObserver(
          function ($) {
            $.forEach(function (x) {
              if (x.isIntersecting) {
                xt.unobserve(x.target);
                var q = x.target,
                  P = q.__c;
                if (P) {
                  var X = null;
                  (function nt(F) {
                    X === null && (X = F);
                    var J = Math.min(1, (F - X) / 1200),
                      zt = P.n * (1 - Math.pow(1 - J, 3)),
                      j = P.dec ? zt.toFixed(P.dec) : String(Math.round(zt));
                    (P.cm && (j = j.replace(/\B(?=(\d{3})+(?!\d))/g, ",")),
                      (q.textContent = J < 1 ? P.a + j + P.z : P.s),
                      J < 1 && E.requestAnimationFrame(nt));
                  })(E.performance && performance.now ? performance.now() : 0);
                }
              }
            });
          },
          { threshold: 0.5 },
        ),
        dt = 0;
      dt < K.length;
      dt++
    ) {
      var Z = K[dt],
        kt = Z.textContent,
        ft = /^(\D{0,3})(\d[\d,]*(?:\.\d+)?)(\D{0,6})$/.exec(kt.trim());
      if (ft) {
        var k = parseFloat(ft[2].replace(/,/g, ""));
        !(k > 0) ||
          k > 1e9 ||
          ((Z.__c = { s: kt, a: ft[1], z: ft[3], n: k, dec: (ft[2].split(".")[1] || "").length, cm: ft[2].indexOf(",") > -1 }),
          (Z.style.display = "block"),
          (Z.style.minWidth = Z.offsetWidth + "px"),
          (Z.textContent = ft[1] + "0" + ft[3]),
          xt.observe(Z));
      }
    }
  N ||
    l.addEventListener(
      "pointerdown",
      function ($) {
        var x = $.target.closest ? $.target.closest(".btn,.add") : null;
        if (x) {
          var q = x.getBoundingClientRect();
          (x.style.setProperty("--rx", $.clientX - q.left + "px"),
            x.style.setProperty("--ry", $.clientY - q.top + "px"),
            x.classList.remove("rp"),
            x.offsetWidth,
            x.classList.add("rp"),
            setTimeout(function () {
              x.classList.remove("rp");
            }, 600));
        }
      },
      { passive: !0 },
    );
  var w = l.querySelector(".hd"),
    O = !1;
  function U() {
    O = !1;
    var $ = E.scrollY || H.scrollTop;
    w && w.classList.toggle("sc", $ > 30);
  }
  if (
    (E.addEventListener(
      "scroll",
      function () {
        O || ((O = !0), requestAnimationFrame(U));
      },
      { passive: !0 },
    ),
    U(),
    "IntersectionObserver" in E)
  ) {
    var mt = l.querySelectorAll(".pill a,.tabs a"),
      et = new IntersectionObserver(
        function ($) {
          $.forEach(function (x) {
            if (x.isIntersecting)
              for (var q = "#" + x.target.id, P = 0; P < mt.length; P++) mt[P].classList.toggle("on", mt[P].getAttribute("href") === q);
          });
        },
        { rootMargin: "-45% 0px -50% 0px" },
      );
    ["top", "items", "book", "about", "contact"].forEach(function ($) {
      var x = l.getElementById($);
      x && et.observe(x);
    });
  }
  if (r.mv && !N && E.matchMedia && E.matchMedia("(pointer:fine)").matches) {
    var Q = l.querySelector(".hero");
    Q &&
      Q.addEventListener("mousemove", function ($) {
        var x = Q.getBoundingClientRect();
        (Q.style.setProperty("--mx", $.clientX - x.left + "px"), Q.style.setProperty("--my", $.clientY - x.top + "px"));
      });
    var L = null;
    l.addEventListener("mousemove", function ($) {
      var x = $.target.closest ? $.target.closest(".item.card") : null;
      if ((L && L !== x && ((L.style.transform = ""), (L = null)), !!x)) {
        L = x;
        var q = x.getBoundingClientRect(),
          P = ($.clientX - q.left) / q.width - 0.5,
          X = ($.clientY - q.top) / q.height - 0.5;
        x.style.transform =
          "perspective(900px) rotateX(" + (-X * 6).toFixed(2) + "deg) rotateY(" + (P * 6).toFixed(2) + "deg) translateY(-4px)";
      }
    });
  }
}
function siteBook(r) {
  var l = document,
    H = l.getElementById("site-data"),
    E = {};
  try {
    E = JSON.parse(H.textContent);
  } catch {}
  var N = E.items || [],
    d = E.book || null,
    b = !!E.quote,
    W = E.cur || "",
    tt = r.lb;
  if (!d && !b) return;
  var _ = d && d.tbl ? +d.tbl : 0,
    lt = { n: "__table", m: _ },
    ot = 5242880,
    at = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
  function vt(e) {
    var n = /^(\d{1,2}):(\d{2})$/.exec(String(e));
    return n ? +n[1] * 60 + +n[2] : 0;
  }
  d && ((d.fm = vt(d.from)), (d.tm = vt(d.to)));
  var ct,
    g,
    t,
    A = null,
    V = null,
    $t = 0,
    I = null,
    C = null;
  function Y() {
    return tt[l.documentElement.lang === "en" ? "en" : "ar"];
  }
  function c(e) {
    return String(e ?? "").replace(/[&<>"']/g, function (n) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[n];
    });
  }
  function y(e) {
    return String(e || "")
      .trim()
      .toLowerCase();
  }
  function G(e) {
    return (e < 10 ? "0" : "") + e;
  }
  function ut(e) {
    return G(Math.floor(e / 60)) + ":" + G(e % 60);
  }
  function dg(e) {
    return String(e ?? "")
      .replace(/[٠-٩]/g, function (o) {
        return String(o.charCodeAt(0) - 1632);
      })
      .replace(/[۰-۹]/g, function (o) {
        return String(o.charCodeAt(0) - 1776);
      });
  }
  function qt(e) {
    var n = String(e ?? "")
        .replace(/[٠-٩]/g, function (o) {
          return String(o.charCodeAt(0) - 1632);
        })
        .replace(/[۰-۹]/g, function (o) {
          return String(o.charCodeAt(0) - 1776);
        })
        .replace(/٫/g, ".")
        .replace(/[,٬]/g, ""),
      a = n.match(/[0-9]+([.][0-9]+)?/);
    return a ? parseFloat(a[0]) : NaN;
  }
  function it(e) {
    return e && W && /^[0-9.,٠-٩٫٬۰-۹]+$/.test(String(e)) ? e + " " + W : e;
  }
  function K(e, n) {
    return Math.round(Number(e) * 100) / 100 + (n || W ? " " + (n || W) : "");
  }
  function Tt(e) {
    for (var n = 0; n < N.length; n++) if (y(N[n].n) === y(e)) return N[n];
    return null;
  }
  function xt(e) {
    return e && e.m ? e.m : d ? d.step : 30;
  }
  function dt() {
    var e = t.svc;
    if (!e) return null;
    var n = qt(e.p);
    if (isNaN(n)) return null;
    var a = n;
    return (
      (e.o || []).forEach(function (o) {
        if (t.opts[y(o.n)]) {
          var f = qt(o.p);
          isNaN(f) || (a += f);
        }
      }),
      Math.round(a * 100) / 100
    );
  }
  function Z() {
    var e = [];
    return (
      ((t.svc && t.svc.o) || []).forEach(function (n) {
        t.opts[y(n.n)] && e.push(n.n);
      }),
      e
    );
  }
  function kt() {
    var e = { date: "", min: 0 };
    try {
      for (
        var n = new Intl.DateTimeFormat("en-CA", {
            timeZone: d.tz || "Africa/Tripoli",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
          }).formatToParts(new Date()),
          a = {},
          o = 0;
        o < n.length;
        o++
      )
        a[n[o].type] = n[o].value;
      ((e.date = a.year + "-" + a.month + "-" + a.day), (e.min = +a.hour * 60 + +a.minute));
    } catch {
      var f = new Date();
      ((e.date = f.getFullYear() + "-" + G(f.getMonth() + 1) + "-" + G(f.getDate())), (e.min = f.getHours() * 60 + f.getMinutes()));
    }
    return e;
  }
  function ft(e) {
    var n = /^(\d{4})-(\d{2})-(\d{2})$/.exec(e);
    return n ? [+n[1], +n[2], +n[3]] : null;
  }
  function k(e, n) {
    var a = ft(e),
      o = new Date(Date.UTC(a[0], a[1] - 1, a[2] + n));
    return o.getUTCFullYear() + "-" + G(o.getUTCMonth() + 1) + "-" + G(o.getUTCDate());
  }
  function w(e) {
    var n = ft(e);
    return new Date(Date.UTC(n[0], n[1] - 1, n[2])).getUTCDay();
  }
  function O(e, n) {
    var a = ft(e);
    if (!a) return e;
    try {
      return new Date(Date.UTC(a[0], a[1] - 1, a[2])).toLocaleDateString(
        l.documentElement.lang === "en" ? "en-GB" : "ar",
        n || { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" },
      );
    } catch {
      return e;
    }
  }
  function U() {
    var e = kt(),
      n = [],
      a = xt(t.svc),
      o,
      f;
    if (a > d.tm - d.fm) return n;
    for (o = 0; o <= d.ahead && n.length < 42; o++) {
      var p = k(e.date, o);
      if (!(d.days.indexOf(w(p)) < 0 || (d.off || []).indexOf(p) > -1)) {
        if (o === 0) {
          var B = !1;
          for (f = d.fm; f + a <= d.tm; f += d.step)
            if (f >= e.min + d.lead * 60) {
              B = !0;
              break;
            }
          if (!B) continue;
        }
        n.push(p);
      }
    }
    return n;
  }
  function mt(e) {
    for (var n = kt(), a = xt(t.svc), o = [], f = d.fm; f + a <= d.tm; f += d.step)
      o.push({ t: f, ok: !(e === n.date && f < n.min + d.lead * 60) });
    return o;
  }
  function et(e, n, a) {
    return e[(a ? "q_" : "s_") + n] || n;
  }
  function Q() {
    var e = window.__ibkAcct;
    return e && e.tok ? e : null;
  }
  function L(e) {
    window.__ibkAcctSet ? window.__ibkAcctSet(e) : (window.__ibkAcct = e && e.tok ? e : { tok: "", name: "", phone: "" });
  }
  function At() {
    C ||
      !window.__ibkBook ||
      (C = window
        .__ibkBook({ op: "info" })
        .then(function (e) {
          (e && e.ok && (I = e), g && t && v());
        })
        .catch(function () {
          C = null;
        }));
  }
  function $() {
    var e = [];
    return (
      !I ||
        _ ||
        !t.svc ||
        (I.staff || []).forEach(function (n) {
          for (var a = n.services || [], o = !a.length, f = 0; f < a.length; f++) y(a[f]) === y(t.svc.n) && (o = !0);
          o && e.push(n);
        }),
      e
    );
  }
  function x(e) {
    for (var n = (I && I.staff) || [], a = 0; a < n.length; a++) if (n[a].id === e) return n[a].name;
    return "";
  }
  function q() {
    g ||
      ((ct = l.createElement("div")),
      (ct.id = "bk-ov"),
      (ct.hidden = !0),
      (g = l.createElement("div")),
      (g.id = "bk"),
      g.setAttribute("role", "dialog"),
      g.setAttribute("aria-modal", "true"),
      g.setAttribute("aria-hidden", "true"),
      g.setAttribute("aria-labelledby", "bk-t"),
      (g.innerHTML =
        '<div class="bk-h"><h3 id="bk-t"></h3><button type="button" class="bk-x" data-a="close" aria-label="' + c(Y().close) + '">&times;</button></div><div class="bk-p"><i></i></div><div class="bk-b" id="bk-b"></div><div class="bk-f" id="bk-f"></div>'),
      l.body.appendChild(ct),
      l.body.appendChild(g),
      ct.addEventListener("click", nt),
      g.addEventListener("click", Xt),
      g.addEventListener("input", Rt),
      g.addEventListener("change", Rt),
      l.addEventListener("keydown", function (e) {
        if (g.classList.contains("on")) {
          if (e.key === "Escape") {
            nt();
            return;
          }
          if (e.key === "Tab") {
            var n = g.querySelectorAll("button:not([disabled]),input:not([disabled]),select,textarea,a[href]");
            if (!n.length) return;
            var a = n[0],
              o = n[n.length - 1];
            e.shiftKey && l.activeElement === a
              ? (e.preventDefault(), o.focus())
              : !e.shiftKey && l.activeElement === o && (e.preventDefault(), a.focus());
          }
        }
      }));
  }
  function P(e, n) {
    var a = n ? Tt(n) : null,
      o = Q();
    return {
      mode: e,
      step: 0,
      svc: _ && e === "book" ? lt : a || (N.length === 1 ? N[0] : null),
      opts: {},
      staff: "",
      party: 2,
      date: "",
      start: null,
      name: (o && o.name) || "",
      phone: (o && o.phone) || "",
      addr: "",
      note: "",
      details: "",
      err: "",
      busy: !1,
      slots: null,
      loading: !1,
      done: null,
      kind: "booking",
      no: "",
      res: null,
      inv: null,
      coupon: "",
      cp: null,
      cpErr: "",
      cpBusy: !1,
      files: [],
      up: "",
      view: "login",
      pw: "",
      ov: null,
    };
  }
  function X(e, n) {
    (q(),
      At(),
      (A = null),
      (t = P(e, n)),
      (V = l.activeElement),
      v(),
      (ct.hidden = !1),
      setTimeout(function () {
        (ct.classList.add("on"), g.classList.add("on"), g.setAttribute("aria-hidden", "false"), (l.body.style.overflow = "hidden"));
        var a = g.querySelector("input,select,textarea,.bk-opt,.bk-x");
        a && a.focus();
      }, 10));
  }
  function nt() {
    if (
      g &&
      (g.classList.remove("on"),
      ct.classList.remove("on"),
      g.setAttribute("aria-hidden", "true"),
      (l.body.style.overflow = ""),
      clearTimeout($t),
      ($t = setTimeout(function () {
        ct.hidden = !0;
      }, 350)),
      V && V.focus)
    )
      try {
        V.focus();
      } catch {}
  }
  function F() {
    var e = t.mode;
    return e === "book"
      ? _
        ? ["party", "date", "time", "you", "review", "done"]
        : $().length
          ? ["svc", "staff", "date", "time", "you", "review", "done"]
          : ["svc", "date", "time", "you", "review", "done"]
      : e === "quote"
        ? ["quote", "done"]
        : e === "acct"
          ? ["acct"]
          : ["track"];
  }
  function J(e) {
    ((t.step = e), (t.err = ""), v());
    var n = l.getElementById("bk-b");
    n && (n.scrollTop = 0);
    var a = g.querySelector("input,select,textarea");
    a && a.focus();
  }
  function zt() {
    ((A = t), (t = P("acct")), (t.view = Q() ? "over" : "login"), v(), t.view === "over" && Dt());
  }
  function j() {
    (A ? ((t = A), (A = null)) : (t = P("track")), v());
  }
  function wt(e, n, a, o, f) {
    return (
      '<div class="bk-opt' +
      (e ? " on" : "") +
      '" role="button" tabindex="0" ' +
      f +
      "><b>" +
      c(n) +
      (a ? "<small>" + c(a) + "</small>" : "") +
      "</b>" +
      (o ? "<span>" + c(o) + "</span>" : "") +
      "</div>"
    );
  }
  function s(e, n, a, o, f) {
    return (
      "<label for='" +
      e +
      "'>" +
      c(n) +
      "</label>" +
      (f === "ta"
        ? '<textarea id="' + e + '" data-f="' + e.slice(3) + '" rows="3" maxlength="1500">' + c(a) + "</textarea>"
        : '<input id="' +
          e +
          '" data-f="' +
          e.slice(3) +
          '" value="' +
          c(a) +
          '" maxlength="' +
          ((o && o.max) || 120) +
          '" ' +
          ((o && o.attr) || "") +
          ">")
    );
  }
  function u(e, n) {
    return (
      s("bk-name", e.name, t.name, { attr: 'autocomplete="name"' }) +
      s("bk-phone", e.phone, t.phone, { attr: 'type="tel" inputmode="tel" autocomplete="tel" dir="ltr"', max: 30 }) +
      (n ? s("bk-addr", e.addr, t.addr, { attr: 'autocomplete="street-address"', max: 300 }) : "")
    );
  }
  function h(e) {
    if (!I || !I.accounts || !window.__ibkBook) return "";
    var n = Q();
    return (
      '<p class="bk-acct">' +
      (n
        ? c(e.signed_as.replace("{n}", n.name || "")) +
          ' <button type="button" class="bk-lnk" data-a="acct">' +
          c(e.my_acct) +
          '</button> <button type="button" class="bk-lnk" data-a="out">' +
          c(e.logout) +
          "</button>"
        : '<button type="button" class="bk-lnk" data-a="acct">' + c(e.have_acct) + "</button>") +
      "</p>"
    );
  }
  function S(e) {
    var n = h(e) + "<h4>" + c(e.s_service) + "</h4>";
    (N.forEach(function (o) {
      n += wt(t.svc && y(t.svc.n) === y(o.n), o.n, o.m ? o.m + " " + e.min : "", o.p ? it(o.p) : "", 'data-svc="' + c(o.n) + '"');
    }),
      t.svc &&
        t.svc.o &&
        t.svc.o.length &&
        ((n += "<h4>" + c(e.s_opts) + "</h4>"),
        t.svc.o.forEach(function (o) {
          n += wt(!!t.opts[y(o.n)], o.n, "", o.p ? "+ " + it(o.p) : "", 'data-opt="' + c(o.n) + '"');
        })));
    var a = dt();
    return (a != null && (n += '<div class="bk-tot"><span>' + c(e.total) + "</span><b>" + c(a + (W ? " " + W : "")) + "</b></div>"), n);
  }
  function rt(e) {
    var n = (I && I.max_party) || 12;
    return (
      h(e) +
      "<h4>" +
      c(e.s_party) +
      '</h4><div class="bk-step"><button type="button" class="bk-c" data-a="pm" aria-label="' +
      c(e.fewer) +
      '"' +
      (t.party <= 1 ? " disabled" : "") +
      ">&minus;</button><b>" +
      t.party +
      '</b><button type="button" class="bk-c" data-a="pp" aria-label="' +
      c(e.more) +
      '"' +
      (t.party >= n ? " disabled" : "") +
      '>+</button></div><p class="bk-n">' +
      c(e.party_h.replace("{n}", n)) +
      "</p>"
    );
  }
  function z(e) {
    var n = "<h4>" + c(e.s_staff) + "</h4>" + wt(!t.staff, e.any_staff, e.any_staff_h, "", 'data-staff=""');
    return (
      $().forEach(function (a) {
        n += wt(t.staff === a.id, a.name, "", "", 'data-staff="' + c(a.id) + '"');
      }),
      n
    );
  }
  function M(e) {
    var n = U(),
      a = "<h4>" + c(e.s_date) + "</h4>";
    return n.length
      ? ((a += '<div class="bk-g">'),
        n.forEach(function (o) {
          a +=
            '<button type="button" class="bk-c' +
            (t.date === o ? " on" : "") +
            '" data-date="' +
            o +
            '"><small>' +
            c(O(o, { weekday: "short", timeZone: "UTC" })) +
            "</small><b>" +
            c(O(o, { day: "numeric", timeZone: "UTC" })) +
            "</b><small>" +
            c(O(o, { month: "short", timeZone: "UTC" })) +
            "</small></button>";
        }),
        a + "</div>")
      : a + '<p class="bk-n">' + c(e.none) + "</p>";
  }
  function gt(e) {
    var n = "<h4>" + c(e.s_time) + " · " + c(O(t.date, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })) + "</h4>";
    if (t.loading) {
      n += '<div class="bk-g bk-g2">';
      for (var a = 0; a < 12; a++) n += '<i class="bk-sk"></i>';
      return n + "</div>";
    }
    return t.slots
      ? t.slots.length
        ? ((n += '<div class="bk-g bk-g2">'),
          t.slots.forEach(function (o) {
            n +=
              '<button type="button" class="bk-c bk-t' +
              (t.start === o.t ? " on" : "") +
              (o.ok ? "" : " x") +
              '" data-t="' +
              o.t +
              '"' +
              (o.ok ? "" : ' disabled title="' + c(e.taken) + '"') +
              ">" +
              ut(o.t) +
              "</button>";
          }),
          (n += "</div>"),
          window.__ibkSlots || (n += '<p class="bk-n">' + c(e.preview) + "</p>"),
          n)
        : n + '<p class="bk-n">' + c(_ ? e.none_t : e.none) + "</p>"
      : n + '<p class="bk-n">' + c(e.e_net) + '</p><button type="button" class="btn o" data-a="reload">' + c(e.retry) + "</button>";
  }
  function ht() {
    var e = dt();
    return t.cp && e != null && t.cp.sub === e && t.cp.code === t.coupon.trim().toUpperCase() ? t.cp : null;
  }
  function jt(e) {
    var n = dt(),
      a = ht(),
      o = [];
    return (
      _ ? o.push([e.s_party, String(t.party)]) : o.push([e.s_service, t.svc.n + (Z().length ? " + " + Z().join("، ") : "")]),
      t.staff && o.push([e.s_staff, x(t.staff)]),
      o.push(
        [
          e.when,
          O(t.date, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) +
            " · " +
            ut(t.start) +
            " – " +
            ut(t.start + xt(t.svc)),
        ],
        [e.name, t.name],
        [e.phone, t.phone],
      ),
      t.addr && o.push([e.addr, t.addr]),
      t.note && o.push([e.note, t.note]),
      n != null &&
        (a
          ? (o.push([e.subtotal, K(n)]), o.push([e.discount, "− " + K(a.discount)]), o.push([e.total, K(a.total)]))
          : o.push([e.total, K(n)])),
      '<dl class="bk-sum">' +
        o
          .map(function (f) {
            return "<div><dt>" + c(f[0]) + "</dt><dd>" + c(f[1]) + "</dd></div>";
          })
          .join("") +
        "</dl>"
    );
  }
  function ne(e) {
    if (!I || !I.coupons || dt() == null || !window.__ibkBook) return "";
    var n = ht();
    return (
      '<label for="bk-coupon">' +
      c(e.coupon) +
      '</label><div class="bk-cp"><input id="bk-coupon" data-f="coupon" value="' +
      c(t.coupon) +
      '" maxlength="20" dir="ltr" autocapitalize="characters" autocomplete="off"><button type="button" class="btn o" data-a="cp"' +
      (t.cpBusy ? " disabled" : "") +
      ">" +
      c(e.apply) +
      "</button></div>" +
      (n ? '<p class="bk-ok">' + c(e.cp_ok.replace("{d}", K(n.discount))) + "</p>" : "") +
      (t.cpErr ? '<p class="bk-e">' + c(t.cpErr) + "</p>" : "")
    );
  }
  function Mt(e) {
    var n = t.mode === "quote",
      a = t.done && t.done.no,
      o = t.done && t.done.files;
    return (
      '<div class="bk-done"><div class="bk-ck"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg></div><h4>' +
      c(n ? e.done_q : _ ? e.done_t : e.done_b) +
      "</h4>" +
      (a ? '<p class="bk-no"><span>' + c(e.no) + '</span><b dir="ltr">#' + c(a) + "</b></p>" : "") +
      (t.done && t.done.resource ? '<p class="bk-n">' + c(e.s_staff) + ": " + c(t.done.resource) + "</p>" : "") +
      (t.done && t.done.discount > 0 ? '<p class="bk-ok">' + c(e.discount) + ": " + c(K(t.done.discount)) + "</p>" : "") +
      (o ? '<p class="bk-n">' + c(o.fail ? e.files_fail.replace("{n}", o.fail) : e.files_ok.replace("{n}", o.ok)) + "</p>" : "") +
      '<p class="bk-n">' +
      c(e.keep) +
      "</p></div>"
    );
  }
  function ae(e) {
    if (!I || !I.quote_files || !window.__ibkBook) return "";
    var n =
      '<label for="bk-file">' +
      c(e.files) +
      '</label><input type="file" id="bk-file" data-f="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf"><p class="bk-n">' +
      c(e.files_h) +
      "</p>";
    return (
      t.files.forEach(function (a, o) {
        n +=
          '<div class="bk-fl"><span dir="auto">' +
          c(a.name) +
          " · " +
          Math.max(1, Math.round(a.size / 1024)) +
          ' KB</span><button type="button" class="bk-lnk" data-a="rmf" data-i="' +
          o +
          '" aria-label="' +
          c(e.rmfile) +
          '">&times;</button></div>';
      }),
      n
    );
  }
  function Ut(e) {
    var n =
      h(e) +
      "<h4>" +
      c(e.t_quote) +
      "</h4><label for='bk-svc'>" +
      c(e.s_service) +
      '</label><select id="bk-svc" data-f="qsvc"><option value="">' +
      c(e.other) +
      "</option>";
    return (
      N.forEach(function (a) {
        n += '<option value="' + c(a.n) + '"' + (t.svc && y(t.svc.n) === y(a.n) ? " selected" : "") + ">" + c(a.n) + "</option>";
      }),
      (n += "</select>"),
      n + s("bk-details", e.details, t.details, null, "ta") + u(e, !0) + ae(e)
    );
  }
  function oe(e, n) {
    var a = n.prefix + "-" + Pt(n.no),
      o = Math.max(0, Math.round((Number(n.total) - Number(n.paid)) * 100) / 100),
      f = n.currency,
      p =
        '<div class="bk-inv" id="bk-inv"><div class="bk-rh"><b dir="ltr">' +
        c(a) +
        '</b><span class="bk-st s-' +
        c(n.status) +
        '">' +
        c(e["i_" + n.status] || n.status) +
        "</span></div><p>" +
        c(n.name || "") +
        " · " +
        c(O(String(n.issued).slice(0, 10), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })) +
        "</p><table class='bk-it'><tbody>";
    ((n.lines || []).forEach(function (R) {
      var st = qt(R.p),
        bt = +R.q || 1;
      p += "<tr><td>" + c(R.n) + (bt > 1 ? " × " + bt : "") + "</td><td>" + c(isNaN(st) ? R.p : K(st * bt, f)) + "</td></tr>";
    }),
      (p += "</tbody></table><dl class='bk-sum'>"));
    var B = [[e.subtotal, K(n.subtotal, f)]];
    return (
      Number(n.discount) > 0 && B.push([e.discount, "− " + K(n.discount, f)]),
      Number(n.tax_pct) > 0 && B.push([e.tax + " " + n.tax_pct + "%", K(n.tax, f)]),
      B.push([e.total, K(n.total, f)]),
      Number(n.paid) > 0 && B.push([e.paid, K(n.paid, f)]),
      n.status !== "void" && o > 0 && B.push([e.due, K(o, f)]),
      n.due && B.push([e.due_date, String(n.due).slice(0, 10)]),
      (p +=
        B.map(function (R) {
          return "<div><dt>" + c(R[0]) + "</dt><dd>" + c(R[1]) + "</dd></div>";
        }).join("") + "</dl>"),
      (n.payments || []).length &&
        ((p += "<h4>" + c(e.payments) + "</h4>"),
        n.payments.forEach(function (R) {
          p +=
            '<div class="bk-fl"><span>' +
            c(K(R.amount, f)) +
            " · " +
            c(e["m_" + R.method] || R.method) +
            "</span><small>" +
            c(String(R.at).slice(0, 10)) +
            "</small></div>";
        })),
      n.note && (p += "<p class='bk-n'>" + c(n.note) + "</p>"),
      n.pay_note && (p += "<p class='bk-n'>" + c(n.pay_note) + "</p>"),
      (p +=
        '<div class="bk-two">' +
        (n.pay_url && /^https:\/\//i.test(n.pay_url)
          ? '<a class="btn" href="' + c(n.pay_url) + '" target="_blank" rel="noopener noreferrer">' + c(e.pay_now) + "</a>"
          : "") +
        '<button type="button" class="btn o" data-a="print">' +
        c(e.print) +
        "</button></div></div>"),
      p
    );
  }
  function Pt(e) {
    for (var n = String(e); n.length < 4;) n = "0" + n;
    return n;
  }
  function ie(e, n) {
    var a =
      '<div class="bk-res"><div class="bk-rh"><b>#' +
      c(n.no) +
      "</b><span class='bk-st s-" +
      c(n.status) +
      "'>" +
      c(et(e, n.status, n.kind === "quote")) +
      "</span></div>";
    return (
      n.service && n.service !== "__table" && (a += "<p>" + c(n.service) + "</p>"),
      n.kind === "booking" &&
        n.date &&
        (a +=
          '<p dir="auto">' +
          c(O(String(n.date).slice(0, 10), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })) +
          " · " +
          ut(n.start) +
          " – " +
          ut(Math.min(1440, n.start + n.dur)) +
          "</p>"),
      n.party && (a += "<p><b>" + c(e.s_party) + ":</b> " + c(n.party) + "</p>"),
      n.resource && (a += "<p><b>" + c(e.s_staff) + ":</b> " + c(n.resource) + "</p>"),
      n.price != null &&
        (a += "<p><b>" + c(e.q_price) + ":</b> " + c(n.price + (n.currency ? " " + n.currency : W ? " " + W : "")) + "</p>"),
      Number(n.discount) > 0 && (a += "<p><b>" + c(e.discount) + ":</b> " + c(K(n.discount, n.currency)) + "</p>"),
      n.eta && (a += "<p><b>" + c(e.q_eta) + ":</b> " + c(n.eta) + "</p>"),
      n.reply && (a += "<p><b>" + c(e.q_msg) + ":</b> " + c(n.reply) + "</p>"),
      n.files && (a += "<p><b>" + c(e.files) + ":</b> " + c(n.files) + "</p>"),
      n.kind === "quote" &&
        n.status === "quoted" &&
        (a +=
          '<div class="bk-two"><button type="button" class="btn" data-a="accept">' +
          c(e.accept) +
          '</button><button type="button" class="btn o" data-a="reject">' +
          c(e.reject) +
          "</button></div>"),
      n.invoice &&
        (a +=
          '<div class="bk-two"><button type="button" class="btn o" data-a="inv" data-no="' +
          c(n.invoice.no) +
          '">' +
          c(e.view_inv) +
          " " +
          c(n.invoice.prefix + "-" + Pt(n.invoice.no)) +
          "</button></div>"),
      a + "</div>"
    );
  }
  function re(e) {
    var n =
      h(e) +
      "<h4>" +
      c(e.t_track) +
      '</h4><label for="bk-kind">' +
      c(e.kind) +
      '</label><select id="bk-kind" data-f="kind"><option value="booking"' +
      (t.kind === "booking" ? " selected" : "") +
      ">" +
      c(_ ? e.k_table : e.k_book) +
      "</option>" +
      (b ? '<option value="quote"' + (t.kind === "quote" ? " selected" : "") + ">" + c(e.k_quote) + "</option>" : "") +
      '<option value="invoice"' +
      (t.kind === "invoice" ? " selected" : "") +
      ">" +
      c(e.k_inv) +
      "</option></select>" +
      s("bk-no", e.no, t.no, { attr: 'inputmode="numeric" dir="ltr"', max: 12 }) +
      s("bk-phone", e.phone, t.phone, { attr: 'type="tel" inputmode="tel" dir="ltr"', max: 30 });
    return (t.inv ? (n += oe(e, t.inv)) : t.res && (n += ie(e, t.res)), n);
  }
  function It(e) {
    var n = t.view,
      a = "<h4>" + c(e[n === "signup" ? "t_signup" : n === "over" ? "t_acct" : n === "del" ? "t_del" : "t_login"]) + "</h4>";
    if (n === "login" || n === "signup")
      return (
        n === "signup" && (a += s("bk-name", e.name, t.name, { attr: 'autocomplete="name"' })),
        (a +=
          s("bk-phone", e.phone, t.phone, { attr: 'type="tel" inputmode="tel" autocomplete="tel" dir="ltr"', max: 30 }) +
          s("bk-pw", e.password, t.pw, {
            attr: 'type="password" autocomplete="' + (n === "signup" ? "new" : "current") + '-password" dir="ltr"',
            max: 72,
          })),
        (a +=
          '<p class="bk-n">' +
          c(n === "signup" ? e.signup_h : e.login_h) +
          '</p><button type="button" class="bk-lnk" data-a="' +
          (n === "signup" ? "tologin" : "tosignup") +
          '">' +
          c(n === "signup" ? e.to_login : e.to_signup) +
          "</button>"),
        a
      );
    if (n === "del")
      return (
        a +
        '<p class="bk-n">' +
        c(e.del_h) +
        "</p>" +
        s("bk-pw", e.password, t.pw, { attr: 'type="password" autocomplete="current-password" dir="ltr"', max: 72 })
      );
    var o = t.ov;
    if (!o) return a + '<div class="bk-g bk-g2"><i class="bk-sk"></i><i class="bk-sk"></i></div>';
    a += '<p class="bk-n"><b>' + c(o.customer.name) + '</b> · <span dir="ltr">' + c(o.customer.phone) + "</span></p>";
    function f(p, B, R) {
      if (!B || !B.length) return "";
      var st = "<h4>" + c(p) + "</h4>";
      return (
        B.forEach(function (bt) {
          st += R(bt);
        }),
        st
      );
    }
    return (
      (a += f(_ ? e.k_table : e.k_book, o.bookings, function (p) {
        return wt(
          !1,
          "#" + p.no + (p.service && p.service !== "__table" ? " · " + p.service : ""),
          O(String(p.date).slice(0, 10), { day: "numeric", month: "short", timeZone: "UTC" }) + " " + ut(p.start),
          et(e, p.status),
          'data-open="booking:' + p.no + '"',
        );
      })),
      (a += f(e.k_quote, o.quotes, function (p) {
        return wt(!1, "#" + p.no + (p.service ? " · " + p.service : ""), "", et(e, p.status, !0), 'data-open="quote:' + p.no + '"');
      })),
      (a += f(e.k_order, o.orders, function (p) {
        return wt(
          !1,
          "#" + p.no,
          (p.items || [])
            .map(function (B) {
              return B.n + " × " + B.q;
            })
            .join("، "),
          K(p.total, p.currency) + " · " + (e["o_" + p.status] || p.status),
          "",
        );
      })),
      (a += f(e.k_inv, o.invoices, function (p) {
        return wt(
          !1,
          p.prefix + "-" + Pt(p.no),
          K(p.total, p.currency) + " · " + (e["i_" + p.status] || p.status),
          "",
          'data-open="invoice:' + p.no + '"',
        );
      })),
      o.bookings.length + o.quotes.length + o.orders.length + o.invoices.length || (a += '<p class="bk-n">' + c(e.acct_empty) + "</p>"),
      a + '<p class="bk-n">' + c(e.acct_note) + '</p><button type="button" class="bk-lnk" data-a="todel">' + c(e.del_acct) + "</button>"
    );
  }
  function se(e) {
    var n = F()[t.step],
      a = "";
    function o(R, st, bt, Et) {
      return (
        '<button type="button" class="btn' +
        (bt ? " " + bt : "") +
        '" data-a="' +
        R +
        '"' +
        (Et ? " disabled" : "") +
        ">" +
        c(st) +
        "</button>"
      );
    }
    if (t.mode === "book")
      if (n === "svc") a = o("next", e.next, "", !t.svc);
      else if (n === "party" || n === "staff") a = n === "party" ? o("next", e.next) : o("back", e.back, "o") + o("next", e.next);
      else if (n === "date") a = o("back", e.back, "o") + o("next", e.next, "", !t.date);
      else if (n === "time") a = o("back", e.back, "o") + o("next", e.next, "", t.start == null);
      else if (n === "you") a = o("back", e.back, "o") + o("next", e.next);
      else if (n === "review") {
        var f = !!window.__ibkBook,
          p = r.wa;
        a =
          o("back", e.back, "o") +
          (f
            ? o("send", t.busy ? e.sending : _ ? e.confirm_t : e.confirm, "", t.busy)
            : p
              ? o("wa", e.wa_send, "")
              : o("send", e.confirm, "", !0));
      } else a = o("close", e.close, "");
    else if (t.mode === "quote") a = n === "done" ? o("close", e.close, "") : o("sendq", t.busy ? t.up || e.sending : e.submit, "", t.busy);
    else if (t.mode === "acct") {
      var B = t.view;
      a =
        B === "login"
          ? o("back", e.back, "o") + o("login", t.busy ? e.sending : e.login, "", t.busy)
          : B === "signup"
            ? o("back", e.back, "o") + o("signup", t.busy ? e.sending : e.signup, "", t.busy)
            : B === "del"
              ? o("tover", e.back, "o") + o("delacct", t.busy ? e.sending : e.del_acct, "", t.busy)
              : o("back", e.back, "o") + o("out", e.logout, "o");
    } else a = o("find", t.busy ? e.sending : e.find, "", t.busy);
    return a;
  }
  function v() {
    if (g) {
      var e = Y(),
        n = F()[t.step],
        a = l.getElementById("bk-b"),
        o = l.getElementById("bk-f"),
        f = "",
        p = F().length;
      ((l.getElementById("bk-t").textContent =
        t.mode === "book" ? (_ ? e.t_table : e.t_book) : t.mode === "quote" ? e.t_quote : t.mode === "acct" ? e.t_acct : e.t_track),
        (g.querySelector(".bk-p i").style.width =
          (t.mode === "book" ? Math.round(((t.step + 1) * 100) / p) : t.mode === "quote" ? (t.step ? 100 : 50) : 100) + "%"),
        t.mode === "book"
          ? (f =
              n === "svc"
                ? S(e)
                : n === "party"
                  ? rt(e)
                  : n === "staff"
                    ? z(e)
                    : n === "date"
                      ? M(e)
                      : n === "time"
                        ? gt(e)
                        : n === "you"
                          ? h(e) + "<h4>" + c(e.s_you) + "</h4>" + u(e, !_) + s("bk-note", e.note, t.note, null, "ta")
                          : n === "review"
                            ? "<h4>" +
                              c(e.s_review) +
                              "</h4>" +
                              jt(e) +
                              ne(e) +
                              (window.__ibkBook ? "" : '<p class="bk-n">' + c(e.preview) + "</p>")
                            : Mt(e))
          : t.mode === "quote"
            ? (f = n === "quote" ? Ut(e) : Mt(e))
            : t.mode === "acct"
              ? (f = It(e))
              : (f = re(e)),
        (a.className = "bk-b"),
        a.offsetWidth,
        (a.className = "bk-b bk-in"),
        (a.innerHTML = f + (t.err ? '<p class="bk-e" role="alert">' + c(t.err) + "</p>" : "")),
        (o.innerHTML = se(e)));
    }
  }
  function Lt() {
    if (((t.loading = !0), (t.slots = null), v(), !window.__ibkSlots)) {
      ((t.slots = mt(t.date)), (t.loading = !1), v());
      return;
    }
    var e = t.date;
    window
      .__ibkSlots(t.date, t.svc.n, t.staff, _ ? t.party : 0)
      .then(function (n) {
        t.date === e && ((t.loading = !1), (t.slots = n && n.slots ? n.slots : null), t.slots || (t.err = _t(n && n.error)), v());
      })
      .catch(function () {
        ((t.loading = !1), (t.slots = null), v());
      });
  }
  function _t(e) {
    var n = Y(),
      a = String(e || "");
    return a === "slot_taken" || a === "slot_unavailable"
      ? n.e_slot
      : a === "rate_limited"
        ? n.e_rate
        : a === "bad_name"
          ? n.e_name
          : a === "bad_phone"
            ? n.e_phone
            : a === "bad_details"
              ? n.e_details
              : a === "booking_off" || a === "quote_off" || a === "site_not_published" || a === "accounts_off" || a === "files_off"
                ? n.e_off
                : a === "not_found"
                  ? n.nf
                  : a === "not_open"
                    ? n.e_open
                    : a === "session_expired"
                      ? n.e_sess
                      : a === "bad_credentials"
                        ? n.e_cred
                        : a === "locked"
                          ? n.e_lock
                          : a === "phone_taken"
                            ? n.e_taken
                            : a === "bad_password"
                              ? n.e_pw
                              : a === "bad_party"
                                ? n.e_party
                                : a === "too_big"
                                  ? n.e_big
                                  : a === "bad_type" || a === "bad_file"
                                    ? n.e_type
                                    : a === "too_many"
                                      ? n.e_many
                                      : a.indexOf("coupon_") === 0
                                        ? n["e_" + a] || n.e_coupon
                                        : n.e_gen;
  }
  function Wt(e) {
    var n = t.phone.replace(/\D/g, "");
    return t.name.trim().length < 2
      ? e.e_name
      : !/^[+\d][\d\s()+-]*$/.test(t.phone.trim()) || n.length < 7 || n.length > 15
        ? e.e_phone
        : "";
  }
  function Nt(e, n, a, o, f, p, B) {
    if (o >= a.length) {
      B(f, p);
      return;
    }
    var R = a[o];
    ((t.up = Y()
      .uploading.replace("{i}", o + 1)
      .replace("{n}", a.length)),
      v(),
      window
        .__ibkBook({ op: "attach", no: e, phone: n, name: R.name, mime: R.type, size: R.size })
        .then(function (st) {
          if (!(st && st.ok && st.url)) throw 0;
          var bt = new FormData();
          return (
            bt.append("cacheControl", "3600"),
            bt.append("", R),
            fetch(st.url, { method: "PUT", body: bt })
              .then(function (Et) {
                if (!Et.ok) throw 0;
                return window.__ibkBook({ op: "attach_done", path: st.path });
              })
              .then(function (Et) {
                if (!(Et && Et.ok)) throw 0;
              })
          );
        })
        .then(
          function () {
            Nt(e, n, a, o + 1, f + 1, p, B);
          },
          function () {
            Nt(e, n, a, o + 1, f, p + 1, B);
          },
        ));
  }
  function Ht(e, n) {
    var a = Y();
    ((t.busy = !0),
      (t.err = ""),
      v(),
      window
        .__ibkBook(e)
        .then(function (o) {
          if (o && o.ok) {
            var f = n ? o.quote_no : o.booking_no,
              p = function (R) {
                ((t.busy = !1),
                  (t.up = ""),
                  (t.done = { no: f, resource: o.resource || "", discount: Number(o.discount) || 0, files: R }),
                  (t.step = F().length - 1),
                  (t.err = ""),
                  v());
              };
            if (n && t.files.length && window.__ibkBook) {
              Nt(f, e.phone, t.files.slice(), 0, 0, 0, function (R, st) {
                p({ ok: R, fail: st });
              });
              return;
            }
            p(null);
            return;
          }
          t.busy = !1;
          var B = o && o.error;
          if (((t.err = _t(B)), B === "session_expired" && L(null), B === "slot_taken" || B === "slot_unavailable")) {
            ((t.start = null), (t.step = F().indexOf("time")), (t.slots = null), v(), Lt());
            return;
          }
          v();
        })
        .catch(function () {
          ((t.busy = !1), (t.err = a.e_net), v());
        }));
  }
  function Yt() {
    var e = Y(),
      n = dt(),
      a =
        e.wa_hello +
        `
• ` +
        (_ ? e.s_party + ": " + t.party : t.svc.n + (Z().length ? " + " + Z().join(", ") : "")) +
        `
• ` +
        t.date +
        " " +
        ut(t.start) +
        `
• ` +
        e.name +
        ": " +
        t.name +
        `
• ` +
        e.phone +
        ": " +
        t.phone;
    return (
      t.addr &&
        (a +=
          `
• ` +
          e.addr +
          ": " +
          t.addr),
      t.note &&
        (a +=
          `
• ` +
          e.note +
          ": " +
          t.note),
      n != null &&
        (a +=
          `
• ` +
          e.total +
          ": " +
          n +
          (W ? " " + W : "")),
      a
    );
  }
  function Ot() {
    var e = Y(),
      n = parseInt(t.no, 10);
    if (((t.err = ""), (t.res = null), (t.inv = null), !window.__ibkBook)) {
      ((t.err = e.e_off), v());
      return;
    }
    if (!(n > 0)) {
      ((t.err = e.nf), v());
      return;
    }
    ((t.busy = !0), v());
    var a = t.kind === "invoice" ? { op: "invoice", no: n, phone: t.phone } : { op: "lookup", kind: t.kind, no: n, phone: t.phone };
    window
      .__ibkBook(a)
      .then(function (o) {
        ((t.busy = !1),
          o && o.ok && o.request ? (t.res = o.request) : o && o.ok && o.invoice ? (t.inv = o.invoice) : (t.err = _t(o && o.error)),
          v());
      })
      .catch(function () {
        ((t.busy = !1), (t.err = e.e_net), v());
      });
  }
  function Dt() {
    window
      .__ibkBook({ op: "overview" })
      .then(function (e) {
        e && e.ok
          ? ((t.ov = e), v())
          : (e && e.error === "session_expired" && L(null), (t.view = "login"), (t.err = _t(e && e.error)), v());
      })
      .catch(function () {
        ((t.err = Y().e_net), v());
      });
  }
  function Kt(e) {
    var n = e.customer || {};
    (L({ tok: e.token, name: n.name || "", phone: n.phone || "" }),
      (t.name = n.name || t.name),
      (t.phone = n.phone || t.phone),
      (t.pw = ""),
      (t.view = "over"),
      (t.ov = null),
      (t.err = ""),
      v(),
      Dt());
  }
  function Zt(e) {
    var n = Y(),
      a = t.phone.replace(/\D/g, "");
    if (((t.err = ""), e === "signup" && t.name.trim().length < 2)) {
      ((t.err = n.e_name), v());
      return;
    }
    if (a.length < 7 || a.length > 15) {
      ((t.err = n.e_phone), v());
      return;
    }
    if (t.pw.length < 8) {
      ((t.err = n.e_pw), v());
      return;
    }
    ((t.busy = !0),
      v(),
      window
        .__ibkBook({ op: e, name: t.name.trim(), phone: t.phone.trim(), password: t.pw })
        .then(function (o) {
          ((t.busy = !1), o && o.ok && o.token ? Kt(o) : ((t.err = _t(o && o.error)), v()));
        })
        .catch(function () {
          ((t.busy = !1), (t.err = n.e_net), v());
        }));
  }
  function ce() {
    var e = Y(),
      n = t.coupon.trim().toUpperCase(),
      a = dt();
    if (((t.cpErr = ""), (t.cp = null), !n || a == null || !window.__ibkBook)) {
      v();
      return;
    }
    ((t.cpBusy = !0),
      v(),
      window
        .__ibkBook({ op: "coupon", scope: "bookings", service: t.svc.n, options: Z(), code: n, phone: t.phone.trim() })
        .then(function (o) {
          ((t.cpBusy = !1),
            o && o.ok ? (t.cp = { code: n, sub: a, discount: o.discount, total: o.total }) : (t.cpErr = _t(o && o.error)),
            v());
        })
        .catch(function () {
          ((t.cpBusy = !1), (t.cpErr = e.e_net), v());
        }));
  }
  function Rt(e) {
    var n = e.target,
      a = n.getAttribute && n.getAttribute("data-f");
    if (a && !(a === "file" && e.type !== "change") && !(a === "file" && e.type !== "change")) {
      if (a === "name") t.name = n.value;
      else if (a === "phone") t.phone = dg(n.value);
      else if (a === "addr") t.addr = n.value;
      else if (a === "note") t.note = n.value;
      else if (a === "details") t.details = n.value;
      else if (a === "no") t.no = dg(n.value);
      else if (a === "kind") ((t.kind = n.value), (t.res = null), (t.inv = null));
      else if (a === "qsvc") t.svc = Tt(n.value);
      else if (a === "pw") t.pw = n.value;
      else if (a === "coupon") ((t.coupon = n.value), (t.cpErr = ""));
      else if (a === "file") {
        var o = Y(),
          f = n.files || [],
          p,
          B;
        for (t.err = "", p = 0; p < f.length; p++) {
          if (((B = f[p]), t.files.length >= 3)) {
            t.err = o.e_many;
            break;
          }
          if (at.indexOf(B.type) < 0) {
            t.err = o.e_type;
            continue;
          }
          if (B.size < 1 || B.size > ot) {
            t.err = o.e_big;
            continue;
          }
          t.files.push(B);
        }
        v();
      }
    }
  }
  function Xt(e) {
    var n = e.target,
      a = Y(),
      o = n.closest("[data-a]"),
      f;
    if (o) {
      var p = o.getAttribute("data-a");
      if (p === "close") nt();
      else if (p === "back") t.mode === "acct" ? j() : J(Math.max(0, t.step - 1));
      else if (p === "next") {
        var B = F()[t.step];
        if (B === "svc") {
          if (!t.svc) return;
          J(t.step + 1);
        } else if (B === "party") J(t.step + 1);
        else if (B === "staff") J(t.step + 1);
        else if (B === "date") {
          if (!t.date) return;
          ((t.start = null), J(t.step + 1), Lt());
        } else if (B === "time") {
          if (t.start == null) return;
          var R = Q();
          (R && !t.name && ((t.name = R.name || ""), (t.phone = R.phone || "")), J(t.step + 1));
        } else if (B === "you") {
          var st = Wt(a);
          if (st) {
            ((t.err = st), v());
            return;
          }
          J(t.step + 1);
        }
      } else if (p === "reload") Lt();
      else if (p === "pm") t.party > 1 && (t.party--, v());
      else if (p === "pp") {
        var bt = (I && I.max_party) || 12;
        t.party < bt && (t.party++, v());
      } else if (p === "cp") ce();
      else if (p === "rmf") (t.files.splice(parseInt(o.getAttribute("data-i"), 10) || 0, 1), v());
      else if (p === "send") {
        if (!window.__ibkBook || t.busy) return;
        var Et = ht();
        Ht(
          {
            op: "book",
            service: t.svc.n,
            options: Z(),
            date: t.date,
            start: t.start,
            name: t.name.trim(),
            phone: t.phone.trim(),
            address: t.addr.trim(),
            note: t.note.trim(),
            staff: t.staff || void 0,
            party: _ ? t.party : void 0,
            coupon: Et ? Et.code : void 0,
          },
          !1,
        );
      } else if (p === "wa") {
        var de = "https://wa.me/" + r.wa + "?text=" + encodeURIComponent(Yt());
        window.open(de, "_blank", "noopener");
      } else if (p === "sendq") {
        var Vt = t.details.trim().length < 5 ? a.e_details : Wt(a);
        if (Vt) {
          ((t.err = Vt), v());
          return;
        }
        if (!window.__ibkBook) {
          ((t.err = a.e_off), v());
          return;
        }
        Ht(
          {
            op: "quote",
            service: t.svc ? t.svc.n : "",
            details: t.details.trim(),
            name: t.name.trim(),
            phone: t.phone.trim(),
            address: t.addr.trim(),
          },
          !0,
        );
      } else if (p === "find") t.busy || Ot();
      else if (p === "inv") ((t.kind = "invoice"), (t.no = o.getAttribute("data-no")), (t.res = null), Ot());
      else if (p === "print")
        try {
          window.print();
        } catch {}
      else if (p === "acct") zt();
      else if (p === "out") {
        var le = Q();
        if (le)
          try {
            window.__ibkBook({ op: "logout" });
          } catch {}
        (L(null), t.mode === "acct" && ((t.view = "login"), (t.ov = null), (t.pw = "")), v());
      } else if (p === "tosignup") ((t.view = "signup"), (t.err = ""), v());
      else if (p === "tologin") ((t.view = "login"), (t.err = ""), v());
      else if (p === "login" || p === "signup") t.busy || Zt(p);
      else if (p === "todel") ((t.view = "del"), (t.pw = ""), (t.err = ""), v());
      else if (p === "tover") ((t.view = "over"), (t.pw = ""), (t.err = ""), v());
      else if (p === "delacct") {
        if (t.busy || t.pw.length < 8) {
          t.pw.length < 8 && ((t.err = a.e_pw), v());
          return;
        }
        ((t.busy = !0),
          v(),
          window
            .__ibkBook({ op: "delete_account", password: t.pw })
            .then(function (St) {
              ((t.busy = !1),
                St && St.ok
                  ? (L(null), (t.view = "login"), (t.ov = null), (t.pw = ""), (t.name = ""), (t.phone = ""), (t.err = ""), v())
                  : ((t.err = _t(St && St.error)), v()));
            })
            .catch(function () {
              ((t.busy = !1), (t.err = a.e_net), v());
            }));
      } else if (p === "accept" || p === "reject") {
        if (!window.__ibkBook || !t.res) return;
        var Gt = p === "accept";
        ((t.busy = !0),
          v(),
          window
            .__ibkBook({ op: "respond", no: t.res.no, phone: t.phone, accept: Gt })
            .then(function (St) {
              ((t.busy = !1), St && St.ok ? Ot() : ((t.err = _t(St && St.error)), v()));
            })
            .catch(function () {
              ((t.busy = !1), (t.err = a.e_net), v());
            }));
      }
      return;
    }
    if (((f = n.closest("[data-svc]")), f)) {
      ((t.svc = Tt(f.getAttribute("data-svc"))), (t.opts = {}), (t.staff = ""), (t.cp = null), (t.err = ""), v());
      return;
    }
    if (((f = n.closest("[data-opt]")), f)) {
      var Qt = y(f.getAttribute("data-opt"));
      ((t.opts[Qt] = !t.opts[Qt]), (t.cp = null), v());
      return;
    }
    if (((f = n.closest("[data-staff]")), f)) {
      ((t.staff = f.getAttribute("data-staff")), v());
      return;
    }
    if (((f = n.closest("[data-open]")), f)) {
      var te = f.getAttribute("data-open").split(":"),
        Ft = Q();
      ((t = P("track")), (t.kind = te[0]), (t.no = te[1]), (t.phone = (Ft && Ft.phone) || ""), (A = null), Ot());
      return;
    }
    if (((f = n.closest("[data-date]")), f)) {
      ((t.date = f.getAttribute("data-date")), (t.start = null), v());
      return;
    }
    ((f = n.closest("[data-t]")), f && !f.disabled && ((t.start = parseInt(f.getAttribute("data-t"), 10)), (t.err = ""), v()));
  }
  ((g = null),
    l.addEventListener("click", function (e) {
      var n = e.target.closest ? e.target.closest("[data-bk]") : null;
      if (!(!n || (g && g.contains(n)))) {
        e.preventDefault();
        var a = n.getAttribute("data-bk");
        (a === "book" && !d && (a = "quote"), X(a, n.getAttribute("data-n") || ""));
      }
    }),
    l.addEventListener("keydown", function (e) {
      if (!(e.key !== "Enter" && e.key !== " ")) {
        var n = e.target.closest ? e.target.closest(".bk-opt") : null;
        n && g && g.contains(n) && (e.preventDefault(), n.click());
      }
    }));
  var Jt = window.__draw;
  window.__draw = function () {
    (Jt && Jt(), g && g.classList.contains("on") && v());
  };
}
__ibkOK("gen");
