// IBTIKAR web build: source (web/src) -> deploy folder (web/dist) + zip.
//
//   node scripts/build.mjs            build dist/ and ibtikar-deploy-vNN.zip
//   node scripts/build.mjs --no-zip   build dist/ only
//
// What it does (no framework, no bundler magic):
//   - JS chunks are classic scripts that share one global scope (like the app always did). Each chunk is the
//     concatenation of the files listed in CHUNKS, minified with esbuild (top-level names are kept on purpose).
//   - CSS files are concatenated in order and minified into one hashed stylesheet.
//   - Every file under /assets gets a content hash. Source files refer to assets by logical name
//     (e.g. /assets/gen.js); the build rewrites those names to the hashed ones everywhere.
//   - static/ is copied as-is (worker, headers, icons, c/ pages ...).
import { build, transform } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const ZIP = path.join(ROOT, `ibtikar-deploy-v${VERSION.split('.')[0]}.zip`);
const noZip = process.argv.includes('--no-zip');

const read = (p) => fs.readFileSync(path.join(SRC, p), 'utf8');
const hash = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);
const mkdir = (p) => fs.mkdirSync(p, { recursive: true });

// ---- chunk definitions ---------------------------------------------------------------------------------------------
// order matters inside a chunk. `deps` are loaded first by the runtime loader.
const CHUNKS = {
  core: { files: ['js/kernel/ui.js', 'legacy/core.js', 'js/kernel/shell.js', 'js/kernel/nav.js', 'js/kernel/fx.js', 'js/views/public.js','js/views/band.js', 'js/kernel/boot.js'], deps: [] },
  ux: { files: ['legacy/ux.js'], deps: [] },
  dash: { files: ['legacy/dash.js', 'js/views/services.js', 'js/views/push.js', 'js/views/chatx.js', 'js/views/inbox.js', 'js/views/sitectl.js', 'js/views/bizui.js', 'js/views/assistants.js'], deps: ['ux'] },
  admin: { files: ['legacy/admin.js'], deps: ['ux', 'dash'] },
  gen: { files: ['legacy/gen.js'], deps: [] },
  en: { files: ['legacy/en.js'], deps: [] },
};
const CSS_FILES = ['css/tokens.css', 'css/base.css', 'css/shell.css', 'css/public.css', 'css/app.css', 'css/ported.css', 'css/motion.css', 'css/anim.css', 'css/skin.css', 'css/sitectl.css', 'css/biz.css', 'css/assistants.css'];

fs.rmSync(DIST, { recursive: true, force: true });
mkdir(path.join(DIST, 'assets'));

// ---- 1. static files ------------------------------------------------------------------------------------------------
fs.cpSync(path.join(SRC, 'static'), DIST, { recursive: true });

// ---- 2. hashed assets (fonts + vendor libs) -------------------------------------------------------------------------
const logical = {}; // '/assets/gen.js' -> '/assets/gen.1234567890.js'
const emit = (name, buf) => {
  const ext = path.extname(name);
  const base = name.slice(0, -ext.length);
  const out = `${base}.${hash(buf)}${ext}`;
  fs.writeFileSync(path.join(DIST, 'assets', out), buf);
  logical['/assets/' + name] = '/assets/' + out;
  return '/assets/' + out;
};
for (const f of fs.readdirSync(path.join(SRC, 'fonts'))) {
  if (f.endsWith('.woff2')) {
    // font files are named <logical>.<oldhash>.woff2 in source; strip the old hash for the logical name
    const name = f.replace(/\.[0-9a-f]{10}\.woff2$/, '.woff2');
    emit(name, fs.readFileSync(path.join(SRC, 'fonts', f)));
  } else fs.copyFileSync(path.join(SRC, 'fonts', f), path.join(DIST, 'assets', f));
}
for (const f of ['supabase.js', 'qrcode.js', 'fflate.js']) emit(f, fs.readFileSync(path.join(SRC, 'vendor', f)));

// ---- 3. JS chunks --------------------------------------------------------------------------------------------------
const chunkUrl = {};
const minOpts = { minify: true, target: 'es2020', legalComments: 'none', charset: 'utf8' };
for (const [name, c] of Object.entries(CHUNKS)) {
  let code = '';
  for (const f of c.files) {
    const p = path.join(SRC, f);
    if (!fs.existsSync(p)) { console.warn('  (skip, missing) ' + f); continue; }
    code += `\n/* ---- ${f} ---- */\n` + fs.readFileSync(p, 'utf8') + '\n';
  }
  if (name !== 'core') code += `\n;window.__ibkOK&&__ibkOK(${JSON.stringify(name)});\n`;
  // syntax check with a readable error before minifying (esbuild reports file/line of the concatenation)
  const out = await transform(code, { ...minOpts, loader: 'js', sourcefile: name + '.js' });
  c.code = out.code;
  chunkUrl[name] = { buf: Buffer.from(out.code), deps: c.deps };
}

// ---- 4. CSS --------------------------------------------------------------------------------------------------------
let css = '';
for (const f of CSS_FILES) {
  const p = path.join(SRC, f);
  if (!fs.existsSync(p)) { console.warn('  (skip, missing) ' + f); continue; }
  css += `\n/* ${f} */\n` + fs.readFileSync(p, 'utf8');
}
const cssOut = await transform(css, { loader: 'css', minify: true, target: ['chrome90', 'safari14', 'firefox90'], legalComments: 'none' });
// css refers to fonts by logical name
let cssCode = cssOut.code;
for (const [k, v] of Object.entries(logical)) cssCode = cssCode.split(k).join(v);
const cssUrl = emit('app.css', Buffer.from(cssCode));

