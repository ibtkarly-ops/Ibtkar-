# ختم على VPS: ملفات ثابتة فقط عبر Caddy (HTTPS تلقائي) — صورة صغيرة، بلا Node ولا PHP.
FROM caddy:2-alpine
COPY server/Caddyfile /etc/caddy/Caddyfile
COPY index.html dash.html join.html admin.html privacy.html khatm.css khatm.js _headers /srv/
COPY vendor /srv/vendor
EXPOSE 80 443
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost/healthz || exit 1
