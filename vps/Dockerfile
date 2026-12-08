FROM node:22-alpine
WORKDIR /app
# the edge server has no npm dependencies
COPY vps/edge/server.mjs /app/server.mjs
# the built bundle (run vps/scripts/rehost.mjs first so it points at YOUR Supabase), copied by the compose build context
COPY build/vps /app/static
ENV STATIC_DIR=/app/static PORT=8080 ASK_PORT=9090 HOST=0.0.0.0 ASK_HOST=0.0.0.0 TRUST_PROXY=1 NODE_ENV=production
USER node
EXPOSE 8080 9090
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:9090/healthz || exit 1
CMD ["node","/app/server.mjs"]
