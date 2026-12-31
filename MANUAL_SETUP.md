# Manual Setup — Running Every Component Individually

`make up` starts the whole backend stack in one shot, but the four apps in this
repo (API, Admin, Web, Mobile) are independent services. This doc walks through
starting each one by hand — useful for debugging a single piece, or if you don't
want to use `make`.

## Prerequisites

- **Docker Desktop** (Postgres, Redis, MinIO, and the API itself run in containers)
- **Node.js 22+** and **npm**
- **macOS only:** keep the repo outside `~/Desktop`, `~/Documents`, `~/Downloads`,
  or grant Docker Desktop **Full Disk Access** in System Settings → Privacy & Security.
  Those folders are sandboxed by macOS, and Docker builds fail with
  `unable to prepare context: path ... not found` even though the files are
  clearly there in Finder/Terminal.

## 1. Clone & configure

```bash
git clone https://github.com/Ruinion/naas-zarify_shop.git
cd naas-zarify_shop
cp .env.example .env
```

## 2. Install Node dependencies (once)

```bash
npm install
```

This is an npm-workspaces monorepo — one `npm install` at the repo root installs
`apps/api`, `apps/admin`, `apps/web`, `apps/mobile`, and `packages/shared-types`
together. No need to `cd` into each app and install separately.

## 3. Start infrastructure + API

```bash
docker compose up -d
```

Brings up Postgres, Redis, MinIO, the API, and Nginx. Confirm the API is healthy:

```bash
curl http://localhost:3000/health
# {"status":"ok","service":"zarify-api", ...}
```

If it doesn't come up healthy, check `docker logs zarify-api`. Two issues we've
hit before (both fixed in the current migration files, but worth knowing about):
- Stale generated Prisma client → `docker compose exec api npx prisma generate && docker restart zarify-api`
- Migration ordering / drift errors (`P3009`/`P3018`) → make sure you're on the
  latest `main`; this was fixed in commit `5157e05`.

Prefer `make up` instead if you also want Adminer (DB GUI, `:8080`) and MailHog
(email catcher, `:8025`) — see the Makefile for the full command list.

## 4. Run database migrations + seed

```bash
docker compose exec api npx prisma migrate deploy
docker compose exec api npx prisma db seed
```

(equivalently: `make migrate && make seed`, though `make migrate` uses
`prisma migrate dev` which is fine too on a dev machine)

This creates the schema and seeds 3 test accounts, 10 categories, 50 products,
delivery tariffs, and currency rates. Test accounts (password `Test1234` for all):

| Email | Role |
|---|---|
| `buyer@zarify.test` | Buyer (storefront) |
| `manager@zarify.test` | Manager (admin panel) |
| `owner@zarify.test` | Owner (admin panel) |

## 5. Admin panel

```bash
npm run admin:dev
```

→ **http://localhost:3001** (or `http://127.0.0.1:3001` — both work, the API's
CORS allowlist covers either host on this port)

## 6. Buyer storefront (web)

```bash
npm run web:dev
```

→ **http://localhost:3002**

## 7. Mobile app (Expo)

```bash
cd apps/mobile
npm start
```

Then, in the Expo CLI: press `w` for a web preview, `a`/`i` for an
Android/iOS emulator, or scan the QR code with the Expo Go app on a physical
device.

**Caveat:** `apps/mobile/src/lib/config.ts` hardcodes
`API_URL: 'http://localhost:3000'`. That works for Expo web and the iOS
Simulator, but not for:
- **Android emulator** — `localhost` refers to the emulator itself, not your
  machine. Change `CONFIG.API_URL` to `http://10.0.2.2:3000`.
- **Physical device** — needs your machine's LAN IP instead, e.g.
  `http://192.168.1.50:3000` (find it with `ipconfig getifaddr en0` on macOS
  or `ipconfig` on Windows). Docker already publishes port 3000 on all
  interfaces, so this works once the IP is correct.

## Reference — all services & ports

| Service | URL | Started by |
|---|---|---|
| API | http://localhost:3000 | Docker (`docker compose up -d`) |
| API Swagger docs | http://localhost:3000/docs | Docker |
| Admin panel | http://localhost:3001 | `npm run admin:dev` |
| Buyer storefront | http://localhost:3002 | `npm run web:dev` |
| Mobile (Expo web) | printed by the Expo CLI | `npm start` in `apps/mobile` |
| MinIO console | http://localhost:9001 | Docker (`minioadmin` / `minioadmin`) |
| Adminer (DB GUI) | http://localhost:8080 | Docker, `make up` / dev profile only |
| MailHog | http://localhost:8025 | Docker, `make up` / dev profile only |
| Postgres | localhost:5432 | Docker |
| Redis | localhost:6379 | Docker |

## Troubleshooting

- **CORS error in the browser console** ("blocked by CORS policy") when the
  admin or web app calls the API: the allowlist in `apps/api/src/main.ts`
  only covers `localhost`/`127.0.0.1` on ports 3001, 3002, 8081, 8082, 19000,
  19006. If you're serving a frontend from a different host/port, add it there.
- **`P3009`/`P3018` migration errors on a brand-new database**: this was a
  real bug in the migration history (fixed in commit `5157e05`) — pull the
  latest `main` if you still see it.
- **Docker build fails with `path ... not found`** on macOS: see the
  Prerequisites note above about Desktop/Documents/Downloads sandboxing.
- **Admin/web pages fail to fetch data** even though the API is healthy:
  double-check you're using the same host (`localhost` vs `127.0.0.1`)
  consistently between the browser tab and however you're calling the API
  directly — mixing them can trip the CORS check above.
