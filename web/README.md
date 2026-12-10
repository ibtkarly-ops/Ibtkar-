# ابتكار — الواجهة الجديدة (`web/`)

إعادة بناء واجهة المنصة (النسخة v20). المصدر هنا مقروء وغير مُصغَّر؛ الناتج مجلد جاهز للنشر + ملف zip بنفس هيكل `ibtikar-deploy-v19.zip`.

> المجلد `public/` في جذر المستودع هو الواجهة **القديمة** (v13–v19: حزم مُصغَّرة + طبقات ترقيع). لم يُعدَّل. للنشر من هنا غيّر `assets.directory` في `wrangler.jsonc` إلى `./web/dist` بعد `npm run build`، أو ارفع `web/ibtikar-deploy-v20.zip`.

## الأوامر

```bash
cd web
npm install
npm run build        # -> dist/ و ibtikar-deploy-v20.zip   (node scripts/build.mjs --no-zip لتخطي الـ zip)
npm run serve        # خادم محلي لـ dist/ مع SPA fallback (منفذ 8080، --port لتغييره)
npm test             # nav + routes + site + perf على Chromium مع Supabase وهمي (يحتاج `npm i -D playwright` أو PLAYWRIGHT_MODULE)
npm run prerender    # يعيد توليد src/prerender/hero.html (أول شاشة للصفحة الرئيسية) ثم أعد npm run build
```

## البنية

| المسار | المحتوى |
|---|---|
| `src/index.html` | قالب الصفحة (`{{CSS}} {{CORE}} {{BOOT}} {{HERO}}`) |
| `src/js/boot-inline.js` | سكربت صغير داخل `<head>`: الثيم/اللغة/تلميح الجلسة قبل أول رسم |
| `src/js/kernel/` | **النواة الجديدة**: `ui.js` (تحميل الأجزاء، toast، overlays) · `shell.js` (الإطار الثابت: شريط علوي، قائمة، شريط سفلي) · `nav.js` (الراوتر، الرجوع، الانتقالات، السحب من الحافة) · `boot.js` |
| `src/js/views/public.js` | الصفحة الرئيسية والباقات |
| `src/legacy/*.js` | منطق الصفحات من v19 (core, dash, admin, gen, ux, en) بصيغة مقروءة — **منقول لا مُعاد كتابته**: الاستعلامات، الصلاحيات، المعالجات |
| `src/css/` | `tokens` (متغيرات) · `base` · `shell` · `public` · `app` · `motion` · `ported` (قواعد قديمة لصفحات لم يُعاد تصميمها بعد — **تُعدَّل يدوياً الآن**، لم تعد مولَّدة) |
| `src/static/` | الـ worker و`_headers` و`_routes.json` والأيقونات وصفحات `/c/*` |
| `scripts/build.mjs` | esbuild (transform لا bundle: الأسماء العامة محفوظة كما في الكود القديم)، أجزاء lazy بتجزئة المحتوى، تحويل الأسماء المنطقية للأصول |

### كيف يعمل التنقل
- الإطار (الشريط العلوي/الجانبي/السفلي) يُبنى مرة واحدة لكل وضع (`pub` / `app`)، ويتبدّل `#v` فقط.
- زر الرجوع يظهر في **كل** صفحة داخلية (الجذور: `#/` و`#/app` و`#/admin`). الرجوع = `history.back()` إن كان للمستخدم تاريخ داخل التطبيق، وإلا ينتقل لصفحة الأب بـ `location.replace` (لا يتراكم التاريخ).
- القوائم والأدراج تدفع عنصراً في التاريخ فيغلقها زر الرجوع. السحب من حافة الشاشة = رجوع.
- الصفحات المزارة تُرسم فوراً من ذاكرة مؤقتة (3 دقائق) ثم تُحدَّث بصمت؛ الهيكل العظمي يظهر بعد 90ms فقط، وشريط التقدم بعد 250ms.
- الحركة: `transform` و`opacity` فقط، بلا blur/backdrop-filter، وتحترم `prefers-reduced-motion`.

