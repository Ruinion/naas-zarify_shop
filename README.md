# Zarify Shop

**Wholesale B2B Online Store — MVP**

Single-vendor wholesale platform serving buyers in Russia, Belarus, and Turkey. Built with a local-first development strategy — cloud deployment starts at week 19 of 24.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **Backend** | NestJS 11, TypeScript, Prisma 6, PostgreSQL 16, Redis 7 |
| **Admin Panel** | Next.js 15, Ant Design 5 *(Sprint 5)* |
| **Mobile** | React Native, TypeScript *(Sprint 8)* |
| **Storage** | MinIO (dev) → Yandex Object Storage (prod) |
| **DevOps** | Docker Compose, GitHub Actions, Nginx |

## Quick Start

> Want to run each app (API, Admin, Web, Mobile) individually instead of the
> all-in-Docker path below? See [MANUAL_SETUP.md](./MANUAL_SETUP.md).

> Running the stack from a clone of this repo? `make sync` pulls the latest
> `main`, refreshes dependencies and rebuilds/restarts the containers on it —
> a clone that only ever runs `docker compose up` keeps serving old code.

### Prerequisites

- **Docker Desktop** 4.x (8 GB RAM allocated)
- **Node.js** 22 LTS (`nvm install 22`)
- **Make** (included on macOS/Linux; on Windows use WSL or `choco install make`)

### 1. Clone & configure

```bash
git clone https://github.com/your-org/zarify-shop.git
cd zarify-shop
cp .env.example .env
```

### 2. Start the stack

```bash
make up
```

This brings up 7 containers + the MinIO init job:

| Service | URL | Purpose |
|---------|-----|---------|
| **API** | http://localhost:3000/health | NestJS backend |
| **Swagger** | http://localhost:3000/docs | API documentation |
| **MinIO Console** | http://localhost:9001 | S3 file browser (minioadmin / minioadmin) |
| **Adminer** | http://localhost:8080 | PostgreSQL GUI |
| **MailHog** | http://localhost:8025 | Email catcher |
| **Nginx** | http://localhost:80 | Reverse proxy |

### 3. Run migrations & seed

```bash
make migrate
make seed
```

### Test accounts (password: `Test1234`)

| Email | Role |
|-------|------|
| buyer@zarify.test | Buyer |
| manager@zarify.test | Manager |
| owner@zarify.test | Owner |

## Project Structure

```
zarify-shop/
├── apps/
│   ├── api/              # NestJS backend (Sprint 1-4)
│   │   ├── src/
│   │   │   ├── modules/  # Feature modules (health, auth, products...)
│   │   │   ├── common/   # Guards, decorators, filters
│   │   │   └── config/   # Environment validation
│   │   ├── prisma/       # Schema, migrations, seed
│   │   └── test/         # E2E tests
│   ├── admin/            # Next.js admin panel (Sprint 5-7)
│   └── mobile/           # React Native app (Sprint 8-12)
├── packages/
│   └── shared-types/     # TypeScript types shared across apps
├── nginx/                # Reverse proxy config
├── docker-compose.yml    # Full local dev stack
├── docker-compose.test.yml # Isolated test DB
└── Makefile              # Developer commands
```

## Make Commands

```bash
make help         # Show all commands
make up           # Start all services (core + dev tools)
make up-core      # Start core services only
make down         # Stop everything
make logs         # Follow all logs
make logs-api     # Follow API logs only
make migrate      # Run Prisma migrations
make seed         # Seed test data
make studio       # Open Prisma Studio
make test         # Run unit tests
make reset        # Wipe DB + re-migrate + re-seed
make clean        # Remove containers + volumes
```

## Sprint Roadmap

| Sprint | Weeks | Focus | Status |
|--------|-------|-------|--------|
| 1 | 1-2 | Docker Compose, NestJS skeleton, Prisma, CI | ✅ Done |
| 2 | 3-4 | Auth, Profile, Addresses | ✅ Done |
| 3 | 5-6 | Catalog, Products, Pricing tiers | ✅ Done |
| 4 | 7-8 | Cart, Orders, Delivery, Chat, Notifications | ✅ Done |
| 5 | 6-8 | Admin Panel: catalog management | ✅ Done |
| 6 | 9-10 | Admin Panel: orders, delivery, chat | ✅ Done |
| 7 | 11-12 | Admin Panel: owner dashboard | ✅ Done |
| 8 | 9-10 | Mobile: skeleton, Expo Router, i18n (EN/RU/TR), auth screens | ✅ Done |
| 9 | 11-12 | Mobile: tab nav, home screen, product listing | ✅ Done |
| 10 | 12-13 | Mobile: cart store, cart screen, checkout flow | ✅ Done |
| 11 | 13-14 | Mobile: product detail, price tiers, quantity selector | ✅ Done |
| 12 | 14-15 | Mobile: haptics, React.memo, SafeArea, BackHandler polish | ✅ Done |
| 13 | 15-16 | Mobile: Jest test suite — stores + auth lib (80% coverage target) | ✅ Done |
| 14 | 15-16 | Mobile: auth hardening — biometric unlock, silent token refresh queue | ✅ Done |
| 15 | 16-17 | Mobile: push notifications, badge counter, foreground/tap handlers | ✅ Done |
| 16 | 17-18 | Mobile: search/discovery — recent searches, category chips, sort pills | ✅ Done |
| 17 | 17-18 | Mobile: product reviews — submit form, review cards, StarPicker | ✅ Done |
| 18 | 18-19 | Mobile: ErrorBoundary, OfflineBanner, API retry interceptor | ✅ Done |
| **19** | **19-20** | **Yandex Cloud infra, CI/CD pipeline, staging deploy** | 🔜 Next |
| 20 | 20-21 | iOS App Store + Google Play submission, TestFlight beta | Google Play ✅, App Store 🔜 ([plan](docs/plans/2026-12-30-app-store-release.md)) |
| 21 | 21-22 | QA pass, crash analytics (Sentry), performance tuning | ⬜ |
| 22 | 22-24 | Production launch, monitoring runbook, hypercare | ⬜ |

## License

Private — All rights reserved.
