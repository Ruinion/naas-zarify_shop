# Zarify Shop — Project Documentation

## Overview

Zarify Shop is a **wholesale B2B online store** (single-vendor) serving buyers in Russia, Belarus, and Turkey. The platform enables bulk purchasing with tiered pricing, multi-currency support, and cross-border delivery logistics.

**Development timeline:** 24-week MVP, sprints 1–18 complete, cloud deployment (sprint 19) is next.

---

## Architecture

```
┌──────────────────────────────────────────────────────────┐
│                        Clients                           │
├──────────────┬──────────────────┬────────────────────────┤
│  Buyer Web   │   Admin Panel    │     Mobile App         │
│  Next.js 15  │   Next.js 15     │   React Native (Expo)  │
│  :3002       │   :3001          │   Expo Router          │
│  shadcn/ui   │   Ant Design 5   │   iOS + Android        │
│  Tailwind    │   Recharts       │                        │
└──────┬───────┴────────┬─────────┴───────────┬────────────┘
       │                │                     │
       └────────────────┼─────────────────────┘
                        │ HTTP / WebSocket
                        ▼
              ┌─────────────────┐
              │   Nginx (:80)   │
              │  Reverse Proxy  │
              └────────┬────────┘
                       │
                       ▼
              ┌─────────────────┐
              │  NestJS API     │
              │  :3000          │
              │  REST + WS      │
              │  Swagger /docs  │
              └──┬─────┬─────┬──┘
                 │     │     │
        ┌────────┘     │     └────────┐
        ▼              ▼              ▼
┌──────────────┐ ┌──────────┐ ┌──────────────┐
│ PostgreSQL 16│ │ Redis 7  │ │ MinIO (S3)   │
│ :5432        │ │ :6379    │ │ :9000/:9001  │
│ Primary DB   │ │ Cache,   │ │ Media files  │
│              │ │ Sessions,│ │ Product imgs │
│              │ │ Rate-    │ │              │
│              │ │ limiting │ │              │
└──────────────┘ └──────────┘ └──────────────┘
```

**Dev tools (Docker profiles):**
- **Adminer** (:8080) — PostgreSQL GUI
- **MailHog** (:8025) — Email catcher

---

## Tech Stack

### Backend — `apps/api`

| Technology | Purpose |
|------------|---------|
| NestJS 11 | REST API framework |
| TypeScript 5.6 | Language |
| Prisma 6 | ORM + migrations |
| PostgreSQL 16 | Primary database |
| Redis 7 | Rate limiting, token rotation, caching |
| MinIO / S3 | Object storage (product media) |
| Socket.IO 4.8 | Real-time chat via WebSocket |
| Swagger (OpenAPI) | Auto-generated API docs at `/docs` |
| bcrypt | Password hashing (12 rounds) |
| JWT | Access tokens (15m) + refresh tokens (7d) |
| Sharp | Image processing |
| Pino | Structured logging |

### Buyer Storefront — `apps/web`

| Technology | Purpose |
|------------|---------|
| Next.js 15 | React framework (App Router) |
| TypeScript 5.6 | Language |
| Tailwind CSS 3.4 | Styling |
| shadcn/ui (Radix) | Component library |
| Zustand 5 | State management |
| Axios | HTTP client with interceptors |
| Lucide React | Icons |
| react-hook-form | Form management |

### Admin Panel — `apps/admin`

| Technology | Purpose |
|------------|---------|
| Next.js 15 | React framework (App Router) |
| TypeScript 5.6 | Language |
| Ant Design 5 | Enterprise UI component library |
| Recharts 3 | Dashboard charts/analytics |
| Zustand 5 | State management |
| Axios | HTTP client |
| Socket.IO Client | Real-time chat |

### Mobile App — `apps/mobile`

| Technology | Purpose |
|------------|---------|
| React Native | Cross-platform mobile |
| Expo (SDK) | Build toolchain |
| Expo Router | File-based navigation |
| Expo Secure Store | Secure token storage |
| Expo Notifications | Push notifications |
| TypeScript | Language |

### Infrastructure

| Technology | Purpose |
|------------|---------|
| Docker Compose | Local development stack (7 containers) |
| Nginx | Reverse proxy |
| MinIO | S3-compatible storage (dev), Yandex Object Storage (prod) |
| GitHub Actions | CI/CD (planned sprint 19) |

---

## User Roles

| Role | Access | Description |
|------|--------|-------------|
| **BUYER** | Web storefront, Mobile app | Browse catalog, add to cart, place orders, manage profile/addresses, chat with manager |
| **MANAGER** | Admin panel | Manage products, process orders, update delivery, handle buyer chat |
| **OWNER** | Admin panel (full) | Everything a Manager can do + analytics dashboard, user management, system settings |

