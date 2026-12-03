#!/usr/bin/env node
/*
 * scripts/backup-full.mjs — نسخة احتياطية كاملة وقابلة للنقل: قاعدة البيانات + ملفات التخزين (الصور وملفات عروض الأسعار).
 *
 *   SUPABASE_URL=https://xxxx.supabase.co \
 *   SUPABASE_SERVICE_KEY=...            (service_role: لا تضعه في المستودع ولا ترسله لأحد) \
 *   SUPABASE_DB_URL='postgresql://postgres.xxxx:PASS@aws-0-....pooler.supabase.com:5432/postgres' \
 *   node scripts/backup-full.mjs [--out DIR] [--skip-db] [--skip-storage] [--encrypt]
 *
 *   --encrypt  يضغط المجلد ويشفّره (AES-256) بعبارة سرّ من BACKUP_PASSPHRASE ويحذف المجلد المكشوف.
 *
 * يخرج بكود غير صفري إذا فشل أي جزء (لا «نجاح» كاذب). يكتب manifest.json بحجم وبصمة SHA-256 لكل ملف.
 * المتطلبات: Node 18+، و pg_dump (النسخة نفسها أو أحدث من نسخة Postgres عند Supabase)، و openssl/tar لـ --encrypt.
 * استعمال الاستعادة والنقل إلى VPS: docs/MIGRATE_TO_VPS.md
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const enc = (p) => p.split('/').map(encodeURIComponent).join('/');

/* كل كائنات حاوية (bucket) بالتكرار على المجلدات؛ المجلد عنصر بلا id */
export async function listAll(base, key, bucket, prefix = '') {
  const out = [];
  for (let offset = 0; ; offset += 100) {
    const r = await fetch(`${base}/storage/v1/object/list/${encodeURIComponent(bucket)}`, {
      method: 'POST', headers: { authorization: 'Bearer ' + key, apikey: key, 'content-type': 'application/json' },
      body: JSON.stringify({ prefix, limit: 100, offset, sortBy: { column: 'name', order: 'asc' } }),
    });
    if (!r.ok) throw new Error(`list ${bucket}/${prefix}: HTTP ${r.status}`);
    const rows = await r.json();
    for (const it of rows) {
      const p = prefix ? prefix + '/' + it.name : it.name;
      if (it.id == null) out.push(...await listAll(base, key, bucket, p)); else out.push({ path: p, size: it.metadata && it.metadata.size });
    }
    if (rows.length < 100) break;
  }
  return out;
}

