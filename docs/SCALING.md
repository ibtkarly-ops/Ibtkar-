# التوسّع والنقل إلى VPS — الصورة الصادقة

آخر تحديث: 2026-12-10. كل بند هنا مكتوب بإحدى ثلاث صفات: **مُختبَر** (شغّلته فعلاً في هذه الجلسة وهذا ما رأيت)، **غير مُختبَر** (مكتوب من قراءة الكود أو من وثائق الأدوات، ولم يُشغَّل)، **قرارك** (يحتاج حساباً أو مالاً أو مفتاحاً عندك).

## 1) أين يعيش كل جزء، وكيف يكبر

| الجزء | أين | يكبر وحده؟ | السقف الحقيقي |
|---|---|---|---|
| الواجهة (`web/dist`) وحافة الموقع (`_worker.js`) | Cloudflare Pages | نعم، عالمياً | عملياً لا سقف يهمّك |
| مواقع العملاء `اسم.ibtkar.ly` | Worker `sites-proxy` ثم نفس الحافة | نعم | القراءة من Supabase مرة كل 15 ثانية لكل صفحة (كاش الحافة)، لا مع كل زيارة |
| قاعدة البيانات، الدخول، الدوال، التخزين | Supabase | **لا**، بحسب الباقة | هذا هو الجزء الذي سيختنق أولاً: حجم السيرفر، عدد الاتصالات، حدود الدوال |
| الذكاء الاصطناعي (`ai-gateway`) | دالة Supabase + مزوّدو الذكاء | لا | حدود مفاتيح المزوّدين وزمن الاستجابة |
| مواقع PHP / Node الحقيقية | VPS واحد (`infra/`) حاوية لكل موقع | **لا**: سيرفر واحد، لا يُضاف سيرفر تلقائياً | ذاكرة ومعالج ذلك السيرفر (256MB ونصف معالج لكل موقع) |

**ما لم أقسه:** لا يوجد قياس تحميل على الإنتاج. لا أملك رقماً صادقاً لـ«كم زائراً يتحمّل». الأرقام الواردة في الاختبارات (طلبات في الثانية) مأخوذة من بيئة الاختبار هنا وليست مقياساً.

**أول ما يجب فعله لو جاءك ضغط حقيقي:** افتح لوحة Supabase ← Settings ← Compute and Disk، وارفع حجم السيرفر؛ ثم فعّل connection pooling (Supavisor) واجعل الدوال تستعمله؛ ثم أضف read replica إن صارت القراءة هي الحمل. هذه كلها من اللوحة، ولا أستطيع تنفيذها من هنا.

## 2) «انقل كل شيء إلى VPS في نصف ساعة»: ماذا يمكن وماذا لا يمكن

**يمكن في نصف ساعة (مُختبَر محلياً بما فيه Caddy 2.8.4 بدون TLS؛ غير مُختبَر: TLS وDNS وsystemd وسيرفر حقيقي):** تشغيل الواجهة وحافة الموقع ومواقع العملاء على VPS بدل Cloudflare Pages، بنفس كود الحافة بالضبط، وSupabase يبقى حيث هو. المحوّل هو `infra/web-node/server.mjs`، واختباره `web/tests/vps.test.cjs` (يشغّله على Node أمام Supabase وهمي).

**لا يمكن في نصف ساعة، ولن أعدك بذلك:** نقل قاعدة البيانات والدخول والدوال والتخزين من Supabase إلى سيرفرك (Supabase self-hosted). هذا عمل أيام: ترحيل البيانات، حسابات المستخدمين وكلمات مرورهم، الأسرار، النسخ الاحتياطي، التحديثات الأمنية، المراقبة. وفوق ذلك سيرفر واحد أضعف في الغالب من Supabase المُدار. لا أنصح به الآن.

**هل تحتاج الـVPS أصلاً للواجهة؟** غالباً لا. Cloudflare يخدم الواجهة من مئات المدن مجاناً تقريباً، وسيرفر واحد لن يضاهيه. الـVPS يفيدك لشيئين: (أ) نسخة احتياطية جاهزة لو تعطّل Cloudflare، (ب) تشغيل مواقع PHP/Node الحقيقية (`infra/`).

## 3) الخطوات (نصف ساعة)

المتطلبات: VPS بـ Ubuntu 22.04/24.04 أو Debian 12، حدّ أدنى 2 معالج و2GB ذاكرة، وصول root، ونسخة البناء (`ibtikar-v20-….zip` أو `web/dist`).

