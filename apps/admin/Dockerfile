# Production image for the Next.js admin panel.
#
# Build from the MONOREPO ROOT (npm workspaces, shared packages):
#   docker build -f apps/admin/Dockerfile \
#     --build-arg NEXT_PUBLIC_API_URL=https://api.example.com -t zarify-admin .
# NEXT_PUBLIC_API_URL is inlined into the browser bundle at build time.
FROM node:22-alpine AS builder

WORKDIR /app

# Every workspace manifest is needed for npm to reconcile the root lockfile.
COPY package.json package-lock.json ./
COPY apps/admin/package.json apps/admin/
COPY apps/api/package.json apps/api/
COPY apps/mobile/package.json apps/mobile/
COPY apps/web/package.json apps/web/
COPY packages/shared-types/package.json packages/shared-types/
COPY packages/ui/package.json packages/ui/
# Root postinstall runs patch-package; patches must exist before npm ci.
COPY patches ./patches

RUN npm ci -w apps/admin -w packages/shared-types -w packages/ui --include-workspace-root --no-audit --no-fund

COPY packages/shared-types packages/shared-types
RUN npm run build -w packages/shared-types
COPY packages/ui packages/ui
COPY apps/admin apps/admin

ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_TELEMETRY_DISABLED=1
# Without it the bundle silently falls back to http://localhost:3000.
RUN test -n "$NEXT_PUBLIC_API_URL" || (echo "build arg NEXT_PUBLIC_API_URL is required" >&2 && exit 1)
RUN npm run build -w apps/admin

# ─── Runtime: only the standalone server and static assets (no public/ dir) ───
FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3001

COPY --from=builder --chown=node:node /app/apps/admin/.next/standalone ./
COPY --from=builder --chown=node:node /app/apps/admin/.next/static ./apps/admin/.next/static

USER node
EXPOSE 3001
CMD ["node", "apps/admin/server.js"]
