# Production — one server in Yandex Cloud

Everything runs on one VM (`zarify-prod`, folder `zarify-prod`, ru-central1-a)
with docker compose: Caddy (HTTPS from Let's Encrypt), api, web, admin,
PostgreSQL 16 and Redis 7. Media lives in Object Storage; the database is
dumped to a private bucket every night.

| Piece | Where |
|-------|-------|
| Hostnames | `naas-zarify.shop` (shop; `www.` redirects to it) · `api.naas-zarify.shop` · `admin.naas-zarify.shop`. DNS: REG.RU free servers (`ns1/ns2.reg.ru`), four A records → `158.160.44.152`. Set by the `SHOP_HOST` / `API_HOST` / `ADMIN_HOST` environment variables; changing them needs a deploy, which rebuilds web/admin with the new API URL. |
| Images | Container Registry `cr.yandex/<YC_REGISTRY_ID>/zarify-{api,web,admin}:<commit>` and `…/mirror/*` |
| Secrets | Lockbox `zarify-prod-env` — read by the server's own service account, never by GitHub |
| Media | bucket `zarify-prod-media` (public read) |
| Dumps | bucket `zarify-prod-backups` (private, versioned, 30-day expiry) |
| App files | `/opt/zarify` on the server (`compose.yml`, `Caddyfile`, rendered `.env`) |
| Disks | `zarify-prod-boot` 10 GB SSD: OS, runner, swap and the **images**, because Docker 29 keeps them in containerd's store under `/var/lib/containerd`. `zarify-prod-docker` 20 GB HDD, device `docker-data`, mounted at `/var/lib/docker`: the **volumes** (PostgreSQL, Redis, Caddy certificates) and container logs. Sizes follow the zone `ru-central1-a` quotas of 2026-10-10. Both disks survive VM deletion. |

## How a release ships

1. Merge to `main` → **CI** runs.
2. CI green → **Deploy production** (`.github/workflows/deploy-prod.yml`):
   - `images` (GitHub-hosted) gets a short-lived Yandex token through OIDC,
     builds and pushes the three images tagged with the commit, and mirrors the
     third-party images.
   - `deploy` runs on the server's own runner (`zarify-prod` label):
     `deploy.sh <commit>` renders `.env` from Lockbox, pulls, dumps the
     database to the backups bucket (a failed dump stops the deploy before
     anything changes), migrates, starts, health-checks over HTTPS, and rolls
     back to the previous tag if unhealthy.
3. Re-deploy any time: Actions → Deploy production → *Run workflow* (deploys
   the head of `main`).

Configuration that is not secret lives in the GitHub `production` environment
variables (hosts, bucket names, registry and Lockbox ids, `OWNER_EMAIL`,
optional `ADMIN_ALLOW_CIDRS`, `YANDEX_MAPS_JS_KEY`, `YANDEX_SUGGEST_KEY`).

## Changing a secret

Add a new version of Lockbox `zarify-prod-env` (keys: `POSTGRES_PASSWORD`,
`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`,
`BACKUP_S3_ACCESS_KEY`, `BACKUP_S3_SECRET_KEY`, `OWNER_INITIAL_PASSWORD`), then
re-run the deploy. `POSTGRES_PASSWORD` is only read when the database volume is
first created — changing it later also needs `ALTER USER zarify PASSWORD …`.

## First owner

With `OWNER_EMAIL` set, every deploy makes sure an OWNER exists (once; later
runs do nothing). The password is Lockbox `OWNER_INITIAL_PASSWORD` — sign in
to the admin panel and change it.

## Catalog sheet

The category tree comes from the owner's spreadsheet,
`apps/api/prisma/catalog/catalog-b2b-v2.csv` (format and rules in the README
next to it). Automatic deploys never touch it. To load it, merge to `main`
first, then Actions → Deploy production → *Run workflow* on `main` (each run
is a full release) with **catalog_import**:

- `dry-run` — prints the plan in the Deploy step's log: `+` creates, `~`
  changes. Always read it before an `apply`.
- `apply` — makes the shop match the sheet. The sheet wins for every node it
  codes: a node deleted in the admin panel comes back, and a rename made there
  is reverted. Nothing is ever deleted, and categories made in the admin panel
  are left alone.
- `photos` — only attaches photos uploaded to the bucket's `catalog/` folder
  (named as in the sheet) to nodes that exist; it undoes no admin-panel edit.
  Use this after uploading photos.

It runs after the pre-migration dump, in one transaction.

## On the server

The security group admits only 80/443 and no SSH key is installed. Boot and
cloud-init logs: `yc compute instance get-serial-port-output zarify-prod`. For
a shell, temporarily add an SSH key to the VM metadata and allow port 22 from
your own IP in `zarify-prod-vm` (remove both afterwards), then:

```bash
cd /opt/zarify
docker compose ps
docker compose logs --tail 100 api
sudo systemctl list-timers zarify-backup.timer   # nightly dump
sudo systemctl start zarify-backup.service       # dump now
```

Restore a dump: see the comment at the top of `backup.sh`.

## Rebuilding the server

`cloud-init.yaml` is the whole server setup. Render it with a fresh runner
registration token (`gh api -X POST repos/nitratum-sys/b2b_shop/actions/runners/registration-token`,
valid one hour) and the current `actions/runner` version, then create the VM
with the static IP, the `zarify-prod-vm` security group and the `sa-vm-prod`
service account. Attach the existing `zarify-prod-docker` disk with device
name `docker-data` to keep the database. cloud-init formats it only when it
has no filesystem. Without that disk, the database comes back from the latest
dump.

**Watch the disks.** Every deploy log ends with `[disk]` lines (`df` for `/`
and `/var/lib/docker`). After a healthy deploy every unused image is pruned,
so the system disk holds one release. A rollback or the backup job pulls what
it needs again. To grow the data disk, resize it in the console, then run
`sudo resize2fs /dev/disk/by-id/virtio-docker-data`. Move to SSD once the
zone quota allows.
