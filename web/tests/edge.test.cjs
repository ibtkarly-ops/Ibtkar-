// The edge worker's assistants routes (Claude / ChatGPT one-click connect): discovery documents, the /mcp + /oauth/* pass-through to the
// Supabase function, the redirect to the Allow page, and everything that must NOT happen (customer hosts, spoofed host header, big bodies,
// the WAF keeping its grip on every other path). No browser: the built worker is called directly with a fake backend.
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { reporter } = require('./support/run.cjs');

const SB = 'https://sb.test';
const HTML = '<!doctype html><html><head><title>app</title></head><body>app shell</body></html>';
const env0 = () => ({ SB_URL: SB, ASSETS: { fetch: async () => new Response(HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } }) } });
const ctx = { waitUntil() {} };

(async () => {
  const R = reporter('edge');
  const mod = (await import(pathToFileURL(path.resolve(__dirname, '..', 'dist', '_worker.js')).href)).default;
  const calls = [];
  let upstream = async () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } });
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, init = {}) => { const c = { url: String(u), method: init.method || 'GET', headers: Object.assign({}, init.headers || {}), body: init.body }; calls.push(c); return upstream(c); };
  const call = (url, init, env) => mod.fetch(new Request(url, init), env || env0(), ctx);
  const reset = () => { calls.length = 0; };
  const j = async (r) => JSON.parse(await r.text());
  const text = (b) => (b == null ? '' : Buffer.from(b).toString('utf8'));

  // ---- discovery documents
  let r = await call('https://ibtkar.ly/.well-known/oauth-protected-resource');
  let d = await j(r);
  R.ok('protected-resource document is served at the root', r.status === 200 && d.resource === 'https://ibtkar.ly/mcp' && d.authorization_servers[0] === 'https://ibtkar.ly', JSON.stringify(d));
  R.ok('…as JSON, cacheable, open to browsers', /application\/json/.test(r.headers.get('content-type')) && /max-age=300/.test(r.headers.get('cache-control')) && r.headers.get('access-control-allow-origin') === '*');
  r = await call('https://ibtkar.ly/.well-known/oauth-protected-resource/mcp'); d = await j(r);
  R.ok('…and at the path-inserted address clients try first', r.status === 200 && d.resource === 'https://ibtkar.ly/mcp');
  r = await call('https://ibtkar.ly/.well-known/oauth-authorization-server'); d = await j(r);
  R.ok('authorization-server document lists the three endpoints', d.issuer === 'https://ibtkar.ly' && d.authorization_endpoint === 'https://ibtkar.ly/oauth/authorize' && d.token_endpoint === 'https://ibtkar.ly/oauth/token' && d.registration_endpoint === 'https://ibtkar.ly/oauth/register', JSON.stringify(d));
  R.ok('…PKCE S256 only, public clients, code flow only', d.code_challenge_methods_supported.join() === 'S256' && d.token_endpoint_auth_methods_supported.join() === 'none' && d.grant_types_supported.join() === 'authorization_code' && d.response_types_supported.join() === 'code');
  r = await call('https://ibtkar.pages.dev/.well-known/oauth-authorization-server'); d = await j(r);
  R.ok('a preview address describes itself, not the production one', d.issuer === 'https://ibtkar.pages.dev' && d.token_endpoint === 'https://ibtkar.pages.dev/oauth/token');
  r = await call('https://ibtkar.ly/.well-known/oauth-authorization-server', { method: 'HEAD' });
  R.ok('HEAD answers without a body', r.status === 200 && (await r.text()) === '');
  r = await call('https://ibtkar.ly/.well-known/oauth-authorization-server', { method: 'POST', body: '{}' });
  R.ok('documents are read-only (POST → 405)', r.status === 405 && /GET/.test(r.headers.get('allow')));
  R.ok('discovery never reaches the backend', calls.length === 0, String(calls.length));

  // ---- CORS preflight
  r = await call('https://ibtkar.ly/mcp', { method: 'OPTIONS', headers: { origin: 'https://claude.ai', 'access-control-request-method': 'POST' } });
  const ah = r.headers.get('access-control-allow-headers') || '';
  R.ok('preflight on /mcp is answered at the edge', r.status === 204 && /authorization/.test(ah) && /mcp-protocol-version/.test(ah) && /mcp-session-id/.test(ah) && /www-authenticate/.test(r.headers.get('access-control-expose-headers')), ah);
  r = await call('https://ibtkar.ly/mcp');
  R.ok('GET /mcp is not a page: 405 (no event stream offered)', r.status === 405 && /POST/.test(r.headers.get('allow')));
  R.ok('…and never served the app shell or looked up a site', !/app shell/.test(await r.text()) && calls.length === 0);

  // ---- /mcp pass-through
  reset();
  upstream = async () => new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: {} }), { status: 200, headers: { 'content-type': 'application/json', 'mcp-session-id': 'abc', 'set-cookie': 'x=1', 'x-secret': 'no' } });
  const key = 'f'.repeat(64);
  r = await call('https://ibtkar.ly/mcp', {
    method: 'POST', body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}',
    headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18', 'mcp-session-id': 's1', cookie: 'sb=secret', 'x-ibk-proxy': 'zzz', 'x-forwarded-for': '1.2.3.4', 'user-agent': 'Claude-User' },
  });
  let c = calls[0] || {};
  R.ok('POST /mcp goes to the function', calls.length === 1 && c.url === SB + '/functions/v1/mcp' && c.method === 'POST', c.url);
  R.ok('…with the body untouched', text(c.body) === '{"jsonrpc":"2.0","id":1,"method":"tools/list"}');
  R.ok('…forwarding only the headers the protocol needs', c.headers.authorization === 'Bearer ' + key && c.headers['content-type'] === 'application/json' && c.headers['mcp-protocol-version'] === '2025-06-18' && c.headers['mcp-session-id'] === 's1' && !c.headers.cookie && !c.headers['x-ibk-proxy'] && !c.headers['x-forwarded-for'] && !c.headers['user-agent'], Object.keys(c.headers).join());
  R.ok('the answer comes back as is', r.status === 200 && (await j(r)).id === 1);
  R.ok('…without cookies or foreign headers, never cached', !r.headers.get('set-cookie') && !r.headers.get('x-secret') && r.headers.get('cache-control') === 'no-store' && r.headers.get('mcp-session-id') === 'abc');
  reset();
  await call('https://ibtkar.ly/mcp?k=' + key, { method: 'POST', body: '{}' });
  R.ok('an older private link (?k=) keeps working through the branded address', calls[0] && calls[0].url === SB + '/functions/v1/mcp?k=' + key);
  reset();
  await call('https://ibtkar.ly/mcp/', { method: 'POST', body: '{}' });
  R.ok('a trailing slash is the same endpoint', calls[0] && calls[0].url === SB + '/functions/v1/mcp');

  // ---- the 401 challenge points at the address the assistant used
  upstream = async () => new Response('{"error":"unauthorized"}', { status: 401, headers: { 'content-type': 'application/json', 'www-authenticate': 'Bearer resource_metadata="https://elsewhere.test/.well-known/oauth-protected-resource"' } });
  r = await call('https://ibtkar.ly/mcp', { method: 'POST', body: '{}' });
  R.ok('401 keeps its challenge, rewritten to the public address', r.status === 401 && r.headers.get('www-authenticate') === 'Bearer resource_metadata="https://ibtkar.ly/.well-known/oauth-protected-resource"', r.headers.get('www-authenticate'));
  r = await call('https://ibtkar.pages.dev/mcp', { method: 'POST', body: '{}' });
  R.ok('…and on a preview address, to that address', r.headers.get('www-authenticate') === 'Bearer resource_metadata="https://ibtkar.pages.dev/.well-known/oauth-protected-resource"');
  upstream = async () => new Response(null, { status: 202 });
  r = await call('https://ibtkar.ly/mcp', { method: 'POST', body: '{"jsonrpc":"2.0","method":"notifications/initialized"}' });
  R.ok('a 202 acknowledgement passes through empty', r.status === 202 && (await r.text()) === '');
  upstream = async () => new Response(null, { status: 204 });
  r = await call('https://ibtkar.ly/oauth/token', { method: 'POST', body: 'a=b', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  R.ok('a 204 passes through empty', r.status === 204);

  // ---- /oauth/register and /oauth/token
  reset();
  upstream = async () => new Response('{"client_id":"ibk_x"}', { status: 201, headers: { 'content-type': 'application/json' } });
  r = await call('https://ibtkar.ly/oauth/register', { method: 'POST', body: '{"redirect_uris":["https://claude.ai/api/mcp/auth_callback"]}', headers: { 'content-type': 'application/json' } });
  R.ok('POST /oauth/register goes to the function', calls[0] && calls[0].url === SB + '/functions/v1/mcp/oauth/register' && r.status === 201);
  reset();
  await call('https://ibtkar.ly/oauth/token?x=1', { method: 'POST', body: 'grant_type=authorization_code', headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: 'Basic YTpi' } });
  R.ok('POST /oauth/token goes to the function, with its form and Basic header, without a query', calls[0] && calls[0].url === SB + '/functions/v1/mcp/oauth/token' && calls[0].headers.authorization === 'Basic YTpi' && /^grant_type=/.test(text(calls[0].body)), calls[0] && calls[0].url);
  for (const pth of ['/oauth/register', '/oauth/token']) { r = await call('https://ibtkar.ly' + pth); R.ok('GET ' + pth + ' is refused (405)', r.status === 405 && /POST/.test(r.headers.get('allow'))); }
  R.ok('nothing but POST reached the backend', calls.length === 1);

  // ---- limits and failures
  reset();
  r = await call('https://ibtkar.ly/mcp', { method: 'POST', body: '{}', headers: { 'content-length': '2000000' } });
  R.ok('an oversized /mcp body is refused before the backend', r.status === 413 && calls.length === 0);
  r = await call('https://ibtkar.ly/oauth/token', { method: 'POST', body: 'x'.repeat(20000), headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  R.ok('an oversized /oauth body is refused (16 KB)', r.status === 413 && calls.length === 0);
  upstream = async () => { throw new Error('boom'); };
  r = await call('https://ibtkar.ly/mcp', { method: 'POST', body: '{}' });
  R.ok('a dead backend gives 502 with retry-after, no stack', r.status === 502 && r.headers.get('retry-after') === '5' && !/boom/.test(await r.text()));
  upstream = async () => new Response('{}');

  // ---- /oauth/authorize → the Allow page
  reset();
  const q = '?response_type=code&client_id=ibk_' + 'a'.repeat(32) + '&redirect_uri=' + encodeURIComponent('http://localhost:33418/callback') + '&state=xyz&code_challenge=' + 'A'.repeat(43) + '&code_challenge_method=S256';
  r = await call('https://ibtkar.ly/oauth/authorize' + q);
  R.ok('GET /oauth/authorize sends the owner to the Allow page with the whole request', r.status === 302 && r.headers.get('location') === 'https://ibtkar.ly/#/oauth/authorize' + q, r.headers.get('location'));
  R.ok('…uncached, and the address is not leaked as a referrer', r.headers.get('cache-control') === 'no-store' && r.headers.get('referrer-policy') === 'no-referrer');
  R.ok('…a loopback return address (Claude Code) is not blocked by the WAF', r.status !== 403);
  r = await call('https://ibtkar.ly/x' + q);
  R.ok('…while the WAF still blocks that pattern on every other path', r.status === 403, String(r.status));
  r = await call('https://ibtkar.ly/oauth/authorize?' + 'a=b&'.repeat(1100));
  R.ok('an enormous authorize query is refused (414)', r.status === 414);
  r = await call('https://ibtkar.ly/oauth/authorize', { method: 'POST', body: '' });
  R.ok('authorize is GET only', r.status === 405);
  R.ok('the redirect never reached the MCP function', calls.every((x) => !/\/functions\/v1\/mcp/.test(x.url)), calls.map((x) => x.url).join(' '));

  // ---- what must not be touched
  reset();
  r = await call('https://abeir.ibtkar.ly/mcp', { method: 'POST', body: '{}' });
  R.ok('a customer sub-domain is never an assistants endpoint', calls.length === 0 && /app shell/.test(await r.text()));
  r = await call('https://abeir.ibtkar.ly/.well-known/oauth-authorization-server');
  R.ok('…nor does it serve the platform discovery documents', !/token_endpoint/.test(await r.text()));
  reset();
  r = await call('https://ibtkar.ly/mcp', { method: 'POST', body: '{}', headers: { 'x-ibk-host': 'abeir.ibtkar.ly' } });
  R.ok('a forged X-IBK-Host cannot make the platform address behave as a customer one or the other way round', calls.length === 0 && /app shell/.test(await r.text()));
  reset();
  r = await call('https://ibtkar.ly/mcp', { method: 'POST', body: '{}' }, Object.assign(env0(), { ASSISTANTS: 'off' }));
  R.ok('ASSISTANTS=off switches the routes off', calls.length === 0 && /app shell/.test(await r.text()));
  reset();
  r = await call('https://ibtkar.ly/');
  R.ok('the platform home page is unchanged', r.status === 200 && /app shell/.test(await r.text()) && calls.length === 0);
  r = await call('https://ibtkar.ly/oauth');
  R.ok('/oauth alone is the app (a reserved name, never looked up as a site)', /app shell/.test(await r.text()) && calls.length === 0);
  R.ok('mcp and oauth are reserved site names', mod.__test.RESERVED.includes('mcp') && mod.__test.RESERVED.includes('oauth'));

  // ---- banned addresses keep their ban
  reset();
  const ban = '203.0.113.9';
  upstream = async (cc) => (/sec_blocklist/.test(cc.url) ? new Response(JSON.stringify([ban]), { status: 200, headers: { 'content-type': 'application/json' } }) : new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }));
  const envB = Object.assign(env0(), { SEC_REPORT_KEY: 'k'.repeat(32) });
  r = await call('https://ibtkar.ly/mcp', { method: 'POST', body: '{}', headers: { 'cf-connecting-ip': ban } }, envB);
  R.ok('an address on the security blocklist is refused here too', r.status === 403);
  r = await call('https://ibtkar.ly/mcp', { method: 'POST', body: '{}', headers: { 'cf-connecting-ip': '198.51.100.7' } }, envB);
  R.ok('…and an ordinary one passes', r.status === 200);

  // ---- the bare address (an assistant added as https://ibtkar.ly with no /mcp: what the user's Claude app did on 2026-12-10)
  reset();
  upstream = async () => new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: {} }), { status: 200, headers: { 'content-type': 'application/json' } });
  r = await call('https://ibtkar.ly/', { method: 'POST', body: '{"jsonrpc":"2.0","id":1,"method":"initialize"}', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json', accept: 'application/json, text/event-stream', cookie: 'sb=secret' } });
  c = calls[0] || {};
  R.ok('a JSON POST to the root reaches the function like /mcp', r.status === 200 && calls.length === 1 && c.url === SB + '/functions/v1/mcp' && c.method === 'POST', c.url);
  R.ok('…with the bearer key and nothing else of the visitor', c.headers.authorization === 'Bearer ' + key && !c.headers.cookie && !/secret/.test(JSON.stringify(c.headers)));
  reset();
  upstream = async () => new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401, headers: { 'content-type': 'application/json', 'www-authenticate': 'Bearer resource_metadata="https://x.supabase.co/.well-known/oauth-protected-resource"' } });
  r = await call('https://ibtkar.ly/', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json; charset=utf-8' } });
  R.ok('…and without a key it is challenged, pointing at our discovery document', r.status === 401 && r.headers.get('www-authenticate') === 'Bearer resource_metadata="https://ibtkar.ly/.well-known/oauth-protected-resource"', r.headers.get('www-authenticate'));
  reset();
  r = await call('https://ibtkar.ly/', { headers: { accept: 'text/event-stream' } });
  R.ok('a stream-only GET on the root is the protocol 405, not the app page', r.status === 405 && /POST/.test(r.headers.get('allow')) && !/app shell/.test(await r.text()) && calls.length === 0);
  r = await call('https://ibtkar.ly/', { headers: { accept: 'text/html,application/xhtml+xml,*/*;q=0.8' } });
  R.ok('a browser opening the root still gets the app', r.status === 200 && /app shell/.test(await r.text()) && calls.length === 0);
  r = await call('https://ibtkar.ly/', { headers: { accept: '*/*' } });
  R.ok('…and so does an unspecific GET', r.status === 200 && /app shell/.test(await r.text()));
  r = await call('https://ibtkar.ly/', { method: 'POST', body: 'a=1', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  R.ok('a form post to the root is not taken for MCP', calls.length === 0 && /app shell/.test(await r.text()));
  r = await call('https://ibtkar.ly/', { method: 'POST', body: '{}' });
  R.ok('…nor a post with no content type', calls.length === 0 && /app shell/.test(await r.text()));
  r = await call('https://abeir.ibtkar.ly/', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } });
  R.ok('a customer site root is never an assistants endpoint', calls.length === 0 && /app shell/.test(await r.text()));
  r = await call('https://ibtkar.ly/', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json', 'x-ibk-host': 'abeir.ibtkar.ly' } });
  R.ok('…and a forged X-IBK-Host cannot turn the root into one', calls.length === 0 && /app shell/.test(await r.text()));
  r = await call('https://ibtkar.ly/', { method: 'POST', body: 'x'.repeat(1500001), headers: { 'content-type': 'application/json', 'content-length': '1500001' } });
  R.ok('the root keeps the same size limit as /mcp', r.status === 413 && calls.length === 0);

  globalThis.fetch = realFetch;
  R.done();
})().catch((e) => { console.error(e); process.exit(1); });
