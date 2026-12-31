#!/usr/bin/env bash
# Fetches the newest release and deploys it. Runs ON the production server.
#
#   update.sh           deploy the published release if it is a new one
#   update.sh --force   deploy it again (after a failed or half-done deploy)
#
# Called every few minutes by zarify-update.timer (installed by
# setup-updates.sh). GitHub never connects to this server and no code from
# GitHub Actions runs here except the files of a published release:
# .github/workflows/deploy-prod.yml ends by pushing a tiny image,
# zarify-release:production, that holds this folder and the release's tag.
#
# Settings and secrets: /etc/zarify/deploy.env. They live only on this server.
set -euo pipefail

APP_DIR=/opt/zarify
CONFIG=/etc/zarify/deploy.env
FORCE="${1:-}"

log() { echo "[update $(date -u +%H:%M:%S)] $*"; }

exec 9> "$APP_DIR/.update.lock"
flock -n 9 || { log "another update is running"; exit 0; }

set -a
# shellcheck disable=SC1090
. "$CONFIG"
set +a
: "${REGISTRY:?missing in $CONFIG}"
RELEASE_IMAGE="$REGISTRY/zarify-release:production"

cid=''
dir="$(mktemp -d)"
cleanup() {
  [ -z "$cid" ] || docker rm "$cid" >/dev/null 2>&1 || true
  rm -rf "$dir"
  docker logout ghcr.io >/dev/null 2>&1 || true
}
trap cleanup EXIT

# Needed while the images are private; public ones are pulled without it.
if [ -n "${GHCR_TOKEN:-}" ]; then
  printf '%s' "$GHCR_TOKEN" | docker login ghcr.io --username "${GHCR_USER:?missing in $CONFIG}" --password-stdin >/dev/null
fi

docker pull --quiet "$RELEASE_IMAGE" >/dev/null || {
  log "cannot fetch $RELEASE_IMAGE (network, or the token in $CONFIG has expired)" >&2
  exit 1
}
release="$(docker image inspect --format '{{.Id}}' "$RELEASE_IMAGE")"
if [ "$FORCE" != --force ]; then
  [ "$release" != "$(cat "$APP_DIR/.deployed-release" 2>/dev/null)" ] || exit 0
  # A release that failed is not tried over and over: each try restarts the shop.
  [ "$release" != "$(cat "$APP_DIR/.failed-release" 2>/dev/null)" ] || exit 0
fi

# The image has no program in it: the container is created only to copy from.
cid="$(docker create "$RELEASE_IMAGE" none)"
docker cp --quiet "$cid:/release/." "$dir"

TAG=''
while IFS='=' read -r key value; do
  case "$key" in
    TAG) TAG="$value" ;;
    CATALOG_IMPORT | TRANSLATE_CHARACTERISTICS | TRANSLATE_CATALOG) export "$key=$value" ;;
  esac
done < "$dir/release.env"
[[ "$TAG" =~ ^[0-9a-f]{40}$ ]] || { log "the release names no commit: '$TAG'" >&2; exit 1; }

log "deploying $TAG"
status=0
bash "$dir/deploy.sh" "$TAG" || status=$?
case "$status" in
  0)
    echo "$release" > "$APP_DIR/.deployed-release"
    rm -f "$APP_DIR/.failed-release"
    log "done: $TAG is live"
    ;;
  75)
    log "nothing was changed; the next run tries $TAG again" >&2
    exit 1
    ;;
  *)
    echo "$release" > "$APP_DIR/.failed-release"
    log "FAILED: $TAG (exit $status). It is not tried again by itself: publish a fix, or run $APP_DIR/update.sh --force" >&2
    exit "$status"
    ;;
esac
