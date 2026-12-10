// IBTIKAR sites proxy: the Cloudflare Worker that serves every customer site on <name>.<root-domain>.
//
//   Route  : *.ibtkar.ly/*   (the apex ibtkar.ly is the Pages project itself and is not matched by this route)
//   DNS    : a proxied wildcard record, for example  CNAME * -> ibtkar.ly
//   Config : ORIGIN     plain text, optional: the Pages host, default ibtkar.pages.dev
//            PROXY_KEY  secret, 16+ characters: the SAME value as the PROXY_KEY variable of the Pages project
//
// The request is forwarded to the Pages project together with the hostname the visitor used (X-IBK-Host), signed with the
// shared secret (X-IBK-Proxy). The edge worker in the Pages project (web/src/static/_worker.js) trusts X-IBK-Host only
// together with that secret and then serves the published site itself. Without PROXY_KEY nothing is forwarded, and the
// app falls back to showing the site in the browser from location.hostname (the original behaviour).
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const host = url.hostname;
    url.protocol = 'https:';
    url.port = '';
    url.hostname = env.ORIGIN || 'ibtkar.pages.dev';

    const headers = new Headers(request.headers);
    headers.delete('x-ibk-host');   // a visitor must never be able to supply these two
    headers.delete('x-ibk-proxy');
    if (typeof env.PROXY_KEY === 'string' && env.PROXY_KEY.length >= 16) {
      headers.set('x-ibk-host', host);
      headers.set('x-ibk-proxy', env.PROXY_KEY);
    }
    try {
      // redirect: 'manual' so the app's own redirects (www -> ibtkar.ly, ...) reach the visitor instead of being followed here
      return await fetch(new Request(url, { method: request.method, headers, body: request.body, redirect: 'manual' }));
    } catch (e) {
      return new Response('Temporarily unavailable', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'retry-after': '30', 'cache-control': 'no-store' } });
    }
  },
};
