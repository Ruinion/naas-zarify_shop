#!/usr/bin/env bash
# Nightly PostgreSQL dump to the private backups bucket (systemd
# zarify-backup.timer); deploy.sh also runs it before every migration.
#
# The dump streams from pg_dump straight into S3 with rclone (installed on the
# host by cloud-init, configured by backup.env); nothing touches the server's
# disk. Dumps older than 30 days are deleted afterwards.
#
# Restore (on the server, into the running database):
#   cd /opt/zarify && set -a && . ./backup.env && set +a
#   rclone lsf "backup:$BACKUP_S3_BUCKET/postgres/"
#   rclone cat "backup:$BACKUP_S3_BUCKET/postgres/<file>.dump" \
#   | docker compose exec -T postgres pg_restore -U zarify -d zarify --clean --if-exists --no-owner
set -euo pipefail

cd /opt/zarify
set -a
# shellcheck disable=SC1091
. ./backup.env
set +a
KEY="postgres/zarify-$(date -u +%Y-%m-%dT%H%M%SZ).dump"

# rcat has already stored whatever arrived when pg_dump fails: remove that
# partial dump so it can never be mistaken for the latest good one.
if ! docker compose exec -T postgres pg_dump -U zarify -d zarify --format=custom --no-owner \
  | rclone rcat "backup:$BACKUP_S3_BUCKET/$KEY"; then
  rclone deletefile "backup:$BACKUP_S3_BUCKET/$KEY" 2>/dev/null || true
  echo "backup: FAILED, nothing kept for $KEY" >&2
  exit 1
fi
echo "backup: uploaded $BACKUP_S3_BUCKET/$KEY"

rclone delete --min-age 30d "backup:$BACKUP_S3_BUCKET/postgres/" || echo "backup: could not prune old dumps" >&2