## الخدمات الإضافية
- **الباركود (QR):** تبويب جديد في صفحة كل موقع (`#/app/site/<id>/qr`): رمز QR لعنوان الموقع المنشور، وبطاقة جاهزة للطباعة أو التنزيل PNG. الكود في `src/js/views/services.js`، ويعمل بدون خادم.
- **دومين وإيميل (الدفع أولاً):** صفحة العميل `#/app/services` وقائمة الإدارة `#/admin/services`. العميل يدفع **سعر الطلب فقط** (دومين 40، إيميل 10) بتحويل مصرفي على نفس حساب الاشتراكات: ينشئ الطلب، يرى المبلغ المطلوب وبيانات الحساب، يرفع صورة الواصل إلى الحاوية الخاصة `payment-receipts`، وتصل الإدارة إشعاراً. لا تنفيذ قبل أن تؤكد الإدارة وصول الحوالة. الدورة: `awaiting_payment` ← `receipt_sent` ← `in_progress` ← `done` (أو `rejected` / `cancelled`). كل الانتقالات عبر دوال قاعدة بيانات (`service_request_receipt` و`service_request_cancel` و`service_request_review`) ولا توجد سياسة UPDATE على الجدول، وقيد في القاعدة يمنع `in_progress` و`done` بدون `paid_at`. الأسعار في `platform_settings` (`public.price_domain`, `public.price_email`) وتُنسخ على كل طلب وقت إنشائه بواسطة trigger، فلا يستطيع العميل تحديد السعر. استرجاع المبلغ عند رفض طلب مدفوع يتم يدوياً. **تحتاج هذه الصفحة تشغيل** `supabase/migrations/20261208000000_service_requests.sql` على قاعدة البيانات أولاً (لم يُطبَّق من هنا؛ جُرّب على Postgres محلي مؤقت: 38 فحصاً).
- **ختمات (`khatm.ibtkar.ly`):** بطاقة خدمة في الصفحة الرئيسية ولوحة العميل تفتح الرابط في تبويب جديد. مخفية عن العملاء والزوار حتى تضبط `الإعدادات > الخدمات > ختمات` على «ظاهرة للجميع» (المفتاح `public.svc_khatm`)، والإدارة تراها دائماً.
- **إشعارات الخلفية (Web Push):** بطاقة «الإشعارات» في `#/app/settings`: العميل يفعّلها لجهازه وتصله كل إشعارات المنصة (دفع، تأكيد واصل، رد الإدارة…) ولو كان الموقع مغلقاً. المسار: إدخال صف في `notifications` ← trigger `notifications_push_trg` ← `pg_net` ← الدالة `push-send` ← خدمة الدفع في المتصفح ← `sw.js`. الإدخال في `notifications` لا يتعطل أبداً إن فشل الإرسال. الأجهزة تُحفظ في `push_subscriptions` (حتى 10 لكل مستخدم، وتُحذف عند 404/410 أو بعد 8 فشلات). **غير مفعّلة حتى تنفّذ هذي الخطوات (لم يُنفَّذ منها شيء من هنا):**
  1. تطبيق `supabase/migrations/20261209000000_push_notifications.sql`.
  2. توليد مفاتيح VAPID (`npx web-push generate-vapid-keys`) وحفظ `VAPID_PUBLIC_KEY` و`VAPID_PRIVATE_KEY` و`VAPID_SUBJECT` (مثل `mailto:...`) كأسرار للدالة، ونشر `supabase/functions/push-send` (يتحقق من الترويسة `x-push-secret` فقط، فيُنشر بدون JWT).
  3. في `platform_settings`: `public.vapid_key` = المفتاح العام، و`push.url` = رابط الدالة، و`push.secret` = سر عشوائي طويل (نفسه تقرؤه الدالة والـ trigger). بدون `public.vapid_key` تعرض البطاقة «لم تُفعَّل من الإدارة».
  - **iPhone:** لا يدعم الإشعارات إلا بعد «إضافة إلى الشاشة الرئيسية» (iOS 16.4 وما بعد)، والبطاقة تقول ذلك للعميل.