// ---- 5. chunk manifest + final JS ------------------------------------------------------------------------------------
// First emit every non-core chunk (their text may mention logical asset names), then core with the manifest inlined.
const manifest = {};
const rewrite = (s) => { for (const [k, v] of Object.entries(logical)) s = s.split(k).join(v); return s; };
for (const [name, c] of Object.entries(chunkUrl)) {
  if (name === 'core') continue;
  c.buf = Buffer.from(rewrite(c.buf.toString('utf8')));
  manifest[name] = { u: emit(name + '.js', c.buf), d: c.deps };
}
let coreCode = rewrite(chunkUrl.core.buf.toString('utf8'));
if (!coreCode.includes('__CHUNKS__')) throw new Error('core.js is missing the __CHUNKS__ placeholder (js/kernel/ui.js)');
coreCode = coreCode.replace('__CHUNKS__', JSON.stringify(manifest));
const coreUrl = emit('core.js', Buffer.from(coreCode));

// ---- 6. index.html -------------------------------------------------------------------------------------------------
const bootMin = (await transform(read('js/boot-inline.js'), { ...minOpts, loader: 'js' })).code;
let html = read('index.html');
const rep = (k, v) => { if (!html.includes(k)) throw new Error('index.html is missing ' + k); html = html.split(k).join(v); };
const heroFile = path.join(SRC, 'prerender', 'hero.html');
const hero = fs.existsSync(heroFile) ? fs.readFileSync(heroFile, 'utf8').trim() : '';
rep('{{HERO}}', hero);
if (!hero) html = html.replace(' data-pre="home"', '');
rep('{{BOOT}}', bootMin);
rep('{{CSS}}', cssUrl);
rep('{{PRE_UX}}', manifest.ux.u);
rep('{{PRE_DASH}}', manifest.dash.u);
rep('{{PRE_ADMIN}}', manifest.admin.u);
rep('{{CORE}}', coreUrl);
rep('{{SUPABASE}}', logical['/assets/supabase.js']);
rep('{{FONT_AR}}', logical['/assets/readex-pro-arabic.woff2']);
rep('{{VERSION}}', VERSION);
html = rewrite(html);
fs.writeFileSync(path.join(DIST, 'index.html'), html);

// static pages under /c/ refer to fonts by logical name too
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
for (const f of walk(path.join(DIST, 'c'))) if (/\.(css|html|js)$/.test(f)) fs.writeFileSync(f, rewrite(fs.readFileSync(f, 'utf8')));

// ---- 7. service worker -----------------------------------------------------------------------------------------------
let sw = read('js/sw.js');
sw = sw.replace('__VERSION__', 'v' + VERSION + '-' + hash(coreCode + cssCode)).replace('__PRECACHE__', JSON.stringify([coreUrl, cssUrl, logical['/assets/supabase.js'], logical['/assets/readex-pro-arabic.woff2'], logical['/assets/readex-pro-latin-core.woff2']]));
fs.writeFileSync(path.join(DIST, 'sw.js'), sw);

// ---- 7b. build stamp -----------------------------------------------------------------------------------------------------
// /version.txt says which build a deployment holds: open it in a browser after uploading. The commit is the one the sources came
// from; "+local" means the working tree had uncommitted changes in the files that make up the site.
let commit = 'unknown', dirty = '';
try {
  commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  if (execFileSync('git', ['status', '--porcelain', '--', 'src', 'scripts', 'package.json'], { cwd: ROOT, encoding: 'utf8' }).trim()) dirty = '+local';
} catch { /* not a git checkout: the stamp just says unknown */ }
fs.writeFileSync(path.join(DIST, 'version.txt'), `IBTIKAR web v${VERSION}\ncommit ${commit}${dirty}\nbuilt ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC\n`);

// ---- 8. report ---------------------------------------------------------------------------------------------------------
const size = (p) => fs.statSync(path.join(DIST, p.replace(/^\//, ''))).size;
const kb = (n) => (n / 1024).toFixed(1) + ' KB';
console.log(`IBTIKAR web v${VERSION} built -> ${path.relative(process.cwd(), DIST) || '.'}`);
console.log(`  index.html ${kb(fs.statSync(path.join(DIST, 'index.html')).size)} | css ${kb(size(cssUrl))} | core ${kb(size(coreUrl))}`);
for (const [n, m] of Object.entries(manifest)) console.log(`  chunk ${n.padEnd(6)} ${kb(size(m.u))}`);

// ---- 9. zip --------------------------------------------------------------------------------------------------------------
if (!noZip) {
  fs.rmSync(ZIP, { force: true });
  try {
    execFileSync('zip', ['-q', '-r', '-X', ZIP, '.'], { cwd: DIST });
  } catch {
    execFileSync('python3', ['-I', '-c', 'import zipfile,os,sys\nz=zipfile.ZipFile(sys.argv[1],"w",zipfile.ZIP_DEFLATED)\nfor r,_,fs in os.walk("."):\n  [z.write(os.path.join(r,f)) for f in fs]\nz.close()', ZIP], { cwd: DIST });
  }
  console.log(`  zip  ${path.relative(process.cwd(), ZIP)} ${kb(fs.statSync(ZIP).size)}`);
}
