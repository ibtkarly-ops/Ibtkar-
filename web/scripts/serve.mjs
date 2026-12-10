// Serve web/dist locally with SPA fallback:  npm run serve [-- --port 8080]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '../tests/support/server.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const i = process.argv.indexOf('--port');
const { port } = await serve(root, i > 0 ? +process.argv[i + 1] : 8080);
console.log(`serving ${root} on http://127.0.0.1:${port}  (needs network access to the Supabase project for real data)`);