- **شات تعديل الموقع: صور وصوت:** في `#/app/site/<id>/requests` زر إرفاق (حتى 4 صور png/jpg/webp/gif) وزر مايك. الصور تُصغَّر في المتصفح وتُرفع إلى مجلد الموقع في `site-assets`، وتُرسَل روابطها مع الطلب في آخر النص بين `[صور مرفقة من صاحب الموقع …]` (الـ gateway يقبل روابط هذه الحاوية فقط، ويضعها في قسم `gallery` أو صورة صنف/بانر). الفقاعة تعرض نص العميل بدون الروابط وصوره مصغّرة، وتُحفظ في `config.ai_chat[].imgs` وتُرسل ضمن السياق في الرسالة التالية. المايك إملاء عبر تعرّف الكلام في المتصفح (`ar-SA` / `en-US`) يكتب في الصندوق ويبقى قابلاً للتعديل؛ لا يُسجَّل ولا يُخزَّن أي صوت، ويختفي الزر حيث لا يوجد تعرّف. **لا يوجد رفع ملفات غير الصور** (الـ AI لا يقرأها ولا يحتاجها الموقع). سطر جديد في `EDIT_PROMPT` (`supabase/functions/ai-gateway/spec.ts`) يشرح للـ AI معنى الروابط المرفقة؛ **غير منشور** حتى تنشر الـ gateway، والتعديل يشتغل بدونه لأن الروابط تظهر في الطلب نفسه.
- **صندوق الإدارة (`#/admin/inbox`):** صفحة قراءة فقط تجمع كل ما ينتظر الموظفين: حوالات اشتراك رُفع واصلها، حوالات المواقع المعلّقة، واصلات الدومين والإيميل، وتعديلات تنتظر تسعيرك، وقسم ثانٍ لما ينتظر دفع العميل. كل صف يفتح صفحة البند حيث يتم التأكيد بالدوال المفحوصة. إن فشل جلب مصدر تظهر رسالة باسمه بدل عرض صفر. رقمها على لوحة الإدارة.
- **الحركة داخل التطبيق:** إطار التطبيق (الشريط الجانبي والعلوي والسفلي) يُرسم مرة واحدة: `putPart` في `shell.js` لا يلمس الجزء إن لم يتغير نصه، ويبدّل في مكانه الجزء الذي تغير فقط (مثل اسم المستخدم). الشريط الجانبي ينزلق وتصل أقسامه واحداً بعد الآخر مرة واحدة (`k-side`). كل صفحة داخلية «تُبنى» كتلة بعد كتلة (`pg-in`)، والهيكل الرمادي في أول فتح يبدأ مخفياً 300ms فلا يظهر عند التحميل السريع. التنقل بين تبويبات موقع واحد (`tabSwap` في `nav.js`) يبقي العنوان وشريط التبويبات ثابتين ويبدّل جسم الصفحة فقط، يدخل من جهة التبويب الجديد، ومؤشر التبويب ينزلق. درج الجوال: عند فتحه ينزلق ثم تُرسم أجزاؤه تحت بعض من فوق لتحت (الرأس، بطاقة الحساب، عناوين المجموعات والأقسام، ثم الأزرار السفلية) عبر `--n` في `sideHTML`. أثناء فتح التطبيق يُجلب بصمت (قراءة فقط) الصفحة المحتملة التالية (`warmPages` في `nav.js`) فتظهر فوراً عند أول ضغطة وتتحدّث في الخلفية.

