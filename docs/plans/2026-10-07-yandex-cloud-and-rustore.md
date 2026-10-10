# Zarify Shop — Yandex Cloud Deployment & RuStore Publication Plan

> **Date:** 2026-10-07 · **Base:** `b2b_shop` main `3ec4882` (payments parts A/C/D included)
> **Builds on:** `2026-10-06-cloud-staging-and-google-play-testing.md`. That plan's audit, its Phases 1–4 (code fixes, cloud, CI/CD) and its appendices still apply, and this plan refers to its steps as "10-06 §x.y". What changes: **RuStore replaces Google Play as the first store**, the IAM model is spelled out down to roles and keys, a production environment is added, and the blocker list is refreshed against today's code.

## TL;DR

- **Order of work:**
  1. Staging on Yandex Cloud.
  2. Android build to **RuStore alpha testing**, with testers invited by VK ID.
  3. Production environment.
  4. **RuStore public release**.
  5. Google Play becomes optional, later (§9).
- **Why RuStore first:** no fee, no D-U-N-S number, no 12-testers × 14-days rule, and payment for a foreign developer account is not an issue. Testers only need the RuStore app and a VK ID.
- **The critical path is accounts and paperwork, not code:**
  - RuStore company registration needs the company's **УКЭП** and takes 2–4 business days.
  - Yandex Cloud needs a legal-entity billing account.
  - The domain.
  - The privacy policy and the Roskomnadzor operator notification.
  - Real app icons. They are still 1×1 placeholders.
- **Code still to do before any external tester:** 10 of the 11 blockers from 10-06 are still open (B2 was closed by the payments work), plus 3 new items (§5). Estimated at ~1.5–2 weeks for 1 BE + 1 FE + 1 MOB.
- **Targets (if accounts are started this week):** staging ~Oct 20; RuStore alpha ~Oct 23; public release ~mid-November, depending on the payment decision (R3) and the moderation queue.

---

## 1. What I need from you

The owner or business does these: they create accounts or legal obligations that only the company can hold. Everything else in this plan is engineering work.

### 1.1 Accounts and access

| # | What | Details | Lead time |
|---|---|---|---|
| A1 | **Yandex Cloud organization + billing account (legal entity)** | Sign in with a **company** Yandex ID, not a personal one. Create a legal-entity billing account (contract, payment by invoice). A first billing account gets a trial period or starter grant. Then create cloud `zarify` and folders `zarify-staging` and `zarify-prod`. | 1–3 days (contract) |
| A2 | **Access for whoever provisions the cloud** | Either give the engineer's Yandex account the `admin` role on both folders, or run the bootstrap commands in §3.2 yourself. `editor` is **not** enough, because it cannot create role bindings for service accounts. | minutes |
| A3 | **Domain + DNS** | Choose the domain. Delegate it to Yandex Cloud DNS (`ns1.yandexcloud.net`, `ns2.yandexcloud.net`), or be ready to add A records at the registrar. | 1 day |
| A4 | **RuStore developer account (company)** | Sign in to RuStore Console with **VK ID**, choose legal entity / ИП, and sign with the company's **УКЭП** (qualified e-signature; a valid certificate, signed by the director or an authorised person). Access is granted in 2–4 business days. Registration is free. | 2–4 business days |
| A5 | **RuStore users + API key** | Add the team to the console. Generate an **API key** (RSA key pair, *Console → API*) for CI uploads (§7.4). Keep the private key in the team vault. | minutes |
| A6 | **Expo account + robot token** | Only if R4 = EAS. Free plan, organization `zarify`, robot token `EXPO_TOKEN` for CI. | minutes |
| A7 | **GitHub** | Admin on `nitratum-sys/b2b_shop` to create environments `staging` and `production` (with a required reviewer on `production`). Already available through the `gh` login used for deliveries. | — |
| A8 | **Testers' VK IDs** | 10–20 people: team, friendly wholesale buyers, managers. RuStore alpha invites testers **by VK ID**, and they install through the RuStore app while signed in with that ID. | collect this week |

### 1.2 Legal and content

