# ابتكار — المرحلة 1: التشخيص (2026-12-04)

مبني على: فهرس قاعدة Supabase الحية (98 جدولاً)، قائمة دوال Edge (15)، وقراءة `docs/APPS.md` و`app_builder.sql` و`app-export`.
**لم يُراجَع بعد:** نص كل سياسة RLS سطراً بسطر، وكود كل دالة Edge، وكود لوحة الأدمن عنصراً عنصراً. هذه من عمل المرحلة 3.

## قاعدة البيانات
- كل الجداول الـ98 مفعّل عليها RLS. جدول `site_customer_sessions` بلا سياسات (رفض كامل، مقصود للدوال المعرّفة SECURITY DEFINER).
- جداول نسخ احتياطية متبقية في `public`: `ai_prompts_backup_20261202`، `security_grants_backup_20261202` (830 صفاً). يُنقل أو يُحذف بعد التأكد.
- `uptime_checks` ≈ 7000 صف ويكبر بلا سياسة احتفاظ ظاهرة.
- `contract_delivery_logs` فيها عمود مالك بلا مفتاح أجنبي (FK).
- أعمدة حساسة: `ai_providers.secret_id` و`integration_secrets.secret_id` تشير إلى Vault (جيد)؛ `bot_secrets.token` نص صريح محمي بـ RLS (يُنقل إلى Vault في المرحلة 3).
- الهجرات في المستودع 26 ملفاً فقط؛ كثير من التغييرات الحية طُبّقت مباشرة ← انجراف بين المستودع والقاعدة.
- مدرِّج الأمان (Supabase advisors): 8 دوال تنفيذها مفتوح للزائر (3 منها بمفتاح عامل، 3 عرض عام، khatm_*)، 97 دالة مسجّلة، حماية كلمات المرور المسرّبة معطّلة.

## دوال Edge (15)
بلا JWT: `app-export` (سر بالترويسة)، `contract-file`، `track`، `uptime-check`، `orders`، `bookings`، `bot-webhook`. تحتاج مراجعة كود فردية.

## لوحة الأدمن (المسارات الحالية)
contracts، ops، apps، tickets، requests، users، sites، settings، prompts، servers، pricing، plans، monitor، invoices، engine، analytics، payments، banners، audit.
- الفصل بين مواقع/تطبيقات موجود جزئياً (`site_type='app'` وصفحة apps)، لكن **لا يوجد مفهوم «منظومة 3 تطبيقات»** في الجداول ولا الواجهة.
- لا توجد حقول Package Name / Bundle ID / versionCode في عرض الأدمن؛ يلزم قراءة `config.app`.

## التطبيقات وExpo
- المعاينة الحالية: `app-export?go=` يحوّل إلى **Expo Snack** (متصفح)؛ لا يوجد رابط `exp://` ولا نفق Metro. هذا سبب مشكلة «يفتح موقع Expo».
- البناء: GitHub Actions + EAS (APK/AAB/iOS) يعمل فقط بعد إعداد مرة واحدة (EXPO_TOKEN، BUILD_SECRET، توكن GitHub، حساب Apple/Google) — لم يُجرَّب هنا.
- لا يوجد تصدير PWA/ويب إنتاجي ولا تصدير مصدر نظيف للمواقع.

## الواجهة
- ملف واحد `public/index.html` (3007 سطر) + بنية مبنية مصغّرة عند العميل.
- ألوان/مسافات موزعة عبر طبقات CSS متراكمة (v7→v11)؛ لا نظام Tokens موحد.
- Command Palette (Ctrl+K) موجود؛ الحاجة لمراجعة اتساعه.