## ما اختُبر وما لم يُختبر
- مغطّى آلياً (`npm test`): كل المسارات (عامة/عميل/إدارة) × موبايل/ديسكتوب × فاتح/داكن × عربي/إنجليزي بلا أخطاء كونسول ولا تمدد أفقي؛ قواعد زر الرجوع؛ السحب من الحافة (أحداث لمس اصطناعية)؛ مسار `/<slug>` للمواقع المنشورة؛ ميزانيات زمن الاستجابة تحت CPU مُبطَّأ 4×.
- **كل ذلك على Supabase وهمي** (`tests/support/mockdb.cjs`): لم تُختبر الصفحات على بيانات حقيقية، ولا تسجيل الدخول عبر OAuth، ولا الدفع، ولا Cloudflare الفعلي. الأرقام ليست أرقام أجهزة حقيقية.
- لم تُجرَّب الواجهة على iOS Safari أو أجهزة لمس حقيقية.

### Highlight that glides (sidebar, drawer, public top bar)

- One highlight per list (`.dr-pill` in the sidebar/drawer, `.pl-pill` in the public top bar, `.bn-pill` in the bottom bar) glides to the active item with the same spring curve.
- Phone drawer: tapping a section moves the highlight first (300 ms, visible), then the drawer closes and the page changes. A second tap during the glide is ignored. Reduced motion skips the wait.
- While the phone drawer is closed the highlight is moved without gliding, so it is already in place when the drawer opens; it then fades in together with the section it sits behind.

### The site "Business" tab (`#/app/site/:id/biz`)

Code: `src/js/views/bizui.js` + `src/css/biz.css` (dash chunk), tests: `tests/sitepages.test.cjs`.