| # | What | Why |
|---|---|---|
| L1 | **Privacy policy** (ru + en), published at `https://<domain>/privacy` | 152-FZ art. 18.1 requires a published policy. RuStore moderation checks that the app honestly describes the data it collects. |
| L2 | **Personal-data consent text** for registration, a **separate** document from the terms (have the lawyer confirm the current wording rules) | 152-FZ. The app collects names, phones, addresses, company INN/KPP and chat messages. |
| L3 | **Roskomnadzor operator notification** (уведомление об обработке ПДн), filed **before** real users' data is processed | Legal duty of the operator. Fines rose in 2025. |
| L4 | **Data-processing terms with Yandex Cloud** (поручение на обработку ПДн), part of the cloud contract | Yandex Cloud processes the data on our behalf. |
| L5 | **Terms of sale / offer** for wholesale buyers, plus company details for the store card and the site footer | Store card and buyer trust. |
| L6 | **Store texts:** name ≤ 30 chars ("Zarify Shop"), short description ≤ 80, full description ≤ 4000, in ru (+ en) | RuStore card limits. |
| L7 | **Design assets:**<br>- app icon 1024×1024;<br>- adaptive icon (foreground in the 66% safe zone + background colour);<br>- notification icon 96×96 white-on-transparent;<br>- splash;<br>- **store icon 512×512 PNG/JPG with a fully filled background, no transparent edges**;<br>- **≥ 3 phone screenshots** (JPG/PNG, ≤ 3 MB each, taken from the real staging build) | RuStore card requirements. The repo's icons are 70-byte placeholders (`apps/mobile/assets/*.png`). |
| L8 | **Support contact** for the card: email, or a VK group, website or MAX contact | At least one is required by RuStore. |

### 1.3 Decisions (recommended default first)

| # | Decision | Recommended default | Why it matters |
|---|---|---|---|
| R1 | RuStore account owner | **The company (ЮЛ/ИП)** | An individual can publish free apps with just a VK ID, but the publisher name is visible to B2B buyers, and monetisation would later need ИП or самозанятый status anyway. Moving an app between developer accounts is a support process; avoid it. |
| R2 | Environments | **Staging + production**, separate folders, separate service accounts and secrets | A leaked staging key must not reach production data. The test payment provider must never run where real buyers are. |
| R3 | Payments at public launch | **Bank transfer only** at first (manager confirms receipt), with the Test provider **off** in production. Add YooKassa (payments part B + 54-FZ receipts, follow-up F1) as the next release. | The ledger supports this today. YooKassa needs a shop contract and online cash-register receipts for card payments from individuals. Card payments are not worth delaying the launch for. |
| R4 | Android build service | **EAS Build free tier** (`eas build -p android --profile …`), with `eas build --local` on a GitHub runner as fallback | No local Android toolchain is needed. The fallback avoids a dependency on Expo's servers or a paid plan. |
| R5 | Store artifact | **Signed APK** for RuStore | AAB on RuStore requires uploading the app-signing private key (PEPK tool). An APK signed with our own key keeps the key with us, and lets a later Google Play listing use the **same** key, so users can switch stores without reinstalling. |
| R6 | Android package name | **`com.zarify.shop`**, kept only if the company controls the brand | **Permanent** after the first upload, in every store (`apps/mobile/app.json:28`). |
| R7 | Push notifications in the first releases | **Off** | The backend has no push sender and no token storage (`notifications.service.ts:30` logs a mock). `expo-notifications` delivers through FCM, so devices without Google services would not get pushes anyway. Plan RuStore Push later (§9). |
| R8 | Hostnames | `api.`, `shop.`, `admin.` for prod; `api.staging.`, `shop.staging.`, `admin.staging.` for staging | Socket.io breaks under a path prefix (10-06 D3). |
| R9 | Crash reporting | **Sentry** free tier, or self-hosted GlitchTip if data residency matters | There is no crash SDK today. |

---

## 2. Target architecture (per environment)

```mermaid
flowchart LR
  subgraph Users
    APP[Android app<br/>RuStore]
    WEB[Browser: shop]
    ADM[Browser: admin<br/>IP allowlist]
  end
  subgraph FOLDER["Yandex Cloud folder zarify-staging / zarify-prod · ru-central1"]
    subgraph VM["Compute VM · Ubuntu 24.04 · docker compose"]
      CADDY[Caddy :443<br/>Let's Encrypt]
      API[api :3000<br/>NestJS + socket.io]
      W[web :3002]
      A[admin :3001]
      R[(redis 7<br/>AOF volume)]
    end
    PG[(Managed PostgreSQL 16)]
    S3[(Object Storage<br/>zarify-*-media)]
    LB[Lockbox secret<br/>runtime .env]
    DNS[Cloud DNS]
  end
  CR[Container Registry<br/>zarify]
  GH[GitHub Actions<br/>b2b_shop] -->|OIDC → IAM token<br/>push images| CR
  GH -->|ssh deploy| VM
  VM -->|pull with VM service account| CR
  VM -->|read with VM service account| LB
  APP & WEB & ADM -->|HTTPS/WSS| CADDY
  CADDY --> API & W & A
  API --> PG & R & S3
  EAS[EAS Build] -->|signed APK| RS[RuStore Console]
```

