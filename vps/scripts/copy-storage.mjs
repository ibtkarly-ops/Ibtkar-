#!/usr/bin/env node
// Copies every object of every bucket from the OLD project to the NEW (self-hosted) one through the Storage REST API.
// Read-only on the source. Needs both service-role keys (never commit them):
//   OLD_URL OLD_SERVICE_KEY NEW_URL NEW_SERVICE_KEY node vps/scripts/copy-storage.mjs [--dry]
const { OLD_URL, OLD_SERVICE_KEY, NEW_URL, NEW_SERVICE_KEY } = process.env;
if (!OLD_URL || !OLD_SERVICE_KEY || !NEW_URL || !NEW_SERVICE_KEY) { console.error('set OLD_URL OLD_SERVICE_KEY NEW_URL NEW_SERVICE_KEY'); process.exit(2); }
const dry = process.argv.includes('--dry');
const H = (k) => ({ apikey: k, authorization: 'Bearer ' + k });
const j = async (u, k, init) => { const r = await fetch(u, { ...init, headers: { ...H(k), ...(init && init.headers) } }); if (!r.ok) throw new Error(u + ' -> ' + r.status + ' ' + (await r.text()).slice(0, 200)); return r; };
async function listAll(base, key, bucket, prefix = '') {
  const out = []; let offset = 0;
  for (;;) {
    const rows = await (await j(base + '/storage/v1/object/list/' + bucket, key, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prefix, limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } }) })).json();
    for (const r of rows) { if (r.id === null) out.push(...await listAll(base, key, bucket, prefix + r.name + '/')); else out.push(prefix + r.name); }
    if (rows.length < 1000) break; offset += 1000;
  }
  return out;
}
const buckets = await (await j(OLD_URL + '/storage/v1/bucket', OLD_SERVICE_KEY)).json();
let copied = 0, failed = 0, bytes = 0;
for (const b of buckets) {
  const have = await fetch(NEW_URL + '/storage/v1/bucket/' + b.id, { headers: H(NEW_SERVICE_KEY) });
  if (!have.ok && !dry) await j(NEW_URL + '/storage/v1/bucket', NEW_SERVICE_KEY, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: b.id, name: b.name, public: b.public, file_size_limit: b.file_size_limit, allowed_mime_types: b.allowed_mime_types }) });
  const files = await listAll(OLD_URL, OLD_SERVICE_KEY, b.id);
  console.log(`bucket ${b.id}: ${files.length} objects${b.public ? ' (public)' : ''}`);
  for (const f of files) {
    if (dry) continue;
    try {
      const src = await j(OLD_URL + '/storage/v1/object/' + b.id + '/' + f.split('/').map(encodeURIComponent).join('/'), OLD_SERVICE_KEY);
      const buf = Buffer.from(await src.arrayBuffer());
      await j(NEW_URL + '/storage/v1/object/' + b.id + '/' + f.split('/').map(encodeURIComponent).join('/'), NEW_SERVICE_KEY, { method: 'POST', headers: { 'content-type': src.headers.get('content-type') || 'application/octet-stream', 'x-upsert': 'true' }, body: buf });
      copied++; bytes += buf.length;
    } catch (e) { failed++; console.error('FAILED', b.id, f, e.message); }
  }
}
console.log(dry ? 'dry run only' : `copied ${copied} objects (${(bytes / 1e6).toFixed(1)} MB), failed ${failed}`);
process.exit(failed ? 1 : 0);