- One dark summary band (billed, paid, balance due, customers) and a five-way sliding switch (Settings, Team or Tables, Discounts, Invoices, Customers) instead of one long form. The switch is CSS only (hidden radio inputs + sibling selectors, the highlight glides like the bottom bar). Sections animate in only after the owner switched (`.bz-go`), never on the first draw.
- The section the owner is on and the text typed in the search boxes live in memory (`BIZ_SEC`, `BIZ_F`) and are re-applied after every paint (`bizAfter`), so a save, or a page painted from the cache, never throws them back to the first section.
- Same handlers, same database calls: every form keeps its name and field names (`biz_feat`, `biz_res`, `biz_cp`, `biz_pay`, `biz_inv`) and every action keeps its `data-act` (`restog`, `resdel`, `cptog`, `cpdel`, `invprint`, `invvoid`); only the markup changed. The manual invoice has an item editor (name, quantity, price, live subtotal) that fills the old `name | qty | price` lines field.
- Deep links: search results ("Invoices", "Discount codes", "Team", a customer's name) and an invoice's number open the tab on their own section (`bizGoto`).
- Found on the way: the coupon code's `pattern` was an invalid regex in Chromium (an error in the console, and the field never validated), and the invoice form's phone and note labels printed their raw keys.

### Site previews and sub-domain visits

- **Previews in the sites list** fill their box exactly: the old stylesheet scaled a box-sized frame down a second time (a 328 px card showed an 84 px page in its top corner). One rule set now sizes the frame to 1280 px wide and as tall as the box needs (`--s` and `--h` set by `mountFrame`).
- **A customer's sub-domain** (`name.ibtkar.ly`) used to paint the platform's own page while the site was fetched. The inline boot script now reads the sub-domain, starts the site request at once and hides the platform (`html.ibk-site`) until the site replaces it. Pages served by the edge (`_worker.js` + `worker/sites-proxy.js`, `PROXY_KEY` bound) never reach this fallback at all.

### "Link my site" is coming soon

- Controlled like the bot/apps/khatm cards by `platform_settings.public.svc_link` (`soon` by default, `open` to launch). Admins can flip it from Settings → Services & maintenance. Staff always see the real page.
- While `soon`: the landing/dashboard card is a "coming soon" tile, the sidebar item and the quick action are hidden, and `#/app/link` shows the coming-soon card instead of the tool.

### Phone polish

- Page headers are more compact on phones, and the new-site chat and the site's edit chat fill exactly the visible height (messages scroll inside; the composer stays above the bottom bar). The new-site composer is one compact row that grows when focused.

### Start-up on a slow connection ("the platform draws twice")

Measured with the mock backend slowed down (CPU x4, 1.6 Mbps, 450-900 ms per API call), see `tests/boot.test.cjs`:

- **Signed-in pages** (`#/app`, `#/admin`, or any page for a person with a stored session): the splash used to step aside after a fixed 2.6 s. On a slow line the real page was not there yet, so people saw splash -> app frame with grey blocks -> the page. Now the splash waits for the real page (fallback 12 s). After 4.5 s it shows a quiet "slow connection" note so the wait never looks like a freeze.
- **Signed-in person on the landing page, session needs a refresh on a slow line**: the page was drawn as a guest first (after 1.8 s) and redrawn as the signed-in person later. Now it waits up to 4 s for the session first.
- **Moving inside the app over a slow line, or the first screen after signing in**: grey blocks, then the full build-in animation of every block played again; and even without the replay the grey blocks vanished and the page was blank for a moment before the content rose in. Now the content is simply there and the skeleton, kept as a ghost on top, dissolves away (`dissolveSkeleton` in `nav.js`, `.fx-gd`); the full build-in is only used when no skeleton was shown. Checked frame by frame: the lowest visibility between skeleton and content was 0.00 before and is 0.57+ now (`tests/boot.test.cjs`, section 7).
- **Shorter wait**: the API host is pre-connected, the signed-in code (`ux`, `dash`, and `admin` for `#/admin`) is preloaded at low priority while the main script downloads (the build writes the hashed names into the inline boot script), and the app code is requested at the same time as the session/profile instead of after them. The dashboard's visits query now fetches only the timestamp column (it used to download 11 columns for up to 10,000 rows).

### Entrance animations run once ("cards fade in, then again a second later")

A page can look drawn twice without being rendered twice: the same cards rise, and about a second later they rise again.
Cause: items with an inline `--i` (cards, list rows, quick actions) got one animation from the old global rule
(`[style*="--i:"]` in `ported.css`), a different one from the page classes (`pg-f`, `pg-t`, `pg-in`) while those were on
`#v`, and the old one again when the class timer took the class off, so the animation *name* changed and the browser started it
over. It affected 12 of 48 routes, including the dashboard and the first screen after signing in. Two more rules did the same
thing: the first-open rule (`.k-enter #v>*`) after a fade over a skeleton.

- Staggered items now have **one** rule for every state, `#v [style*="--i:"]` in `anim.css` (rows: `#v .tw tbody>tr[style*="--i:"]`).
  Do not give them a different animation under a page class; take a class off and nothing may change.
- `dissolveSkeleton` marks `#v[data-soft]`; the first-open rule skips it. `animate` / `buildIn` clear the mark.
- `tests/once.test.cjs` records every `animationstart` and fails when one element (or pseudo-element) starts an animation twice
  while a page settles: every route (phone, plus the main pages on desktop), the first screen after signing in, Back/forward to a visited
  page, tab swaps inside a site, and a slow network. It fails 24 of 70 checks on the old CSS and passes all on the new.
- Also fixed in the same pass: the Pricing page stayed on grey placeholders after coming from the landing page (and the other way round),
  because the plans were written into the slot of the page being left. Each render now owns its slot (`tests/nav.test.cjs`, `tests/routes.test.cjs`).

### Published customer sites (the generated page)

Code: `src/legacy/gen.js` (`genSite` runs in the app; `siteRT` / `siteBook` are serialised into the published page and run in the
visitor's browser, so a helper they use must be defined *inside* them). Tests: `tests/sitegen.test.cjs` + `tests/support/site.cjs`
(serves a generated page with the edge hook over a mocked backend); 68 checks, 35 of which fail on the old generator.

- **Arabic keyboard digits** (٠-٩, ۰-۹) are accepted everywhere a number is typed: the owner's WhatsApp/phone (a number written this way used
  to remove the call and WhatsApp buttons *and the whole cart*), booking hours and steps, service minutes, prices with `٬` `٫`, the visitor's
  phone in the booking form, the quote form and the discount box (sent to the server as 0-9), and the order-number lookup.
- **Discount box labels** (`cphone`, `capply`, `cdisc`, `cerr_*`...) were read by the cart but never embedded, so the button was empty and the
  placeholders and the result said "undefined". Every key the runtime reads must be in the `Ut` list of `genSite`.
- **Search** ignores hamza / ya / ta marbuta / tashkeel and the order of the words (`nz()` + `hit()` in `siteRT`).
- **Cart dialog**: `aria-modal`, focus moves in on open and back to the cart button on close, Tab is kept inside, keyboard focus survives the
  list being rebuilt after +/-, labels follow the site language, `+` is disabled at the stock limit, `add_to_cart` is only tracked when the
  quantity really changed, and the send link has no dead `href="#"` while the cart is empty.
- Names that start with an emoji no longer show a broken half-character as the placeholder image.
- **Long business names** broke the phone layout: the header kept the name on one line (`white-space:nowrap`), so a name of about 37
  characters («مؤسسة النور للتجارة العامة والمقاولات») made the whole page 95 px wider than the screen (26 characters still fit). The name now
  wraps to two lines (then an ellipsis) below 700 px, shrinks with an ellipsis above, and long values in the contact card or text sections
  (a pasted link, an e-mail address) break instead of widening the page (`.brand`, `.ct li span`, `section,footer,#cart{overflow-wrap:anywhere}`).
  Measured on 10 site types x two 70-character names (with and without spaces) plus unbroken links: all 20 pages scrolled sideways before, none after.
- **Mixed cart:** when some items in the cart have no price, the total (which only sums the priced ones) is labelled "Total (items with no
  price not included)" in the cart and in the WhatsApp message instead of looking like the full amount (`pp()` in `siteRT`, label `totalp`).
