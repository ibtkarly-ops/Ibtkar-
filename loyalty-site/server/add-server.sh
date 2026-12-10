#!/usr/bin/env bash
# إضافة سيرفر VPS جديد لـ«ختم» بأمر واحد من جهازك:
#   bash loyalty-site/server/add-server.sh root@1.2.3.4 khatm.example.ly
# يثبّت Docker لو ناقص، ينسخ الموقع، ويشغّله بـHTTPS تلقائي. آمن لإعادة التشغيل (يحدّث فقط).
# المتطلبات: ssh بمفتاح، ونطاق (DNS A) يشير لعنوان السيرفر. الداتا كلها في Supabase، فالسيرفر بلا حالة:
# تضيف كم سيرفر تبي خلف DNS round-robin أو Cloudflare Load Balancer، وتحذف أي واحد بلا فقدان بيانات.
set -euo pipefail
HOST="${1:?الاستعمال: add-server.sh user@host domain}"
DOMAIN="${2:?اكتب النطاق}"
[[ "$DOMAIN" =~ ^[a-zA-Z0-9.-]+$ ]] || { echo "نطاق غير صالح" >&2; exit 1; }
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REMOTE=/opt/khatm

echo "==> تجهيز $HOST"
ssh -o StrictHostKeyChecking=accept-new "$HOST" 'command -v docker >/dev/null 2>&1 || curl -fsSL https://get.docker.com | sh; mkdir -p /opt/khatm'

echo "==> نسخ الموقع"
tar -C "$SRC" --exclude=worker --exclude=README.md -czf - . | ssh "$HOST" "tar -xzf - -C $REMOTE"

echo "==> تشغيل"
ssh "$HOST" "cd $REMOTE/server && printf 'DOMAIN=%s\n' '$DOMAIN' > .env && docker compose up -d --build"

echo "✅ تم: https://$DOMAIN  (تأكد إن DNS يشير للسيرفر؛ الشهادة تنزل تلقائيًا خلال دقائق)"
