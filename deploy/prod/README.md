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
| Images | GitHub Container Registry `ghcr.io/ruinion/zarify-{api,web,admin,translator}:<commit>`, `…/mirror/*` and `…/zarify-release:production` (the release to run). Pushed by the workflow; the server pulls them, with a `read:packages` token if they are private |
| Secrets | `/etc/zarify/deploy.env` on the server, and nowhere on GitHub; `deploy.sh` renders them into `.env`. Keep a copy of the file off the server: without it a lost server cannot be rebuilt |
| Media | bucket `zarify-prod-media` (public read, vHosted). The S3 API host does not serve anonymous reads: public links use the bucket's public domain, the `S3_PUBLIC_URL` variable (`https://<id>.selstorage.ru`) |
| Dumps | bucket `zarify-prod-backups` (private, vHosted); `backup.sh` deletes dumps older than 30 days |
| App files | `/opt/zarify` on the server (`compose.yml`, `Caddyfile`, rendered `.env`, `backup.env`) |

## How a release ships

1. Push or merge to `main` → **CI** runs.
2. CI green → **Deploy production** (`.github/workflows/deploy-prod.yml`) builds
   the images, tags them with the commit, pushes them to ghcr.io and, last,
   publishes `zarify-release:production`: this folder plus the commit to run.
3. The server looks for a new release every 5 minutes (`zarify-update.timer` →
   `update.sh`) and runs its `deploy.sh`: renders `.env`, pulls, dumps the
   database to the backups bucket (a failed dump stops the deploy before anything
   changes), migrates, starts, health-checks over HTTPS, and goes back to the
   previous release if unhealthy.
4. The workflow's last job waits until `https://api.naas-zarify.shop/health` names
   the new commit. Red there means the server refused the release or went back:
   read `journalctl -u zarify-update` on the server.

GitHub never connects to the server, and no job runs on it. **Never register a
GitHub Actions runner on it while the repository is public**: a stranger's pull
request could run code there.

- Deploy again: Actions → Deploy production → *Run workflow* (always `main`).
- A release that failed is not tried again by itself. Publish a fix, or on the
  server: `sudo -u runner /opt/zarify/update.sh --force`.
- Pause updates: `sudo systemctl disable --now zarify-update.timer`; on again:
  `sudo systemctl enable --now zarify-update.timer`.

The workflow needs the repository variables `API_HOST` and `SHOP_HOST` (Settings →
Secrets and variables → Actions → Variables); until they are set, it publishes
nothing. `YANDEX_MAPS_JS_KEY` turns on the map in the address form. Do not put
them in an environment: a private repository on GitHub Free cannot use those.

## Switching the server to its own updates (once)

Needs a green **Deploy production** run first. In a terminal on the server (see
"On the server"):

```bash
curl -fsSLO https://raw.githubusercontent.com/Ruinion/naas-zarify_shop/main/deploy/prod/setup-updates.sh
sudo bash setup-updates.sh
```

It copies the current settings and secrets to `/etc/zarify/deploy.env`, checks
that the release can be fetched, and asks for a yes. Then it stops the old GitHub
runner, turns the timer on and deploys the published release. That address works
only while the repository is public.

**When the repository becomes private:** the images need a token from then on.
Give it to the script now, or run the script again later (a copy stays wherever
it was downloaded). GitHub keeps the visibility of packages apart from that of the
repository: check github.com/Ruinion?tab=packages. If they stay public, delete
them and run **Deploy production** again.

## Changing a setting or a secret

```bash
sudoedit /etc/zarify/deploy.env
sudo -u runner /opt/zarify/update.sh --force
```

Values are written for bash: quote one that has spaces or special characters.
`POSTGRES_PASSWORD` is only read when the database volume is first created:
changing it later also needs `ALTER USER zarify PASSWORD …`. S3 keys are made in
the Selectel panel: IAM → service user → Доступ → S3-ключи, on project NAAS
ZARIFY SHOP. Optional: `ADMIN_ALLOW_CIDRS`, `DADATA_API_KEY`,
`TRANSLATE_PROVIDER` / `TRANSLATE_API_KEY` / `YANDEX_FOLDER_ID` (see Machine
translation).

## First owner

With `OWNER_EMAIL` set, every deploy makes sure an OWNER exists (once; later
runs do nothing). The password is `OWNER_INITIAL_PASSWORD` in the same file — sign
in to the admin panel and change it.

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

To use a cloud translator instead, set `TRANSLATE_PROVIDER` (`yandex` with
`YANDEX_FOLDER_ID`, or `google`) and `TRANSLATE_API_KEY` in
`/etc/zarify/deploy.env`, then deploy again. The container keeps running but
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
journalctl -u zarify-update --since today        # what the updates did
```

Restore a dump: see the comment at the top of `backup.sh`.

## Rebuilding the server

`cloud-init.yaml` is the base of the server; pass it as the user data. Boot the
new server from the existing `zarify-prod-boot` volume to keep everything, or from
a fresh Ubuntu 24.04 volume. On a fresh one put the saved copy of
`/etc/zarify/deploy.env` back, then run `setup-updates.sh`; the database comes back
from the latest dump. Move the floating IP over and the DNS stays as it is.

Every deploy log ends with a `[disk]` line (`df /`). After a healthy deploy
every unused image is pruned, so the disk holds one release.
