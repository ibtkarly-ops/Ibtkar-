// Resolve Playwright from the project, PLAYWRIGHT_MODULE, or the usual global install locations.
const tries = [process.env.PLAYWRIGHT_MODULE, 'playwright', '/opt/node-tools/node_modules/playwright', '/usr/lib/node_modules/playwright'].filter(Boolean);
let err;
for (const t of tries) { try { module.exports = require(t); err = null; break; } catch (e) { err = e; } }
if (err) throw new Error('Playwright not found. Run `npm i -D playwright` in web/ (or set PLAYWRIGHT_MODULE).');
