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
#
# deploy.sh also runs it before every migration.
set -euo pipefail

cd /opt/zarify
BUCKET="$(sed -n 's/^BACKUP_S3_BUCKET=//p' backup.env)"
KEY="postgres/zarify-$(date -u +%Y-%m-%dT%H%M%SZ).dump"

# The backup image may have been pruned after a deploy: log in to our registry
# with the server's own identity so `compose run` can pull it again.
TOKEN="$(curl -sSf -H 'Metadata-Flavor: Google' \
  http://169.254.169.254/computeMetadata/v1/instance/service-accounts/default/token | jq -er .access_token)"
echo "$TOKEN" | docker login --username iam --password-stdin cr.yandex >/dev/null
trap 'docker logout cr.yandex >/dev/null 2>&1 || true' EXIT

docker compose exec -T postgres pg_dump -U zarify -d zarify --format=custom --no-owner \
  | docker compose run --rm -T backup --endpoint-url https://storage.yandexcloud.net \
      s3 cp - "s3://$BUCKET/$KEY"

echo "backup: uploaded s3://$BUCKET/$KEY"
