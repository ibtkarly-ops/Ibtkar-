# ربط نطاق لتصبح روابط المواقع بالشكل `اسم-الموقع.نطاقك.com`

الوضع الحالي: الروابط بالشكل `https://ibtkar.pages.dev/اسم-الموقع` (لا تحتاج نطاقاً).
عندما تشتري نطاقاً، اتبع الخطوات التالية مرة واحدة فقط (أمثلة بنطاق `mysite.com`).

## 1) النطاق في Cloudflare
1. اشترِ النطاق (من Cloudflare Registrar مباشرة أو أي مسجّل).
2. إن اشتريته من مسجّل آخر: Cloudflare ← Add a site ← أدخل النطاق ← اختر الخطة المجانية ← انسخ الـ Nameservers الذي يعطيك إياه وضعه عند المسجّل. انتظر حتى تصبح الحالة Active.

## 2) منصتك على النطاق الرئيسي (اختياري)
Workers & Pages ← مشروع `ibtkar` ← Custom domains ← Set up a domain ← `app.mysite.com` (أو النطاق الرئيسي).

## 3) الـ Worker الذي يخدم الروابط الفرعية
1. Workers & Pages ← Create ← Create Worker ← سمّه `sites-proxy` ← Deploy ← Edit code.
2. الصق محتوى الملف `worker/sites-proxy.js` ← Deploy. (الافتراضي أن مشروع Pages اسمه `ibtkar`؛ إن اختلف أضف متغيراً نصياً `ORIGIN` = `<مشروعك>.pages.dev` في إعدادات الـ Worker.)
3. من إعدادات الـ Worker ← Settings ← Variables and Secrets ← أضف **Secret** باسم `PROXY_KEY` (نص عشوائي من 16 حرفاً فأكثر، مثلاً ناتج `openssl rand -hex 32`). أضف **نفس القيمة** باسم `PROXY_KEY` في مشروع Pages (Settings ← Variables and Secrets ← Production) ثم ارفع المشروع مرة أخرى ليقرأها. هذا المفتاح يجعل الحافة تعرض الموقع بنفسها؛ بدونه تبقى الروابط شغّالة لكن الصفحة تُرسم من المتصفح.
4. من إعدادات الـ Worker ← Settings ← Domains & Routes ← Add ← Route:
   - Route: `*.mysite.com/*`
   - Zone: `mysite.com`

## 5) سجل DNS لكل النطاقات الفرعية
DNS ← Add record:
- Type: `A` ، Name: `*` ، IPv4: `192.0.2.1` ، Proxy status: **Proxied** (السحابة البرتقالية).
- أو `CNAME` باسم `*` يشير إلى النطاق الرئيسي (وهو المستخدم على `ibtkar.ly`)، المهم أن يكون Proxied.

## 6) أخبر المنصة بالنطاق (يغيّره المطور أو أنت من SQL)
```sql
update public.platform_settings set value = 'mysite.com' where key = 'public.sites_root_domain';
```
بعدها يصبح رابط أي موقع جديد `https://اسم-الموقع.mysite.com`، ويعيد زر «نشر» نشر المواقع القديمة بالرابط الجديد.

## تأكد أنه يعمل
افتح `https://أي-اسم.mysite.com` ⇒ يجب أن يظهر «404» (لأنه لا يوجد موقع بهذا الاسم). ثم انشر موقعاً حقيقياً وافتح رابطه.

## لماذا لا يمكن `اسم.ibtkar.pages.dev`؟
Cloudflare لا تسمح بنطاقات فرعية عشوائية تحت `pages.dev`؛ تحتاج نطاقاً تملكه.

## الإعداد الحالي على `ibtkar.ly` (للرجوع إليه إن حُذف شيء)
- **Pages:** مشروع `ibtkar` (رفع مباشر) ← Custom domains: `ibtkar.ly`. سجل DNS: `CNAME ibtkar.ly -> ibtkar.pages.dev` (Proxied).
- **Worker:** `sites-proxy` ← Route `*.ibtkar.ly/*` ← متغير `ORIGIN` = `ibtkar.pages.dev` + Secret `PROXY_KEY`. الـ Route لا يطابق النطاق الرئيسي `ibtkar.ly` نفسه.
- **DNS:** `CNAME * -> ibtkar.ly` (Proxied).
- **Pages ← Variables:** Secret `PROXY_KEY` بنفس قيمة الـ Worker. تُقرأ عند أول رفع للمشروع بعد إضافتها.
- **مشروع آخر على نطاق فرعي** (مثل `khatm.ibtkar.ly`): أضف له Route بنفس الاسم `khatm.ibtkar.ly/*` **بدون Worker** (No Worker) حتى يتقدّم على `*.ibtkar.ly/*`، ثم اربط النطاق بمشروعه في Pages.
