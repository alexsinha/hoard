# ---- build ----
FROM node:22-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

# ---- run ----
FROM node:22-bookworm-slim
ENV NODE_ENV=production \
    DATA_DIR=/data \
    PORT=3000 \
    HOST=0.0.0.0 \
    BODY_SIZE_LIMIT=12M
WORKDIR /app
# Unraid's appdata is owned by nobody:users (99:100), so the app runs as that user.
RUN usermod -u 1001 node 2>/dev/null; groupmod -g 1001 node 2>/dev/null; \
    useradd -u 99 -g 100 -M -s /usr/sbin/nologin hoard 2>/dev/null || true; \
    mkdir -p /data && chown 99:100 /data
COPY --from=build --chown=99:100 /app/build ./build
COPY --from=build --chown=99:100 /app/node_modules ./node_modules
COPY --from=build --chown=99:100 /app/package.json ./
COPY --chown=99:100 scripts/reset-account.mjs ./scripts/
USER 99:100
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=60s --timeout=5s CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "build"]
