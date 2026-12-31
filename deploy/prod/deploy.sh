#!/usr/bin/env bash
# Deploys one image tag on the production server.
#
# Runs on the server itself, started by update.sh with the files of a published
# release (see there):
#
#   deploy.sh <image-tag>
#
# Exit status: 0 the release is live; 75 nothing was changed, try again later;
# anything else: it failed (after a failed health check, rolled back).
#
# Required environment (/etc/zarify/deploy.env on the server):
#   settings   REGISTRY API_HOST SHOP_HOST ADMIN_HOST S3_ENDPOINT S3_REGION S3_BUCKET S3_PUBLIC_URL BACKUP_S3_BUCKET
#   secrets    S3_ACCESS_KEY S3_SECRET_KEY JWT_ACCESS_SECRET JWT_REFRESH_SECRET POSTGRES_PASSWORD
# Optional:
#   GHCR_USER / GHCR_TOKEN  a token with read:packages, needed while the images are private
#   BACKUP_S3_ACCESS_KEY / BACKUP_S3_SECRET_KEY  dump uploads (default: the app's S3 key)
#   DADATA_API_KEY     Russian company lookup at sign-up; without it businesses register unverified
#   OWNER_EMAIL        creates the first owner once (password: OWNER_INITIAL_PASSWORD)
#   ADMIN_ALLOW_CIDRS  space-separated CIDRs allowed to open the admin panel
#   TRANSLATE_PROVIDER libretranslate (default: the server's own translator container) | yandex | google
#   TRANSLATE_API_KEY / YANDEX_FOLDER_ID  credentials for yandex or google
# From the release itself (inputs of the workflow run that published it):
#   CATALOG_IMPORT     none (default) | dry-run | apply | photos — load apps/api/prisma/catalog
#   TRANSLATE_CHARACTERISTICS  none (default) | dry-run | apply — machine-fill characteristic names
#   TRANSLATE_CATALOG  none (default) | dry-run | apply — machine-fill category and product names
#
# Secrets are written to files that only the runner user can read; they are
# never echoed.
set -euo pipefail

TAG="${1:?usage: deploy.sh <image-tag>}"
APP_DIR=/opt/zarify
SRC_DIR="$(cd "$(dirname "$0")" && pwd)"
REGISTRY="${REGISTRY:-ghcr.io/ruinion}"
# Compose lets the environment win over .env. A rollback rewrites .env, so these
# must come from there alone, or it would look for the old release in the new place.
export -n REGISTRY
unset IMAGE_TAG TRANSLATOR_TAG

log() { echo "[deploy $(date -u +%H:%M:%S)] $*"; }

for v in API_HOST SHOP_HOST ADMIN_HOST S3_ENDPOINT S3_REGION S3_BUCKET S3_PUBLIC_URL BACKUP_S3_BUCKET \
         S3_ACCESS_KEY S3_SECRET_KEY JWT_ACCESS_SECRET JWT_REFRESH_SECRET POSTGRES_PASSWORD; do
  [ -n "${!v:-}" ] || { echo "deploy: missing environment variable $v" >&2; exit 2; }
done
if [ -n "${OWNER_EMAIL:-}" ] && [ -z "${OWNER_INITIAL_PASSWORD:-}" ]; then
  echo "deploy: OWNER_EMAIL is set but OWNER_INITIAL_PASSWORD is not" >&2; exit 2
fi

# ─── 1. Versioned config next to the data volumes ───
install -m 0644 "$SRC_DIR/compose.yml" "$APP_DIR/compose.yml"
install -m 0644 "$SRC_DIR/Caddyfile" "$APP_DIR/Caddyfile"
install -m 0755 "$SRC_DIR/backup.sh" "$APP_DIR/backup.sh"
# A new file in place of the old one: the copy that is running now is not touched.
install -m 0755 "$SRC_DIR/update.sh" "$APP_DIR/update.sh"
cd "$APP_DIR"

# ─── 2. Secrets → .env (app), backup.env (dumps), owner.env (first owner) ───
# The rollback target is the last release that passed its health check, not
# whatever .env named last: a deploy that failed at pull or migrate never ran.
PREV_TAG="$(cat .last-healthy-tag 2>/dev/null || true)"
# The images of that release, registry included: after a move to another
# registry the old release exists only under its old name. Servers deployed
# before this file existed take it from .env, before it is rewritten below.
if [ -n "$PREV_TAG" ] && [ ! -s .last-healthy-images ] && [ -f .env ]; then
  { grep -E '^(REGISTRY|TRANSLATOR_TAG)=' .env; echo "IMAGE_TAG=$PREV_TAG"; } > .last-healthy-images
fi