export async function backupStorage(base, key, dir, log = console.log) {
  const rb = await fetch(base + '/storage/v1/bucket', { headers: { authorization: 'Bearer ' + key, apikey: key } });
  if (!rb.ok) throw new Error('buckets: HTTP ' + rb.status);
  const buckets = await rb.json(), files = [];
  for (const b of buckets) {
    const list = await listAll(base, key, b.name);
    log(`  bucket ${b.name}${b.public ? ' (public)' : ''}: ${list.length} files`);
    let i = 0;
    const worker = async () => {
      while (i < list.length) {
        const f = list[i++], dest = path.join(dir, 'storage', b.name, f.path);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        const r = await fetch(`${base}/storage/v1/object/${encodeURIComponent(b.name)}/${enc(f.path)}`, { headers: { authorization: 'Bearer ' + key, apikey: key } });
        if (!r.ok) throw new Error(`download ${b.name}/${f.path}: HTTP ${r.status}`);
        const buf = Buffer.from(await r.arrayBuffer());
        if (f.size != null && Number(f.size) !== buf.length) throw new Error(`size mismatch ${b.name}/${f.path}: ${buf.length} != ${f.size}`);
        fs.writeFileSync(dest, buf);
        files.push({ file: path.relative(dir, dest).split(path.sep).join('/'), bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') });
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
  }
  return { buckets: buckets.map((b) => ({ name: b.name, public: !!b.public, file_size_limit: b.file_size_limit || null, allowed_mime_types: b.allowed_mime_types || null })), files };
}

/* pg_dump: بيانات الاتصال تُمرَّر بمتغيرات البيئة (لا تظهر كلمة المرور في قائمة العمليات) */
function dump(dbUrl, args, file) {
  const u = new URL(dbUrl);
  const env = { ...process.env, PGHOST: u.hostname, PGPORT: u.port || '5432', PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password), PGDATABASE: u.pathname.slice(1) || 'postgres', PGSSLMODE: 'require' };
  const r = spawnSync('pg_dump', ['--no-owner', '--no-privileges', '-f', file, ...args], { env, encoding: 'utf8' });
  if (r.error) throw new Error('pg_dump غير مثبّت: ' + r.error.message);
  if (r.status !== 0) throw new Error('pg_dump فشل: ' + (r.stderr || '').trim().split('\n').slice(-3).join(' | '));
}

async function main() {
  const a = process.argv.slice(2), flag = (n) => a.includes(n), val = (n) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : null; };
  const base = (process.env.SUPABASE_URL || '').replace(/\/$/, ''), key = process.env.SUPABASE_SERVICE_KEY, dbUrl = process.env.SUPABASE_DB_URL;
  const need = [];
  if (!flag('--skip-storage') && (!base || !key)) need.push('SUPABASE_URL و SUPABASE_SERVICE_KEY (أو --skip-storage)');
  if (!flag('--skip-db') && !dbUrl) need.push('SUPABASE_DB_URL (أو --skip-db)');
  if (flag('--encrypt') && !process.env.BACKUP_PASSPHRASE) need.push('BACKUP_PASSPHRASE لأن --encrypt مفعّل');
  if (need.length) { console.error('ناقص:\n - ' + need.join('\n - ')); process.exit(2); }
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 13).replace('T', '-');
  const dir = path.resolve(val('--out') || `backups/ibtikar-${stamp}`);
  fs.mkdirSync(dir, { recursive: true });
  const manifest = { created_at: new Date().toISOString(), source: base || null, files: [] };
  if (!flag('--skip-db')) {
    console.log('قاعدة البيانات…');
    dump(dbUrl, ['--schema=public'], path.join(dir, 'db-public.sql'));
    /* حسابات الدخول فقط (المستخدمون والهويات وعوامل التحقق بخطوتين)؛ الجلسات ورموز التحديث لا تُنسخ: يسجّل الناس دخولهم من جديد */
    dump(dbUrl, ['--data-only', '--column-inserts', '--table=auth.users', '--table=auth.identities', '--table=auth.mfa_factors'], path.join(dir, 'db-auth-data.sql'));
    for (const f of ['db-public.sql', 'db-auth-data.sql']) {
      const buf = fs.readFileSync(path.join(dir, f));
      if (buf.length < 200) throw new Error(f + ' فارغ تقريباً');
      manifest.files.push({ file: f, bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') });
    }
  }
  if (!flag('--skip-storage')) {
    console.log('التخزين…');
    const s = await backupStorage(base, key, dir);
    manifest.buckets = s.buckets; manifest.files.push(...s.files);
  }
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`تم: ${manifest.files.length} ملفاً في ${dir}`);
  if (flag('--encrypt')) {
    const tgz = dir + '.tar.gz', out = tgz + '.enc';
    let r = spawnSync('tar', ['-czf', tgz, '-C', path.dirname(dir), path.basename(dir)]);
    if (r.status !== 0) throw new Error('tar فشل');
    r = spawnSync('openssl', ['enc', '-aes-256-cbc', '-pbkdf2', '-iter', '200000', '-salt', '-in', tgz, '-out', out, '-pass', 'env:BACKUP_PASSPHRASE'], { env: process.env });
    if (r.status !== 0) throw new Error('openssl فشل');
    fs.rmSync(tgz); fs.rmSync(dir, { recursive: true });
    console.log('مشفّرة: ' + out + '\nفكّها: openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in FILE.enc -pass env:BACKUP_PASSPHRASE | tar -xz');
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error('فشل النسخ الاحتياطي: ' + e.message); process.exit(1); });
