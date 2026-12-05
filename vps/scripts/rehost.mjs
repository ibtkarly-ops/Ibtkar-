#!/usr/bin/env node
// Points a copy of the built bundle at a different Supabase (e.g. your self-hosted one). Never edits dist/ in place.
//   node vps/scripts/rehost.mjs --out build/vps --sb-url https://api.example.com --anon-key <ANON_KEY>
import fs from 'node:fs';
import path from 'node:path';
const arg = (n) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : undefined; };
const out = arg('out'), url = arg('sb-url'), key = arg('anon-key'), src = arg('src') || 'dist';
if (!out || !url || !key) { console.error('usage: rehost.mjs --out DIR --sb-url https://api.example.com --anon-key KEY [--src dist]'); process.exit(2); }
if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(url)) { console.error('--sb-url must be an https origin without a path'); process.exit(2); }
if (!/^[A-Za-z0-9._-]{20,}$/.test(key)) { console.error('--anon-key looks invalid'); process.exit(2); }
const OLD_URL = 'https://ppegbmqkcdwopakewetl.supabase.co', OLD_KEY = 'sb_publishable_5Ch9XW29qSLTxPuqvVVBnA_jjHsHtu0';
fs.rmSync(out, { recursive: true, force: true }); fs.cpSync(src, out, { recursive: true });
let n = 0;
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) { walk(f); continue; }
    if (!/\.(html|js|mjs|json|webmanifest)$/.test(e.name)) continue;
    const s = fs.readFileSync(f, 'utf8');
    if (!s.includes(OLD_URL) && !s.includes(OLD_KEY) && !s.includes('ppegbmqkcdwopakewetl')) continue;
    fs.writeFileSync(f, s.split(OLD_URL).join(url).split(OLD_KEY).join(key).split('ppegbmqkcdwopakewetl').join(new URL(url).hostname.split('.')[0]));
    n++; console.log('rewrote', path.relative(out, f));
  }
})(out);
// verify nothing still points at the old project
let left = 0;
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (/\.(html|js|mjs|json)$/.test(e.name) && fs.readFileSync(f, 'utf8').includes('ppegbmqkcdwopakewetl')) { left++; console.error('STILL references the old project:', f); } } })(out);
if (left) process.exit(1);
console.log(n + ' files rewritten; no reference to the old project remains');
