# Zarify Shop — Cloud Staging & Google Play Test Release Plan

> **Date:** 2026-10-06 · **Base:** monorepo `a61eb46` = `nitratum-sys/b2b_shop` main `f3113b1c` (identical tree `6cfbd3c`)
> **Prepared as:** senior team review (tech lead + backend + frontend + mobile + DevOps perspectives). Every finding below was read from the code at that commit; the critical ones were re-verified by hand.

## TL;DR

- **Verdict: not deployable yet, but close.** The core flows work locally, but **11 release blockers** stand between `main` and a public test build. Most are small and contained: hardcoded `localhost` CORS, a public "mark order paid" endpoint, a manager→owner privilege escalation, placeholder app icons, and no account deletion. None needs re-architecture.
- **Target:** a single **staging** environment on **Yandex Cloud** (`ru-central1`) and the Android app on Google Play **Internal testing**, then **Closed testing**. iOS and production launch are out of scope.
- **Shape:** one VM running Docker Compose (Caddy for TLS, plus api, web, admin and redis) and **Managed PostgreSQL**, **Object Storage** and **Container Registry**. GitHub Actions on `b2b_shop` builds images and deploys. **EAS Build/Submit** handles Android.
- **Timeline (1 BE, 1 FE, 1 Mobile, ½ DevOps, designer on call):**
  - Internal testing live by **~2026-10-20**.
  - Closed testing by **~2026-10-23**.
  - With a *personal* Play account, production access is earliest **~2026-11-06**, because of the mandatory 12-tester × 14-day closed test.
- **Start today, they have the longest lead times:** the Play Console account (organization vs personal; a D-U-N-S number can take weeks), the domain plus DNS, the Yandex Cloud billing account, and the app icon and Play graphics.

---

## Goal

Testers on Android install Zarify Shop from Google Play. It talks over HTTPS to a cloud staging API with a seeded catalog. Managers process those testers' orders and chats in a cloud admin panel, and the buyer web storefront runs alongside on the same backend. Every change on `b2b_shop` `main` redeploys staging automatically, and a new Android test build reaches testers with one command.

## Scope

- **API** (`apps/api`): release-blocker fixes, staging hardening, an account-deletion endpoint, Docker image hardening.
- **Web + Admin** (`apps/web`, `apps/admin`): Dockerfiles, env-driven config, privacy-policy and account-deletion pages, removal of the credentials shown on the login page.
- **Mobile** (`apps/mobile`): real assets, delete-account flow, privacy links, an EAS project with build/submit profiles, `app.json` release config.
- **Infra/CI**: Yandex Cloud staging, a staging compose plus Caddyfile, a deploy workflow, CI for web, admin and mobile.
- **Google Play**: Console setup, store listing, App content declarations, Internal → Closed testing.

## Non-goals

- iOS / TestFlight (README Sprint 20 covers both stores; this plan is Android-only).
- Production environment, Kubernetes, multi-instance API (chat has no socket.io Redis adapter, so staging stays single-instance on purpose).
- New product features. The favorites & warehouses plan (`docs/plans/2026-09-12-…`) is **not implemented** on `main` and is **not** part of this release. Freeze scope at current `main` plus the blockers below.
- A real payment gateway. Orders stay "invoice/manual" and payment status is set by managers.

---

## 1. Decisions needed from the owner (with recommended defaults)

| # | Decision | Recommended default | Why it matters |
|---|---|---|---|
| D1 | Cloud provider | **Yandex Cloud, `ru-central1`**, as already planned in README Sprint 19 | Buyers are in RU/BY/TR. Under 152-FZ, Russian citizens' personal data must be stored in Russia, and testers will enter real names, phones and addresses. The CBR currency feed (`currency.service.ts`) is reachable. |
| D2 | Play Console account type | **Organization** if the legal entity can get a D-U-N-S number; otherwise **Personal** | A personal account created after 2023-11-13 must run a **closed test with ≥12 opted-in testers for 14 consecutive days** before production unlocks. Organization accounts are exempt but need D-U-N-S verification, which may be slow or impractical for a Russia-registered entity. The $25 fee needs a card Google accepts (Russian-issued cards are not). |
| D3 | Domain and hostnames | `api.staging.<domain>`, `shop.staging.<domain>`, `admin.staging.<domain>` | The socket.io client breaks under a `/api` path prefix (`apps/mobile/src/lib/socket.ts:16`, `apps/admin/src/app/(dashboard)/chat/page.tsx:37-40`). Subdomains avoid any code change. |
| D4 | Android package name | Keep **`com.zarify.shop`** only if the business controls a `zarify` brand/domain | It is **permanent** after the first upload (`apps/mobile/app.json:28`). |
| D5 | Push notifications in the first test build | **Off** in the internal build; **on** for closed testing if the backend endpoint lands in time | The backend stores no push tokens and only logs "mock push" (`notifications.service.ts:30-33`). Shipping the permission prompt with nothing behind it is poor UX. |
| D6 | Staging data | Seed **catalog + tariffs + rates only**. Create the owner with a strong password via a script. No `Test1234` accounts on the internet. | The seed creates `owner@zarify.test` / `Test1234` (`prisma/seed.ts:10-51`), and the admin login page prints those credentials (`apps/admin/src/app/login/page.tsx:81-89`). |
| D7 | Crash reporting | **Sentry** free tier, or self-hosted GlitchTip if data residency matters | There is no crash SDK today (`ErrorBoundary.tsx:17-21` only logs in dev). Play vitals alone are slow and coarse. |

---

## 2. Audit findings

Severity: **BLOCKER** = must fix before any external tester; **HIGH** = fix before Closed testing; **MED** = fix before production.

### 2.1 Release blockers (11)

