# Production — one server in Selectel (Moscow)

Everything runs on one cloud server (`zarify-prod`, Selectel account 709287,
project **NAAS ZARIFY SHOP**, pool **ru-7**, zone ru-7a) with docker compose:
Caddy (HTTPS from Let's Encrypt), api, web, admin, PostgreSQL 16, Redis 7 and
the translator (self-hosted LibreTranslate).
Media lives in Selectel S3; the database is dumped to a private bucket every
night. Moved from Yandex Cloud on 2026-10-11 (that account became unavailable;
the database started fresh).

| Piece | Where |
|-------|-------|
| Hostnames | `naas-zarify.shop` (shop; `www.` redirects to it) · `api.naas-zarify.shop` · `admin.naas-zarify.shop`. DNS: REG.RU free servers (`ns1/ns2.reg.ru`), four A records → `91.105.197.213`. Set by the `SHOP_HOST` / `API_HOST` / `ADMIN_HOST` environment variables; changing them needs a deploy, which rebuilds web/admin with the new API URL. |
| Server | `SL1.2-4096` (2 vCPU / 4 GB), boot volume `zarify-prod-boot` 40 GB `universal2` (survives server deletion), network `zarify-net` 10.20.0.0/24 behind router `zarify-router`, floating IP `91.105.197.213`, security group `zarify-web` (80/tcp, 443/tcp, 443/udp in). |
| Images | GitHub Container Registry `ghcr.io/nitratum-sys/zarify-{api,web,admin,translator}:<commit>` and `…/mirror/*`, pushed and pulled with each job's own `GITHUB_TOKEN` |
| Secrets | GitHub environment `production` → secrets (the environment only deploys from `main`); the deploy job renders them into `.env`. Owner's copy of record: `C:\Users\qwe\.zarify\selectel\app-secrets.env` on the owner's PC |
| Media | bucket `zarify-prod-media` (public read, vHosted). The S3 API host does not serve anonymous reads: public links use the bucket's public domain, the `S3_PUBLIC_URL` variable (`https://<id>.selstorage.ru`) |
| Dumps | bucket `zarify-prod-backups` (private, vHosted); `backup.sh` deletes dumps older than 30 days |
| App files | `/opt/zarify` on the server (`compose.yml`, `Caddyfile`, rendered `.env`, `backup.env`) |

## How a release ships

1. Merge to `main` → **CI** runs.
2. CI green → **Deploy production** (`.github/workflows/deploy-prod.yml`):
   - `images` (GitHub-hosted) builds and pushes the three images tagged with
     the commit to ghcr.io, and mirrors the third-party images there.
   - `deploy` runs on the server's own runner (`zarify-prod` label):
     `deploy.sh <commit>` renders `.env` from the environment's secrets, pulls,
     dumps the database to the backups bucket (a failed dump stops the deploy
     before anything changes), migrates, starts, health-checks over HTTPS, and
     rolls back to the previous tag if unhealthy.
3. Re-deploy any time: Actions → Deploy production → *Run workflow* (deploys
   the head of `main`).

Configuration that is not secret lives in the GitHub `production` environment
variables: hosts, `S3_ENDPOINT` (`https://s3.ru-7.storage.selcloud.ru`),
`S3_REGION` (`ru-7`), `S3_PUBLIC_URL`, bucket names, `OWNER_EMAIL`, optional
`ADMIN_ALLOW_CIDRS`, `YANDEX_MAPS_JS_KEY` (the web's address suggestions go
through the API and DaData, so no Yandex Geosuggest key is needed there),
optional `TRANSLATE_PROVIDER` / `YANDEX_FOLDER_ID` (see Machine translation).

## Changing a secret

Secrets: `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`,
`S3_ACCESS_KEY`, `S3_SECRET_KEY`, `BACKUP_S3_ACCESS_KEY`,
`BACKUP_S3_SECRET_KEY`, `OWNER_INITIAL_PASSWORD`, `DADATA_API_KEY`, optional
`TRANSLATE_API_KEY`. Update the
owner's copy, then `gh secret set <NAME> --env production -R nitratum-sys/b2b_shop`
(the value on stdin) and re-run the deploy. `POSTGRES_PASSWORD` is only read
when the database volume is first created — changing it later also needs
`ALTER USER zarify PASSWORD …`. S3 keys are made in the Selectel panel: IAM →
service user → Доступ → S3-ключи, on project NAAS ZARIFY SHOP.

## First owner

With `OWNER_EMAIL` set, every deploy makes sure an OWNER exists (once; later
runs do nothing). The password is the secret `OWNER_INITIAL_PASSWORD` (owner's
copy in `app-secrets.env`) — sign in to the admin panel and change it.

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
- `photos` — only attaches photos uploaded to the media bucket's `catalog/`
  folder (named as in the sheet) to nodes that exist; it undoes no admin-panel
  edit. Use this after uploading photos.

It runs after the pre-migration dump, in one transaction.

## Machine translation

The admin's «Перевести с RU» buttons and its bulk translation call the
`translator` container: LibreTranslate built from `deploy/translator` with the
ru/en/tr/fa/es models inside the image (nothing is downloaded on the server). It
is internal only, capped at 1.5 GB and one vCPU, and the shop does not need it
to run. It has no direct ru→tr/fa/es models, so it goes through English: good
enough for short names, check Persian and Turkish by eye. The `images` job
starts each new build offline and translates a sample before anything deploys;
the step log shows its memory use.

To use a cloud translator instead, set the variable `TRANSLATE_PROVIDER`
(`yandex` with variable `YANDEX_FOLDER_ID`, or `google`) and the secret
`TRANSLATE_API_KEY`, then re-run the deploy. The container keeps running but
is no longer called.

Two *Run workflow* inputs fill the gaps in bulk; both are safe to re-run:

- **translate_catalog** — category, subcategory, sub-subcategory and product
  names, plus the descriptions of products whose name is still untranslated.
  `dry-run` counts the rows with no English/Turkish/Persian/Spanish name; `apply`
  translates them, logging every cell with its verdict and ending with
  written vs left-empty counts per language. It fills only empty columns, and
  never a language a person typed into the admin panel or imported from a
  spreadsheet. Each run first re-checks machine text nobody has approved yet
  and clears what fails the checks as they are now, so a rule added later
  also reaches earlier output; approving a translation in the admin's review
  queue takes it out of that re-check.
- **translate_characteristics** — characteristics keep their translations on
  their own rows, so the catalog pass does not reach them. `dry-run` lists
  every empty English/Turkish/Persian/Spanish name (and English names that are only a
  copy of the Russian, which the API stores when a manager saves with English
  empty); `apply` translates those. It never touches a name someone wrote.

Neither writes output that is plainly not a translation — blank, the Russian
handed back, still Cyrillic, a doubled word ("Boyut Boyutu"), Persian without
Persian script or with Latin words in it, or Turkish that repeats the English
or a word of it ("Blouse ve gömlekler")
(`apps/api/src/common/i18n/translation-quality.ts`). Those cells stay empty
for a person: the admin's Translations page counts what is still missing.
They only add text, so a failure (translator down, a call over its timeout)
shows as a warning on the run and the release still goes out; re-run to
finish.

## On the server

The security group admits only 80/443. The server has the SSH key
`zarify-emergency` (private half: `C:\Users\qwe\.zarify\selectel\id_ed25519`
on the owner's PC); for a shell, temporarily add an ingress rule for 22/tcp
from your own IP to `zarify-web` (remove it afterwards) and
`ssh -i …\id_ed25519 root@91.105.197.213` (try `ubuntu@` if the image's
default user differs). The Selectel panel also has a web console. Then:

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
valid one hour) and the current `actions/runner` version, and pass it as the
server's user data. Boot the new server from the existing `zarify-prod-boot`
volume to keep everything, or from a fresh Ubuntu 24.04 volume — then the
database comes back from the latest dump. Move the floating IP over and the
DNS stays as it is.

Every deploy log ends with a `[disk]` line (`df /`). After a healthy deploy
every unused image is pruned, so the disk holds one release.