- **Owner text is text:** every field an owner can type (name, description, address, hours, items, links, AI copy and sections, custom CSS)
  was filled with quotes, tags, a script and image handlers on 3 sites (shop ar/en, services): nothing runs, the cart and WhatsApp message keep
  the item name literally. Pinned by the `hostile text` block of `tests/sitegen.test.cjs`.
- **Reserved sub-domains** (`supabase/migrations/20261210000000_reserved_subdomains.sql`, **not applied from here**): the setup wizard
  (`slug_available` -> `slug_ok`) and the save triggers (`validate_website_slug` -> `reserved_slugs()`) used two different lists, so for
  `register` / `billing` / `pay` / `email` the wizard said "available" and the save then failed, and nothing reserved `khatm.ibtkar.ly`
  (the Khatmat service). The file makes `reserved_slugs()` the only list (both old lists + `auth`, `khatm`, `khatmat`) and `slug_ok()` read
  it. It stops without changing anything if a site already holds a reserved name. Tested against the live function bodies on a throwaway
  Postgres (not in `npm test`). To reserve another name later, add it to `reserved_slugs()` only.

### Site control center (`#/app/site/:id/*`)

Code: `src/js/views/sitectl.js` + `src/css/sitectl.css` (dash chunk), tests: `tests/sitectl.test.cjs`.