```bash
# 1) Node 22 و Caddy
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash - && sudo apt-get install -y nodejs unzip
sudo apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl
curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt-get update && sudo apt-get install -y caddy

# 2) الملفات
sudo useradd --system --home /opt/ibtikar --shell /usr/sbin/nologin ibtikar
sudo mkdir -p /opt/ibtikar/dist /opt/ibtikar/web-node
sudo unzip -o ibtikar-v20-*.zip -d /opt/ibtikar/dist          # أو انسخ web/dist
sudo cp infra/web-node/server.mjs /opt/ibtikar/web-node/
sudo chown -R ibtikar:ibtikar /opt/ibtikar

# 3) الإعدادات (المفتاح العام فقط، لا مفتاح الخدمة)
sudo tee /etc/ibtikar-web.env >/dev/null <<EOF
IBK_DIST=/opt/ibtikar/dist
PORT=8080
BIND=127.0.0.1
TRUST_PROXY=1
SB_URL=https://<project-ref>.supabase.co
SB_KEY=<المفتاح العام anon>
SITES_ROOT_DOMAIN=ibtkar.ly
PROXY_KEY=$(openssl rand -hex 24)
EOF
sudo chmod 600 /etc/ibtikar-web.env
```

خدمة systemd (`/etc/systemd/system/ibtikar-web.service`):

```ini
[Unit]
Description=IBTIKAR web (edge worker on Node)
After=network-online.target
[Service]
User=ibtikar
EnvironmentFile=/etc/ibtikar-web.env
ExecStart=/usr/bin/node /opt/ibtikar/web-node/server.mjs
Restart=always
RestartSec=2
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
[Install]
WantedBy=multi-user.target
```

`sudo systemctl daemon-reload && sudo systemctl enable --now ibtikar-web`

**Caddy** (`/etc/caddy/Caddyfile`). الطريقة الأبسط والأضمن: أبقِ DNS على Cloudflare **مع الغيمة البرتقالية** (Proxied) لـ`ibtkar.ly` و`*.ibtkar.ly`، وغيّر السجلين ليشيرا إلى IP الـVPS، واضبط SSL على «Full (strict)» وأنشئ Origin Certificate من Cloudflare وضعه عند Caddy. هكذا لا تحتاج شهادة wildcard من Caddy:

```
ibtkar.ly, *.ibtkar.ly {
    tls /etc/caddy/origin.pem /etc/caddy/origin.key
    encode zstd gzip
    reverse_proxy 127.0.0.1:8080 {
        health_uri /__health
        health_interval 5s
        header_up X-Forwarded-Proto https
        # عنوان الزائر الحقيقي يصل من Cloudflare في CF-Connecting-IP. لا تحذف هذا السطر (انظر الملاحظة تحته).
        header_up X-Forwarded-For {http.request.header.CF-Connecting-IP}
    }
}
```

**لماذا السطر الأخير ضروري (قست ذلك):** جدار الحماية داخل الحافة يحدّ كل عنوان بـ240 طلباً في الدقيقة. لو Caddy وضع عنوان Cloudflare مكان عنوان الزائر، فكل الزوار يبدون عنواناً واحداً: جرّبت 600 زائراً مختلفاً عبر Caddy، فمع السطر مرّ 600 من 600، وبدونه مرّ 240 فقط وانرفض 360 بالرمز 429. و`health_interval 5s` يجعل Caddy يرجع للمحوّل خلال 5 ثوانٍ بعد أي إعادة تشغيل بدل 30 ثانية من ردّ 503 (هذا الافتراضي، وقد رأيته). لأن CF-Connecting-IP يُصدَّق هنا، اسمح لمنافذ السيرفر بالدخول من عناوين Cloudflare فقط (ufw أو جدار مزوّدك)، وإلا يستطيع أي أحد يصل للسيرفر مباشرة أن يكتبه بنفسه ويتجاوز الحد. هذه التوصية لم أجرّبها.

(من دون Cloudflare أمام السيرفر: احذف سطر `X-Forwarded-For` من الأعلى، فـCaddy يضع عنوان الزائر الحقيقي بنفسه، وأبقِ `TRUST_PROXY=1`. وتحتاج شهادة wildcard، وهذا يتطلب نسخة Caddy فيها إضافة DNS لمزوّدك. لم أجرّب ذلك.)

**التحقق:** `curl -I https://ibtkar.ly/version.txt` ثم افتح `https://ibtkar.ly/__health`. جرّب موقع عميل: `https://abeir.ibtkar.ly`.

**التراجع:** أعد سجلي DNS إلى مشروع Pages. يأخذ دقائق.

**ما اختبرته وما لم أختبره:**