### Test Accounts (password: `Test1234`)

| Email | Role |
|-------|------|
| `buyer@zarify.test` | BUYER |
| `manager@zarify.test` | MANAGER |
| `owner@zarify.test` | OWNER |

---

## Features

### Authentication & Authorization
- Email + password registration and login
- JWT access tokens (15-minute expiry) + refresh tokens (7-day expiry)
- Refresh token rotation with reuse detection (revokes all tokens on reuse)
- Rate limiting: 5 login attempts per 5 minutes per email
- Password change with forced re-login
- Role-based access control (BUYER, MANAGER, OWNER)
- `@Public()` decorator for unauthenticated endpoints
- Biometric unlock on mobile (Sprint 14)

### User Profile
- Full name, company name, phone, email
- Legal data: INN (tax ID), KPP, legal entity name
- Language preference (RU, EN, TR)
- Currency preference (RUB, USD, TRY)

### Addresses
- Multiple shipping addresses per user
- Country (Russia, Belarus, Turkey), city, street, building, apartment, zip
- Primary address flag
- Labels (e.g. "Office", "Warehouse")

### Product Catalog
- Two-level categorization: Category → Subcategory → Product
- Product fields: name, description, SKU, keywords, base price, stock, weight, volume
- Product media: photos and videos with sort ordering
- **Price tiers**: volume-based pricing (e.g., 10+ units at a lower price)
- Minimum order quantity per product
- Full-text search via keywords
- Active/inactive toggle

### Shopping Cart
- Add/update/remove items
- One cart item per product per user (unique constraint)
- Persisted server-side (not local storage)

### Orders
- Auto-generated order number (e.g., ZS-20260525-0001)
- Order statuses: NEW → PAID → PROCESSING → SHIPPED → DELIVERED / CANCELLED
- Order items snapshot product name, SKU, and unit price at time of order
- Subtotal + delivery cost + total calculation
- Tracking number support
- Delivery type selection: Truck, Railway, Air
- Country-specific delivery

### Delivery Tariffs
- Per-country, per-delivery-type pricing
- Rate per kg + rate per m3 + fixed fee
- Countries supported: Russia (RU), Belarus (BY), Turkey (TR)
- Delivery types: Truck, Railway, Air

### Chat
- Real-time buyer-to-manager messaging via WebSocket (Socket.IO)
- Message read status tracking
- Chat threads and message history

### Notifications
- In-app notifications with read/unread status
- Types: order_status, new_order, new_message
- JSON metadata for linking to related entities
- Push notifications on mobile (Sprint 15)
- Badge counter and foreground/tap handlers

### Currency
- Multi-currency support: RUB, USD, TRY
- Currency conversion rates stored in database
- Rate lookup and conversion endpoints

### Banners
- Promotional banners with image URL and link
- Active/inactive toggle
- Sort ordering

### Dashboard (Owner)
- Analytics and business metrics
- Charts via Recharts in admin panel

### Internationalization (i18n)
- Three languages: English (EN), Russian (RU), Turkish (TR)
- Buyer storefront: custom React context with `useI18n()` hook
- Mobile app: i18n from Sprint 8
- Locale persisted in localStorage (web) and user profile (API)

---

## Database Schema

**Database:** PostgreSQL 16

### Enums

| Enum | Values |
|------|--------|
| Role | BUYER, MANAGER, OWNER |
| OrderStatus | NEW, PAID, PROCESSING, SHIPPED, DELIVERED, CANCELLED |
| DeliveryType | TRUCK, RAILWAY, AIR |
| Country | RU, BY, TR |
| Language | RU, EN, TR |
| Currency | RUB, USD, TRY |

### Models (16 tables)

