"use strict";
// scripts/backup-full.mjs against a mock Storage API: nested folders, pagination (>100 objects), size verification,
// manifest checksums, failure => non-zero exit, encryption round trip, missing settings refused.
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');
let fails = 0; const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + '  ' + n); if (!c) fails++; };
const KEY = 'svc-test-key';
const FILES = { 'site-assets': {}, 'quote-files': { 'q/a b.pdf': Buffer.from('pdf-bytes') } };
for (let i = 0; i < 130; i++) FILES['site-assets'][`s1/img${String(i).padStart(3, '0')}.webp`] = Buffer.from('img' + i);
FILES['site-assets']['s2/deep/x.webp'] = Buffer.from('deep');
let breakDownload = false; const GOT = { buckets: [], objs: {} };
const srv = http.createServer((req, res) => {
  if (req.headers.authorization !== 'Bearer ' + KEY) { res.statusCode = 401; return res.end('{}'); }
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/storage/v1/bucket' && req.method === 'POST') { let b = ''; req.on('data', (d) => b += d); req.on('end', () => { GOT.buckets.push(JSON.parse(b)); res.end('{}'); }); return; }
  if (/^\/storage\/v1\/object\/[^/]+\/.+/.test(u.pathname) && req.method === 'POST' && !u.pathname.startsWith('/storage/v1/object/list/')) { const ch = []; req.on('data', (d) => ch.push(d)); req.on('end', () => { GOT.objs[decodeURIComponent(u.pathname.slice('/storage/v1/object/'.length))] = { body: Buffer.concat(ch), ct: req.headers['content-type'], up: req.headers['x-upsert'] }; res.end('{}'); }); return; }
  if (u.pathname === '/storage/v1/bucket') return res.end(JSON.stringify(Object.keys(FILES).map((n) => ({ name: n, public: n === 'site-assets' }))));
  let m = /^\/storage\/v1\/object\/list\/(.+)$/.exec(u.pathname);
  if (m && req.method === 'POST') {
    let b = ''; req.on('data', (d) => b += d); req.on('end', () => {
      const { prefix, limit, offset } = JSON.parse(b), files = FILES[decodeURIComponent(m[1])], pre = prefix ? prefix + '/' : '', seen = new Map();
      for (const p of Object.keys(files)) if (p.startsWith(pre)) { const rest = p.slice(pre.length), n = rest.split('/')[0]; if (!seen.has(n)) seen.set(n, rest.includes('/') ? { name: n, id: null } : { name: n, id: 'i' + n, metadata: { size: files[p].length } }); }
      res.end(JSON.stringify([...seen.values()].sort((x, y) => x.name < y.name ? -1 : 1).slice(offset, offset + limit)));
    }); return;
  }
  m = /^\/storage\/v1\/object\/([^/]+)\/(.+)$/.exec(u.pathname);
  if (m) { if (breakDownload) { res.statusCode = 500; return res.end(); } const f = FILES[decodeURIComponent(m[1])][decodeURIComponent(m[2])]; if (!f) { res.statusCode = 404; return res.end(); } return res.end(f); }
  res.statusCode = 404; res.end();
});
// async: the mock server lives in this process, a blocking spawnSync would deadlock it
const run = (args, env) => new Promise((res) => { const p = spawn(process.execPath, [path.join(__dirname, '../scripts/backup-full.mjs'), ...args], { env: { ...process.env, ...env } }); let o = '', e = ''; p.stdout.on('data', (d) => o += d); p.stderr.on('data', (d) => e += d); p.on('close', (status) => res({ status, stdout: o, stderr: e })); });
srv.listen(0, async () => {
  const url = 'http://127.0.0.1:' + srv.address().port, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bk-'));
  let r = await run(['--skip-db'], {}); check('no settings: refused with exit 2', r.status === 2);
  r = await run(['--skip-db', '--encrypt', '--out', tmp + '/x'], { SUPABASE_URL: url, SUPABASE_SERVICE_KEY: KEY }); check('--encrypt without a passphrase: refused', r.status === 2 && /BACKUP_PASSPHRASE/.test(r.stderr));
  const out = tmp + '/b1'; r = await run(['--skip-db', '--out', out], { SUPABASE_URL: url, SUPABASE_SERVICE_KEY: KEY });
  check('storage-only backup succeeds', r.status === 0 || (console.log(r.stderr), false));
  const man = JSON.parse(fs.readFileSync(out + '/manifest.json', 'utf8'));
  check('every object downloaded (130 + 1 nested + 1 with a space)', man.files.length === 132);
  check('paging past 100 objects works', fs.existsSync(out + '/storage/site-assets/s1/img129.webp'));
  check('nested folders and names with spaces survive', fs.readFileSync(out + '/storage/site-assets/s2/deep/x.webp', 'utf8') === 'deep' && fs.readFileSync(out + '/storage/quote-files/q/a b.pdf', 'utf8') === 'pdf-bytes');
  check('manifest has correct SHA-256 per file', man.files.every((f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(out, f.file))).digest('hex') === f.sha256));
  check('manifest records the buckets and which are public', man.buckets.find((b) => b.name === 'site-assets').public === true && man.buckets.find((b) => b.name === 'quote-files').public === false);
  breakDownload = true; r = await run(['--skip-db', '--out', tmp + '/b2'], { SUPABASE_URL: url, SUPABASE_SERVICE_KEY: KEY });
  check('a failed download = non-zero exit (never a false success)', r.status === 1 && /HTTP 500/.test(r.stderr)); breakDownload = false;
  r = await run(['--skip-db', '--out', tmp + '/b3'], { SUPABASE_URL: url, SUPABASE_SERVICE_KEY: 'wrong' }); check('wrong key = non-zero exit', r.status === 1);
  r = await run(['--skip-db', '--encrypt', '--out', tmp + '/b4'], { SUPABASE_URL: url, SUPABASE_SERVICE_KEY: KEY, BACKUP_PASSPHRASE: 'correct horse' });
  check('encrypted run succeeds and leaves only the .enc file', r.status === 0 && fs.existsSync(tmp + '/b4.tar.gz.enc') && !fs.existsSync(tmp + '/b4') && !fs.existsSync(tmp + '/b4.tar.gz'));
  const dec = spawnSync('sh', ['-c', `openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in ${tmp}/b4.tar.gz.enc -pass env:P | tar -tz | grep -c manifest.json`], { env: { ...process.env, P: 'correct horse' }, encoding: 'utf8' });
  check('the encrypted file opens with the passphrase', dec.stdout.trim() === '1');
  const bad = spawnSync('sh', ['-c', `openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in ${tmp}/b4.tar.gz.enc -pass env:P 2>/dev/null | tar -tz 2>/dev/null | wc -l`], { env: { ...process.env, P: 'wrong' }, encoding: 'utf8' });
  check('and not with a wrong one', bad.stdout.trim() === '0');
  check('the service key is never printed', !(r.stdout + r.stderr).includes(KEY));
  // restore into a "new server" (same mock records what it receives)
  const rs = async (d) => { const { restoreStorage } = await import('../scripts/vps/restore-storage.mjs'); return restoreStorage(url, KEY, d, () => {}); };
  const n = await rs(out);
  check('restore: every object uploaded (' + n + ')', n === 132 && Object.keys(GOT.objs).length === 132);
  check('restore: buckets created with their public flag', GOT.buckets.find((b) => b.name === 'site-assets').public === true && GOT.buckets.find((b) => b.name === 'quote-files').public === false);
  check('restore: content identical, correct content-type, upsert on', GOT.objs['site-assets/s2/deep/x.webp'].body.toString() === 'deep' && GOT.objs['site-assets/s2/deep/x.webp'].ct === 'image/webp' && GOT.objs['quote-files/q/a b.pdf'].ct === 'application/pdf' && GOT.objs['quote-files/q/a b.pdf'].up === 'true');
  fs.appendFileSync(out + '/storage/site-assets/s2/deep/x.webp', 'tamper');
  let err = ''; try { await rs(out); } catch (e) { err = e.message; }
  check('restore: a corrupted file is caught by its checksum before upload', /البصمة/.test(err));
  srv.close(); fs.rmSync(tmp, { recursive: true });
  console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
});