The shape and reasoning are unchanged from 10-06 §3: single VM because chat is single-instance; managed data services so the VM stays disposable. There are two additions:
- **Lockbox** holds the runtime `.env`, so secrets live neither in GitHub nor in the repo. The VM reads it with its own service account at deploy time.
- **A second, identical environment** for production.

| | Staging | Production (start) |
|---|---|---|
| VM | 2 vCPU, 4 GB, 30 GB SSD | 2 vCPU, 8 GB, 50 GB SSD + daily disk snapshot schedule |
| PostgreSQL 16 | 1 host, smallest burstable class, 10–20 GB, backups 7 days | 1 host (HA second host later), standard class, 20–50 GB, backups 14+ days, deletion protection on |
| Redis | container with AOF (refresh tokens) | same, on the snapshotted disk; Managed Valkey later if the API is scaled out |
| Bucket | `zarify-staging-media` | `zarify-prod-media` (+ versioning) |
| Test payment provider | **on** (testers) | **off** (enforced at boot) |
| Admin access | IP allowlist in Caddy | IP allowlist in Caddy |

Pick concrete instance classes from `yc managed-postgresql resource-preset list` and the price calculator. Classes and prices change.

---

## 3. Yandex Cloud: service accounts, roles and keys

### 3.1 IAM model

The rule is one service account per job and per environment, scoped as narrowly as the service allows. Long-lived keys exist only where a service cannot use IAM tokens (the S3 API in the app).

| Service account | Used by | Roles (scope) | Credential | Stored in |
|---|---|---|---|---|
| `sa-ci-<env>` | GitHub Actions jobs in environment `<env>` | `container-registry.images.pusher` (on the `zarify` registry) | **None stored.** Workload Identity Federation: GitHub's OIDC token is exchanged for a short-lived IAM token. | — |
| `sa-vm-<env>` | The VM itself (attached at creation, reached through the metadata service) | `container-registry.images.puller` (registry), `lockbox.payloadViewer` (on secret `zarify-<env>-env` only) | None stored (instance metadata) | — |
| `sa-s3-<env>` | The API's S3 client (media uploads and deletes) | `storage.editor` (on folder `zarify-<env>`, which holds only that environment's bucket) | **Static access key** (key ID + secret) | Lockbox → runtime `.env` (`S3_ACCESS_KEY` / `S3_SECRET_KEY`) |
| *(optional)* `sa-tf` | Terraform, run by a person | `admin` (on both folders) | Authorized key JSON | The operator's machine / team vault, **never** GitHub |

Human access: the owner keeps `admin` on the cloud. Engineers get `editor` on `zarify-staging` and only `viewer` on `zarify-prod`, which does not include reading Lockbox payloads. Production changes go through CI.

**Federated credentials** (one per environment, so only jobs in the protected GitHub environment can deploy):
- federation issuer `https://token.actions.githubusercontent.com`;
- audience `https://github.com/nitratum-sys`;
- JWKS `https://token.actions.githubusercontent.com/.well-known/jwks`;
- subject `repo:nitratum-sys@240740829/b2b_shop@1340369759:environment:staging` → `sa-ci-staging`;
- subject `repo:nitratum-sys@240740829/b2b_shop@1340369759:environment:production` → `sa-ci-prod`.

The repository issues **immutable subjects**: the owner and repo ids follow the names. Check the prefix with `gh api repos/nitratum-sys/b2b_shop/actions/oidc/customization/sub` (`sub_claim_prefix`). A name-only subject makes the exchange fail with HTTP 401.

### 3.2 Bootstrap commands (staging; repeat with `prod`)

Run with the `yc` CLI as a user holding `admin` on the folders. Flags are current as of writing; check `yc <command> --help` if one is rejected. Once this works, capture it in Terraform (`infra/terraform/{staging,prod}`).

Profile setup, done 2026-10-07:
- profile `zarify-admin` with `sa-admin`'s authorized key at `C:\Users\qwe\.yc\zarify-admin-key.json`;
- cloud `b1g2fdb76dlhmg62l7kc`;
- folder `zarify-staging` = `b1gpuaf95spvos8fu0a7` (the auto-created `default` folder, renamed).

`sa-admin` holds `admin` on that folder only. The owner creates `zarify-prod` in the console and grants `sa-admin` `admin` on it.

`folder-name` resolves only when `cloud-id` is set. Without it, every `yc` command fails with "can't resolve folder without cloud id". Prefer `folder-id`.

**Never run `yc config list` or `yc config profile get` while a key is configured: both print the private key.**

