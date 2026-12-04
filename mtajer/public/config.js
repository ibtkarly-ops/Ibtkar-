// Fill url + anon from the MTAJER Supabase project (Settings → API). The anon key is public by design; every table is locked by RLS.
window.MT_CONFIG = {
  url: '',                       // e.g. https://xxxx.supabase.co   (or your custom API domain)
  anon: '',                      // the project's anon / publishable key
  base_domain: '',               // e.g. 'mtajer.ly' → each store is also reachable at <slug>.mtajer.ly (needs wildcard DNS + route)
  support_phone: '',             // WhatsApp number shown to merchants for renewals, e.g. '218912345678'
  require_login: true,           // true = Google sign-in first (then phone). false = guests may browse, login only at checkout
  // sw: false,                  // uncomment to disable the service worker (offline shell / install)
};
