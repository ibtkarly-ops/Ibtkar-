# ختم — بطاقات ولاء (مع ابتكار)

ملفات ثابتة فقط (HTML/CSS/JS) — بدون سيرفر. البيانات في **Supabase** (مشروع IBTKAR، جداول `khatm_*`)، والشعارات في **Supabase Storage** أو **Cloudflare R2**.

| الصفحة | الدور |
|---|---|
| `index.html` | الصفحة التعريفية (أبيض + أخضر، بالليبي، عدّاد الخسارة، تجربة ختم) |
| `dash.html` | لوحة صاحب المحل: دخول، تصميم البطاقة، رفع الشعار، كود QR، ختم الزبائن |
| `join.html?s=<slug>` | صفحة الزبون: يسجّل ويشوف أختامه (تتحدّث تلقائيًا) |

## قاعدة البيانات
طُبّقت على المشروع: `supabase/migrations/20261202000000_khatm_loyalty.sql`. RLS مفعّل؛ الزبون ما يقرأ الجداول مباشرة بل عبر دوال `khatm_join` و`khatm_card`، والختم `khatm_stamp` لصاحب المحل المسجّل فقط.

## تشغيل
```
cd loyalty-site && npx wrangler deploy          # الموقع (Cloudflare Workers Assets)
```

## شعارات على Cloudflare R2 (اختياري)
1. فعّل R2 من لوحة كلاودفلير (حاليًا غير مفعّل على الحساب).
2. `cd loyalty-site/worker && npx wrangler r2 bucket create khatm-logos && npx wrangler deploy`
3. حط رابط الـ Worker في `KHATM.LOGO_WORKER` داخل `khatm.js`. قبلها الشعارات تُرفع إلى Supabase Storage (يخدم من الآن).

## غير منفّذ (بصراحة)
- إضافة البطاقة لـ Apple Wallet / Google Wallet وإشعار شاشة القفل الجغرافي يحتاج حسابات مطوّرين (Apple Pass Type ID + Google Wallet issuer) — النسخة الحالية بطاقة ويب.
- أسعار الصفحة (0 / 39 / 99 د.ل) تجريبية.
