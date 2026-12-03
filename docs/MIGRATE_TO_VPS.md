# النسخ الاحتياطي الكامل والنقل إلى VPS

> **حالة هذه الوثيقة بصراحة:** سكربت النسخ الاحتياطي (`scripts/backup-full.mjs`) وسكربت رفع الملفات (`scripts/vps/restore-storage.mjs`) **مُختبَران** ضد خادم تخزين وهمي (`tests/backup.js`: 18 فحصاً). جزء قاعدة البيانات (`pg_dump`) **لم يُجرَّب على قاعدة حقيقية** لأن الجلسة لا تملك كلمة مرور قاعدة بياناتك. خطوات الاستعادة على VPS **لم تُنفَّذ مرة واحدة**؛ هي مبنية على ما في مشروعك الحي (المشغّلات والمهام المجدولة المذكورة أدناه قُرئت منه فعلاً) وعلى وثائق Supabase للاستضافة الذاتية، وتحتاج تجربة على خادم تجريبي قبل أن تعتمد عليها.

## 1) النسخ الاحتياطي الآن (من جهازك، لا من الخادم)

تحتاج Node 18+ و `pg_dump` (حزمة `postgresql-client`، يفضَّل الإصدار 16 أو أحدث).

من لوحة Supabase خذ ثلاث قيم:
| القيمة | أين |
|---|---|
| `SUPABASE_URL` | Project Settings ← API ← Project URL |
| `SUPABASE_SERVICE_KEY` | Project Settings ← API Keys ← `service_role` (**سرّ خطير: لا تضعه في المستودع ولا ترسله لأحد**) |
| `SUPABASE_DB_URL` | زر **Connect** ← **Session pooler** (في الباقة المجانية الاتصال المباشر IPv6 فقط وقد لا يعمل من جهازك) |

```bash
export SUPABASE_URL=https://ppegbmqkcdwopakewetl.supabase.co
export SUPABASE_SERVICE_KEY=...        # service_role
export SUPABASE_DB_URL='postgresql://postgres.ppegbmqkcdwopakewetl:كلمة-المرور@aws-0-....pooler.supabase.com:5432/postgres'
export BACKUP_PASSPHRASE='عبارة-طويلة-تحفظها-في-مكان-منفصل'
node scripts/backup-full.mjs --encrypt
```
الناتج: ملف واحد مشفّر `backups/ibtikar-<التاريخ>.tar.gz.enc` فيه:
* `db-public.sql` — كل جداول وبيانات ودوال المنصة (مخطط `public`).
* `db-auth-data.sql` — حسابات الدخول (المستخدمون والهويات وعوامل التحقق بخطوتين). الجلسات لا تُنسخ: الناس يدخلون من جديد.
* `storage/` — كل الصور وملفات عروض الأسعار، و`manifest.json` بحجم وبصمة SHA-256 لكل ملف.

السكربت يفشل بكود غير صفري إذا فشل أي جزء (لا «نجاح» كاذب). **جرّب فك التشفير مرة الآن** حتى تتأكد أن العبارة صحيحة:
`openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in FILE.enc -pass env:BACKUP_PASSPHRASE | tar -tz | head`

**الجدولة:** مرة أسبوعياً على الأقل (cron على جهازك أو خادم صغير): `0 3 * * 0 cd /path/Ibtkar- && node scripts/backup-full.mjs --encrypt`. احتفظ بآخر 4 نسخ في مكانين مختلفين، والعبارة السرية في مكان ثالث.

### ما لا تلتقطه هذه النسخة (ويجب إعادته يدوياً بعد النقل)
1. **أسرار الخزنة (`vault`)**: مفاتيح مزوّدي الذكاء الاصطناعي، ومفتاح تشفير اتصالات السيرفرات، ومفتاح نسخ `sec_backup_run`. هي مشفّرة بمفتاح مشروع Supabase الحالي فلا تُفك في مكان آخر. **أعد إدخال مفاتيح المزوّدين من لوحة الإدارة بعد النقل.**
2. **أسرار دوال الحافة** (متغيرات البيئة): `OPS_ENC_KEY`, `DEPLOY_AGENT_*`… تُضبط من جديد.
3. **النسخ المشفّرة القديمة التي صنعها مركز الأمان** تحتاج مفتاحها القديم؛ نزّل المفتاح مع التصدير كما يطلب المركز.
4. **الجلسات والرموز المؤقتة**: الجميع يسجّل الدخول من جديد.

## 2) خطة النقل إلى VPS (لم تُنفَّذ بعد — جرّبها على خادم تجريبي أولاً)

**المتطلبات:** خادم Ubuntu بـ 4 GB ذاكرة على الأقل (يفضَّل 8)، نطاق فرعي للواجهة (مثلاً `api.ibtkar.ly`) بشهادة HTTPS (Caddy أو Nginx)، وSMTP لرسائل تأكيد الحساب وإعادة التعيين.

1. **ركّب Supabase المُستضاف ذاتياً** حسب الدليل الرسمي (Docker Compose). ولّد مفاتيح جديدة قوية (`JWT_SECRET`, `ANON_KEY`, `SERVICE_ROLE_KEY`, كلمة مرور Postgres). اضبط في `.env`: `API_EXTERNAL_URL=https://api.ibtkar.ly`، `SITE_URL=` رابط موقعك، `ADDITIONAL_REDIRECT_URLS`، وإعدادات `SMTP_*`. تأكد أن الإضافات `pg_cron` و`pg_net` و`pgcrypto` و`uuid-ossp` متاحة في صورة Postgres (هذه ما يستعملها المشروع الحالي).
2. **حسابات الدخول أولاً** (لأن 17 مفتاحاً أجنبياً في جداول المنصة تشير إلى `auth.users`):
   `psql "$NEW_DB_URL" -f db-auth-data.sql`