```bash
ENV=staging
FOLDER=zarify-$ENV
yc config set cloud-id b1g2fdb76dlhmg62l7kc
yc config set folder-name $FOLDER

# Service accounts
yc iam service-account create --name sa-ci-$ENV
yc iam service-account create --name sa-vm-$ENV
yc iam service-account create --name sa-s3-$ENV

# Container Registry (create once, in the staging folder; prod pulls from it too)
yc container registry create --name zarify
yc container registry add-access-binding zarify --role container-registry.images.pusher --service-account-name sa-ci-$ENV
yc container registry add-access-binding zarify --role container-registry.images.puller --service-account-name sa-vm-$ENV

# Object Storage: public-read objects, no listing; S3 key for the API
yc storage bucket create --name zarify-$ENV-media --public-read
yc resource-manager folder add-access-binding $FOLDER --role storage.editor --service-account-name sa-s3-$ENV
yc iam access-key create --service-account-name sa-s3-$ENV   # copy key_id + secret NOW (shown once)

# Lockbox secret for the runtime .env (values from Appendix A of 10-06 + §5 below)
yc lockbox secret create --name zarify-$ENV-env --payload '[{"key":"JWT_ACCESS_SECRET","text_value":"<openssl rand -base64 48>"}]'
yc lockbox secret add-access-binding --name zarify-$ENV-env --role lockbox.payloadViewer --service-account-name sa-vm-$ENV

# GitHub OIDC federation (once per cloud) + credential per environment
yc iam workload-identity oidc federation create --name github \
  --issuer https://token.actions.githubusercontent.com \
  --audiences https://github.com/nitratum-sys \
  --jwks-url https://token.actions.githubusercontent.com/.well-known/jwks
yc iam workload-identity federated-credential create \
  --service-account-name sa-ci-$ENV --federation-name github \
  --external-subject-id "repo:nitratum-sys@240740829/b2b_shop@1340369759:environment:$ENV"
```

**Owner decision (2026-10-08): one environment only, production, on one server.**
- PostgreSQL runs in Docker on that server, with nightly dumps to a private bucket.
- Hostnames started as sslip.io. **Since 2026-10-10 production runs on `naas-zarify.shop`** (shop, with `www.` redirecting to it), `api.naas-zarify.shop` and `admin.naas-zarify.shop`. The domain was registered at REG.RU that day; its zone went live about an hour after registration.
- GitHub deploys through a self-hosted runner on the server, so no inbound SSH.

The folder bootstrapped the day before was turned into production.

**Provisioned in `zarify-prod` (`b1gpuaf95spvos8fu0a7`), cloud `b1g2fdb76dlhmg62l7kc`, billing account `account-oasis-5048`:**