# Shared by API + web for sitemap / OG metadata after catalog GETs require auth.
# Derived so production needs no extra GitHub secret; not equal to the JWT secret.
CATALOG_SSR_KEY="$(printf '%s' "zarify-catalog-ssr:${JWT_ACCESS_SECRET}" | sha256sum | awk '{print $1}')"

umask 077
cat > .env.next <<EOF
# Rendered by deploy.sh at $(date -u +%FT%TZ). Do not edit: re-run the deploy.
REGISTRY=$REGISTRY
IMAGE_TAG=$TAG
TRANSLATOR_TAG=$TAG
API_HOST=$API_HOST
SHOP_HOST=$SHOP_HOST
WWW_HOST=www.$SHOP_HOST
ADMIN_HOST=$ADMIN_HOST
ADMIN_ALLOW_CIDRS=${ADMIN_ALLOW_CIDRS:-0.0.0.0/0 ::/0}
CORS_ORIGINS=https://$SHOP_HOST,https://$ADMIN_HOST
API_PUBLIC_URL=https://$API_HOST
PAYMENT_RETURN_URL_PREFIXES=zarify://,https://$SHOP_HOST/
PAYMENTS_TEST_PROVIDER_ENABLED=false
SWAGGER_ENABLED=false
S3_ENDPOINT=$S3_ENDPOINT
S3_REGION=$S3_REGION
S3_BUCKET=$S3_BUCKET
# Selectel buckets are virtual-hosted and serve anonymous reads only on their public domain.
S3_FORCE_PATH_STYLE=false
S3_PUBLIC_URL=$S3_PUBLIC_URL
S3_ACCESS_KEY=$S3_ACCESS_KEY
S3_SECRET_KEY=$S3_SECRET_KEY
JWT_ACCESS_SECRET=$JWT_ACCESS_SECRET
JWT_REFRESH_SECRET=$JWT_REFRESH_SECRET
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
POSTGRES_PASSWORD=$POSTGRES_PASSWORD
CATALOG_SSR_KEY=$CATALOG_SSR_KEY
DADATA_API_KEY=${DADATA_API_KEY:-}
TRANSLATE_PROVIDER=${TRANSLATE_PROVIDER:-libretranslate}
TRANSLATE_API_KEY=${TRANSLATE_API_KEY:-}
YANDEX_FOLDER_ID=${YANDEX_FOLDER_ID:-}
LIBRETRANSLATE_URL=http://translator:5000
EOF
# rclone reads its S3 remote "backup" from these variables. backup.sh sources
# the file with bash, so every value is written shell-escaped (%q).
{
  printf 'RCLONE_CONFIG_BACKUP_TYPE=s3\n'
  printf 'RCLONE_CONFIG_BACKUP_PROVIDER=Other\n'
  printf 'RCLONE_CONFIG_BACKUP_ENDPOINT=%q\n' "$S3_ENDPOINT"
  printf 'RCLONE_CONFIG_BACKUP_REGION=%q\n' "$S3_REGION"
  printf 'RCLONE_CONFIG_BACKUP_FORCE_PATH_STYLE=false\n'
  printf 'RCLONE_CONFIG_BACKUP_NO_CHECK_BUCKET=true\n'
  printf 'RCLONE_CONFIG_BACKUP_ACCESS_KEY_ID=%q\n' "${BACKUP_S3_ACCESS_KEY:-$S3_ACCESS_KEY}"
  printf 'RCLONE_CONFIG_BACKUP_SECRET_ACCESS_KEY=%q\n' "${BACKUP_S3_SECRET_KEY:-$S3_SECRET_KEY}"
  printf 'BACKUP_S3_BUCKET=%q\n' "$BACKUP_S3_BUCKET"
} > backup.env.next
if [ -n "${OWNER_EMAIL:-}" ]; then
  printf 'OWNER_EMAIL=%s\nOWNER_PASSWORD=%s\n' "$OWNER_EMAIL" "$OWNER_INITIAL_PASSWORD" > owner.env.next
else
  : > owner.env.next
fi
mv .env.next .env
mv backup.env.next backup.env
mv owner.env.next owner.env
umask 022

# ─── 3. Images (all from our ghcr.io namespace) ───
if [ -n "${GHCR_TOKEN:-}" ]; then
  echo "$GHCR_TOKEN" | docker login ghcr.io --username "${GHCR_USER:?}" --password-stdin >/dev/null
  trap 'docker logout ghcr.io >/dev/null 2>&1 || true' EXIT
fi
log "pulling images for $TAG"
docker compose pull --quiet caddy api web admin postgres redis translator || {
  echo "deploy: could not pull the images of $TAG" >&2; exit 75
}