- مُختبَر (`web/tests/vps.test.cjs`، 19 فحصاً، على Node 22 أمام Supabase وهمي): ملفات الواجهة بنفس البايتات والترويسات، الرجوع إلى صفحة التطبيق للمسارات بلا ملف، 404 حقيقي للملف المفقود، رفض محاولات الخروج من المجلد وملفات الحافة الداخلية، موقع عميل يُخدم حسب الاسم من قاعدة البيانات ومعزولاً (sandbox)، اسم بلا موقع = 404، تجاهل ترويسات التوجيه المزوّرة حتى لو أرسل الزائر المفتاح الصحيح، كاش الصفحات يمنع الرجوع للقاعدة مع 1,500 زيارة من 600 زائراً مختلفاً (القياس في هذا الجهاز نحو 1,200 إلى 1,900 طلب في الثانية وp99 أقل من 60 مللي ثانية، وهو ليس قياس أداء حقيقياً)، حدّ الجدار: عنوان واحد أرسل 300 طلباً مرّ منها 240 ورُفض 60 بـ429 وزائر آخر لم يتأثر، إيقاف نظيف بـSIGTERM. وبدون أي تحذير أو خطأ مطبوع (كان Node يطبع تحذيراً عن صيغة الملف، فصار المحوّل يحمّل نسخة `.mjs` من الحزمة).
- مُختبَر يدوياً (ليس في ملف اختبار): إعداد Caddy أعلاه (نسخة 2.8.4، HTTP بدون TLS) أمام المحوّل: يمرّر الصفحة كاملة، والنتيجتان الموصوفتان فوق.
- **غير مُختبَر:** شهادات TLS، DNS، سيرفر حقيقي، وسلوك Supabase إن تغيّر النطاق (إذا بقي `ibtkar.ly` فلا تغيير في قوائم السماح، وإلا أضف النطاق الجديد في Authentication ← URL Configuration).
- الحماية من الطلبات الكثيرة: على الـVPS يعمل حدّ الجدار (240 طلب/دقيقة لكل عنوان) من الكود، لكنه في ذاكرة كل عملية على حدة: لو شغّلت عدة سيرفرات أو عدة عمليات، لكل واحدة عدّادها. الحدّ الموزّع (`RATE_LIMITER`) خاصية Cloudflare ولا يوجد على الـVPS. حماية DDoS الحقيقية تأتي من Cloudflare أمام السيرفر، لا من المحوّل.
- المحوّل يكتب نسخة من ملف الحافة في المجلد المؤقت للنظام عند التشغيل (وحدة systemd أعلاه فيها `PrivateTmp` فيصلح). لم أجرّبها تحت systemd.

## 4) التوسّع التلقائي بدون تدخلك

- **الآن، تلقائي وبلا تدخل:** الواجهة ومواقع العملاء على Cloudflare.
- **Supabase:** ليس تلقائياً. الترقية من اللوحة. تستطيع ضبط تنبيهات استهلاك من اللوحة لتعرف قبل الاختناق.
- **عدة سيرفرات VPS:** شغّل `server.mjs` على كل سيرفر واجعل موزّعاً أمامها (Cloudflare Load Balancing، أو Caddy بعدة `reverse_proxy` وفحص `/__health`). الكاش داخل ذاكرة كل سيرفر، فتغيير موقع يظهر خلال 15 ثانية عند الجميع.
- **إضافة سيرفر جديد تلقائياً عند الضغط:** غير مبنية. تحتاج مزوّد VPS له API (Hetzner، DigitalOcean) وصورة جاهزة، ومفتاح API منك عبر نموذج آمن، وقراراً منك في الحد الأقصى للتكلفة. في `docs/STATUS.md` تذكر الوثائق صفحة «مركز التشغيل» في الإدارة التي تضيف سيرفراً وتراقبه وتعيد تشغيل خدماته. لم أُشغّلها في هذه الجلسة، فلا أضمن عملها.
- **مواقع PHP/Node:** كل موقع في حاوية على سيرفر واحد. التوسع الأفقي يحتاج توزيع المواقع على سيرفرات (ما هو مبني).

## 5) ما أحتاجه منك إن أردت أن أكمل

1. مزوّد الـVPS وعنوان IP، وهل تريده بديلاً أم نسخة احتياطية.
2. هل تبقي DNS على Cloudflare (الأسهل) أم تنقله.
3. لو تريد إضافة سيرفرات تلقائياً: المزوّد ومفتاح API (عبر نموذج آمن، لا في المحادثة) والحد الأقصى لعدد السيرفرات وتكلفته.
4. بعد أن تنفّذ الخطوات في الأعلى: الناتج الذي يظهر لك، وأصلح معك أي فرق.