- **Start page** (`overview`): a three-step strip (edit → test → publish) that says where the site is, the next action, and shortcuts (edit with chat, add anything, QR, orders...). Tab names are shorter and ordered by how often they are used.
- **Search box** over every site page (also `/`): sections, items, orders and customers of this site, Arabic-normalised, keyboard and touch. Tables with five or more rows also get a filter box.
- **Test before publish**: edits (AI edit, design refresh, restore, details) are saved as a *draft*; the published page does not change until the owner publishes. `config.live_h` is a fingerprint of the html that was last published; the site is "dirty" when the draft's fingerprint differs. A published site with no fingerprint yet (made before this) shows no banner until its first staged change. The **Test** screen is owner-only, in the app (no shareable link): the draft or the live version, framed as a phone or a desktop, sandboxed without same-origin; **Publish** there goes through the normal `request_publish` + `verify-publish` gates (payment, contract), nothing new is bypassed. Saving the items form while changes are waiting saves into the draft; with nothing waiting it still publishes at once as before.
- **Add anything**: 12 idea tiles above the edit chat. A tile only writes the request into the chat box (with `____` selected) for the owner to complete and send; the AI gateway still returns a structured spec, no arbitrary code is inserted.
- **Discount codes**: four one-tap starts (first order free = 100 % once per phone, welcome 10 %, first 50 customers 15 %, flat amount) that only prefill the existing coupon form; the code is validated by the same database rules as before (they live in the live database, not in this repo, so test a 100 % code on staging).
- **Edit chat height on phones**: `ctlFit()` measures where the chat really starts (search box, waiting-changes banner, quota card, add panel) and sets `--sc-top`; the CSS sizes the chat from it, so the message box stays above the bottom bar in every state. The phone banner is one slim row for the same reason.

### Smart assistants (`#/app/assistants`, `#/admin/assistants`)

Claude / ChatGPT (or any MCP client) linked to one customer account, to ask about their sales, orders, bookings, customers, invoices and stock in plain words.

- **Code**: page + admin page + settings card in `src/js/views/assistants.js` (dash chunk), styles `src/css/assistants.css`, tests `tests/assistants.test.cjs`. Server side: `supabase/migrations/20261211000000_assistant_links.sql` (tables, `mcp_exec`, dashboard RPCs, 30-day purge job) and `supabase/functions/mcp/` (protocol in `logic.ts`, thin `index.ts`; Deno tests `tests/mcp.test.ts`). SQL proofs: `tests/sql/local/run-assistants.sh` (throwaway local Postgres, 282 checks, both migrations).
- **One tap to connect, no secret link** (`claude`, `chatgpt`, `other`; one connection per assistant). The customer presses «ربط» and signs in on our Allow page; the assistant gets a token through standard OAuth 2.1 (authorization code + PKCE S256 + dynamic client registration). The token is the key of an ordinary `mcp_links` row (only its SHA-256 is stored; connecting again replaces the old one; unlinking kills it at once). The assistant is given only the plain address `https://ibtkar.ly/mcp`.
  - **Claude**: the button opens `claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Ibtikar&connectorUrl=…/mcp` (the add-connector form pre-filled; Claude shows its own "verify this URL" notice). **ChatGPT** has no pre-filled link: the button opens chatgpt.com and copies the address, and the card lists the steps. **Other** tools get the address and a `claude mcp add --transport http ibtikar …` line.
  - **Pieces**: Allow page `#/oauth/authorize` (`vOauth` in `assistants.js`; if signed out it goes to login and comes back, `nextHash()` in `nav.js` only ever returns to that page); edge routes in `src/static/_worker.js` (`/mcp` — and also a JSON `POST /`, so an assistant added with the bare address `https://ibtkar.ly` still finds the server (the Claude app did exactly that on 2026-12-10 and reported «no MCP server was found»; a stream-only `GET /` answers 405, browsers keep the app), `/oauth/register`, `/oauth/token`, `/oauth/authorize` → Allow page, `/.well-known/oauth-*`; kill switch: set the Pages variable `ASSISTANTS=off`); the `mcp` function (`handler.ts`, `oauth.ts`, `logic.ts`); SQL `supabase/migrations/20261212000000_assistant_oauth.sql` (also reserves the site names `mcp` and `oauth`).
  - **Safety**: the redirect address must belong to claude.ai / claude.com / chatgpt.com / chat.openai.com / platform.openai.com or loopback, and must be one the client registered; a code lives 5 minutes and works once; a code used twice drops the connection its first use created; the customer chooses read or read + drafts (and phones) on the Allow page.
  - **The old `?k=` link still works** for links made before this (server side), but the page no longer creates them.
