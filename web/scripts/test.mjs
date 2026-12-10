// Builds (if needed) and runs the browser tests against dist/ with the mock backend:  npm test
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (!fs.existsSync(path.join(web, 'dist', 'index.html')) || process.argv.includes('--build')) {
  const b = spawnSync('node', ['scripts/build.mjs', '--no-zip'], { cwd: web, stdio: 'inherit' });
  if (b.status) process.exit(b.status);
}
let bad = 0;
for (const f of ['nav', 'routes', 'once', 'edge', 'site', 'motion', 'reveal', 'services', 'push', 'chatx', 'inbox', 'assistants', 'oauth', 'sitectl', 'sitegen', 'sitepages', 'siterules', 'studio', 'vps', 'inside', 'boot', 'perf']) {
  console.log(`\n=== ${f} ===`);
  const r = spawnSync('node', [`tests/${f}.test.cjs`], { cwd: web, stdio: 'inherit' });
  if (r.status) bad++;
}
console.log(bad ? `\n${bad} suite(s) failed` : '\nall suites passed');
process.exit(bad ? 1 : 0);
