#!/usr/bin/env bash
# Nightly PostgreSQL dump to the private bucket (systemd zarify-backup.timer).
#
# The dump streams straight from pg_dump into Object Storage; nothing touches
# the server's disk. The bucket is versioned and drops dumps after 30 days.
#
# Restore (on the server, into the running database):
#   docker compose run --rm -T backup --endpoint-url https://storage.yandexcloud.net \
#     s3 cp "s3://zarify-prod-backups/postgres/<file>.dump" - \
#   | docker compose exec -T postgres pg_restore -U zarify -d zarify --clean --if-exists --no-owner
set -euo pipefail

cd /opt/zarify
BUCKET="$(sed -n 's/^BACKUP_S3_BUCKET=//p' backup.env)"
KEY="postgres/zarify-$(date -u +%Y-%m-%dT%H%M%SZ).dump"

docker compose exec -T postgres pg_dump -U zarify -d zarify --format=custom --no-owner \
  | docker compose run --rm -T backup --endpoint-url https://storage.yandexcloud.net \
      s3 cp - "s3://$BUCKET/$KEY"

echo "backup: uploaded s3://$BUCKET/$KEY"