| # | Area | Finding | Evidence |
|---|---|---|---|
| B1 | API | CORS and socket.io origins are **hardcoded localhost lists**. Every deployed web/admin origin is rejected. The native app is unaffected because it sends no Origin. | `apps/api/src/main.ts:25-37`, `apps/api/src/modules/chat/chat.gateway.ts:21-31` |
| B2 | API | `POST /payments/mock-callback` is **`@Public()`**. Anyone who knows or guesses an order number (`ZS-YYYYMMDD-NNNN`) can flip a `NEW` order to `PAID`. `delayMs` is unbounded, so requests can be held open. | `payments.controller.ts:28-36`, `payments.service.ts:15-36` |
| B3 | API | **Privilege escalation**: a MANAGER can block or reset the password of any user, including OWNER. The reset returns the temporary password in the response body and does not revoke refresh tokens. | `users.controller.ts:11`, `users.service.ts:53-63, 210-228` |
| B4 | API | **Media URLs are not cloud-ready.** `getPublicUrl()` = `${S3_ENDPOINT}/${bucket}/${key}` is stored in the DB. There is no public-URL/CDN setting, the region defaults to `us-east-1`, and media deletion strips a hardcoded `/zarify-media/` prefix. | `storage.service.ts:37-48, 153-155`, `products.service.ts:451,493,513` |
| B5 | API + Admin | **Known credentials**: the seed owner/manager use `Test1234`, the admin login page displays them, and there is no safe owner bootstrap. | `prisma/seed.ts:10-51`, `apps/admin/src/app/login/page.tsx:81-89` |
| B6 | API + Mobile + Web | **No account deletion** anywhere: no `@Delete` in auth, profile or users; no UI; no web URL. Google Play requires an in-app path **and** a web link for any app that allows registration (`app/(auth)/register.tsx`). | `apps/api/src/modules/{auth,profile,users}` |
| B7 | Web + Admin | **No container build.** `NEXT_PUBLIC_API_URL` is inlined at build time and silently falls back to `http://localhost:3000`. It is missing from `.env.example`. There is no `output: 'standalone'`. | `apps/web/src/lib/api.ts:71`, `apps/admin/src/lib/api.ts:3`, both `next.config.ts` |
| B8 | Mobile | **App icon, adaptive icon, splash and favicon are 70-byte 1×1 placeholders**, unchanged since the first commit. The launcher icon would be blank and there is no source for the 512×512 Play icon. | `apps/mobile/assets/{icon,adaptive-icon,splash,favicon}.png` |
| B9 | Mobile + Web | **No privacy policy**: no hosted URL and no in-app link. Required for the Play listing and the Data safety form. Registration also has no personal-data consent, which 152-FZ expects. | `apps/mobile/app/(auth)/register.tsx`, `settings.tsx` |
| B10 | Mobile | **No build pipeline**: no `eas.json`, no EAS projectId, no signing, no HTTPS API URL. A release build without `EXPO_PUBLIC_API_URL` **crashes at launch** (throws at import, before the ErrorBoundary mounts). | `apps/mobile/src/lib/config.ts:17-23`, `apps/mobile/README.md:72-92` |
| B11 | Infra | **No staging infrastructure**: `docker-compose.yml` is dev-only (MinIO `minioadmin`, JWT secret fallbacks, Adminer, HTTP-only nginx). CI builds the API image but never pushes or deploys it, and never builds web, admin or mobile. | `docker-compose.yml`, `nginx/default.conf`, `.github/workflows/ci.yml` |

### 2.2 HIGH (fix before Closed testing)

| Area | Finding | Evidence |
|---|---|---|
| API security | No `helmet`, no `@nestjs/throttler`, no `trust proxy`. The only rate limit is per-email on login and counts successes, so attackers can lock out known emails. Register and refresh are unthrottled (bcrypt at 12 rounds is a CPU DoS vector). | `main.ts`, `auth.service.ts:115-127` |
| API security | Chat: any user can message any `receiverId` (a buyer can DM other buyers), and socket payloads are not validated. | `chat.gateway.ts:81-99` |
| API security | The JWT guard never checks the DB, so a **blocked user keeps API access** until the 15-minute access token expires. | `jwt-auth.guard.ts:29-37` |
| API ops | `/docs` (Swagger) is always on. `/health` is static `ok` with no DB or Redis check. There is no `enableShutdownHooks` and no init process, so SIGTERM is likely ignored. | `main.ts:58-59`, `health.controller.ts:12-19` |
| API ops | Any `NODE_ENV` other than `production` (e.g. `staging`) turns on pino-pretty and Prisma query logging. pino has no `redact`, so Authorization headers may be logged. **Run staging with `NODE_ENV=production`.** | `app.module.ts:45,48`, `prisma.service.ts:9` |
| API ops | The Docker image runs as root, has no `HEALTHCHECK`, and ships unpruned `node_modules`. Migrations are not part of start (good, keep them as a separate step). | `apps/api/Dockerfile:44-59` |
| API ops | Upload limits exist only in ProductsModule (100 MB). Other upload endpoints buffer unbounded in memory, and the mime type is trusted from the client. | `products.module.ts:9`, `storage.service.ts:175` |
| API ops | The currency fetch has no timeout and runs in `onModuleInit`, so boot can hang. `CURRENCY_API_URL` and `CURRENCY_UPDATE_CRON` are dead variables. | `currency.service.ts:50-56, 272` |
| Admin | The middleware only checks that *some* token cookie or `Authorization` header exists. The cookie is JS-set and not HttpOnly. Expose admin only behind an IP allowlist or basic auth (see the §4.3 Caddy note). | `apps/admin/src/middleware.ts:16-22`, `apps/admin/src/lib/auth.ts:27-30` |
| Web | Untranslated catalog text is sent from browsers to the keyless MyMemory API. This is quota-limited and a third-party data flow that must be declared. Disable it on staging. | `apps/web/src/lib/translate.ts:36-41` |
| Mobile | The push permission is requested on every cold start before login, the token is discarded, and there is no Firebase config. **Gate it** (D5). The notification small icon is the full-colour icon, which renders as a grey square. | `app/_layout.tsx:88-96`, `src/lib/notifications.ts:91-131`, `app.json:38` |
| Mobile | No crash reporting (D7). The checkout button says "Pay {{total}}" but only places an order, so reword it to "Place order". | `ErrorBoundary.tsx:17-21`, `checkout/confirm.tsx:159-168,291` |
| Mobile | `expo-localization` has no `supportedLocales`, so Android sees English only. `userInterfaceStyle: "light"` on a dark UI. Splash and adaptive background are orange `#FF6A00` while the brand is dark/gold. | `app.json:9,13,26,34` |
| Mobile | Seven screens use `KeyboardAvoidingView behavior={undefined}` on Android under forced edge-to-edge (API 35+). Test on API 35/36. | `register.tsx:65`, `login.tsx:85`, `settings.tsx:60`, … |
| CI | Mobile has ~25 Jest suites, but CI never runs them. There is no `tsc` script. Web and admin are never built. The root `lint` would fail because `next lint` has no config. | `.github/workflows/ci.yml` |

### 2.3 MED (production backlog, not needed for testing)

- **Refresh tokens:** they live only in Redis, so persistence matters. The TTL is fixed at 7 days and ignores the env var. Two parallel refreshes revoke all sessions. Revocation uses `KEYS`.
- **Chat scaling:** there is no socket.io Redis adapter, which becomes a blocker the day the API scales past one instance.
- **Push:** there is no push-token endpoint and no Expo or FCM sender (this becomes HIGH if D5 = on).
- **Config:** env validation misses `S3_REGION`, `TRANSLATE_*` and the JWT expiry vars, and accepts the `.env.example` placeholder JWT secrets.
- **Yandex keys:** the Suggest key cannot be referrer-restricted from React Native, so it is extractable from the bundle. Use a separate key with a low quota.
- **Biometrics:** they are a local UI gate only.
- **Repo hygiene:** the repo root contains sprint `.zip` archives and brand HTML files. Move them out of the product repo.

