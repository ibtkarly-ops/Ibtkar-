# متاجر · MTAJER

تطبيق (PWA قابل للتثبيت) لمتاجر ليبيا: كل تاجر يحصل على موقع متجر كامل، والزبون يتصفّح ويبحث ويطلب، فيُحفظ الطلب في قاعدة البيانات ثم يُسلَّم عبر واتساب.
مشروع مستقل بجانب ابتكار، بمشروع Supabase خاص به.

## ما فيه
- **دخول بقوقل أولًا ثم رقم الهاتف** (خطوة واحدة بعد قوقل). بريد/كلمة مرور كخيار احتياطي.
- واجهة تطبيق: شريط تبويب سفلي (شريط جانبي على الشاشات الكبيرة)، انتقالات View Transitions، شاشات سفلية قابلة للسحب، سحب للتحديث، طيران المنتج إلى السلة، وضع داكن، احترام `prefers-reduced-motion`.
- الزبون: رئيسية وأقسام، بحث ذكي لا يقول «لم يتم العثور» أبدًا (يقترح بدائل)، مفضلة، طلباتي بخط زمني للحالة وإعادة الطلب، رسوم توصيل وتوصيل مجاني فوق مبلغ.
- موقع المتجر: غلاف بتأثير باراليكس، تبويبات أقسام، بحث داخل المتجر، سلة، لون المتجر.
- التاجر: طلبات حية بتنبيه، منتجات (إضافة سريعة/كاملة + صور)، إحصائيات، إعدادات المتجر، الاشتراك.
- الإدارة: نظرة، متاجر (إنشاء لعميل، دفعات، حالة)، **مركز الأمان** (مؤشرات، نسبة خطورة، إصلاح تلقائي، حل/تجاهل، حدود قابلة للتعديل)، إعدادات، سجل.
- النموذج: 100 د.ل/شهر، أول 20 متجرًا شهر مجاني يبدأ مع أول منتج.

## التشغيل
1. أنشئ مشروع Supabase جديدًا، ثم طبّق بالترتيب:
   `supabase/migrations/20261204000000_mtajer_core.sql` ثم `20261204010000_mtajer_app.sql`.
2. أنشئ Bucket عامًا اسمه `mtajer-media` (الصور) إن لم ينشئه الـ migration.
3. **تفعيل دخول قوقل** (لا يمكن أتمتته):
   - Google Cloud Console → APIs & Services → Credentials → OAuth client (Web). Authorized redirect URI: `https://<project>.supabase.co/auth/v1/callback`.
   - Supabase → Authentication → Providers → Google: ألصق Client ID وSecret وفعّله.
   - Supabase → Authentication → URL Configuration: أضف رابط موقعك في Site URL وRedirect URLs.
4. عدّل `public/config.js`: `url`، `anon`، `support_phone`، (اختياري) `base_domain`، `require_login`.
5. أول مدير: سجّل دخولك مرة، ثم نفّذ في SQL Editor:
   `insert into mt_staff(user_id, role) select id, 'owner' from auth.users where email = 'you@example.com';`
6. انشر مجلد `public/` (مثلًا Cloudflare عبر `wrangler.jsonc`).

## الاختبارات
`bash tests/db.sh` (Postgres محلي: سياسات RLS والطلبات والأمان) و`node tests/ui.js` (Playwright مع API وهمي). تعمل في CI ضمن job `mtajer`.

## حدود معروفة
- لم يُشغَّل على Supabase حي بعد؛ الاختبارات على Postgres محلي وAPI وهمي.
- رقم الهاتف يُجمع ولا يُتحقق منه برمز (OTP).
- التطبيق SPA: محركات البحث ترى القشرة فقط (لا SSR). التثبيت PWA وليس تطبيق متجر أصليًا.
- إعداد `require_login=true` يجعل الطلب يتطلب حسابًا؛ يمكن تغييره من الإعدادات (orders_require_login) ومن config.js للتصفح.
