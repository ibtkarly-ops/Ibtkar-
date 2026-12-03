#!/usr/bin/env node
/*
 * يرفع ملفات نسخة backup-full (المجلد storage/ + manifest.json) إلى Supabase جديد (مثلاً المُستضاف ذاتياً على VPS).
 *   NEW_SUPABASE_URL=https://api.example.com NEW_SERVICE_KEY=... node scripts/vps/restore-storage.mjs <مجلد-النسخة>
 * يتحقق من SHA-256 لكل ملف قبل الرفع، ينشئ الحاويات (public/private وحدود الحجم)، ويرفع بـ upsert (آمن لإعادة التشغيل).
 * يخرج بكود غير صفري عند أي فشل.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const MIME = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', pdf: 'application/pdf' };
const enc = (p) => p.split('/').map(encodeURIComponent).join('/');

export async function restoreStorage(base, key, dir, log = console.log) {
  const man = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')), H = { authorization: 'Bearer ' + key, apikey: key };
  for (const b of man.buckets || []) {
    const r = await fetch(base + '/storage/v1/bucket', { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ id: b.name, name: b.name, public: b.public, file_size_limit: b.file_size_limit, allowed_mime_types: b.allowed_mime_types }) });
    if (!r.ok && r.status !== 409 && !/already exists/i.test(await r.text())) throw new Error(`bucket ${b.name}: HTTP ${r.status}`);
    log(`  bucket ${b.name}${b.public ? ' (public)' : ''}`);
  }
  const files = (man.files || []).filter((f) => f.file.startsWith('storage/')); let n = 0;
  for (const f of files) {
    const buf = fs.readFileSync(path.join(dir, f.file));
    if (crypto.createHash('sha256').update(buf).digest('hex') !== f.sha256) throw new Error('البصمة لا تطابق (ملف تالف): ' + f.file);
    const [, bucket, ...rest] = f.file.split('/'), ext = rest.join('/').split('.').pop().toLowerCase();
    const r = await fetch(`${base}/storage/v1/object/${encodeURIComponent(bucket)}/${enc(rest.join('/'))}`, { method: 'POST', headers: { ...H, 'content-type': MIME[ext] || 'application/octet-stream', 'x-upsert': 'true' }, body: buf });
    if (!r.ok) throw new Error(`upload ${f.file}: HTTP ${r.status}`);
    n++;
  }
  return n;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const base = (process.env.NEW_SUPABASE_URL || '').replace(/\/$/, ''), key = process.env.NEW_SERVICE_KEY, dir = process.argv[2];
  if (!base || !key || !dir) { console.error('الاستعمال: NEW_SUPABASE_URL=… NEW_SERVICE_KEY=… node scripts/vps/restore-storage.mjs <مجلد-النسخة>'); process.exit(2); }
  restoreStorage(base, key, path.resolve(dir)).then((n) => console.log(`تم رفع ${n} ملفاً`)).catch((e) => { console.error('فشل: ' + e.message); process.exit(1); });
}
