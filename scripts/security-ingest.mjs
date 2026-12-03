#!/usr/bin/env node
/*
 * scripts/security-ingest.mjs — uploads scanner results (SARIF, or `npm audit --json`) to the Security Center.
 *
 *   node scripts/security-ingest.mjs <tool> <file> [--dry]
 *     tool: gitleaks | semgrep | trivy | npm-audit | osv | zap
 *
 * It calls the database function sec_ingest_findings with the CI upload key (platform_settings 'security.ingest_key', set by the Super Admin
 * in Security Center → Settings; kept as the GitHub secret SECURITY_INGEST_KEY). Only the findings travel (rule, severity, file:line, message):
 * a Gitleaks finding is sent WITHOUT the matched secret text (that field is dropped here before upload).
 * The key is read from the environment and never printed. --dry parses and prints the mapped findings without sending anything.
 */
import fs from 'node:fs';

const [tool, file, flag] = process.argv.slice(2);
const TOOLS = ['gitleaks', 'semgrep', 'trivy', 'npm-audit', 'osv', 'zap'];
if (!TOOLS.includes(tool) || !file) { console.error('usage: security-ingest.mjs <' + TOOLS.join('|') + '> <file> [--dry]'); process.exit(2); }
const dry = flag === '--dry';

const sev = (ss, level) => !isNaN(ss) ? (ss >= 9 ? 'critical' : ss >= 7 ? 'high' : ss >= 4 ? 'medium' : 'low') : ({ error: 'high', warning: 'medium', note: 'low', none: 'info' })[level || 'warning'] || 'low';
const clip = (s, n) => String(s ?? '').slice(0, n);

function fromSarif(j) {
  const out = [];
  for (const run of j.runs || []) {
    const rules = {};
    for (const r of (run.tool && run.tool.driver && run.tool.driver.rules) || []) rules[r.id] = r;
    for (const r of run.results || []) {
      const rule = rules[r.ruleId] || {};
      const ss = parseFloat((rule.properties && rule.properties['security-severity']) || (r.properties && r.properties['security-severity']));
      const loc = r.locations && r.locations[0] && r.locations[0].physicalLocation;
      const uri = loc && loc.artifactLocation && loc.artifactLocation.uri, line = loc && loc.region && loc.region.startLine;
      // gitleaks puts the secret text in `snippet`; we never read it
      out.push({ rule: clip(r.ruleId || 'unknown', 120), severity: tool === 'gitleaks' ? 'high' : sev(ss, r.level), object: clip((uri || '') + (line ? ':' + line : ''), 300),
        detail: clip(tool === 'gitleaks' ? (rule.shortDescription && rule.shortDescription.text) || 'possible secret' : (r.message && (r.message.text || r.message.markdown)), 600),
        suggestion: clip((rule.help && rule.help.text) || (rule.shortDescription && rule.shortDescription.text) || '', 400) });
      if (out.length >= 500) return out;
    }
  }
  return out;
}
function fromNpmAudit(j) {
  const out = [], m = { critical: 'critical', high: 'high', moderate: 'medium', low: 'low', info: 'info' };
  for (const [name, v] of Object.entries(j.vulnerabilities || {})) {
    const via = (v.via || []).find((x) => typeof x === 'object') || {};
    out.push({ rule: clip(via.source ? 'GHSA/' + via.source : 'npm.' + name, 120), severity: m[v.severity] || 'low', object: clip(name + (v.range ? '@' + v.range : ''), 300),
      detail: clip(via.title || ('vulnerable dependency ' + name), 600), suggestion: clip(v.fixAvailable ? 'npm audit fix' : 'no fix published yet', 400) });
  }
  return out;
}

let raw; try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { console.error('cannot read ' + file + ': ' + e.message); process.exit(2); }
const findings = tool === 'npm-audit' ? fromNpmAudit(raw) : fromSarif(raw);
console.log(`${tool}: ${findings.length} finding(s) from ${file}`);
if (dry) { console.log(JSON.stringify(findings.slice(0, 20), null, 2)); process.exit(0); }

const key = process.env.SECURITY_INGEST_KEY;
if (!key) { console.error('SECURITY_INGEST_KEY is not set: nothing uploaded (set it as a repository secret and in Security Center → Settings).'); process.exit(0); }
const html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const url = process.env.SUPABASE_URL || (/const SB_URL\s*=\s*'([^']+)'/.exec(html) || [])[1];
const anon = process.env.SUPABASE_ANON_KEY || (/const SB_KEY\s*=\s*'([^']+)'/.exec(html) || [])[1];
if (!url || !anon) { console.error('SUPABASE_URL / SUPABASE_ANON_KEY not found'); process.exit(2); }
const res = await fetch(url + '/rest/v1/rpc/sec_ingest_findings', { method: 'POST', headers: { apikey: anon, authorization: 'Bearer ' + anon, 'content-type': 'application/json' },
  body: JSON.stringify({ p_key: key, p_tool: tool, p_findings: findings, p_complete: true }) });
const body = await res.text();
let j; try { j = JSON.parse(body); } catch { j = null; }
if (!res.ok || !j || j.ok === false) { console.error('upload failed: HTTP ' + res.status + ' ' + (j && j.error ? j.error : clip(body, 200))); process.exit(1); }
console.log(`uploaded: ${j.findings} finding(s), ${j.new} new, ${j.fixed} marked fixed`);
