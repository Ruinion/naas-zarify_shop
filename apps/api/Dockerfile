# Production image for the NestJS API.
#
# Build from the MONOREPO ROOT so npm workspaces resolve:
#   docker build -f apps/api/Dockerfile -t zarify-api .
# The API is an npm workspace: the lockfile lives at the repo root and the
# @zarify/shared-types package is a sibling workspace, so an apps/api-only
# context can neither `npm ci` nor type-check.
FROM node:22-alpine AS builder

# Prisma detects the OpenSSL version on Alpine to pick its query engine.
RUN apk add --no-cache openssl

WORKDIR /app

# Workspace manifests first so the dependency layer is cached until a
# manifest or the lockfile changes. Every workspace package.json must be
# present for npm to reconcile the lockfile, even the ones we don't install.
COPY package.json package-lock.json ./
COPY apps/admin/package.json apps/admin/
COPY apps/api/package.json apps/api/
COPY apps/mobile/package.json apps/mobile/
COPY apps/web/package.json apps/web/
COPY packages/shared-types/package.json packages/shared-types/
COPY packages/ui/package.json packages/ui/

RUN npm ci -w apps/api -w packages/shared-types --include-workspace-root --no-audit --no-fund

COPY packages/shared-types packages/shared-types
RUN npm run build -w packages/shared-types

COPY apps/api apps/api
WORKDIR /app/apps/api
RUN npx prisma generate
# tsconfig.docker.json drops the source path-mapping for @zarify/shared-types
# (it resolves through the workspace link to the dist built above) and pins
# rootDir to src. With the default tsconfig, tsc widens the root to cover the
# mapped sources and emits dist/apps/api/src/main.js — which `node dist/main`
# cannot find. The tests below turn that into a build failure instead of a
# container that dies on start (or a catalog import that dies mid-deploy).
RUN npx nest build --path tsconfig.docker.json && test -f dist/main.js && test -f dist/cli/import-catalog.js && test -f dist/cli/translate-characteristics.js && test -f dist/cli/translate-catalog.js
# Guarantee the workspace-local node_modules exists so the runner COPY below
# never fails when everything happened to hoist to the root.
RUN mkdir -p node_modules

# ─── Production stage ───
FROM node:22-alpine AS runner

RUN apk add --no-cache openssl

WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared-types ./packages/shared-types
COPY --from=builder /app/apps/api/package.json ./apps/api/
COPY --from=builder /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=builder /app/apps/api/dist ./apps/api/dist
# prisma/ also carries the migrations (`npx prisma migrate deploy`) and
# create-owner.js (first owner account) that the deploy script runs.
COPY --from=builder /app/apps/api/prisma ./apps/api/prisma

WORKDIR /app/apps/api
# Unprivileged at runtime; the code and node_modules stay root-owned (read-only).
USER node
EXPOSE 3000

CMD ["node", "dist/main"]
