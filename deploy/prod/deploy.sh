#!/usr/bin/env bash
# Deploys one image tag on the production server.
#
# Runs on the server itself, from the GitHub Actions self-hosted runner (job
# `deploy` in .github/workflows/deploy-prod.yml):
#
#   deploy/prod/deploy.sh <image-tag>
#
# Required environment (GitHub `production` environment variables):
#   YC_REGISTRY_ID YC_LOCKBOX_SECRET_ID API_HOST SHOP_HOST ADMIN_HOST S3_BUCKET BACKUP_S3_BUCKET
# Optional:
#   OWNER_EMAIL        creates the first owner once (password: Lockbox OWNER_INITIAL_PASSWORD)
#   ADMIN_ALLOW_CIDRS  space-separated CIDRs allowed to open the admin panel
#   CATALOG_IMPORT     none (default) | dry-run | apply | photos — load apps/api/prisma/catalog
#
# Secrets never pass through GitHub: the server reads them from Lockbox with
# its own service account (sa-vm-prod) through the instance metadata service.
set -euo pipefail

TAG="${1:?usage: deploy.sh <image-tag>}"
APP_DIR=/opt/zarify
SRC_DIR="$(cd "$(dirname "$0")" && pwd)"
METADATA_TOKEN_URL=http://169.254.169.254/computeMetadata/v1/instance/service-accounts/default/token

log() { echo "[deploy $(date -u +%H:%M:%S)] $*"; }

for v in YC_REGISTRY_ID YC_LOCKBOX_SECRET_ID API_HOST SHOP_HOST ADMIN_HOST S3_BUCKET BACKUP_S3_BUCKET; do
  [ -n "${!v:-}" ] || { echo "deploy: missing environment variable $v" >&2; exit 2; }
done

# ─── 1. Versioned config next to the data volumes ───
install -m 0644 "$SRC_DIR/compose.yml" "$APP_DIR/compose.yml"
install -m 0644 "$SRC_DIR/Caddyfile" "$APP_DIR/Caddyfile"
install -m 0755 "$SRC_DIR/backup.sh" "$APP_DIR/backup.sh"
cd "$APP_DIR"

# ─── 2. The server's own identity: no stored credentials ───
TOKEN="$(curl -sSf -H 'Metadata-Flavor: Google' "$METADATA_TOKEN_URL" | jq -er .access_token)"

# ─── 3. Secrets from Lockbox → .env (app), backup.env (dumps), owner.env (first owner) ───
PAYLOAD="$(curl -sSf -H "Authorization: Bearer $TOKEN" \
  "https://payload.lockbox.api.cloud.yandex.net/lockbox/v1/secrets/$YC_LOCKBOX_SECRET_ID/payload")"
secret() { jq -er --arg k "$1" '.entries[] | select(.key == $k) | .textValue' <<<"$PAYLOAD"; }
# Optional keys: empty when Lockbox does not have them (the feature degrades).
secret_optional() { jq -r --arg k "$1" '[.entries[] | select(.key == $k) | .textValue][0] // empty' <<<"$PAYLOAD"; }

# Assignments (not inline substitutions) so a missing key stops the deploy.
S3_ACCESS_KEY="$(secret S3_ACCESS_KEY)"
S3_SECRET_KEY="$(secret S3_SECRET_KEY)"
JWT_ACCESS_SECRET="$(secret JWT_ACCESS_SECRET)"
JWT_REFRESH_SECRET="$(secret JWT_REFRESH_SECRET)"
POSTGRES_PASSWORD="$(secret POSTGRES_PASSWORD)"
BACKUP_S3_ACCESS_KEY="$(secret BACKUP_S3_ACCESS_KEY)"
BACKUP_S3_SECRET_KEY="$(secret BACKUP_S3_SECRET_KEY)"
# Russian company lookup at sign-up; without it businesses register unverified.
DADATA_API_KEY="$(secret_optional DADATA_API_KEY)"

PREV_TAG="$(sed -n 's/^IMAGE_TAG=//p' .env 2>/dev/null || true)"

umask 077
cat > .env.next <<EOF
# Rendered by deploy.sh at $(date -u +%FT%TZ). Do not edit: re-run the deploy.
REGISTRY=cr.yandex/$YC_REGISTRY_ID
IMAGE_TAG=$TAG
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
S3_ENDPOINT=https://storage.yandexcloud.net
S3_REGION=ru-central1
S3_BUCKET=$S3_BUCKET
S3_ACCESS_KEY=$S3_ACCESS_KEY
S3_SECRET_KEY=$S3_SECRET_KEY
JWT_ACCESS_SECRET=$JWT_ACCESS_SECRET
JWT_REFRESH_SECRET=$JWT_REFRESH_SECRET
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
POSTGRES_PASSWORD=$POSTGRES_PASSWORD
DADATA_API_KEY=$DADATA_API_KEY
EOF
cat > backup.env.next <<EOF
AWS_ACCESS_KEY_ID=$BACKUP_S3_ACCESS_KEY
AWS_SECRET_ACCESS_KEY=$BACKUP_S3_SECRET_KEY
BACKUP_S3_BUCKET=$BACKUP_S3_BUCKET
EOF
if [ -n "${OWNER_EMAIL:-}" ]; then
  OWNER_PASSWORD="$(secret OWNER_INITIAL_PASSWORD)"
  printf 'OWNER_EMAIL=%s\nOWNER_PASSWORD=%s\n' "$OWNER_EMAIL" "$OWNER_PASSWORD" > owner.env.next
else
  : > owner.env.next
fi
mv .env.next .env
mv backup.env.next backup.env
mv owner.env.next owner.env
umask 022

# ─── 4. Images (all from our registry) ───
echo "$TOKEN" | docker login --username iam --password-stdin cr.yandex >/dev/null
log "pulling images for $TAG"
docker compose pull --quiet caddy api web admin postgres redis

# ─── 5. Database: start it, dump it, migrate, first owner ───
docker compose up -d postgres redis
# A failed dump stops here, before anything changes: the old release keeps running.
log "backing up the database before migrations"
bash "$APP_DIR/backup.sh"
log "applying migrations"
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

# ─── 6. Everything else ───
log "starting $TAG"
docker compose up -d --remove-orphans

# The disks are small (zone quotas): show their use in every deploy log.
disk_report() {
  df -h / /var/lib/docker | sed 's/^/[disk] /' || true
  if [ -e /dev/disk/by-id/virtio-docker-data ] && ! mountpoint -q /var/lib/docker; then
    log "WARNING: the docker-data disk is attached but /var/lib/docker is not mounted on it"
  fi
}

healthy() {
  for _ in $(seq 1 30); do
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
  # Images live on the small system disk (Docker 29 keeps them in containerd's
  # store): keep only what runs. A rollback or the backup job pulls again.
  docker image prune -af >/dev/null || true
  docker logout cr.yandex >/dev/null || true
  disk_report
  exit 0
fi

log "health check failed for $TAG"
disk_report
docker compose ps
docker compose logs --tail 80 api web caddy || true
if [ -n "$PREV_TAG" ] && [ "$PREV_TAG" != "$TAG" ]; then
  log "rolling back to $PREV_TAG (database migrations are not reverted)"
  sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=$PREV_TAG/" .env
  docker compose up -d --remove-orphans
fi
docker logout cr.yandex >/dev/null || true
exit 1