3. **جداول المنصة:** `psql "$NEW_DB_URL" -f db-public.sql`
   (اقرأ الأخطاء: أي خطأ عن إضافة ناقصة أو عمود في `auth` يعني اختلاف إصدار GoTrue؛ استعمل أحدث إصدار.)
4. **الملفات:** `NEW_SUPABASE_URL=https://api.ibtkar.ly NEW_SERVICE_KEY=<SERVICE_ROLE_KEY الجديد> node scripts/vps/restore-storage.mjs <مجلد النسخة بعد فك التشفير>` (يتحقق من البصمات، ينشئ الحاويات `site-assets` و`quote-files`، ويرفع).
5. **المشغّلات والمهام المجدولة** (لا تلتقطها نسخة `public`):
   `psql "$NEW_DB_URL" -v api_url="'https://api.ibtkar.ly'" -v anon_key="'<ANON_KEY الجديد>'" -f scripts/vps/post-restore.sql`
   ينشئ مشغّل إنشاء الملف الشخصي عند التسجيل (`on_auth_user_created`)، ومشغّل حد 20م.ب للصور، والمهام التسع (`ibtikar-*`).
6. **دوال الحافة** (`supabase/functions/*`: ai-gateway, bookings, orders, track, contract-center, contract-file, ops-ai, uptime-check, verify-publish, app-export, deploy-vps): انسخ المجلدات إلى `volumes/functions` في الاستضافة الذاتية وأعد تشغيل خدمة `functions`، واضبط أسرارها.
7. **الواجهة:** غيّر عنوان Supabase والمفتاح العام (`SB_URL`, `SB_KEY`) في `public/index.html` و`worker/edge.js` (وفي `php-app/` و`node-app/` وسير عمل EAS إن استعملتها)، وأضف النطاق الجديد إلى `connect-src` في سياسة الأمان (يتحقق البناء من تطابق `_headers` والـ Worker)، ثم `npm run build` وارفع `dist/` وشغّل الاختبارات.
8. **أعد إدخال مفاتيح الذكاء الاصطناعي** (القسم أعلاه) وجرّب: تسجيل دخول، إنشاء موقع، نشر، طلب، حجز، رفع صورة.
9. **بدّل النطاق** (DNS) للواجهة فقط بعد نجاح كل ما سبق، وأبقِ مشروع Supabase القديم يعمل أسبوعاً كاحتياط.

**تحذير تشغيلي:** بعد النقل أنت المسؤول عن التحديثات الأمنية للخادم، والنسخ الاحتياطي (النسخة الاحتياطية للخادم نفسه خارج الخادم!)، وجدار الحماية (افتح 80/443 فقط، لا تفتح 5432 للعالم)، ومراقبة المساحة والذاكرة.

## 3) تسجيل الدخول بـ Google بعد النقل (Supabase المُستضاف ذاتياً)

الموقع جاهز: زر Google يظهر تلقائياً عندما يُرجع `https://api.ibtkar.ly/auth/v1/settings` القيمة `external.google = true`. المطلوب إعداد الخادم فقط:

1. **عند Google** ([console.cloud.google.com](https://console.cloud.google.com)): APIs & Services ← OAuth consent screen (أكمله ثم اضغط **Publish app** — وهو في وضع «Testing» لا يدخل إلا المستخدمون الذين أضفتهم يدوياً) ← Credentials ← Create OAuth client ID ← Web application:
   * **Authorized JavaScript origins:** رابط موقعك (`https://ibtkar.ly`).
   * **Authorized redirect URIs:** `https://api.ibtkar.ly/auth/v1/callback` (نفس `API_EXTERNAL_URL` + `/auth/v1/callback` حرفياً).
2. **في `.env`** بجانب `docker-compose.yml`:
   ```
   GOOGLE_CLIENT_ID=...apps.googleusercontent.com
   GOOGLE_SECRET=...
   ```
3. **في `docker-compose.yml`** تحت خدمة `auth` ← `environment:` أضف:
   ```yaml
   GOTRUE_EXTERNAL_GOOGLE_ENABLED: "true"
   GOTRUE_EXTERNAL_GOOGLE_CLIENT_ID: ${GOOGLE_CLIENT_ID}
   GOTRUE_EXTERNAL_GOOGLE_SECRET: ${GOOGLE_SECRET}
   GOTRUE_EXTERNAL_GOOGLE_REDIRECT_URI: ${API_EXTERNAL_URL}/auth/v1/callback
   ```
4. أعد تشغيل خدمة الدخول: `docker compose up -d auth`
5. تحقق: `curl -s https://api.ibtkar.ly/auth/v1/settings -H "apikey: <ANON_KEY>"` ويجب أن ترى `"google":true` داخل `external`، ثم افتح صفحة الدخول: يظهر زر Google.
6. تأكد أن `SITE_URL` و`ADDITIONAL_REDIRECT_URLS` يضمّان رابط موقعك الفعلي (المستخدم يعود إليه بعد Google).

> أسماء متغيرات `GOTRUE_EXTERNAL_*` مأخوذة من إعدادات GoTrue المعروفة؛ طابقها مع وثائق الإصدار الذي تثبّته لأنها قد تتغير.
> Apple تُضاف بنفس الطريقة (`GOTRUE_EXTERNAL_APPLE_*`) لكنها تحتاج حساب Apple Developer (99$ سنوياً) وسرّها ينتهي كل 6 أشهر.