| Resource | ID | Access |
|---|---|---|
| `sa-ci-prod` | `ajeluhi6vagctvcr966c` | `container-registry.images.pusher` on the registry. No keys: reached only through the federation below. |
| `sa-vm-prod` (attached to the server) | `ajep3fjcj1du26to0usq` | `container-registry.images.puller`; `lockbox.payloadViewer` on `zarify-prod-env` only; bucket ACL WRITE + READ on `zarify-prod-backups` only. Static key `ajeqddjjou3kfoi5jbfp`, for dumps only. |
| `sa-s3-prod` (the API's S3 client) | `ajepni3rop2ocm84crip` | **No folder role.** Bucket ACL FULL_CONTROL on `zarify-prod-media` only. Static key `ajeorkduf7h6h8cbu4n6`. |
| Container Registry `zarify` | `crphlelh99ippn2v6lu7` | `cr.yandex/crphlelh99ippn2v6lu7/<image>` |
| Bucket `zarify-prod-media` | `e3efn058pev091drlj7a` | Anonymous read of objects, no listing, 50 GB cap. Public URL `https://storage.yandexcloud.net/zarify-prod-media/<key>`. |
| Bucket `zarify-prod-backups` | `e3ekb6sk5qabe0mov73d` | Private, versioned. `postgres/` objects and old versions expire after 30 days. 50 GB cap. |
| Lockbox `zarify-prod-env` | `e6ql82rjjh4nu8bp31a0` | Keys `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `BACKUP_S3_ACCESS_KEY`, `BACKUP_S3_SECRET_KEY`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `PAYMENTS_TEST_SIGNING_SECRET`, `POSTGRES_PASSWORD`; deletion protection on |
| OIDC federation `github-actions` | `aje3s0q6u5j34grgfems` | Issuer `https://token.actions.githubusercontent.com`, audience `https://github.com/nitratum-sys` |
| Federated credential | `aje08uip0u8jcm6l22jd` | `repo:nitratum-sys@240740829/b2b_shop@1340369759:environment:production` → `sa-ci-prod` (replaced the name-only `ajehf6noi8s5u3u3m7n4` on 2026-10-09) |
| Security group `zarify-prod-vm` | `enpdaonakloea6f82m9n` | In: 80, 443 from anywhere. Out: all. No SSH: deploys come through the runner on the server. |
| Network | `default` `enphpg4gtaddfjo5dn2i` | Auto-created, subnets in zones a/b/d/e |

**Verified 2026-10-09 with the real keys from Lockbox:**
- The app key can upload, read and delete in media, and is refused on backups (AccessDenied).
- The backup key can write and read backups, and is refused on media.
- Media objects are publicly readable; the backups bucket refuses anonymous listing.

The GitHub environment `production` on `nitratum-sys/b2b_shop` is limited to the `main` branch. Its variables:
- `YC_CLOUD_ID`, `YC_FOLDER_ID`, `YC_SA_ID`, `YC_OIDC_AUDIENCE`;
- `YC_REGISTRY_ID`, `YC_LOCKBOX_SECRET_ID`;
- `S3_BUCKET`, `BACKUP_S3_BUCKET`.

**Operational notes:**
- The `yc` CLI writes a full trace log, including request and response bodies, to `%USERPROFILE%\.config\yandex-cloud\logs\` for every command. So anything that carries a secret value (static keys, Lockbox payloads) is created through the REST APIs with a token from `yc iam create-token`, never with `yc … --payload`.
- In the Lockbox REST API, `addVersion` takes `payloadEntries`. Unknown fields are silently ignored, so check `payloadEntryKeys` of the new version after writing.
- **Server `zarify-prod` (`fhm396db2bmbi6960ro5`), created 2026-10-10:**
  - On 2026-10-09 every Compute create in the cloud was refused with HTTP 429 "Resource allocation is restricted".
  - On 2026-10-10 that block was lifted. New per-zone quotas replaced it:
    - `ru-central1-a`: **10 GB network-ssd**, 20–29 GB network-hdd;
    - zones d and e: about the same;
    - zone b: still restricted.
  - The server therefore runs on a 10 GB SSD system disk plus a 20 GB HDD (`zarify-prod-docker`, device `docker-data`) for `/var/lib/docker`.
  - Request a zone-a quota increase to move to the planned 40 GB SSD.
- The second cloud `b1g4dbebpatrdb548mka` is unused and can be deleted by the owner.

The rest of the resources follow 10-06 Phase 3, steps 3.1–3.8. The names below now carry the environment.

| Resource | Notes |
|---|---|
| Network | VPC `zarify-net` + subnet per folder. Security groups: VM 80/443 from anywhere, 22 from team IPs; PG 6432 only from the VM's security group. |
| Managed PostgreSQL 16 | Database `zarify`, user `zarify_app`. Connect over TLS to `c-<cluster-id>.rw.mdb.yandexcloud.net:6432` with Yandex's CA, `sslmode=verify-full`, `connection_limit=5`. **Deletion protection on in prod.** |
| VM | Ubuntu 24.04, `--service-account-name sa-vm-$ENV`, static public IP, Docker + compose plugin, user `deploy`, the `yc` CLI (it authenticates as the VM's service account automatically), log rotation, 2 GB swap. |
| DNS | Zone for the domain; A records for the three hostnames per environment. |
| Monitoring | Uptime check on `/health/ready`; CPU/disk alerts; Sentry projects. |

### 3.3 Where every secret lives

| Secret | Where | Who can read |
|---|---|---|
| JWT secrets, DB URL with password, S3 static key, `PAYMENTS_TEST_SIGNING_SECRET`, YooKassa keys (later) | Lockbox `zarify-<env>-env` | `sa-vm-<env>`, folder admins |
| SSH deploy key (private) | GitHub environment secret `DEPLOY_SSH_KEY` | Jobs in that environment |
| `EXPO_TOKEN`, RuStore API key ID + private key | GitHub environment secrets in `production` (and `staging` for alpha uploads) | Jobs in that environment |
| Android keystore + passwords | EAS credentials, **plus an offline copy in the team vault** | Mobile lead |
| Owner bootstrap password | Team password manager | Owner |

Nothing secret goes into the repo, the images or the mobile bundle. Every `EXPO_PUBLIC_*` value is public.

---

## 4. CI/CD

Extends 10-06 §4.2–4.3.

- **`deploy-staging.yml`**: runs on push to `main`, in environment `staging`.
  1. Get a GitHub OIDC token.
  2. Exchange it at `https://auth.yandex.cloud/oauth/token` for an IAM token for `sa-ci-staging`.
  3. `docker login cr.yandex` with that IAM token.
  4. Build and push `zarify-api|web|admin:<sha>`.
  5. SSH to the VM and run `deploy.sh <sha>`.
- **`deploy.sh` on the VM** (committed under `deploy/`):
  1. Fetch the Lockbox payload into `/opt/zarify/.env`, mode 600, with `yc lockbox payload get zarify-<env>-env`.
  2. Set `IMAGE_TAG`.
  3. `docker compose pull`.
  4. `docker compose run --rm migrate`.
  5. `docker compose up -d --remove-orphans`.
  6. Smoke-check `/health/ready`.
  7. On failure, roll back to the previous tag.
- **`deploy-prod.yml`**: runs on `workflow_dispatch` or a `v*` tag, in environment `production` with a **required reviewer**. Same steps against the prod VM, reusing the already-tested image tag (no rebuild).
- **CI** (10-06 §4.2): add web/admin `next build` and mobile `jest` + `tsc` jobs.

---

## 5. Code work before the first external tester

Status checked against `3ec4882`.

| # | Item | Status | Ref |
|---|---|---|---|
| B1 | CORS + socket.io origins from `CORS_ORIGINS` (still a localhost list in `main.ts:25-34`) | open | 10-06 §1.1 |
| B2 | Public mock payment callback | **closed** (removed by the payments work) | — |
| B3 | MANAGER can block or reset OWNER; reset returns the password | open | 10-06 §1.3 |
| B4 | `S3_PUBLIC_URL`, region, deletion key (`getPublicUrl` still uses the endpoint) | open | 10-06 §1.4 |
| B5 | `Test1234` seed users + credentials shown on the admin login page (`login/page.tsx:88`) | open | 10-06 §1.5, §2.W4 |
| B6 | Account deletion (API + app + web page) | open; **required before public release**, not for alpha | 10-06 §1.6, §2.M3, §2.W5 |
| B7 | web/admin Dockerfiles, `output: 'standalone'`, no localhost fallback | open | 10-06 §2.W1–W3 |
| B8 | Real icons/splash (still 70-byte files) | open; needs L7 | 10-06 §2.M1–M2 |
| B9 | Privacy policy pages + consent checkbox | open; needs L1–L2 | 10-06 §2.W5, §2.M4 |
| B10 | `eas.json`, EAS project, HTTPS-only API URL guard | open | 10-06 §2.M5, §2.M9 |
| B11 | Staging compose, Caddyfile, deploy workflows | open | §3–4 here |
| **N1** | **Environment split.** `NODE_ENV=staging` currently turns on pretty logs, debug level and Prisma query logging (`app.module.ts:45,48`, `prisma.service.ts:9` test `!== 'production'`). Yet `NODE_ENV=production` refuses the Test payment provider (`env.validation.ts:88`). **Fix:** make those three checks `=== 'development'`, then run staging with `NODE_ENV=staging` (Test provider allowed) and prod with `NODE_ENV=production` (refused). Also stop defaulting `NODE_ENV` to `development` when it is unset: fail at boot instead, so a missing value can never quietly allow the Test provider. | new | — |
| **N2** | **Payment settings per environment:**<br>- `API_PUBLIC_URL=https://api[.staging].<domain>`;<br>- `PAYMENT_RETURN_URL_PREFIXES=zarify://,https://shop[.staging].<domain>/` (the app scheme `zarify` is set in `app.json:8`);<br>- `PAYMENTS_TEST_PROVIDER_ENABLED` true on staging only;<br>- a fresh `PAYMENTS_TEST_SIGNING_SECRET`;<br>- in admin → Payments: enable `bank_transfer` with the company's requisites, and switch `test` off in prod. | new | payments plan §6 |
| **N3** | `app.set('trust proxy', 1)` behind Caddy (correct client IPs for rate limits and, later, the YooKassa webhook IP check) | new (was in 10-06 §1.7) | — |
| N4 | HIGH hardening list (helmet, throttler, Swagger flag, shutdown hooks, readiness probe, Docker non-root) | open | 10-06 §1.7–1.9 |
| N5 | Push permission prompt on cold start with nothing behind it: gate it off (R7) | open | 10-06 §2.M6 |

Effort (from 10-06, updated): BE 6–8 days, FE 3–4, MOB 4–6 (no Play-specific work), OPS 4–5 (+1 for the prod copy), DES 2–3.

---

## 6. Phases & timeline

| Phase | What | Who | When (if A1–A4 start this week) |
|---|---|---|---|
| 0 | §1: accounts, decisions, legal, assets | Owner, PO | Oct 7–14 |
| 1 | §5: code fixes B1, B3–B10, N1–N5 | BE, FE, MOB | Oct 8–17 |
| 2 | §3: staging cloud bootstrap | OPS | Oct 9–14 |
| 3 | §4: CI/CD + first staging deploy, data load (10-06 §4.5: catalog seed, owner bootstrap, managers, a **reviewer buyer account** with a saved address) | OPS, TL | Oct 15–20 |
| 4 | §7.1–7.3: APK build, RuStore app + **alpha** with VK ID testers | MOB, PO | Oct 20–24 (moderation included) |
| 5 | Feedback cycle on staging; fix and re-upload alpha builds weekly | all | Oct 24 → |
| 6 | Production folder: copy of §3 with prod values; R3 payment setup; legal L1–L5 live | OPS, PO | ~Nov 3–7 |
| 7 | §7.4: production build → RuStore **public release** | MOB, PO | ~Nov 10–17 |

---

## 7. RuStore publication

### 7.1 Build

1. **Signing key.** Let EAS generate the Android keystore on the first build, then immediately download it (`eas credentials -p android`) into the team vault. This one key signs **every** RuStore APK forever: RuStore rejects an update whose signature differs from the previous version's. If Google Play comes later, enrol in Play App Signing with **this same key** (R5).
2. **Profiles** (adds a `rustore` profile to 10-06 Appendix B):

   ```json
   "alpha":   { "environment": "preview",    "autoIncrement": true, "android": { "buildType": "apk" } },
   "rustore": { "environment": "production", "autoIncrement": true, "android": { "buildType": "apk" } }
   ```

   - `preview` env: `EXPO_PUBLIC_API_URL=https://api.staging.<domain>`.
   - `production` env: `https://api.<domain>`.
   - Both carry the Suggest key and the Sentry DSN.
3. `versionCode` must increase with every upload. `appVersionSource: "remote"` + `autoIncrement` handles that.
4. Smoke-test the APK on 3+ devices (10-06 §6 list) **before** uploading. That includes one device without Google services if available (Huawei/Honor), to confirm the app works without push.

### 7.2 Create the app in RuStore Console

| Field | Value / source |
|---|---|
| Package | `com.zarify.shop` (R6), taken from the first APK |
| Name | "Zarify Shop" (≤ 30 chars) |
| Short / full description | L6 (≤ 80 / ≤ 4000); describe B2B wholesale, ordering by invoice, chat with a manager. Claim only what the build does (no card payments until YooKassa ships). |
| Icon | 512×512, full background, ≤ 3 MB |
| Screenshots | ≥ 3 phone screenshots, ≤ 3 MB each, real UI |
| Category | Покупки (Shopping); Бизнес is the alternative |
| Age rating | Per RuStore's age guide. No restricted content, so the lowest band applies; say in the description that the service is for business buyers. |
| Contacts | L8 |
| Permissions / data declaration | Declare what the app collects (Appendix C of 10-06 is the inventory: name, email, phone, company details, address, orders, chat). There is no location, camera, contacts or microphone use, so keep the permission list minimal (10-06 §2.M2 `blockedPermissions`). |
| Privacy policy | Link from the description and the app's Settings (L1) |

### 7.3 Alpha testing (staging build)

1. Upload the `alpha` APK as a **test version**. *Testing → Alpha*, add testers as a comma-separated list of **VK IDs** (A8).
2. The alpha build **goes through moderation**. After approval, a test link is generated.
3. Testers update the RuStore app, sign in with the invited VK ID, and open the link. Alpha builds install **only through the RuStore mobile app**, not the web catalogue.
4. Only **one alpha version** is live at a time. An uploaded file that is not submitted to moderation is deleted after **14 days**.
5. Give moderation a **reviewer account** in the version notes: the buyer account from Phase 3, with a saved address, plus steps ("Catalog → add to cart → choose address → place order; payment is by bank invoice or the test checkout"). Staging must be reachable for the moderators: no geo or IP blocks on `api.staging` and `shop.staging`.
6. Optional: a **public beta** (a link anyone can join) once the alpha is stable, if wider feedback is wanted before release.

### 7.4 Public release (production build)

1. All of these are done:
   - B6 (account deletion) and B9 (policy + consent) are live;
   - L1–L5 are done;
   - the Test provider is off in prod;
   - `bank_transfer` is enabled with real requisites (R3).
2. Upload the `rustore` APK as a new version. Choose **manual publication**, submit to moderation, and press *Publish* when the team is ready. RuStore does not document a moderation time, so allow several working days.
3. **Automate later versions** through the RuStore Public API (`public-api.rustore.ru`):
   1. `POST /public/auth`: `keyId` + timestamp signed with SHA512withRSA → JWE token; the signature is valid for 1 minute.
   2. Create a draft version.
   3. Upload the APK.
   4. Submit for moderation.
   5. Publish manually.

   A small `scripts/rustore-publish.ts` plus a `release-android.yml` job (environment `production`, using the A5 key) covers this. It is not needed for the first release.

---

## 8. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| **Google's Android developer verification.** From 2026-09-30, apps from unverified developers are blocked from installing on certified Android devices in BR/ID/SG/TH; other regions follow in 2027 (no date for Russia yet). It applies to **every** channel, including RuStore. | Future installs and updates could be blocked on most phones | Before Russia's date: register in the **Android Developer Console** and verify the company (a D-U-N-S number may be required for organisations and takes up to ~30 working days; ~$25 for full distribution), then register `com.zarify.shop` + our signing key. Watch RuStore's developer blog for the Russia timeline. |
| RuStore company registration stalls (УКЭП problems) | Alpha slips | Check the certificate's validity dates now. Don't fall back to publishing under a team member's personal account: moving the app to the company later is a support process. Waiting 2–4 days is cheaper. |
| Moderation rejects the alpha (e.g. the reviewer can't log in, or unclear data use) | +several days per round | Reviewer account and instructions (7.3.5), an honest data declaration, the privacy policy live **before** the first submission. |
| No push on devices without Google services | Buyers miss order updates | Acceptable while push is off (R7). Later: RuStore Universal Push (RuStore + FCM + HMS) through its React Native SDK. |
| Real PII on staging during alpha | 152-FZ exposure | RU hosting, policy + consent, L3 notification filed before alpha starts, deletion flow before public release. |
| Signing key loss | App can never be updated in RuStore again | Vault copy + a second offline copy; never regenerate. |
| Single VM per environment | Downtime during incidents | Managed data, image-tag rollback, rebuild from Terraform/runbook; disk snapshots in prod. |

## 9. Later (not in this plan)

- **Google Play.** Reuse 10-06 Phases 5–7 with the same signing key. Mind the 12 testers × 14 days rule for personal accounts and the D-U-N-S number for organisations.
- **YooKassa** (payments part B) + 54-FZ receipts (F1). Needs `trust proxy` (N3) and the webhook IP check.
- **RuStore Push / Universal Push** + the backend push sender (10-06 §1.11).
- **Production HA:** second PG host, Managed Valkey, socket.io Redis adapter, instance group.
- **iOS / App Store.**

## Sources (checked 2026-10-07)

- RuStore developer registration (VK ID, УКЭП, 2–4 business days, free): [legal entities & ИП](https://www.rustore.ru/help/en/developers/developer-account/registration-developer/registration), [registration FAQ](https://www.rustore.ru/developer/blog/faq-po-registracii-razrabotchikov-v-rustore), [foreign companies](https://www.rustore.ru/help/en/developers/developer-account/registration-developer/foreign-company-developer-account)
- RuStore app card and file requirements: [app publication](https://www.rustore.ru/help/developers/publishing-and-verifying-apps/app-publication), [AAB upload and signing key](https://rustore.ru/help/en/developers/publishing-and-verifying-apps/app-publication/upload-aab)
- RuStore testing: [alpha testing](https://www.rustore.ru/help/en/developers/publishing-and-verifying-apps/app-publication/testing/alpha-testing), [alpha testing blog](https://www.rustore.ru/developer/blog/alfa-testirovanie-rustore)
- RuStore API: [API overview](https://www.rustore.ru/help/en/work-with-rustore-api), [authorization token](https://www.rustore.ru/help/en/work-with-rustore-api/api-authorization-token), [AAB via API](https://www.rustore.ru/help/en/work-with-rustore-api/api-upload-publication-app/apk-file-upload/file-upload-aab), [publishing tips (Habr)](https://habr.com/ru/companies/vk/articles/913896/)
- RuStore push: [push notifications SDK](https://www.rustore.ru/help/sdk/push-notifications)
- Android developer verification and RuStore: [RuStore blog](https://www.rustore.ru/developer/blog/google-menyaet-pravila-ustanovki-android-prilozhenij-chto-eto-znachit-dlya-razrabotchikov-rustore)
- Yandex Cloud: [GitHub workload identity federation](https://yandex.cloud/en/docs/iam/tutorials/wlif-github-integration), [Managed Service for Valkey (formerly Redis)](https://yandex.cloud/en/docs/managed-valkey/release-notes), [billing accounts](https://yandex.cloud/ru/docs/billing/concepts/billing-account), [legal-entity registration](https://yandex.cloud/ru/docs/getting-started/legal-entity/registration), [starter grant](https://yandex.cloud/ru/docs/billing/concepts/bonus-account)
