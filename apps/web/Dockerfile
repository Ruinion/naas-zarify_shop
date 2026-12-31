# Production image for the Next.js web storefront.
#
# Build from the MONOREPO ROOT (npm workspaces, shared packages):
#   docker build -f apps/web/Dockerfile \
#     --build-arg NEXT_PUBLIC_API_URL=https://api.example.com -t zarify-web .
# NEXT_PUBLIC_* values are inlined into the browser bundle at build time, so
# the API address is a build argument, not a runtime variable.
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

RUN npm ci -w apps/web -w packages/shared-types -w packages/ui --include-workspace-root --no-audit --no-fund

COPY packages/shared-types packages/shared-types
RUN npm run build -w packages/shared-types
COPY packages/ui packages/ui
COPY apps/web apps/web

ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_YANDEX_MAPS_JS_KEY=""
# Public origin for canonical links and the sitemap (default: the production domain).
ARG NEXT_PUBLIC_SITE_URL=""
# Yandex Metrica counter; empty = no counter and no cookie banner.
ARG NEXT_PUBLIC_YANDEX_METRIKA_ID=""
# Ownership meta tags for Yandex Webmaster / Google Search Console; empty = left out.
ARG NEXT_PUBLIC_YANDEX_VERIFICATION=""
ARG NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION=""
# Pages of the mobile app in the stores, shown to web visitors who register;
# empty = that store is not shown.
ARG NEXT_PUBLIC_PLAY_STORE_URL=""
ARG NEXT_PUBLIC_RUSTORE_URL=""
ARG NEXT_PUBLIC_APP_STORE_URL=""
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_YANDEX_MAPS_JS_KEY=$NEXT_PUBLIC_YANDEX_MAPS_JS_KEY \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_YANDEX_METRIKA_ID=$NEXT_PUBLIC_YANDEX_METRIKA_ID \
    NEXT_PUBLIC_YANDEX_VERIFICATION=$NEXT_PUBLIC_YANDEX_VERIFICATION \
    NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION=$NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION \
    NEXT_PUBLIC_PLAY_STORE_URL=$NEXT_PUBLIC_PLAY_STORE_URL \
    NEXT_PUBLIC_RUSTORE_URL=$NEXT_PUBLIC_RUSTORE_URL \
    NEXT_PUBLIC_APP_STORE_URL=$NEXT_PUBLIC_APP_STORE_URL \
    NEXT_TELEMETRY_DISABLED=1
# Without it the bundle silently falls back to http://localhost:3000.
RUN test -n "$NEXT_PUBLIC_API_URL" || (echo "build arg NEXT_PUBLIC_API_URL is required" >&2 && exit 1)
RUN npm run build -w apps/web

# ─── Runtime: only the standalone server, static assets and public files ───
FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3002

COPY --from=builder --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=builder --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=node:node /app/apps/web/public ./apps/web/public

USER node
EXPOSE 3002
CMD ["node", "apps/web/server.js"]
