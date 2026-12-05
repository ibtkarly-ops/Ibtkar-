// Cloudflare Worker for per-site links like https://royal.yourdomain.com
// Route: *.yourdomain.com/*  ->  this Worker. It forwards the request to the IBTIKAR edge Worker/Pages project and tells it
// which public site hostname the visitor asked for.
//
// SECURITY: the edge only honours X-IBK-Host when X-IBK-Proxy carries the shared secret (env.PROXY_KEY, >= 16 chars).
// Set the same value on BOTH Workers:  wrangler secret put PROXY_KEY   (and the matching secret on the Pages project).
// Without it the edge ignores X-IBK-Host (safe default: nobody can impersonate another tenant's hostname).
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const host = url.hostname;
    const headers = new Headers(request.headers);
    headers.delete("x-ibk-host");
    headers.delete("x-ibk-proxy");
    headers.set("x-ibk-host", host);
    if (env.PROXY_KEY) headers.set("x-ibk-proxy", env.PROXY_KEY);
    url.hostname = env.UPSTREAM_HOST || "ibtkar-app.pages.dev";   // <- your Pages project
    url.protocol = "https:";
    return fetch(new Request(url, new Request(request, { headers })));
  },
};