# ─── 4. Database: start it, dump it, migrate, first owner ───
# --wait: a first start (initdb) or a recreated container is not ready for
# pg_dump the moment `up` returns.
docker compose up -d --wait postgres redis
# A failed dump stops here, before anything changes: the old release keeps running.
log "backing up the database before migrations"
bash "$APP_DIR/backup.sh" || { echo "deploy: no backup, no release" >&2; exit 75; }
log "applying migrations"
# 2026-11-17: first Alfa migration failed mid-txn (PG 55P04: enum ADD VALUE
# cannot be used in the same transaction). Mark it rolled back once so the
# split migrations can apply; no-op when that failure is already cleared.
docker compose run --rm migrate \
  npx prisma migrate resolve --rolled-back 20261117200000_alfa_bank_providers \
  >/dev/null 2>&1 || true
docker compose run --rm migrate
if [ -s owner.env ]; then
  log "ensuring the first owner exists"
  docker compose run --rm owner
fi
# Only when asked for (workflow input catalog_import); covered by the dump above.
case "${CATALOG_IMPORT:-none}" in
  none) ;;
  dry-run) log "catalog import: dry run"; docker compose run --rm catalog --dry-run ;;
  apply) log "importing the catalog sheet"; docker compose run --rm catalog ;;
  photos) log "attaching catalog photos"; docker compose run --rm catalog --photos-only ;;
  *) echo "deploy: CATALOG_IMPORT must be none, dry-run, apply or photos" >&2; exit 2 ;;
esac
# Machine translation jobs (workflow inputs translate_*). Each starts the
# translator first (depends_on, healthy), fills only empty names, never one a
# person wrote, and leaves output that is plainly not a translation empty.
# They only add text, so a failure is a warning, not a reason to hold the release.
translation_job() { # <compose service> <none|dry-run|apply> <variable name>
  local service="$1" mode="$2" variable="$3" status=0
  case "$mode" in
    none) return 0 ;;
    dry-run) log "$service: dry run"; docker compose run --rm "$service" --dry-run || status=$? ;;
    apply) log "$service: applying"; docker compose run --rm "$service" || status=$? ;;
    *) echo "deploy: $variable must be none, dry-run or apply" >&2; exit 2 ;;
  esac
  if [ "$status" -ne 0 ]; then
    log "WARNING: $service failed (exit $status); the release goes on. Run the workflow again to finish."
  fi
}
translation_job translate-characteristics "${TRANSLATE_CHARACTERISTICS:-none}" TRANSLATE_CHARACTERISTICS
translation_job translate-catalog "${TRANSLATE_CATALOG:-none}" TRANSLATE_CATALOG

# ─── 5. Everything else ───
log "starting $TAG"
docker compose up -d --remove-orphans

disk_report() { df -h / | sed 's/^/[disk] /' || true; }

# Up to 5 minutes: on a new server Caddy first has to get its certificates.
healthy() {
  for _ in $(seq 1 60); do
    if curl -sSf --max-time 5 --resolve "$API_HOST:443:127.0.0.1" "https://$API_HOST/health" >/dev/null 2>&1 &&
       curl -sSf --max-time 10 --resolve "$SHOP_HOST:443:127.0.0.1" -o /dev/null "https://$SHOP_HOST/" 2>/dev/null; then
      return 0
    fi
    sleep 5
  done
  return 1
}

if healthy; then
  log "healthy: https://$API_HOST, https://$SHOP_HOST, https://$ADMIN_HOST"
  echo "$TAG" > .last-healthy-tag
  grep -E '^(REGISTRY|IMAGE_TAG|TRANSLATOR_TAG)=' .env > .last-healthy-images
  # Informational only: the shop works without the translator.
  if docker compose exec -T api wget -q -T 5 -O /dev/null http://translator:5000/health 2>/dev/null; then
    log "translator: up"
  else
    log "translator: NOT answering yet (models load for up to 2 minutes); the admin's translate buttons fail until it does"
  fi
  # Keep only the images that run. The next deploy prunes only once it is
  # healthy, so the images it would roll back to are still here.
  docker image prune -af >/dev/null || true
  disk_report
  exit 0
fi

log "health check failed for $TAG"
disk_report
docker compose ps
docker compose logs --tail 80 api web caddy || true
if [ -n "$PREV_TAG" ] && [ "$PREV_TAG" != "$TAG" ]; then
  log "rolling back to $PREV_TAG (database migrations are not reverted)"
  (
    umask 077
    { grep -vE '^(REGISTRY|IMAGE_TAG|TRANSLATOR_TAG)=' .env; cat .last-healthy-images; } > .env.next
  )
  mv .env.next .env
  docker compose up -d --remove-orphans
fi
exit 1
