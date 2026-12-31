#!/usr/bin/env bash
# Makes the production server fetch its own updates. Run it ONCE, on the
# server, as root (again to change the GitHub token):
#
#   curl -fsSLO https://raw.githubusercontent.com/Ruinion/naas-zarify_shop/main/deploy/prod/setup-updates.sh
#   sudo bash setup-updates.sh
#
# It
#   1. copies the settings and secrets the shop runs with now (/opt/zarify/*.env)
#      to /etc/zarify/deploy.env, so nobody has to type them in;
#   2. checks that the published release can be fetched;
#   3. after a yes: stops the old GitHub runner, turns on the update timer and
#      deploys the published release.
# Nothing on the server changes before the yes, except that new file.
set -euo pipefail

APP_DIR=/opt/zarify
CONFIG=/etc/zarify/deploy.env
RUN_AS=runner
RUNNER_DIR=/home/runner/actions-runner
REGISTRY="${REGISTRY:-ghcr.io/ruinion}"
RELEASE_IMAGE="$REGISTRY/zarify-release:production"

say() { echo; echo "== $*"; }
die() { echo "setup: $*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || die "run it with sudo"
id "$RUN_AS" >/dev/null 2>&1 || die "there is no user '$RUN_AS': is this the production server?"
[ -r /dev/tty ] || die "run it in a terminal: it asks questions"

# ─── 1. Settings ───
value_of() { sed -n "s/^$1=//p" "$2" | tail -n 1; } # <KEY> <file>
put() { printf '%s=%q\n' "$1" "$2"; }

if [ -f "$CONFIG" ]; then
  say "Settings: keeping $CONFIG"
else
  say "Settings: copying the ones the shop runs with now"
  [ -s "$APP_DIR/.env" ] || die "$APP_DIR/.env is missing; on a new server restore the owner's copy of $CONFIG first"
  install -d -m 0750 -o root -g "$RUN_AS" "$(dirname "$CONFIG")"
  umask 077
  {
    echo "# Settings and secrets of the shop, read by $APP_DIR/update.sh. Written by"
    echo "# setup-updates.sh; edit here, then run: sudo -u $RUN_AS $APP_DIR/update.sh --force"
    put REGISTRY "$REGISTRY"
    for key in API_HOST SHOP_HOST ADMIN_HOST ADMIN_ALLOW_CIDRS \
      S3_ENDPOINT S3_REGION S3_BUCKET S3_PUBLIC_URL S3_ACCESS_KEY S3_SECRET_KEY \
      JWT_ACCESS_SECRET JWT_REFRESH_SECRET POSTGRES_PASSWORD \
      DADATA_API_KEY TRANSLATE_PROVIDER TRANSLATE_API_KEY YANDEX_FOLDER_ID; do
      put "$key" "$(value_of "$key" "$APP_DIR/.env")"
    done
    # backup.env is written for bash, so bash reads it.
    (
      # shellcheck disable=SC1091
      . "$APP_DIR/backup.env"
      put BACKUP_S3_BUCKET "${BACKUP_S3_BUCKET:-}"
      put BACKUP_S3_ACCESS_KEY "${RCLONE_CONFIG_BACKUP_ACCESS_KEY_ID:-}"
      put BACKUP_S3_SECRET_KEY "${RCLONE_CONFIG_BACKUP_SECRET_ACCESS_KEY:-}"
    )
    if [ -s "$APP_DIR/owner.env" ]; then
      put OWNER_EMAIL "$(value_of OWNER_EMAIL "$APP_DIR/owner.env")"
      put OWNER_INITIAL_PASSWORD "$(value_of OWNER_PASSWORD "$APP_DIR/owner.env")"
    fi
  } > "$CONFIG.new"
  for key in API_HOST SHOP_HOST ADMIN_HOST S3_ENDPOINT S3_REGION S3_BUCKET S3_PUBLIC_URL BACKUP_S3_BUCKET \
    S3_ACCESS_KEY S3_SECRET_KEY JWT_ACCESS_SECRET JWT_REFRESH_SECRET POSTGRES_PASSWORD; do
    # shellcheck disable=SC1090
    [ -n "$(. "$CONFIG.new"; echo "${!key:-}")" ] || { rm -f "$CONFIG.new"; die "$key is empty in $APP_DIR: nothing was changed"; }
  done
  mv "$CONFIG.new" "$CONFIG"
  umask 022
fi

# ─── GitHub token (only for private images) ───
say "GitHub token"
echo "Private images need a token: GitHub -> Settings -> Developer settings ->"
echo "Personal access tokens (classic), with only the box read:packages ticked."
echo "Press Enter twice to go on without one, or to keep the one already saved."
read -r -p "GitHub user name: " ghcr_user < /dev/tty
read -r -s -p "Token (not shown): " ghcr_token < /dev/tty
echo
if [ -n "$ghcr_token" ]; then
  [ -n "$ghcr_user" ] || die "a token needs the user name too"
  umask 077
  { grep -vE '^GHCR_(USER|TOKEN)=' "$CONFIG"; put GHCR_USER "$ghcr_user"; put GHCR_TOKEN "$ghcr_token"; } > "$CONFIG.new"
  mv "$CONFIG.new" "$CONFIG"
  umask 022
fi
chown "root:$RUN_AS" "$CONFIG"
chmod 0640 "$CONFIG"

# ─── 2. Can the release be fetched? ───
say "Fetching the published release"
work="$(mktemp -d)"
export DOCKER_CONFIG="$work/docker"
mkdir -p "$DOCKER_CONFIG"
trap 'rm -rf "$work"' EXIT
(
  # shellcheck disable=SC1090
  . "$CONFIG"
  # shellcheck disable=SC2153
  [ -z "${GHCR_TOKEN:-}" ] || printf '%s' "$GHCR_TOKEN" | docker login ghcr.io --username "$GHCR_USER" --password-stdin >/dev/null 2>&1
) || die "GitHub refused the token: run this again with a new one"
docker pull --quiet "$RELEASE_IMAGE" >/dev/null || die "cannot fetch $RELEASE_IMAGE.
  Is there a green 'Deploy production' run on GitHub? If the package is private, a token is needed."
cid="$(docker create "$RELEASE_IMAGE" none)"
docker cp --quiet "$cid:/release/." "$work/release"
docker rm "$cid" >/dev/null
echo "Published release: $(value_of TAG "$work/release/release.env")"
echo "Running now:       $(cat "$APP_DIR/.last-healthy-tag" 2>/dev/null || echo unknown)"

# The map's key is built into the website, so it is not among the settings above:
# a release built without it would silently lose the map. It is no secret, every
# visitor's browser receives it. Yandex keys look like UUIDs, and the site's
# code holds no other text of that shape.
map_key() { # <image>
  docker run --rm --network none --entrypoint sh "$1" -c \
    "grep -rhoE '[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}' apps/web/.next/static | sort -u" | tr '\n' ' '
}
running_web="$(docker ps --filter label=com.docker.compose.project=zarify --filter label=com.docker.compose.service=web --format '{{.Image}}' | head -n 1)"
new_web="$REGISTRY/zarify-web:$(value_of TAG "$work/release/release.env")"
if [ -n "$running_web" ] && docker pull --quiet "$new_web" >/dev/null; then
  key_now="$(map_key "$running_web")"
  if [ -n "$key_now" ] && [ -z "$(map_key "$new_web")" ]; then
    say "WARNING: the new release has no address map"
    echo "The website uses this map key now: $key_now"
    echo "Save it on GitHub: Settings -> Secrets and variables -> Actions -> Variables ->"
    echo "YANDEX_MAPS_JS_KEY, run 'Deploy production' there, then start this script again."
  fi
fi

# ─── 3. Switch over ───
say "Ready"
echo "From here on this server updates itself from $REGISTRY,"
echo "the old GitHub runner is stopped, and the published release goes live now."
read -r -p "Go on? Type yes: " answer < /dev/tty
[ "$answer" = yes ] || die "stopped. The shop was not touched; run this again when you are ready"

if [ -x "$RUNNER_DIR/svc.sh" ]; then
  say "Stopping the old GitHub runner"
  (cd "$RUNNER_DIR" && { ./svc.sh stop; ./svc.sh uninstall; }) || die "the old runner did not stop: nothing else was changed"
  # Forget its registration, so that it cannot come back by itself.
  (cd "$RUNNER_DIR" && sudo -u "$RUN_AS" ./config.sh remove --local) || echo "setup: the runner's registration file could not be removed" >&2
fi

say "Turning on the update timer"
install -m 0755 -o "$RUN_AS" -g "$RUN_AS" "$work/release/update.sh" "$APP_DIR/update.sh"
cat > /etc/systemd/system/zarify-update.service <<UNIT
[Unit]
Description=Deploy the newest published Zarify release
After=docker.service network-online.target
Wants=network-online.target
Requires=docker.service
[Service]
Type=oneshot
User=$RUN_AS
WorkingDirectory=$APP_DIR
ExecStart=$APP_DIR/update.sh
TimeoutStartSec=infinity
UNIT
cat > /etc/systemd/system/zarify-update.timer <<UNIT
[Unit]
Description=Look for a new Zarify release every 5 minutes
[Timer]
OnBootSec=3min
OnUnitInactiveSec=5min
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload

say "Deploying (up to 10 minutes; the shop keeps running until the last step)"
journalctl --follow --lines 0 --output cat --unit zarify-update.service &
follow=$!
status=0
systemctl start zarify-update.service || status=$?
sleep 1
kill "$follow" 2>/dev/null || true
# After the first deploy, so the two never start at the same moment.
systemctl enable --now zarify-update.timer
if [ "$status" -eq 0 ]; then
  say "Done. New releases now arrive by themselves within about 5 minutes."
else
  say "The deploy did not finish: read the lines above. Updates stay on; the log is: journalctl -u zarify-update"
  exit 1
fi
