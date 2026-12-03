"use strict";
// Runs the browser tests and prints a summary. Default: public/ over file://, one test at a time.
//   node tests/run.js                         all tests against public/
//   IBK_DIR=dist IBK_HTTP=1 node tests/run.js  the same tests against the built dist/ over http
//   IBK_JOBS=2 node tests/run.js cart pathsite only some tests, two at a time (more jobs => timing flakiness)
const { spawn } = require('child_process');
const path = require('path');
const ALL = ['payments', 'ops', 'engine', 'wizard', 'wizard2', 'sitechat', 'contracts', 'gensite', 'variety', 'edit', 'admin-chat', 'items', 'cart', 'banners', 'contract-gate', 'storage-cap', 'apps', 'pathsite', 'auth', 'repro-hang', 'freeze', 'admin-browse', 'bottom-nav', 'motion', 'sweep', 'lazy', 'edge', 'waf', 'prerender', 'budget', 'booking', 'suite-ui', 'suite-dash', 'security-ui', 'ux', 'password', 'auth-ux', 'backup', 'subs', 'letters'];
const list = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
const jobs = Math.max(1, +process.env.IBK_JOBS || 1);
const results = [];
let next = 0;
function runOne(name) {
  return new Promise((resolve) => {
    const t0 = Date.now(); let out = '';
    const p = spawn(process.execPath, [path.join(__dirname, name + '.js')], { env: process.env });
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
    const kill = setTimeout(() => { out += '\nTIMEOUT'; p.kill('SIGKILL'); }, 10 * 60 * 1000);
    p.on('close', (code) => {
      clearTimeout(kill);
      const fails = out.split('\n').filter((l) => /^FAIL|Error|TIMEOUT/.test(l));
      results.push({ name, code, ms: Date.now() - t0, fails, out });
      console.log(`${code === 0 ? 'ok  ' : 'FAIL'}  ${name.padEnd(14)} ${((Date.now() - t0) / 1000).toFixed(1)}s${code ? '\n      ' + fails.slice(0, 6).join('\n      ') : ''}`);
      resolve();
    });
  });
}
(async () => {
  console.log(`target: ${process.env.IBK_DIR || 'public'} via ${process.env.IBK_HTTP ? 'http' : 'file://'}, ${jobs} at a time`);
  await Promise.all(Array.from({ length: jobs }, async () => { while (next < list.length) await runOne(list[next++]); }));
  const bad = results.filter((r) => r.code !== 0);
  console.log(`\n${results.length - bad.length}/${results.length} passed`);
  if (bad.length && process.env.IBK_VERBOSE) bad.forEach((r) => console.log(`\n===== ${r.name}\n${r.out}`));
  process.exit(bad.length ? 1 : 0);
})();
