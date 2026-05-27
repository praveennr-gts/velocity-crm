# ─── Stage 1: install + build ─────────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app

# Install all deps (including dev) for the build.
COPY package.json package-lock.json* ./
RUN npm install

COPY tsconfig.json ./
COPY src ./src
# Static assets — currently just the music library for Stage 4. Copied
# alongside src so the build stage can see them if a future migration
# needs to read manifest sidecar files. Forwarded into the runtime
# image below.
COPY static ./static
RUN npm run build

# Prune dev deps so the runtime image only ships production deps.
RUN npm prune --omit=dev

# ─── Stage 2: runtime ─────────────────────────────────────────────────
FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

# Drop root in the runtime container.
USER node

COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --from=builder --chown=node:node /app/package.json ./package.json
# Static assets — read at runtime by the /music/:file route. MUSIC_DIR
# in routes/social-posts.ts resolves this via process.cwd() = /app.
COPY --from=builder --chown=node:node /app/static ./static

EXPOSE 3000

# Health check: container is unhealthy if /health doesn't return 200.
# Use 127.0.0.1 (not localhost) — BusyBox wget resolves "localhost" to
# IPv6 ::1 first, but the server binds 0.0.0.0 (IPv4), so a localhost
# probe gets "connection refused" and the container falsely reports
# unhealthy even though it's serving fine.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --quiet --tries=1 --spider http://127.0.0.1:3000/health || exit 1

CMD ["node", "--enable-source-maps", "dist/server.js"]