### 2.4 What is already in good shape

- **API validation and guards:** global `ValidationPipe` with whitelist, forbidNonWhitelisted and transform. Global JWT and Roles guards deny by default. Admin routes are role-gated. Nest's default error body leaks no stack traces.
- **Migrations:** they apply cleanly to an empty database and need **no Postgres extensions** (full-text search uses the built-in `simple` config and plpgsql triggers), so Managed PostgreSQL works as is.
- **API image:** it builds from the monorepo root and asserts that `dist/main.js` exists. CI builds it.
- **Mobile toolchain:** Expo SDK 56, RN 0.85, New Architecture. **targetSdk 36** meets Play's API-36 rule for new apps (in force since 2026-08-31). The README's release checklist is accurate. Coverage is gated at 80% on `src/lib` and `src/store`.
- **Policy fit:** there is no in-app sale of digital goods, so **Play Billing is not required**. Google Play's 2024 suspension of payouts to Russian bank accounts does not affect a free app selling physical goods.

---

## 3. Target staging architecture

```mermaid
flowchart LR
  subgraph Clients
    A[Android app<br/>Play Internal/Closed]
    W[Browser: shop]
    M[Browser: admin<br/>IP-allowlisted]
  end
  subgraph YC["Yandex Cloud · ru-central1 · folder zarify-staging"]
    subgraph VM["Compute VM (Ubuntu 24.04, Docker Compose)"]
      C[Caddy :443<br/>auto TLS]
      API[api :3000<br/>NestJS + socket.io]
      WEB[web :3002<br/>Next standalone]
      ADM[admin :3001<br/>Next standalone]
      R[(redis 7<br/>AOF volume)]
    end
    PG[(Managed PostgreSQL 16<br/>auto backups)]
    S3[(Object Storage<br/>zarify-staging-media)]
    CR[Container Registry]
  end
  GH[GitHub Actions<br/>nitratum-sys/b2b_shop] -->|OIDC push images| CR
  GH -->|ssh: pull, migrate, up| VM
  CR --> VM
  A & W & M -->|HTTPS / WSS| C
  C --> API & WEB & ADM
  API --> R & PG & S3
  A & W & M -->|images| S3
  EAS[EAS Build / Submit] -->|AAB| PLAY[Google Play Console]
```

**Why this shape:**
- Socket.io chat needs long-lived WebSocket connections and is single-instance by design, which rules out serverless containers.
- The currency cron runs in-process.
- Staging traffic is tiny, so Kubernetes would be overhead.
- Postgres and media live in **managed services**, so the VM is disposable: rebuild it without data loss.
- The same images later move to Managed Kubernetes or instance groups for production. The CleverDoc `infra/terraform/README.md` already sketches that target.

**Sizing (staging):**
- **VM:** 2 vCPU, 4 GB RAM, 30 GB SSD. Two Next.js servers, the API and Redis fit, and builds happen in CI, not on the VM.
- **Postgres:** the smallest burstable host, 1 node, 10–20 GB.
- **Cost:** check the Yandex Cloud price calculator.

---

## 4. Step-by-step plan

Owners: **TL** tech lead · **BE** backend · **FE** frontend · **MOB** mobile · **OPS** DevOps · **DES** designer · **QA** · **PO** product owner/business.
Code changes follow the repo flow: commit on the monorepo, then fetch and diff `b2b_shop` main, then push with `commit-tree`. Each PR passes CI before deploy.

### Phase 0 — Accounts & decisions (Day 1–2, in parallel with everything; PO + TL)

| Step | Action | Owner | Done when |
|---|---|---|---|
| 0.1 | Decide D1–D7 (§1). | PO, TL | Decisions recorded in this file. |
| 0.2 | **Google Play Console**: register the developer account (Organization + D-U-N-S, or Personal), complete identity verification, pay the $25 fee. If Personal, line up **≥15 real testers** with Google accounts now (keep a buffer above 12, because dropping below 12 resets the 14-day clock). | PO | Console access; tester list (emails) collected. |
| 0.3 | **Expo account** + organization; create a robot access token for CI (`EXPO_TOKEN`). | MOB | `eas whoami` works. |
| 0.4 | **Yandex Cloud**: billing account, cloud, folder `zarify-staging`, the `yc` CLI for OPS. | OPS | Folder exists with billing active. |
| 0.5 | **Domain**: buy or choose one and delegate DNS (Yandex Cloud DNS or the registrar). Reserve the hostnames from D3. | PO, OPS | `dig api.staging.<domain>` resolves. |
| 0.6 | **Legal texts**: privacy policy (data inventory from Appendix C, processors, retention, deletion procedure, contact), personal-data consent text (152-FZ), terms of sale. In en/ru, plus tr/fa if listings in those languages are planned. | PO (+ lawyer) | Texts approved. |
| 0.7 | **Brief the designer** (see Phase 2.M1). | PO | Brief sent. |

### Phase 1 — Backend release fixes (Days 2–6; BE; one PR "api: staging readiness")

