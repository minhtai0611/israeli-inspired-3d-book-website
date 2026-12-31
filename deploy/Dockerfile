# Sifria — full-stack image (Next.js + Postgres, self-hosted)
#
# Use this when the static export in .github/workflows/static-export.yml is not
# enough (it can only serve prerendered chapters — no on-demand ISR, no
# commentary drawer, no audio proxy, no progress sync). This image runs the real
# Next.js server, so every feature works exactly as on Vercel.
#
#   docker compose -f deploy/docker-compose.yml up -d --build
#
# Node 22 + npm 10 are pinned because .npmrc sets engine-strict=true and the
# lockfile is npm 10's (see README).
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npx npm@10 ci

FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Standalone output bundles only the server files actually used, so the runtime
# image does not need node_modules.
ENV BUILD_STANDALONE=1 \
    NEXT_TELEMETRY_DISABLED=1
RUN npx npm@10 run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
# Next.js's standalone server binds the port given by PORT on 0.0.0.0; the
# non-root user only needs read access to the copied tree.
USER node
EXPOSE 3000
CMD ["node", "server.js"]