| Model | Table | Key Fields | Relations |
|-------|-------|------------|-----------|
| **User** | `users` | id, email, password, role, fullName, companyName, phone, inn, kpp, legalName, language, currency | → Address[], RefreshToken[], CartItem[], Order[], Notification[], ChatMessage[] |
| **Address** | `addresses` | id, userId, country, city, street, building, apartment, zipCode, label, isPrimary | → User, Order[] |
| **RefreshToken** | `refresh_tokens` | id, userId, tokenHash, expiresAt | → User |
| **Category** | `categories` | id, name, iconUrl, sortOrder | → Subcategory[] |
| **Subcategory** | `subcategories` | id, categoryId, name, iconUrl, sortOrder | → Category, Product[] |
| **Product** | `products` | id, subcategoryId, name, description, sku, keywords[], minOrderQty, basePrice, stock, weightKg, volumeM3, isActive | → Subcategory, ProductMedia[], PriceTier[], CartItem[], OrderItem[] |
| **ProductMedia** | `product_media` | id, productId, url, type, sortOrder | → Product |
| **PriceTier** | `price_tiers` | id, productId, minQty, price | → Product (unique: productId + minQty) |
| **Banner** | `banners` | id, imageUrl, linkUrl, sortOrder, isActive | — |
| **CartItem** | `cart_items` | id, userId, productId, quantity | → User, Product (unique: userId + productId) |
| **Order** | `orders` | id, orderNumber, userId, addressId, status, country, deliveryType, subtotal, deliveryCost, deliveryBreakdown (JSON snapshot: zone + shipment per warehouse), total, trackingNumber, paidAt | → User, Address, OrderItem[] |
| **OrderItem** | `order_items` | id, orderId, productId, name, sku, quantity, unitPrice, total | → Order, Product |
| **Warehouse** | `warehouses` | id, name, country (ISO origin, free string), city, address, isDefault, isActive, sortOrder | → ProductWarehouse[], DeliveryRate[] (at most one isDefault — partial index) |
| **ProductWarehouse** | `product_warehouses` | productId, warehouseId | → Product, Warehouse (none = ships from the default warehouse) |
| **DeliveryZone** | `delivery_zones` | id, country (destination), name, cities[], isFallback, sortOrder | → DeliveryRate[] (at most one isFallback per country — partial index) |
| **DeliveryRate** | `delivery_rates` | id, warehouseId, zoneId, deliveryType, ratePerKg, ratePerM3, fixedFee, minCharge, transitDaysMin/Max | → Warehouse, DeliveryZone (unique: warehouse + zone + type) |

**Delivery pricing.** The buyer's city picks the zones to price from: the zone listing the city, then the country's fallback zone — each lane uses the first of the two that has a rate, so a city zone only needs the transports it prices differently. Each cart line ships from its product's first assigned warehouse that has a rate for that transport (unassigned products → the default warehouse); lines are grouped into one shipment per warehouse, and each shipment costs `max(kg × ratePerKg, m³ × ratePerM3, minCharge) + fixedFee`. `POST /delivery/quote` returns this for every transport; `POST /orders` re-runs it and stores the breakdown. `GET /delivery/tariffs` and `POST /delivery/calculate` stay for installed app builds (default warehouse → fallback zones). Code: `apps/api/src/modules/delivery/{shipment-planner,zone-match}.ts`.
| **ChatMessage** | `chat_messages` | id, senderId, receiverId, text, isRead | → User (sender) |
| **Notification** | `notifications` | id, userId, title, body, type, isRead, metadata (JSON) | → User |
| **CurrencyRate** | `currency_rates` | id, from, to, rate | — (unique: from + to) |

---

## API Modules

| Module | Route Prefix | Description |
|--------|-------------|-------------|
| **HealthModule** | `/health` | Health check endpoint |
| **AuthModule** | `/auth` | Register, login, refresh, logout, change-password |
| **ProfileModule** | `/profile` | Get/update user profile, update settings (language, currency) |
| **AddressesModule** | `/users/addresses` | CRUD for shipping addresses |
| **CategoriesModule** | `/categories` | List/get categories |
| **SubcategoriesModule** | `/subcategories` | List/get subcategories |
| **ProductsModule** | `/products` | List (paginated, searchable), get by ID |
| **BannersModule** | `/banners` | List active banners, list all (admin) |
| **CartModule** | `/cart` | Get cart, add/update/remove items |
| **DeliveryModule** | `/delivery` | Get delivery tariffs |
| **OrdersModule** | `/orders` | List/get/create orders |
| **PaymentsModule** | `/payments` | Payment processing |
| **ChatModule** | `/chat` | Chat threads, messages (REST + WebSocket) |
| **NotificationsModule** | `/notifications` | List notifications, unread count |
| **CurrencyModule** | `/currency` | Exchange rates, conversion |
| **DashboardModule** | `/dashboard` | Owner analytics data |

**Infrastructure modules:** PrismaModule (DB), RedisModule (cache/sessions), StorageModule (S3/MinIO)

---

## Applications & Ports

| App | Port | Path | Tech | Status |
|-----|------|------|------|--------|
| **API** | 3000 | `apps/api` | NestJS 11 | Done (Sprint 1–4) |
| **Admin Panel** | 3001 | `apps/admin` | Next.js 15 + Ant Design | Done (Sprint 5–7) |
| **Buyer Storefront** | 3002 | `apps/web` | Next.js 15 + shadcn/ui | Done |
| **Mobile App** | — | `apps/mobile` | Expo + React Native | Done (Sprint 8–18) |
| **Swagger Docs** | 3000 | `/docs` | OpenAPI 3.1 | Auto-generated |

---

## Design System