| Step | Change | Done when |
|---|---|---|
| 1.1 | **CORS from env** (fixes B1). `CORS_ORIGINS` (comma-separated) is read in `main.ts`. Apply the same list to socket.io via a small `IoAdapter` subclass that sets `cors` from `ConfigService` (decorator options can't read config), and drop the hardcoded gateway list. Keep localhost in `.env.example` for dev. | e2e: an allowed origin gets the ACAO header; an unknown origin does not. |
| 1.2 | **Gate mock payments** (B2). Register `PaymentsController` only when `PAYMENTS_MOCK_ENABLED=true`, or replace `@Public()` with `@Roles(OWNER)`. Cap `delayMs` at ≤5000 in the DTO. | Unauthenticated call → 401/404 on staging config. |
| 1.3 | **Role hierarchy on user admin** (B3). MANAGER may act only on BUYERs; OWNER on anyone except itself. `resetPassword` revokes all refresh tokens and **does not return the password in the response** (staging: show once in the admin UI over HTTPS; production: email). `setBlocked(true)` revokes refresh tokens too. | Unit tests: manager→owner = 403; tokens revoked. |
| 1.4 | **Storage for managed S3** (B4). Add `S3_PUBLIC_URL` (e.g. `https://zarify-staging-media.storage.yandexcloud.net`, virtual-hosted and already matched by web's `*.storage.yandexcloud.net` pattern). `getPublicUrl` uses it; `S3_REGION=ru-central1`; deletion derives the key from `S3_PUBLIC_URL`/bucket instead of the hardcoded `/zarify-media/`; set `Cache-Control: public, max-age=31536000, immutable` on put; sniff the mime type from content (e.g. `file-type`). | Upload → URL opens in a browser; delete removes the object. |
| 1.5 | **Bootstrap without test users** (B5). Split the seed: `SEED_PROFILE=demo` (today's behaviour, dev only) vs `catalog` (categories, products, tariffs, rates, **no users**). Add `prisma/create-owner.ts` reading `OWNER_EMAIL` and `OWNER_PASSWORD` once. | Staging DB has exactly one owner with a strong password. |
| 1.6 | **Account deletion** (B6). `DELETE /profile` (auth, requires current password): in one transaction, anonymize the user (name → "Deleted user", email → `deleted+<id>@invalid`, phone/company/INN/KPP → null, password → random), delete addresses, cart and push tokens, redact chat message bodies, keep orders (accounting retention, disclosed in the policy), revoke all refresh tokens, emit an audit log line. | Unit tests; e2e: login after deletion fails; orders still list for managers as "Deleted user". |
| 1.7 | **Hardening (HIGH list)**: `helmet()`; `ThrottlerModule` globally (e.g. 100/min) with stricter limits on `auth/*` (5/min/IP for login/register/refresh) and fix the lockout to count **failures** only; `app.set('trust proxy', 1)`; `SWAGGER_ENABLED` flag (off by default); `app.enableShutdownHooks()`; pino `redact: ['req.headers.authorization','req.headers.cookie']`; JWT guard rejects blocked users (cache the flag in Redis for 60 s); validate socket payloads and restrict buyers to their assigned manager thread; global upload limits (images ≤10 MB, video ≤100 MB); currency fetch `AbortSignal.timeout(10_000)` and non-blocking boot. | Lint + unit tests green; manual curl checks. |
| 1.8 | **Readiness probe**: `/health/ready` checks Postgres (`SELECT 1`) and Redis `PING`; keep `/health` as liveness. | 503 when the DB is down. |
| 1.9 | **Dockerfile**: `RUN apk add --no-cache openssl tini`, `ENTRYPOINT ["/sbin/tini","--"]`, `USER node`, `HEALTHCHECK` hitting `/health`, `npm prune --omit=dev` **after** keeping `prisma` available for migrations (or run migrations from the builder stage image: `--target builder`). | `docker run` stops in <2 s on SIGTERM; runs as uid 1000. |
| 1.10 | **Env**: update `env.validation.ts` (reject the `.env.example` placeholder secrets when `NODE_ENV=production`, require distinct JWT secrets, validate `S3_REGION`, `S3_PUBLIC_URL`, `CORS_ORIGINS`); delete the dead `CURRENCY_*` vars; add `.env.staging.example` listing every variable from Appendix A. | Boot fails fast with a clear message on a bad config. |
| 1.11 *(only if D5 = on)* | **Push**: `PushToken` model + migration; `POST /notifications/push-token` and `DELETE` on logout; send through the Expo Push API from `notifications.service.ts` on order status change and new chat message. | A device receives "order status changed". |

### Phase 2 — Web, admin and mobile release fixes (Days 2–7; FE + MOB + DES, parallel to Phase 1)

**Web / Admin (FE, PR "web+admin: containers & legal pages")**

| Step | Change | Done when |
|---|---|---|
| 2.W1 | `output: 'standalone'` + `outputFileTracingRoot: path.join(__dirname, '../..')` in both `next.config.ts`. **Fail the build** if `NEXT_PUBLIC_API_URL` is unset; drop the `localhost:3000` fallback outside `next dev`. | `next build` without the var fails. |
| 2.W2 | `apps/web/Dockerfile` and `apps/admin/Dockerfile`: root build context, mirroring `apps/api/Dockerfile` (copy every workspace `package.json`, `npm ci -w apps/<app> --include-workspace-root`, copy `packages/ui` + `packages/shared-types`). `ARG`/`ENV NEXT_PUBLIC_*` before `npm run build -w apps/<app>`. Runner: `node:22-alpine`, non-root, copies `.next/standalone`, `.next/static`, `public`; `CMD node apps/<app>/server.js`; `HOSTNAME=0.0.0.0`. Use `next/font/local` if the CI builder cannot reach Google Fonts. | Both images run locally against the dev API. |
| 2.W3 | `images.remotePatterns` adds the media host from a build arg (`NEXT_PUBLIC_MEDIA_HOST`); remove the dev-only `localhost` patterns from production builds. | Product images render on staging. |
| 2.W4 | **Remove the test-credentials block** from `apps/admin/src/app/login/page.tsx:81-89` (or render it only when `NODE_ENV === 'development'`). Remove the debug `console.log` in admin chat. | Not visible on staging. |
| 2.W5 | **Public legal pages on web**: `/privacy`, `/terms`, `/account-deletion` (explains the in-app path, and lets a logged-in user delete via `DELETE /profile`; otherwise shows a support email/form). Static, translated en/ru(/tr). | URLs are reachable without login; their links go into Play Console. |
| 2.W6 | Feature-flag the MyMemory fallback (`NEXT_PUBLIC_MT_FALLBACK=false` on staging). | No calls to `api.mymemory.translated.net` on staging. |
| 2.W7 | Add `.env.example` entries: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_MEDIA_HOST`. | — |

**Mobile (MOB, PR "mobile: release config")**

| Step | Change | Done when |
|---|---|---|
| 2.M1 | **DES delivers assets** (B8): `icon.png` 1024×1024 (no transparency); `adaptive-icon.png` 1024×1024 foreground within the central 66% safe zone, plus a background colour; `notification-icon.png` 96×96 white-on-transparent; `splash` per Expo SDK 56 `expo-splash-screen` config (dark/gold); Play **512×512 icon**, **1024×500 feature graphic**, **4–8 phone screenshots** per listing language (from the real staging build). | Files committed; launcher icon looks right on Pixel and Samsung launchers. |
| 2.M2 | `app.json`: `userInterfaceStyle: "dark"` (+ `npx expo install expo-system-ui`); splash/adaptive background colour = brand; `expo-notifications` `icon: ./assets/notification-icon.png`; `expo-localization` `supportedLocales: { android: ['en','ru','tr','fa'] }`; `android.blockedPermissions: ["android.permission.READ_EXTERNAL_STORAGE","android.permission.WRITE_EXTERNAL_STORAGE","android.permission.SYSTEM_ALERT_WINDOW"]`. Use `npx expo install` for every dependency. | `npx expo config --type public` shows the values; `npx expo-doctor` is clean. |
| 2.M3 | **Delete account** (B6): Settings → "Delete account" → explanation + password re-entry → `DELETE /profile` → `performLogout()`. All four i18n bundles. | Jest test for the API wrapper + store reset; manual run on staging. |
| 2.M4 | **Privacy & consent** (B9): links to `https://shop.staging.<domain>/privacy` and `/terms` in Settings and on register; a required consent checkbox on register (152-FZ) whose state is sent to the API (`consentAt`) if BE adds the field, otherwise blocks submission client-side. | Visible in all languages, including RTL. |
| 2.M5 | **Release safety**: in `config.ts`, require `https://` when `!__DEV__`; render a "misconfigured build" screen instead of throwing at import (B10). Add `apps/mobile/.env.example` (`EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_YANDEX_SUGGEST_KEY`). | A release build with an http URL fails the EAS build step (assert in `app.config` or a prebuild script). |
| 2.M6 | **Push gate** (D5 = off): don't call `registerForPushNotifications` until the backend endpoint exists; otherwise request permission after login, explain why, and send the token (1.11). | No permission prompt on first launch of the internal build. |
| 2.M7 | **Crash reporting** (D7): `npx expo install @sentry/react-native` + config plugin; DSN via EAS env; source-map upload in EAS using `SENTRY_AUTH_TOKEN` (EAS secret). Wire `ErrorBoundary.reportCrash`. | A test crash appears in Sentry with a readable stack. |
| 2.M8 | Copy fix: "Pay {{total}}" → "Place order · {{total}}" (4 languages). | — |
| 2.M9 | **EAS project**: `eas init` (writes `extra.eas.projectId`), commit `eas.json` (Appendix B). `appVersionSource: "remote"` + `autoIncrement` for versionCode. | `eas build -p android --profile preview` produces an APK. |

### Phase 3 — Cloud provisioning (Days 3–6; OPS)

Start with console/CLI for speed. Capture it in Terraform (`infra/terraform/staging`) once it works, so production is a copy and not a re-discovery.

| Step | Action | Done when |
|---|---|---|
| 3.1 | **Network**: VPC `zarify-net`, subnet in `ru-central1-a`, **security groups**: VM ingress 80/443 from `0.0.0.0/0`, 22 from team IPs only; PG ingress 6432 only from the VM security group. Static public IP for the VM. | `nmap` shows only 22 (restricted), 80 and 443. |
| 3.2 | **Managed PostgreSQL 16**: 1 host, smallest burstable class, 10–20 GB SSD, daily backups (keep 7 days), database `zarify`, user `zarify_app`. Connect via the special FQDN `c-<cluster-id>.rw.mdb.yandexcloud.net:6432` with `sslmode=verify-full` and Yandex's CA (`https://storage.yandexcloud.net/cloud-certs/CA.pem`, mounted at `/certs/root.crt`). Add `&connection_limit=5` to the Prisma URL. | `psql` from the VM over TLS works. |
| 3.3 | **Object Storage**: bucket `zarify-staging-media` (no dots, so virtual-hosted TLS works), **public read for objects**, no public listing; service account `zarify-api-s3` with `storage.editor` on the bucket and a static access key → `S3_ACCESS_KEY`/`S3_SECRET_KEY`. | `curl https://zarify-staging-media.storage.yandexcloud.net/<test-object>` returns 200. |
| 3.4 | **Container Registry** `zarify`; service account `zarify-ci` with `container-registry.images.pusher`; VM service account `zarify-vm` with `container-registry.images.puller` attached to the VM (no stored registry passwords on the VM). | VM can `docker pull cr.yandex/<id>/zarify-api:<tag>`. |
| 3.5 | **GitHub → Yandex auth**: Workload Identity Federation (OIDC, issuer `https://token.actions.githubusercontent.com`) bound to `zarify-ci`, so there are no long-lived keys in GitHub. Fallback: an authorized-key JSON in the `staging` environment secret. | A workflow can `docker push` to `cr.yandex`. |
| 3.6 | **VM**: Ubuntu 24.04, Docker Engine + compose plugin, user `deploy` with a GitHub deploy SSH key, unattended-upgrades on, Docker log rotation (`/etc/docker/daemon.json`: `"log-opts": {"max-size":"20m","max-file":"5"}`), swap 2 GB. Directory `/opt/zarify` holding `compose.staging.yml`, `Caddyfile` and `.env` (mode 600, owner `deploy`). | `docker compose -f compose.staging.yml config` is valid. |
| 3.7 | **DNS**: A records for `api.staging`, `shop.staging` and `admin.staging` → VM IP. | Caddy obtains Let's Encrypt certificates on first start. |
| 3.8 | **Monitoring**: external uptime check on `https://api.staging.<domain>/health/ready` (alert to the team Telegram/email); Yandex Monitoring alerts on VM CPU > 85% and disk > 80%; Sentry projects `zarify-api` (optional, `@sentry/nestjs`) and `zarify-mobile`. | A test alert is received. |

### Phase 4 — Staging runtime & CI/CD (Days 5–8; OPS + TL)

| Step | Action | Done when |
|---|---|---|
| 4.1 | Add `deploy/staging/compose.staging.yml` + `deploy/staging/Caddyfile` to the repo (Appendix D). Images are referenced as `${REGISTRY}/zarify-<svc>:${IMAGE_TAG}`. There are **no postgres or minio** services; Redis keeps `--appendonly yes` on a named volume (refresh tokens live there). | Brought up by hand once on the VM. |
| 4.2 | **CI (`.github/workflows/ci.yml`)**: add jobs `web-build` and `admin-build` (`npm run types:build` → `next build`), and `mobile-test` (`jest --ci` + `tsc --noEmit` from `apps/mobile`, with `npm run types:build` first). Drop `--fix` from the CI lint invocation. Fix or remove the root `next lint`. | A PR shows 5 green checks. |
| 4.3 | **Deploy (`.github/workflows/deploy-staging.yml`)**, `on: push: main` + `workflow_dispatch`, GitHub **environment `staging`** (secrets and protection rules): (1) build and push `zarify-api`, `zarify-web` and `zarify-admin` tagged `${{ github.sha }}` (web/admin get `NEXT_PUBLIC_API_URL=https://api.staging.<domain>` and `NEXT_PUBLIC_MEDIA_HOST` as build args), with buildx cache; (2) ssh to the VM: write `IMAGE_TAG=<sha>` into `.env`, `docker compose pull`, **`docker compose run --rm migrate`** (`npx prisma migrate deploy`), `docker compose up -d --remove-orphans`; (3) smoke: `curl -fsS https://api.staging.<domain>/health/ready`, `curl -fsS https://shop.staging.<domain>/`; on failure re-deploy the previous `IMAGE_TAG` and fail the job. | Merge to main → staging updated in < 10 min; a forced failure rolls back. |
| 4.4 | **Secrets inventory** (Appendix A) goes into GitHub environment secrets (CI) and `/opt/zarify/.env` (runtime). JWT secrets: `openssl rand -base64 48`, different per secret. No secret in the repo, the image, or the mobile bundle (`EXPO_PUBLIC_*` values are public by definition). | `git grep` for secret patterns is clean; `.env` is mode 600. |
| 4.5 | **First data load**: `migrate` → `SEED_PROFILE=catalog prisma db seed` → `create-owner.ts` (owner credentials into the team password manager) → owner creates 1–2 MANAGER accounts in admin → create **`play-review@<domain>`** BUYER with a saved RU address and one past order (for Google reviewers and the pre-launch robot). | Admin login works over HTTPS; the buyer flow works end to end on the web. |
| 4.6 | **Backups & restore drill**: confirm Managed PG backups; run one point-in-time restore into a temporary cluster; enable versioning on the media bucket (optional). | Restore documented in `deploy/staging/RUNBOOK.md`. |

### Phase 5 — Android build & Internal testing (Days 8–10; MOB + PO)

| Step | Action | Done when |
|---|---|---|
| 5.1 | EAS environment variables (environment `preview`): `EXPO_PUBLIC_API_URL=https://api.staging.<domain>`, `EXPO_PUBLIC_YANDEX_SUGGEST_KEY=<separate low-quota key>`, `SENTRY_*`. `eas env:create --environment preview …` | `eas env:list preview` shows them. |
| 5.2 | **Team smoke build**: `eas build -p android --profile preview` (APK, internal distribution). Install via QR on 3+ devices; run the §6 smoke list. | No blocker bugs. |
| 5.3 | **Play Console → Create app**: name "Zarify Shop", default language **ru-RU** (or en-US), App, **Free**, accept declarations. **Play App Signing** stays on (default); EAS generates and stores the **upload key**. Back it up: `eas credentials -p android` → download the keystore → team vault. | App exists in Console. |
| 5.4 | **Service account for EAS Submit**: Google Cloud project → service account → JSON key → Play Console *Users and permissions* → invite with release rights for this app → upload the key to EAS (`eas credentials` → Google Service Account). Never commit the JSON. | `eas submit` can authenticate. |
| 5.5 | **Store build**: `eas build -p android --profile staging` (AAB, versionCode auto-incremented). | AAB in EAS. |
| 5.6 | **First upload**: either upload the AAB manually in *Testing → Internal testing → Create release* (the classic requirement), or run `eas submit -p android --profile staging`. **Gotcha:** while the app has never been rolled out, the Play API accepts only `releaseStatus: "draft"`, so submit as draft and press *Roll out* in the Console. | Release live on the internal track. |
| 5.7 | **Testers**: Internal testing → testers → email list (≤100) or a Google Group; share the **opt-in link**; testers accept, then install from Play. The first install can show a temporary listing for up to ~48 h. | ≥5 team members installed from Play. |
| 5.8 | Check Play Console warnings on the bundle: targetSdk 36 ✓, **16 KB page-size** compatibility (RN 0.85 is compliant; confirm no flagged native libs), permissions list matches §2/2.M2. | No red issues on the release. |

### Phase 6 — Play Console "App content" + store listing (Days 8–12, overlapping Phase 5; PO + MOB)

These are required for **Closed testing** (Internal tolerates them missing). Use Appendix C for the answers.

| Step | Item | Notes |
|---|---|---|
| 6.1 | **Privacy policy URL** | `https://shop.staging.<domain>/privacy` now; switch to the production domain later. |
| 6.2 | **App access** | "Some functionality is restricted": give `play-review@<domain>` + password + instructions ("Catalog → add a product → Cart → choose address → Place order. Orders are invoiced; no payment is taken in the app."). The staging API must be reachable **from outside Russia**: no geo-blocking (reviewers are mostly outside RU). |
| 6.3 | **Ads** | No ads. |
| 6.4 | **Content rating** (IARC) | Category: shopping/utility; no user-generated public content (chat is 1:1 with the seller). |
| 6.5 | **Target audience** | 18+ only (B2B wholesale); not designed for children. |
| 6.6 | **Data safety** | Appendix C; "data encrypted in transit: yes" (requires HTTPS, true after Phase 3); "users can request deletion: yes" + the `/account-deletion` URL (B6). |
| 6.7 | **Other declarations** | News: no. Health: no. Financial features: no. Government: no. Advertising ID: not used (verify that no SDK adds `AD_ID`). |
| 6.8 | **Store listing** (default + ru/en/tr/fa) | Short description (≤80 chars) and full description (≤4000) per language, the 512 icon, the 1024×500 feature graphic, screenshots, category **Shopping**, contact email, website. Don't claim features the build lacks (e.g. reviews, online payment). |
| 6.9 | **Countries** | Closed testing availability: **Russia, Belarus, Türkiye** + the countries where the team and reviewers sit. |
| 6.10 | **Pre-launch report** settings | Provide the same reviewer credentials so the robot can get past login. |

### Phase 7 — Closed testing (from ~Day 12; PO + QA)

| Step | Action | Done when |
|---|---|---|
| 7.1 | Create a **Closed testing** track (e.g. "Pilot buyers") with a Google Group of external testers (real wholesale buyers + friendly testers). Promote the internal release to it. The **first closed release is reviewed** (hours, sometimes several days). | Review passed; testers opted in. |
| 7.2 | **Personal-account rule**: keep **≥12 testers opted in for 14 consecutive days** (target 15+). Track the opt-in count daily in Play Console. | Day 14 reached with ≥12 testers. |
| 7.3 | **Feedback loop**: a Telegram group or Google Form linked in the listing's "What's new" text; Sentry + Play vitals triage twice a week; ship fixes as new builds via `eas build --profile staging --auto-submit`. (Optionally add `expo-updates` + EAS Update later for JS-only hotfixes; it is not needed for the first cycle.) | Weekly build cadence; crash-free sessions ≥ 99%. |
| 7.4 | **Exit criteria → apply for production access** (personal accounts): answer the Console questionnaire about the test (number of testers, feedback collected, changes made). Keep notes during the test, because the questions ask for specifics. | Production track unlocked (production launch is out of this plan's scope). |

### Phase 8 — Hand-off documentation (continuous; TL)

- `deploy/staging/RUNBOOK.md`: deploy, rollback (`IMAGE_TAG=<prev>` + `up -d`), migrations, restore, rotating secrets, adding a manager, where logs are.
- Update `README.md` (Sprint 19 status, staging URLs) and `apps/mobile/README.md` (release checklist → EAS commands).
- Record the chosen D1–D7 here.

---

## 5. Timeline

| Week | Dates | BE | FE | MOB | OPS | PO / DES |
|---|---|---|---|---|---|---|
| 1 | Oct 7–13 | 1.1–1.10 | 2.W1–2.W7 | 2.M2–2.M9 (minus assets) | 3.1–3.7 | 0.1–0.7, DES assets |
| 2 | Oct 14–20 | 1.11 (if D5), fixes from smoke | fixes | 2.M1 integration, 5.1–5.8 | 3.8, 4.1–4.6 | Play app + listing, Phase 6 |
| 3 | Oct 21–27 | bug fixes | bug fixes | bug fixes, builds | runbook | **Closed test starts** (7.1) |
| 4–5 | Oct 28–Nov 10 | — | — | weekly builds | — | 14-day window → production access (~Nov 6+) |

Effort estimates (person-days):
- **BE:** 6–8, plus 2 if push is in.
- **FE:** 3–4.
- **MOB:** 5–7.
- **OPS:** 4–5.
- **DES:** 2–3.
- **QA:** 3 for the first full pass, then ongoing.

---

## 6. Test plan for testers (QA)

**Device matrix:** Android 8, 10, 13, 15 and 16 (API 26/29/33/35/36), at least one Samsung and one Xiaomi (aggressive battery management), one small screen (≤5.5″), one slow device. Test on Wi-Fi, 3G throttling and airplane mode (OfflineBanner).

**Smoke (every build):**
1. Install from Play and check the launch icon and splash.
2. Register with RU, BY and TR phone formats, with consent required.
3. Log in and log out; check the biometric prompt.
4. Change language en → ru → tr → fa (RTL after restart) and back.
5. Switch currency; check volume-tier prices on product detail.
6. Catalog: search, filters, sort; check that images load from the bucket.
7. Cart: add, change quantity, run the server sync.
8. Address entry with Yandex suggest; edit a saved address.
9. Checkout with each delivery type; place an order. Check the order number in the list.
10. A manager changes the order status in admin; the buyer sees it after refresh (and gets a push if D5 = on).
11. A manager opens a chat; the buyer replies; check read receipts.
12. Delete the account; login then fails; the web deletion page loads.
13. Kill and relaunch: the session is restored and the token refreshes after 15+ minutes idle.

**Exploratory:** keyboard overlap on all forms (edge-to-edge), back-button behaviour, rotation is locked to portrait, large font scale, dark-mode system setting.

---

## 7. Risks & mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| D-U-N-S unobtainable or slow for the entity | Organization account blocked | Start the personal-account path in parallel; apps can be transferred between developer accounts later. |
| Fewer than 12 testers stay opted in for 14 days | Production gate slips | Recruit 15–20; send a day-7 reminder; testers must not leave the program. |
| Package name `com.zarify.shop` conflicts with brand/domain ownership | Permanent identity problem | Decide D4 **before** the first upload. |
| Google reviewers can't reach staging or log in | Closed release rejected | No geo-blocking; reviewer account with a saved address; App access instructions (6.2). |
| Single VM is a single point of failure | Staging downtime | Acceptable for staging; data lives in managed PG and the bucket; `IMAGE_TAG` rollback; rebuild VM from runbook/Terraform. |
| Real tester PII on staging (152-FZ) | Legal exposure | RU hosting, privacy policy + consent, deletion flow, Roskomnadzor operator notification and cross-border-transfer review (Expo/Google push, Sentry) before **production**. |
| Expo/RN native dependency drift | Boot crashes (seen before: react-native-screens 3.x) | `npx expo install` only; `expo-doctor` in CI; smoke the APK before every Play upload. |
| Yandex Suggest key extracted from the APK | Quota abuse | Separate low-quota key for mobile; monitor usage; proxy through the API later if needed. |
| Monorepo ↔ `b2b_shop` sync errors (no remote on the monorepo) | Staging deploys stale or reverted code | CI/CD runs only from `b2b_shop` main; always fetch + diff before pushing (existing flow). |

**Optional parallel channel:** for RU/BY buyers, **RuStore** also supports test distribution and needs no Google account. Consider it after the Play closed test is running.

---

## 8. Definition of done

- [ ] B1–B11 closed, with tests where code changed; HIGH items closed or explicitly deferred with an owner.
- [ ] `https://api.staging.<domain>/health/ready` returns 200; web and admin are served over HTTPS; admin is not publicly reachable without the allowlist or basic auth.
- [ ] Merge to `b2b_shop` main → automatic staging deploy with migrations and smoke checks; rollback tested once.
- [ ] No default or test credentials anywhere on staging; secrets only in GitHub environment secrets and the VM `.env`.
- [ ] Android AAB (targetSdk 36) live on **Internal testing**, installed by the team from Play.
- [ ] Store listing + all App content declarations complete; privacy and account-deletion URLs live.
- [ ] **Closed testing** release approved; ≥12 testers opted in (personal account) and the 14-day clock running.
- [ ] Sentry receiving mobile crashes; uptime alert wired; runbook written.

---

## Appendix A — Staging environment variables

**API runtime** (`/opt/zarify/.env`)

| Var | Value / source |
|---|---|
| `NODE_ENV` | `production` (also on staging, see §2.2) |
| `PORT` | `3000` |
| `DATABASE_URL` | `postgresql://zarify_app:<pw>@c-<cluster>.rw.mdb.yandexcloud.net:6432/zarify?sslmode=verify-full&sslrootcert=/certs/root.crt&connection_limit=5` |
| `REDIS_URL` | `redis://redis:6379` |
| `S3_ENDPOINT` | `https://storage.yandexcloud.net` |
| `S3_REGION` | `ru-central1` *(new validation)* |
| `S3_BUCKET` | `zarify-staging-media` |
| `S3_PUBLIC_URL` | `https://zarify-staging-media.storage.yandexcloud.net` *(new, 1.4)* |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | static key of `zarify-api-s3` |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | two different 48-byte random values |
| `JWT_ACCESS_EXPIRES_IN` / `JWT_REFRESH_EXPIRES_IN` | `15m` / `7d` |
| `CORS_ORIGINS` | `https://shop.staging.<domain>,https://admin.staging.<domain>` *(new, 1.1)* |
| `SWAGGER_ENABLED` | `false` (or `true` behind the admin allowlist) *(new)* |
| `PAYMENTS_MOCK_ENABLED` | `false` *(new, 1.2)* |
| `TRANSLATE_PROVIDER` / `TRANSLATE_API_KEY` / `YANDEX_FOLDER_ID` | optional (machine translation; without them, manual entry) |
| `OWNER_EMAIL` / `OWNER_PASSWORD` | one-off for `create-owner.ts`, then removed from `.env` |

**Web / Admin build args (CI):** `NEXT_PUBLIC_API_URL=https://api.staging.<domain>`, `NEXT_PUBLIC_MEDIA_HOST=zarify-staging-media.storage.yandexcloud.net`, web only: `NEXT_PUBLIC_YANDEX_MAPS_JS_KEY`, `NEXT_PUBLIC_YANDEX_SUGGEST_KEY` (referrer-restricted to `shop.staging.<domain>`), `NEXT_PUBLIC_MT_FALLBACK=false`.

**Mobile (EAS env `preview`):** `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_YANDEX_SUGGEST_KEY`, `SENTRY_DSN` (public), `SENTRY_AUTH_TOKEN` (secret).

**GitHub environment `staging`:** `YC_*` (WLIF settings or an authorized key), `REGISTRY_ID`, `STAGING_SSH_HOST`, `STAGING_SSH_KEY`, `EXPO_TOKEN` (if CI triggers EAS).

## Appendix B — `apps/mobile/eas.json` (starting point)

```json
{
  "cli": { "version": ">= 16.0.0", "appVersionSource": "remote" },
  "build": {
    "preview": {
      "environment": "preview",
      "distribution": "internal",
      "android": { "buildType": "apk" }
    },
    "staging": {
      "environment": "preview",
      "autoIncrement": true,
      "android": { "buildType": "app-bundle" }
    },
    "production": {
      "environment": "production",
      "autoIncrement": true,
      "android": { "buildType": "app-bundle" }
    }
  },
  "submit": {
    "staging": { "android": { "track": "internal", "releaseStatus": "draft" } },
    "production": { "android": { "track": "production", "releaseStatus": "draft" } }
  }
}
```

Switch `staging.submit.android.releaseStatus` to `"completed"` after the first release has been rolled out from the Console (5.6). With `appVersionSource: "remote"`, EAS owns `versionCode`; the value in `app.json` is ignored.

## Appendix C — Data safety answers (from the code at `a61eb46`)

| Data type (Play category) | Collected | Purpose | Shared | Optional |
|---|---|---|---|---|
| Name, Email address, Phone number (Personal info) | Yes | Account management, App functionality (orders) | No | Phone optional |
| Company name, INN/KPP, legal name (Personal info → Other) | Yes | App functionality (B2B invoicing) | No | Optional |
| Physical address (Personal info → Address) | Yes | App functionality (delivery) | **Typed text is sent to Yandex Suggest** for autocomplete. Declare it as shared, or treat Yandex as a service provider and say so in the policy. | Required to order |
| Purchase history (Financial info) | Yes | App functionality | No | — |
| In-app messages (Messages → Other in-app messages) | Yes | App functionality (support chat) | No | — |
| App interactions / search history | Search terms go to the API; history is stored locally only | App functionality | No | — |
| Crash logs, Diagnostics | Yes, once Sentry is added | Analytics/diagnostics | No (processor) | — |
| Device or other IDs | Push token, **only if D5 = on** | App functionality (notifications) | Expo/Google FCM as processors | — |
| Location, Photos, Contacts, Audio, Payment card info | **No** | — | — | — |

Encrypted in transit: **Yes** (HTTPS only, enforced by 2.M5). Deletion: **Yes**, via in-app Settings → Delete account and `https://shop.staging.<domain>/account-deletion`. Orders are retained in anonymized form for accounting; say so in the policy.

## Appendix D — Staging runtime sketch

`deploy/staging/Caddyfile`

```caddyfile
api.staging.{$DOMAIN} {
	encode zstd gzip
	reverse_proxy api:3000          # WebSocket upgrade handled automatically
}

shop.staging.{$DOMAIN} {
	encode zstd gzip
	reverse_proxy web:3002
}

admin.staging.{$DOMAIN} {
	@outside not remote_ip {$ADMIN_ALLOW_CIDRS}
	respond @outside 403
	header X-Robots-Tag "noindex, nofollow"
	reverse_proxy admin:3001
}
```

Prefer the IP allowlist for admin. If you must use `basic_auth` instead, add `header_up -Authorization` to the admin proxy: the browser re-sends `Authorization: Basic …` on every request, and the admin middleware treats *any* Authorization header as logged in (`apps/admin/src/middleware.ts:16-22`).

`deploy/staging/compose.staging.yml` (services only)

```yaml
services:
  caddy:   { image: caddy:2-alpine, ports: ["80:80","443:443"], volumes: [./Caddyfile:/etc/caddy/Caddyfile:ro, caddy_data:/data], env_file: .env, restart: unless-stopped }
  api:     { image: "${REGISTRY}/zarify-api:${IMAGE_TAG}", env_file: .env, volumes: [./certs:/certs:ro], depends_on: [redis], restart: unless-stopped }
  migrate: { image: "${REGISTRY}/zarify-api:${IMAGE_TAG}", env_file: .env, volumes: [./certs:/certs:ro], command: ["npx","prisma","migrate","deploy"], profiles: ["ops"] }
  web:     { image: "${REGISTRY}/zarify-web:${IMAGE_TAG}", environment: { PORT: "3002", HOSTNAME: "0.0.0.0" }, restart: unless-stopped }
  admin:   { image: "${REGISTRY}/zarify-admin:${IMAGE_TAG}", environment: { PORT: "3001", HOSTNAME: "0.0.0.0" }, restart: unless-stopped }
  redis:   { image: redis:7-alpine, command: ["redis-server","--appendonly","yes","--maxmemory","256mb","--maxmemory-policy","noeviction"], volumes: [redis_data:/data], restart: unless-stopped }
volumes: { caddy_data: {}, redis_data: {} }
```

Note `noeviction`: the dev compose uses `allkeys-lru`, which can silently evict refresh tokens under memory pressure and log users out.

## Sources (policies checked 2026-10-06)

- [Google Play target API level requirements](https://developer.android.com/google/play/requirements/target-sdk): API 36 for new apps and updates since 2026-08-31.
- [Expo SDK versions table](https://docs.expo.dev/versions/latest/): SDK 56 compile/target SDK 36.
- [Google Play app testing tracks](https://support.google.com/googleplay/android-developer/answer/9845334) and [testing requirements for new personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465): 12 testers × 14 days.
- [Google Play account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111).
- [EAS Submit for Android](https://docs.expo.dev/submit/android/) and [first manual upload](https://docs.expo.dev/submit/android-manual/).
- [Yandex Cloud workload identity federation with GitHub](https://yandex.cloud/en/docs/iam/tutorials/wlif-github-integration) and [Managed PostgreSQL extensions](https://yandex.cloud/en/docs/managed-postgresql/operations/extensions/cluster-extensions).
- Google Play Russia monetization suspension (Dec 2024, payouts only): [kod.ru](https://kod.ru/8708), [pnp.ru](https://www.pnp.ru/in-world/google-play-prekratit-obsluzhivat-razrabotchikov-iz-rossii.html).
