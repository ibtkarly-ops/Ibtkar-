// Cloudflare Worker for per-site links like https://royal.yourdomain.com
// Route: *.yourdomain.com/*  ->  this Worker. It forwards the request to the IBTIKAR app (the Pages project) and tells it
// which host the visitor asked for (x-ibk-host). The app's edge worker (dist/_worker.js) then serves that site directly;
// an older deploy without the edge worker still works (the page reads location.hostname in the browser).
export default {
  async fetch(request) {
    const url = new URL(request.url);
    const host = url.hostname;
    url.hostname = "ibtkar-app.pages.dev";   // <- your Pages project
    url.protocol = "https:";
    const fwd = new Request(url, request);
    fwd.headers.set("x-ibk-host", host);
    return fetch(fwd);
  },
};