- **Permissions**: read only (default) or read + draft edits (create/edit pages as drafts; publishing always stays in the dashboard behind the usual payment and contract gates). Customers' phone numbers are masked unless the owner allows them.
- **Log**: tool name, assistant and time only (no question, no answer); purged after 30 days. Admin page: who linked what, calls, failures, most-used tools, revoke.
- **Gate**: needs a paid plan and the service switch `public.svc_assistants` (Settings → Services, ships as "soon"; staff always see it). A closed service still lets people unlink.
- **Where it sits in the menu**: 4th entry of the customer sidebar / phone drawer (right after "New site", in the first group) and 2nd quick action on the dashboard; in the staff menu it is the 3rd entry of "Overview" (after the admin inbox). Tests pin these positions so it does not drift back down.
- **To switch it on**: (1) apply the two migrations in order (`20261211…` then `20261212…`), (2) deploy the `mcp` function (all four files), (3) upload the Pages build (the `/mcp` and `/oauth/*` routes and the Allow page live in it), (4) open the switch. Order matters: each migration keeps the previous function working, the new function needs both. The rate limit changes from 60 to 120 calls per 10 minutes.
- **Not covered**: nothing here was tried against the real Claude or ChatGPT apps. The exact callback addresses and the Claude deep-link format come from public documentation and could differ (the allow-list is by host, so a different path on those hosts still works); ChatGPT needs the manual steps above; tokens do not expire (they are revoked by unlinking), and there are no refresh tokens. The page's chat sample is labelled as an illustration.
- **Proof**: `tests/edge.test.cjs` (worker, 58), `tests/oauth.test.cjs` (Allow page, 59), `tests/mcp-oauth.test.ts` (function, 13), SQL `oauth.test.sql` (123, run by `run-assistants.sh`), plus a script-driven walk of the whole flow (worker → function → local Postgres: discovery, registration, authorize, approve, token, MCP calls, reconnect, revoke, replay) that is not kept in the repo.

### Live studio on the landing page («جرّب الآن», `#studio`)

A visitor types a business name and a short description, picks a type and a colour, and watches a real generated site appear in a phone frame. The next press on «ابدأ موقعك» carries their choices into the new-site page.

- **Code**: `studioHTML` / `studioWire` / `studioPrefill` in `src/js/views/public.js`, wired from `afterRender` in `src/js/kernel/nav.js`, styles at the end of `src/css/public.css`, tests `tests/studio.test.cjs`.
- **How it works**: it loads the same generator chunk the dashboard uses (`__ibkNeed('gen')`, only when the section is within 500 px of the screen) and writes the result into two stacked sandboxed frames (`sandbox="allow-scripts"`, no same-origin), so a half-typed name never flashes: the new frame loads behind the old one, then they swap. Text is escaped by the generator. The frame makes no network calls and nothing is saved or sent.
- **Hand-off**: pressing the button stores `{type,name,desc}` in `sessionStorage` (`ibk.studio`, ignored after 6 hours, used once) and the new-site page fills the AI chat box (not sent) or the wizard fields.
- **If the chunk fails** the section shows a calm notice, not an error.

### Running the front end on your own server (`infra/web-node/`, `docs/SCALING.md`)

`infra/web-node/server.mjs` runs the same edge worker (`dist/_worker.js`) on plain Node 20+ so the whole front end (pages, `/mcp`, `/oauth/*`, customer sub-domains) can move to a VPS. The step-by-step 30-minute runbook, what is and isn't covered (the database stays on Supabase), and how to scale are in `docs/SCALING.md`. Proof: `tests/vps.test.cjs` starts the adapter against a mock Supabase and checks pages, headers, caching, customer hosts, forged routing headers, bursts and a clean shutdown.

### Security notes for the assistant link

`docs/ASSISTANTS_SECURITY.md` lists the controls, the attacks each one answers, and the risks that remain (including that nothing has been tried against the real Claude or ChatGPT apps).