### Buyer Storefront (3A Dark Theme)
- **Background:** #0A0A0A (deep black)
- **Surface:** #111111 (card backgrounds)
- **Primary/Gold:** #D4AF37 (CTAs, highlights)
- **Text:** #F5F2E8 (cream)
- **Headings:** Playfair Display (serif)
- **Body:** Inter (sans-serif)

### Admin Panel
- Ant Design 5 default theme
- Enterprise dashboard layout with sidebar navigation

---

## Docker Services

| Container | Image | Port | Purpose |
|-----------|-------|------|---------|
| zarify-api | Custom (NestJS) | 3000 | Backend API |
| zarify-postgres | postgres:16-alpine | 5432 | Primary database |
| zarify-redis | redis:7-alpine | 6379 | Cache, rate limiting, token storage |
| zarify-minio | minio/minio:latest | 9000/9001 | S3-compatible object storage |
| zarify-minio-init | minio/mc:latest | — | Creates media bucket on first run |
| zarify-nginx | nginx:alpine | 80 | Reverse proxy |
| zarify-adminer | adminer:latest | 8080 | DB GUI (dev profile) |
| zarify-mailhog | mailhog/mailhog:latest | 8025 | Email catcher (dev profile) |

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | `postgresql://zarify:zarify_secret@postgres:5432/zarify_db` | PostgreSQL connection |
| `REDIS_URL` | `redis://redis:6379` | Redis connection |
| `JWT_ACCESS_SECRET` | `dev-access-secret-change-me` | JWT signing key (access) |
| `JWT_REFRESH_SECRET` | `dev-refresh-secret-change-me` | JWT signing key (refresh) |
| `JWT_ACCESS_EXPIRES_IN` | `15m` | Access token TTL |
| `JWT_REFRESH_EXPIRES_IN` | `7d` | Refresh token TTL |
| `S3_ENDPOINT` | `http://minio:9000` | Object storage endpoint |
| `S3_ACCESS_KEY` | `minioadmin` | S3 access key |
| `S3_SECRET_KEY` | `minioadmin` | S3 secret key |
| `S3_BUCKET` | `zarify-media` | Media bucket name |
| `PORT` | `3000` | API server port |
| `NEXT_PUBLIC_API_URL` | `http://localhost:3000` | API URL for web clients |

---

## Sprint Roadmap

| Sprint | Weeks | Focus | Status |
|--------|-------|-------|--------|
| 1 | 1–2 | Docker Compose, NestJS skeleton, Prisma, CI | Done |
| 2 | 3–4 | Auth, Profile, Addresses | Done |
| 3 | 5–6 | Catalog, Products, Pricing tiers | Done |
| 4 | 7–8 | Cart, Orders, Delivery, Chat, Notifications | Done |
| 5 | 6–8 | Admin Panel: catalog management | Done |
| 6 | 9–10 | Admin Panel: orders, delivery, chat | Done |
| 7 | 11–12 | Admin Panel: owner dashboard | Done |
| 8 | 9–10 | Mobile: skeleton, Expo Router, i18n, auth screens | Done |
| 9 | 11–12 | Mobile: tab nav, home screen, product listing | Done |
| 10 | 12–13 | Mobile: cart store, cart screen, checkout flow | Done |
| 11 | 13–14 | Mobile: product detail, price tiers, quantity selector | Done |
| 12 | 14–15 | Mobile: haptics, React.memo, SafeArea, BackHandler | Done |
| 13 | 15–16 | Mobile: Jest test suite (80% coverage target) | Done |
| 14 | 15–16 | Mobile: biometric unlock, silent token refresh | Done |
| 15 | 16–17 | Mobile: push notifications, badge counter | Done |
| 16 | 17–18 | Mobile: search/discovery, sort, category chips | Done |
| 17 | 17–18 | Mobile: product reviews, StarPicker | Done |
| 18 | 18–19 | Mobile: ErrorBoundary, OfflineBanner, retry interceptor | Done |
| **19** | **19–20** | **Yandex Cloud infra, CI/CD, staging deploy** | Next |
| 20 | 20–21 | App Store + Play Store submission, TestFlight | Google Play live; App Store in preparation (`docs/plans/2026-12-30-app-store-release.md`) |
| 21 | 21–22 | QA pass, Sentry, performance tuning | Planned |
| 22 | 22–24 | Production launch, monitoring, hypercare | Planned |

---

## Quick Start

```bash
# 1. Clone and configure
git clone <repo-url>
cd zarify-shop
cp .env.example .env

# 2. Start infrastructure (Docker)
make up

# 3. Run migrations and seed
make migrate
make seed

# 4. Start buyer storefront
cd apps/web && npm install && npm run dev    # localhost:3002

# 5. Start admin panel
cd apps/admin && npm install && npm run dev  # localhost:3001

# 6. API + Swagger already running via Docker   localhost:3000/docs
```

---

## License

Private — All rights reserved.
