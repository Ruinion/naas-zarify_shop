# Zarify Shop — Favorites & Warehouses Implementation Plan

## Goal

Add two backward-compatible features to the Zarify Shop monorepo (`D:\Documents\GitHub\CleverDoc (main)\.claude\worktrees\goofy-cohen-e66d2e\Zarify Shop`): **(A)** server-side, per-buyer product favorites with a paginated Favorites page on web and mobile, like counts for managers, and an offline-capable migration of the mobile device-only store; **(B)** administrator-managed warehouses that products are assigned to, an origin-aware delivery tariff (`origin country → destination country × delivery type`), a pure shipment planner shared by the checkout quote and order creation so that an order spanning several warehouses is split into one shipment per warehouse (cost, status, tracking), manager filters and views by warehouse, and a "ships from + delivery estimate" block on the product page of web and mobile.

## Scope

- API (NestJS 11 + Prisma 6): new `favorites` and `warehouses` modules, `shipment-planner.ts`, new routes on `products`, `delivery`, `orders`; three hand-written migrations; seed updates; unit specs; two e2e specs.
- `packages/shared-types`: additive types only.
- Admin (Next.js + antd): warehouses page, product form multi-select, products list columns/filter, tariffs origin tabs, orders filter/columns/shipments card, user favorites count, dashboard top-liked.
- Web (Next.js storefront): favorites store + heart button + favorites page, quote-based checkout, ships-from block, order detail shipments.
- Mobile (Expo SDK 56): favorites store v2 with pending-op queue + reconciliation + bootstrap, quote-based checkout, ships-from section, order shipments, i18n in en/ru/tr/fa.

## Non-goals (explicitly out of scope)

- No stock/inventory per warehouse, no `isPrimary` warehouse per product, no cost-optimal warehouse selection, no map picker for coordinates.
- No `likesCount` denormalised column; no Redis caching of counts.
- No renaming/dropping of any existing column; `products` table is never `ALTER`ed (the unmanaged `search_vector` column/trigger stays).
- No optional-auth `isFavorite` flag on `GET /products` (clients use `GET /favorites/ids`).
- No changes to `seed-catalog.ts` or `reseed-products.ts`.
- No admin/web test runner is introduced (neither exists today); admin/web correctness is covered by `tsc --noEmit`, `next lint`, `next build` and the manual QA checklist in §10.
- No `PACKED` shipment status; no per-shipment delivery type (one delivery type per order stays).

## Glossary

| Term | Meaning |
|---|---|
| **Favorite** | Row in `favorites` (user × product). "Like" and "favorite" are the same thing; `likesCount` = number of favorites of a product. |
| **Warehouse** | Physical origin location with a `country` used as the **origin** for tariff lookup. Exactly one warehouse has `isDefault = true`. |
| **Default warehouse** | The warehouse products without any `product_warehouses` row ship from. Resolved at runtime in the planner/service, never stored per product. |
| **Assignment** | Row in `product_warehouses` (product × warehouse). `[]` assignments ⇒ default warehouse. |
| **Origin / destination** | `DeliveryTariff.originCountry` (warehouse country) / `DeliveryTariff.country` (buyer address country). |
| **Destination countries** | `RU`, `BY`, `TR`. **Origin countries**: `CN`, `TR`, `RU`. `CN` can never be a destination. |
| **Planner** | `planShipments(...)` in `apps/api/src/modules/delivery/shipment-planner.ts`: pure function grouping cart lines by chosen warehouse. |
| **Quote** | `DeliveryQuote`: result of running the planner for every delivery type on the current cart for one address. |
| **Shipment** | Row in `shipments`: one per warehouse per order, with tariff snapshot, cost, status, tracking. |
| **Legacy shipment** | Synthetic shipment created by the migration for pre-existing orders (weight/volume/rates = 0). |
| **Pending op** | Mobile queued favorite change `{ op: 'add'|'remove', productId, at }` waiting to be flushed to `POST /favorites/sync`. |

---

## 0. Repo orientation

### 0.1 Read these first (in this order)

API core wiring:
- `apps/api/src/main.ts` (ValidationPipe `whitelist + forbidNonWhitelisted + transform`; Swagger `.addTag`) — note that the pipe is applied **only** in `main.ts` (L15-22); §3.10 extracts it into an exported `configureApp(app)` that both `bootstrap()` and every e2e spec call
- `apps/api/src/app.module.ts` (module registration list, sprint comments)
- `apps/api/src/modules/auth/guards/jwt-auth.guard.ts`, `roles.guard.ts`, `decorators/public.decorator.ts`, `roles.decorator.ts`, `current-user.decorator.ts`
- `apps/api/prisma/schema.prisma` (all models; `Country`, `DeliveryType`, `OrderStatus` enums; `DeliveryTariff` at ~L477-489; `Order`/`OrderItem` ~L428-473)
- `apps/api/prisma/migrations/20260821090000_fix_variants_and_user_schema_drift/migration.sql` (hand-written SQL style), `20260601140000_add_cny_currency/migration.sql` (enum-only migration precedent)
- `apps/api/prisma/seed.ts` (tariff upsert at L191-211 — **real rates**: RU TRUCK 50/3000/5000, RU RAILWAY 35/2000/3000, RU AIR 150/10000/8000, BY 70/4000/7000 · 50/2800/5000 · 200/13000/10000, TR 120/7000/15000 · 80/5000/10000 · 300/20000/20000; deterministic ids)

Reference modules to copy patterns from:
- `apps/api/src/modules/products/` (`products.service.ts` incremental `where`, `PRODUCT_INCLUDE` at L14-42 — `media: { orderBy }` with **no `take`** —, list include duplicated at L154-161 with `media: { orderBy, take: 1 }`; `products.mapper.ts` hand-written row types `ProductListRow` L15-24 / `ProductRow` L27-40, `toProductListItem` L73-93; `dto/product.dto.ts`; `products.service.spec.ts` — providers array at L27-33 has only `PrismaService` and `StorageService`)
- `apps/api/src/modules/orders/` (`orders.service.ts` create with `$transaction` + P2002 retry L57-108, `findAll` L155-201, `updateStatus` L205-256; `orders.includes.ts`; `orders.mapper.ts`; `dto/order.dto.ts`)
- `apps/api/src/modules/cart/cart.service.ts` (per-line weight/volume L60-69, totals L88-89; `cart.service.spec.ts` = minimal spec template)
- `apps/api/src/modules/delivery/` (`delivery.service.ts` calculate L56-91; `dto/delivery.dto.ts`; `delivery.mapper.ts`)
- `apps/api/src/modules/addresses/addresses.service.ts` L78-114 (single-primary invariant transaction)
- `apps/api/src/modules/notifications/notifications.service.ts` (`create(userId, {title, body, type, metadata})`) and `notifications.mapper.ts` (`KNOWN_TYPES = ['order_status','new_order','new_message']`, `narrowType` falls back to `'order_status'`)
- `apps/api/src/modules/dashboard/dashboard.service.ts` (L71 `orderItem.groupBy` topProducts)
- `apps/api/src/common/cascade/product-cascade.service.ts`
- `apps/api/test/health.e2e-spec.ts`, `apps/api/test/jest-e2e.json`, `docker-compose.test.yml`

Shared types: `packages/shared-types/src/index.ts` (enums L48-52 `Country`; `ProductListItem` L206-226; order/delivery types L412-512; `NotificationItem` ~L540; `ApiResponse`/`PaginationMeta` L66-84).

Admin: `apps/admin/src/lib/api.ts`, `lib/auth.ts`, `lib/i18n.tsx` (en dict starts ~L14, ru ~L380, tr ~L746; existing top-level sections: `nav`, `products`, `orders` incl. `orders.filter`, `users`), `components/layout/Sidebar.tsx` (L21-44 `menuItems`), `theme/index.ts` (`COUNTRY_CONFIG`), `app/(dashboard)/banners/page.tsx` (CRUD template), `components/products/ProductForm.tsx` (L106-152 mount effect / setFieldsValue, L277-309 payload, L335-402 basic info card), `app/(dashboard)/products/page.tsx` (L20-35 local type, L74-101 fetch, L143-210 `VariantRow` spacers, L230-328 columns), `app/(dashboard)/delivery/page.tsx` (L27-73 state, L49-50 `getTariff`, L81-133 matrix, L122-147 modal), `app/(dashboard)/orders/page.tsx` (L35-50 filters, L134-153 `filtered`, L181-196 fetch, L255-290 `itemCols`, L505-564 filter bar), `app/(dashboard)/orders/[id]/page.tsx` (L93-111 `changeStatus`, L419-515 delivery card, L517-587 items table), `app/(dashboard)/users/[id]/page.tsx`, `users/UserDrawer.tsx`, `app/(dashboard)/dashboard/page.tsx`.

Web: `apps/web/src/lib/api.ts` (L201-240 productsApi, L305-310 deliveryApi), `lib/i18n.tsx` (`Locale = 'en'|'ru'|'tr'`, 2-level keys only; existing sections include `product`, `checkout`, `orders`, `auth`), `store/cart.ts` (guest/auth split L45-47, L112-128, L194-223), `store/auth.ts`, `components/catalog/ProductCard.tsx`, `components/catalog/CategoryNav.tsx` (pagination L370-414), `components/ui/AddressMapForm.tsx` (L24 `SUPPORTED_COUNTRIES` built from `Object.values(Country)`, consumed by `resolveCountry` L26-28), `components/layout/Header.tsx` (L163-183 hydration, L217-235 nav), `components/layout/Footer.tsx`, `app/(shop)/product/[id]/page.tsx` (L239-277 right panel, L379-420 volume-pricing card), `app/(shop)/checkout/page.tsx` (L43-61 DELIVERY_TYPES / fixedFee bug, L131 order create), `app/(shop)/orders/page.tsx` (auth gate template L79-95), `app/(shop)/orders/[id]/page.tsx`, `app/(auth)/login/page.tsx` (L13 default export is the form itself; L27 `router.push('/catalog')` after success).

Mobile: `apps/mobile/src/store/favorites.ts`, `store/cart.ts` (persist + migrate template), `store/notifications.ts` (`orderBadge` counter; the only consumer of notification types), `src/lib/api.ts` (L61-67 401 interceptor → `forceLogout()` when there is no refresh token, L106-140 retry, L148-179 mappers, L316-349 delivery/orders api), `src/lib/auth.ts` (`getAccessToken`), `src/lib/session.ts` (L48-55 `performLogout` resets), `src/lib/delivery.ts`, `src/lib/i18n.ts` (existing sections `countries`, `checkout`, `orders` — `orders.tracking` already exists at en L197 / ru L497 / tr L797 / fa L1097 —, `favorites` en L246-254, ru L546-554, tr L846-854, fa L1146-1154; `resources` object is currently **not exported**), `src/lib/config.ts`, `src/types/index.ts` (drift guards L257-278, `Product` L229-244), `src/components/CurrencyBootstrap.tsx`, `src/components/OfflineBanner.tsx`, `src/components/ProductCard.tsx`, `app/_layout.tsx` (L170-171), `app/(tabs)/favorites.tsx`, `app/(tabs)/index.tsx` (L84 `['me']` query), `app/product/[id].tsx`, `app/checkout/address.tsx` (L19 `COUNTRY_CODES`), `checkout/delivery.tsx` (L16 local `COUNTRIES`), `checkout/confirm.tsx` (L23 local `COUNTRIES`), `app/orders/[id].tsx`, `app/profile/addresses.tsx`, `app/profile.tsx` (L46 `['me']`), `app/chat.tsx` (L57 `['me']`), `jest.config.js`, `jest.setup.ts`, `__tests__/helpers/disable-expo-lazy-fetch.ts`, `__tests__/store/favorites.test.ts`, `__tests__/lib/api-endpoints.test.ts`, `__tests__/lib/delivery.test.ts`, `__tests__/lib/i18n.test.ts` (today only covers `SUPPORTED_LANGUAGES`, bootstrapping and `setAppLanguage` — **there is no key-parity test yet**).

### 0.2 Commands (run from the repo root unless noted)

| Purpose | Command |
|---|---|
| Install | `npm ci` |
| Build shared types (ALWAYS after editing `packages/shared-types/src/index.ts`) | `npm run types:build` then `docker restart zarify-api` if the API runs in Docker |
| Prisma validate / generate | `cd apps/api && npx prisma validate && npx prisma generate` |
| Apply hand-written migrations (dev DB) | `cd apps/api && npx prisma migrate deploy` (Docker: `docker compose exec api npx prisma migrate deploy`) |
| Check schema ↔ migrations drift | `cd apps/api && npx prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma --shadow-database-url "$DATABASE_URL"` — expected output: only the `warehouses_single_default_idx` DROP and the pre-existing `search_vector` drift; nothing else |
| Seed | `npm run db:seed` |
| API lint / unit tests / build | `npm run api:lint` · `npm run api:test` · `npm run api:build` |
| API coverage | `npm run test:cov -w apps/api` |
| API e2e (needs `docker compose -f docker-compose.test.yml up -d`; env `DATABASE_URL=postgresql://zarify_test:test_secret@localhost:5433/zarify_test_db?schema=public REDIS_URL=redis://localhost:6380` + JWT/S3 vars from `.env.example`) | `cd apps/api && npx prisma migrate deploy && npm run test:e2e` |
| Admin typecheck / lint / build | `npx tsc --noEmit -p apps/admin/tsconfig.json` · `npm run lint -w apps/admin` · `npm run admin:build` |
| Web typecheck / lint / build | `npx tsc --noEmit -p apps/web/tsconfig.json` · `npm run lint -w apps/web` · `npm run web:build` |
| Mobile typecheck / tests / coverage | `npx tsc --noEmit -p apps/mobile/tsconfig.json` · `npm test -w apps/mobile` · `npm run test:coverage -w apps/mobile` (80 % lines gate on `src/lib` + `src/store`) |
| Format | `npm run format` |

**What CI actually covers — and what it does not.** `.github/workflows/ci.yml` has exactly two jobs: `lint-and-test` (`npm ci` → `npm run types:build` → `npx prisma generate` in `apps/api` → `npm run api:lint` → `npm run api:test`, against service containers for Postgres and Redis) and `docker-build` (`docker build -f apps/api/Dockerfile`). **That is the whole pipeline.** Three of the four apps — admin, web, mobile — are never typechecked, linted, built or tested by it, and the API e2e specs are not run by it either. A green CI run proves the API compiles, lints and passes unit tests; it says nothing about anything else in this plan.

Therefore **every non-API command in the table above is a LOCAL gate the implementer runs by hand** at the checkpoint that names it, and a checkpoint is not met until they have been run locally:

| Gate | Commands | Checkpoints |
|---|---|---|
| API (also enforced by CI) | `npm run api:lint` · `npm run api:test` · `npm run api:build` | 1.1, 2.2 |
| Admin (local only) | `npx tsc --noEmit -p apps/admin/tsconfig.json` · `npm run lint -w apps/admin` · `npm run admin:build` | 1.2, 2.3 |
| Web (local only) | `npx tsc --noEmit -p apps/web/tsconfig.json` · `npm run lint -w apps/web` · `npm run web:build` | 1.3, 2.4 |
| Mobile (local only) | `npx tsc --noEmit -p apps/mobile/tsconfig.json` · `npm run test:coverage -w apps/mobile` | 1.4, 2.5 |
| API e2e (local only) | `docker compose -f docker-compose.test.yml up -d` → `cd apps/api && npx prisma migrate deploy && npm run test:e2e` | 1.5, 2.6 |
| Prisma drift (local only) | `npx prisma migrate diff …` (row above) | 1.1, 2.2 |

The `next build` gates matter disproportionately here: they are the only thing that catches a missing `<Suspense>` boundary around `useSearchParams()` (§5.4, §6.5), and nothing automated will catch it if they are skipped. §9 carries an optional follow-up to move these into the workflow.

### 0.3 Conventions to follow

- **Module wiring**: `apps/api/src/modules/<name>/{<name>.module.ts,<name>.controller.ts,<name>.service.ts,<name>.mapper.ts,<name>.includes.ts,dto/<name>.dto.ts,<name>.service.spec.ts}`; register in `app.module.ts` under a new comment `// Sprint 5: Favorites & Warehouses`; add `.addTag('favorites', 'Buyer favorites')` and `.addTag('warehouses', 'Warehouse management')` in `main.ts`. Infra modules are `@Global` — never import `PrismaModule`; import feature modules whose services you inject.
- **Nest DI in specs**: whenever a service gains a constructor dependency, the **existing** `*.spec.ts` for it must gain a matching `{ provide: X, useValue: mock }` entry in the same commit, or every test in that file fails with "Nest can't resolve dependencies". Affected here: `products.service.spec.ts` (gains `WarehousesService` + `DeliveryService`). `cart.service.spec.ts` is unaffected (no new constructor deps); `delivery.service.spec.ts`, `orders.service.spec.ts`, `shipments.service.spec.ts`, `warehouses.service.spec.ts` are brand-new files that declare their own providers.
- **Auth**: deny-by-default; `@Public()` only where stated; `@Roles(Role.MANAGER, Role.OWNER)` for staff; `@CurrentUser() user: JwtUser` → pass `user.sub`/`user.role` to services.
- **DTO validation**: every body/query field must be declared with class-validator decorators (ValidationPipe is `whitelist + forbidNonWhitelisted`). Query numbers use `@Type(() => Number)`; booleans use `@Transform(({ value }) => value === 'true' || value === true)`. Update DTOs `extends PartialType(CreateDto)` and redeclare fields whose validators must register on the subclass.
- **Response envelope**: paginated lists return `ApiResponse<T[]> = { data, meta: { total, page, pageSize, totalPages } }`; single resources return the bare wire object; deletes return `{ deleted: true }`. Errors are Nest `HttpException`s with English messages; no exception filter.
- **Money**: Prisma `Decimal` until the mapper boundary; mappers `Number(...)`; dates `toISOString()`; enums cast `as SharedEnum`.
- **Tests (API)**: colocated `*.spec.ts`, `Test.createTestingModule` with `{ provide: PrismaService, useValue: mock }`; AAA layout; `test('behaviour sentence', …)`. E2E in `apps/api/test/*.e2e-spec.ts` against `AppModule` + supertest, **with `configureApp(app)` (exported from `main.ts`) called by the spec before `app.init()`** (§3.10).
- **Shared types**: edit `packages/shared-types/src/index.ts` → `npm run types:build` → restart API container. Mobile mirrors wire types in `apps/mobile/src/types/index.ts` with compile-time drift guards (L257-278) — update the guards when adding fields, and never let a mobile guard reference a shared-types member that ships in a later PR.
- **Next.js 15 client pages**: `useSearchParams()` in a client component makes `next build` fail with "useSearchParams() should be wrapped in a suspense boundary" unless the calling component is rendered inside `<Suspense>` (the old `missingSuspenseWithCSRBailout` opt-out no longer exists). Neither `apps/web/src` nor `apps/admin/src` uses the hook today, so every page introduced below that reads query params must either (a) move its body into an inner component and export `default function Page() { return <Suspense fallback={null}><Inner /></Suspense>; }`, or (b) avoid the hook entirely by reading `new URLSearchParams(window.location.search)` inside a mount `useEffect`.
- **Admin**: `'use client'`, antd, `apiGet/apiPost/apiPatch/apiDelete` from `@/lib/api`, `const { message } = App.useApp()`, `useAdminI18n().t()`; every NEW string gets a key in **en, ru, tr** of `src/lib/i18n.tsx`. Style via CSS vars (`var(--text-secondary)` …).
- **Web**: `'use client'`, Tailwind semantic tokens (`bg-surface`, `text-cream/70`, `border-primary/10`), `@zarify/ui` `Button`, lucide icons, `useI18n().t()` with keys in **en, ru, tr** (no interpolation; max 2-level keys `section.key` / `section.group.key`), `toast` from `@/store/toast`.
- **Mobile**: zustand `persist` + `createJSONStorage(() => AsyncStorage)`, immutable `set`; react-query keys as arrays; **every i18n key added to all four bundles (en, ru, tr, fa)** in `src/lib/i18n.ts` (`{{var}}` interpolation; numeric ranges wrapped with `isolateLTR` at render time) and enforced by the new bundle-parity test (§7.7); design tokens `COLORS/FONTS/RADIUS` from `src/lib/config.ts`; 44 pt touch targets; `accessibilityRole/Label/State` on every control; tests start with `import '../helpers/disable-expo-lazy-fetch'`; hooks cannot be rendered in tests — put logic in pure functions under `src/lib`.

---

## 1. Data model

All edits in `apps/api/prisma/schema.prisma`. All changes are **additive**: new tables, nullable or defaulted columns, one enum value each. `products` is never altered.

### 1.1 Enums

```prisma
enum Country {
  RU
  BY
  TR
  CN   // origin-only; never a destination (guarded by DESTINATION_COUNTRIES in DTOs)
}

enum ShipmentStatus {
  PENDING
  SHIPPED
  DELIVERED
  CANCELLED
}
```

### 1.2 Favorites

```prisma
model Favorite {
  id        String   @id @default(uuid())
  userId    String   @map("user_id")
  productId String   @map("product_id")
  createdAt DateTime @default(now()) @map("created_at")

  user    User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  product Product @relation(fields: [productId], references: [id], onDelete: Cascade)

  @@unique([userId, productId])              // compound key name: userId_productId
  @@index([productId])
  @@index([userId, createdAt(sort: Desc)])
  @@map("favorites")
}
```

Add `favorites Favorite[]` to `model User` and `favorites Favorite[]` to `model Product`.

### 1.3 Warehouses and assignments

```prisma
model Warehouse {
  id          String   @id @default(uuid())
  name        String
  country     Country                                   // ORIGIN for tariff lookup
  city        String
  street      String?
  building    String?
  zipCode     String?  @map("zip_code")
  contactName String?  @map("contact_name")
  phone       String?
  latitude    Float?
  longitude   Float?
  isDefault   Boolean  @default(false) @map("is_default")
  isActive    Boolean  @default(true)  @map("is_active")
  sortOrder   Int      @default(0)     @map("sort_order")
  createdAt   DateTime @default(now()) @map("created_at")
  updatedAt   DateTime @updatedAt      @map("updated_at")

  products  ProductWarehouse[]
  shipments Shipment[]

  @@index([isActive, sortOrder])
  @@map("warehouses")
}

model ProductWarehouse {
  productId   String   @map("product_id")
  warehouseId String   @map("warehouse_id")
  createdAt   DateTime @default(now()) @map("created_at")

  product   Product   @relation(fields: [productId], references: [id], onDelete: Cascade)
  warehouse Warehouse @relation(fields: [warehouseId], references: [id], onDelete: Cascade)

  @@id([productId, warehouseId])
  @@index([warehouseId])
  @@map("product_warehouses")
}
```

Add `warehouses ProductWarehouse[]` to `model Product`.

### 1.4 Origin-aware tariff (replace the whole model)

```prisma
model DeliveryTariff {
  id             String       @id @default(uuid())
  originCountry  Country      @default(CN) @map("origin_country")
  country        Country                                   // DESTINATION (name kept)
  deliveryType   DeliveryType @map("delivery_type")
  ratePerKg      Decimal      @map("rate_per_kg") @db.Decimal(10, 2)
  ratePerM3      Decimal      @map("rate_per_m3") @db.Decimal(10, 2)
  fixedFee       Decimal      @default(0) @map("fixed_fee") @db.Decimal(10, 2)
  transitDaysMin Int?         @map("transit_days_min")
  transitDaysMax Int?         @map("transit_days_max")
  createdAt      DateTime     @default(now()) @map("created_at")
  updatedAt      DateTime     @updatedAt @map("updated_at")

  @@unique([originCountry, country, deliveryType])   // key name: originCountry_country_deliveryType
  @@index([country, deliveryType])
  @@map("delivery_tariffs")
}
```

The compound-key rename touches exactly `apps/api/src/modules/delivery/delivery.service.ts:59` and `apps/api/prisma/seed.ts:206` (grep `country_deliveryType`).

### 1.5 Shipments

```prisma
model Shipment {
  id                 String         @id @default(uuid())
  orderId            String         @map("order_id")
  warehouseId        String         @map("warehouse_id")
  warehouseName      String         @map("warehouse_name")
  originCountry      Country        @map("origin_country")
  destinationCountry Country        @map("destination_country")
  deliveryType       DeliveryType   @map("delivery_type")
  weightKg           Decimal        @map("weight_kg") @db.Decimal(10, 3)
  volumeM3           Decimal        @map("volume_m3") @db.Decimal(10, 4)
  ratePerKg          Decimal        @map("rate_per_kg") @db.Decimal(10, 2)
  ratePerM3          Decimal        @map("rate_per_m3") @db.Decimal(10, 2)
  fixedFee           Decimal        @map("fixed_fee") @db.Decimal(10, 2)
  appliedCost        String         @map("applied_cost")          // 'weight' | 'volume'
  deliveryCost       Decimal        @map("delivery_cost") @db.Decimal(14, 2)
  transitDaysMin     Int?           @map("transit_days_min")
  transitDaysMax     Int?           @map("transit_days_max")
  status             ShipmentStatus @default(PENDING)
  trackingNumber     String?        @map("tracking_number")
  carrier            String?
  shippedAt          DateTime?      @map("shipped_at")
  deliveredAt        DateTime?      @map("delivered_at")
  sortOrder          Int            @default(0) @map("sort_order")
  createdAt          DateTime       @default(now()) @map("created_at")
  updatedAt          DateTime       @updatedAt @map("updated_at")

  order     Order       @relation(fields: [orderId], references: [id], onDelete: Cascade)
  warehouse Warehouse   @relation(fields: [warehouseId], references: [id])   // Restrict
  items     OrderItem[]

  @@unique([orderId, warehouseId])
  @@index([warehouseId, status])
  @@map("shipments")
}
```

Add `shipments Shipment[]` to `model Order`. In `model OrderItem` add:

```prisma
  shipmentId String?   @map("shipment_id")
  shipment   Shipment? @relation(fields: [shipmentId], references: [id], onDelete: SetNull)

  @@index([shipmentId])
```

`Order.country/deliveryType/deliveryCost/total/trackingNumber` are unchanged aggregates: `deliveryCost = Σ shipments.deliveryCost`; `trackingNumber` mirrors the shipment tracking only when the order has exactly one shipment.

### 1.6 Migrations (hand-written, Prisma comment style; each folder also gets `down.sql` — not run by Prisma, ops reference)

**`apps/api/prisma/migrations/20260911100000_add_favorites/migration.sql`**

```sql
-- CreateTable
CREATE TABLE "favorites" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "product_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "favorites_pkey" PRIMARY KEY ("id")
);
-- CreateIndex
CREATE UNIQUE INDEX "favorites_user_id_product_id_key" ON "favorites"("user_id", "product_id");
CREATE INDEX "favorites_product_id_idx" ON "favorites"("product_id");
CREATE INDEX "favorites_user_id_created_at_idx" ON "favorites"("user_id", "created_at" DESC);
-- AddForeignKey
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
```
`down.sql`: `DROP TABLE "favorites";`

**`apps/api/prisma/migrations/20260911110000_add_country_cn/migration.sql`** (enum ONLY — Postgres forbids using a new enum value in the same transaction; same trick as `20260601140000_add_cny_currency`)

```sql
-- AlterEnum
ALTER TYPE "Country" ADD VALUE 'CN';
```
`down.sql`: comment only — Postgres cannot drop an enum value; documented as irreversible.

**`apps/api/prisma/migrations/20260911120000_add_warehouses_and_shipments/migration.sql`** (ordered exactly like this)

```sql
-- CreateEnum
CREATE TYPE "ShipmentStatus" AS ENUM ('PENDING', 'SHIPPED', 'DELIVERED', 'CANCELLED');

-- CreateTable
CREATE TABLE "warehouses" (
  "id" TEXT NOT NULL, "name" TEXT NOT NULL, "country" "Country" NOT NULL, "city" TEXT NOT NULL,
  "street" TEXT, "building" TEXT, "zip_code" TEXT, "contact_name" TEXT, "phone" TEXT,
  "latitude" DOUBLE PRECISION, "longitude" DOUBLE PRECISION,
  "is_default" BOOLEAN NOT NULL DEFAULT false, "is_active" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "warehouses_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "warehouses_is_active_sort_order_idx" ON "warehouses"("is_active", "sort_order");
-- prisma-drift: intentional, do not drop. Enforces the single-default invariant; Prisma cannot express partial indexes.
CREATE UNIQUE INDEX "warehouses_single_default_idx" ON "warehouses"("is_default") WHERE "is_default" = true;

CREATE TABLE "product_warehouses" (
  "product_id" TEXT NOT NULL, "warehouse_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "product_warehouses_pkey" PRIMARY KEY ("product_id", "warehouse_id")
);
CREATE INDEX "product_warehouses_warehouse_id_idx" ON "product_warehouses"("warehouse_id");
ALTER TABLE "product_warehouses" ADD CONSTRAINT "product_warehouses_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_warehouses" ADD CONSTRAINT "product_warehouses_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "shipments" (
  "id" TEXT NOT NULL, "order_id" TEXT NOT NULL, "warehouse_id" TEXT NOT NULL, "warehouse_name" TEXT NOT NULL,
  "origin_country" "Country" NOT NULL, "destination_country" "Country" NOT NULL, "delivery_type" "DeliveryType" NOT NULL,
  "weight_kg" DECIMAL(10,3) NOT NULL, "volume_m3" DECIMAL(10,4) NOT NULL,
  "rate_per_kg" DECIMAL(10,2) NOT NULL, "rate_per_m3" DECIMAL(10,2) NOT NULL, "fixed_fee" DECIMAL(10,2) NOT NULL,
  "applied_cost" TEXT NOT NULL, "delivery_cost" DECIMAL(14,2) NOT NULL,
  "transit_days_min" INTEGER, "transit_days_max" INTEGER,
  "status" "ShipmentStatus" NOT NULL DEFAULT 'PENDING', "tracking_number" TEXT, "carrier" TEXT,
  "shipped_at" TIMESTAMP(3), "delivered_at" TIMESTAMP(3), "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "shipments_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "shipments_order_id_warehouse_id_key" ON "shipments"("order_id", "warehouse_id");
CREATE INDEX "shipments_warehouse_id_status_idx" ON "shipments"("warehouse_id", "status");
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable delivery_tariffs (origin-aware)
ALTER TABLE "delivery_tariffs"
  ADD COLUMN "origin_country" "Country" NOT NULL DEFAULT 'CN',
  ADD COLUMN "transit_days_min" INTEGER,
  ADD COLUMN "transit_days_max" INTEGER;
DROP INDEX "delivery_tariffs_country_delivery_type_key";
CREATE UNIQUE INDEX "delivery_tariffs_origin_country_country_delivery_type_key" ON "delivery_tariffs"("origin_country", "country", "delivery_type");
CREATE INDEX "delivery_tariffs_country_delivery_type_idx" ON "delivery_tariffs"("country", "delivery_type");

-- Backfill transit days from the values mobile hard-codes today
UPDATE "delivery_tariffs" SET
  "transit_days_min" = CASE "delivery_type" WHEN 'AIR' THEN 7 WHEN 'TRUCK' THEN 10 ELSE 18 END,
  "transit_days_max" = CASE "delivery_type" WHEN 'AIR' THEN 12 WHEN 'TRUCK' THEN 20 ELSE 25 END;

-- AlterTable order_items
ALTER TABLE "order_items" ADD COLUMN "shipment_id" TEXT;
CREATE INDEX "order_items_shipment_id_idx" ON "order_items"("shipment_id");
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Default warehouse (deterministic id like seed ids). NO product_warehouses rows are inserted.
INSERT INTO "warehouses"("id","name","country","city","is_default","is_active","sort_order","created_at","updated_at")
VALUES ('wh-default','Основной склад','CN','Guangzhou',true,true,0,now(),now());

-- Legacy orders → one synthetic shipment each (zero weight/volume/rates = "legacy")
INSERT INTO "shipments"("id","order_id","warehouse_id","warehouse_name","origin_country","destination_country","delivery_type",
  "weight_kg","volume_m3","rate_per_kg","rate_per_m3","fixed_fee","applied_cost","delivery_cost","status","tracking_number","sort_order","created_at","updated_at")
SELECT gen_random_uuid()::text, o."id", 'wh-default', 'Основной склад', 'CN', o."country", o."delivery_type",
  0, 0, 0, 0, 0, 'weight', o."delivery_cost",
  CASE o."status" WHEN 'SHIPPED' THEN 'SHIPPED' WHEN 'DELIVERED' THEN 'DELIVERED' WHEN 'CANCELLED' THEN 'CANCELLED' ELSE 'PENDING' END::"ShipmentStatus",
  o."tracking_number", 0, o."created_at", now()
FROM "orders" o;

UPDATE "order_items" oi SET "shipment_id" = s."id"
FROM "shipments" s WHERE s."order_id" = oi."order_id" AND oi."shipment_id" IS NULL;
```

`down.sql`: drops FK/column `order_items.shipment_id`, tables `shipments`, `product_warehouses`, `warehouses`, type `ShipmentStatus`, recreates `delivery_tariffs_country_delivery_type_key`, drops the three tariff columns and the two new tariff indexes.

Create `apps/api/prisma/README.md` with one section "Intentional drift": `products.search_vector` (+ trigger) and `warehouses_single_default_idx` are unmanaged by Prisma; reviewers must strip any `DROP` of them that `prisma migrate dev` emits. A second section "Seeded warehouse ids" documents that `wh-default` is created by the migration (not the seed) and that **any code or test that needs a default warehouse must `upsert` `wh-default`, never `create` a second `isDefault: true` row** — the partial unique index rejects it with P2002.

**Post-migrate verification queries** — run **immediately after `prisma migrate deploy`**, before the new API image starts serving traffic, on staging and prod; all must hold:
1. `SELECT count(*) FROM warehouses WHERE is_default;` → `1`
2. `SELECT count(*) FROM orders o WHERE NOT EXISTS (SELECT 1 FROM shipments s WHERE s.order_id = o.id);` → `0` — every pre-existing order got its legacy shipment. (Do **not** assert `count(shipments) = count(orders)`: that only holds in the instant the migration finishes and breaks the moment the first multi-warehouse order is created, so it is useless as a re-runnable health check.)
3. `SELECT count(*) FROM order_items WHERE shipment_id IS NULL;` → `0`
4. `SELECT origin_country, country, delivery_type, count(*) FROM delivery_tariffs GROUP BY 1,2,3 HAVING count(*) > 1;` → no rows

### 1.7 Seed changes (`apps/api/prisma/seed.ts`)

1. Before tariffs: **upsert** both warehouses with an explicit deterministic `id` (the seed is re-runnable and step 3 references `wh-istanbul` by id, so neither row may get a random uuid):

   ```ts
   const warehouses = [
     { id: 'wh-default',  name: 'Основной склад', country: Country.CN, city: 'Guangzhou', isDefault: true,  isActive: true, sortOrder: 0 },
     { id: 'wh-istanbul', name: 'Склад Стамбул',  country: Country.TR, city: 'Istanbul', street: 'Atatürk Cd.', building: '12', isDefault: false, isActive: true, sortOrder: 10 },
   ];
   for (const w of warehouses) {
     await prisma.warehouse.upsert({ where: { id: w.id }, update: {}, create: w });
   }
   ```

   `wh-default` already exists from migration `20260911120000`, so a `create` there would violate `warehouses_single_default_idx` with P2002 — `upsert` by id is mandatory.
2. Tariff upsert switches to `where: { originCountry_country_deliveryType: { originCountry, country, deliveryType } }`. Rows: the nine existing `CN → RU|BY|TR × TRUCK|RAILWAY|AIR` rows **with their current rates unchanged** (RU 50/3000/5000, 35/2000/3000, 150/10000/8000; BY 70/4000/7000, 50/2800/5000, 200/13000/10000; TR 120/7000/15000, 80/5000/10000, 300/20000/20000) plus transit days `AIR 7–12`, `TRUCK 10–20`, `RAILWAY 18–25`; plus two new rows in the same order of magnitude: `TR → RU TRUCK` (ratePerKg 45, ratePerM3 2700, fixedFee 2500, days 5–9) and `TR → RU AIR` (ratePerKg 90, ratePerM3 6000, fixedFee 4000, days 2–4). Deliberately **no** `TR → RU RAILWAY` (exercises the unavailable path).
3. After products: `prisma.productWarehouse.createMany({ data: ['ZS-0041'..'ZS-0050' ids].map(productId => ({ productId, warehouseId: 'wh-istanbul' })), skipDuplicates: true })` (look up ids by `sku in`).

### 1.8 Compatibility note

- Old API image after migration: `order_items.shipment_id` nullable ⇒ order creation still works; old Prisma client `findUnique({ country_deliveryType })` compiles to `WHERE country = ? AND delivery_type = ?` which still returns one row while a single origin exists.
- Existing tariffs get `origin_country = 'CN'` by default ⇒ `POST /delivery/calculate` numbers are unchanged.
- `GET /delivery/tariffs` **without query parameters keeps returning a single origin** — the default warehouse's country, one row per `(country, deliveryType)`, exactly the pre-migration payload (§3.5). This is what keeps already-installed, never-upgradable mobile builds correct: `apps/mobile/app/checkout/delivery.tsx:91-93` derives the offered delivery types from `tariffs.some(t => t.country === country && t.deliveryType === type)` over the flat list, so a response containing several origins would advertise a delivery type as available whenever *any* origin has a tariff for it — including types the buyer's actual origin cannot ship. The full matrix is opt-in via `?all=true` (admin, §5.5) and a single foreign origin via `?origin=…`.
- Products without assignments ship from `wh-default` forever; no catalog data entry needed at launch.
- Cascade: `ProductCascadeService.deleteProductsWhere` (`apps/api/src/common/cascade/product-cascade.service.ts`) adds `this.prisma.favorite.deleteMany(...)` and `this.prisma.productWarehouse.deleteMany(...)` to the `$transaction` array (FK cascade already covers it; kept for symmetry with cartItem/orderItem).

---

## 2. Shared types (`packages/shared-types/src/index.ts`)

Add / change exactly the following (additive). **`WarehouseSummary` and `ProductListItem.warehouses` ship in PR 1** (step 1) because the PR-1 product mapper and the PR-1 mobile drift guards already reference them; everything else in this section ships in PR 2 (step 12).

```ts
// ─── PR 1 ───
export interface WarehouseSummary { id: string; name: string; country: Country; city: string }
// ProductListItem (ProductDetail inherits):
//   + likesCount: number;
//   + warehouses: WarehouseSummary[];   // REAL assignments only; [] = ships from the default warehouse
export interface FavoriteIdsResponse { ids: string[] }
export interface FavoriteToggleResult { productId: string; isFavorite: boolean; likesCount: number }
export interface SyncFavoritesDto { add: string[]; remove: string[] }
// DashboardMetrics: + topLiked: { productId: string; name: string; likesCount: number }[]
// AdminUserDetail (the type returned by GET /users/:id/detail): + favoritesCount: number

// ─── PR 2: Enums ───
export enum Country { RU = 'RU', BY = 'BY', TR = 'TR', CN = 'CN' }            // + CN
export const DESTINATION_COUNTRIES = [Country.RU, Country.BY, Country.TR] as const;
export const ORIGIN_COUNTRIES = [Country.CN, Country.TR, Country.RU] as const;
export type DestinationCountry = (typeof DESTINATION_COUNTRIES)[number];
export enum ShipmentStatus { PENDING = 'PENDING', SHIPPED = 'SHIPPED', DELIVERED = 'DELIVERED', CANCELLED = 'CANCELLED' }

// ─── PR 2: Warehouses ───
export interface WarehouseItem extends WarehouseSummary {
  street: string | null; building: string | null; zipCode: string | null;
  contactName: string | null; phone: string | null; latitude: number | null; longitude: number | null;
  isDefault: boolean; isActive: boolean; sortOrder: number; productsCount: number; createdAt: string;
}

// ─── PR 2: Delivery (extend existing) ───
// DeliveryTariffDto: + originCountry: Country; + transitDaysMin: number | null; + transitDaysMax: number | null
// DeliveryCalcResult: + originCountry: Country; + transitDaysMin: number | null; + transitDaysMax: number | null
// GET /products/:id/delivery-estimates is @Public() (§3.3), so this shape carries NO tariff
// rates: ratePerKg / ratePerM3 / fixedFee would publish the whole tariff table to anonymous
// visitors, while GET /delivery/tariffs is authenticated.
export interface ProductDeliveryEstimateOption {
  deliveryType: DeliveryType; available: boolean;
  originCountry: Country; destinationCountry: Country;
  transitDaysMin: number | null; transitDaysMax: number | null;
  // Variable cost for `quantity` units only: round2(max(q·w·ratePerKg, q·v·ratePerM3)).
  // The per-SHIPMENT fixedFee is deliberately EXCLUDED — charging a whole fixed fee to one
  // product is wildly misleading (the seeded CN→RU TRUCK fee alone is 5000 on a single item),
  // and the real fee is charged once per shipment at checkout. null when the type is
  // unavailable, when `quantity` was not passed, or when the product has no weight/volume.
  estimatedCost: number | null;
}
export interface ProductDeliveryEstimate { warehouse: WarehouseSummary; isDefault: boolean; options: ProductDeliveryEstimateOption[] }
export interface ShipmentQuote {
  warehouse: WarehouseSummary; originCountry: Country; weightKg: number; volumeM3: number; cost: number;
  transitDaysMin: number | null; transitDaysMax: number | null; cartItemIds: string[]; itemCount: number;
  breakdown: DeliveryCalcResult['breakdown'];
}
export interface UnavailableLine { productId: string; sku: string; name: string; warehouseName: string; originCountry: Country }
// DISCRIMINATED UNION on `available` — with a plain `available: boolean` + `totalCost: number | null`
// TypeScript never narrows and every consumer needs a non-null assertion. Narrow with
// `if (q.available === true)` / `if (!q.available)`; `totalCost` is then a plain `number`.
export type DeliveryTypeQuote =
  | {
      deliveryType: DeliveryType; available: true; totalCost: number;
      transitDaysMin: number | null; transitDaysMax: number | null; shipments: ShipmentQuote[];
    }
  | {
      deliveryType: DeliveryType; available: false;
      reason: 'NO_TARIFF' | 'EMPTY_CART';
      unavailable: UnavailableLine[];          // one entry per line the planner could not route (NO_TARIFF); [] for EMPTY_CART
      shipments: ShipmentQuote[];              // the lines that COULD be routed, for diagnostics; no total is computed
    };
export interface DeliveryQuote { country: Country; addressId: string; quotes: DeliveryTypeQuote[] }  // one per DeliveryType in DELIVERY_TYPE_ORDER (API-side, see below)

// ⚠ Do NOT add a `DELIVERY_ORDER` const to shared-types. `apps/mobile/src/lib/delivery.ts:29`
// already exports `export const DELIVERY_ORDER: readonly DeliveryType[] = ['AIR', 'TRUCK', 'RAILWAY']`
// (fastest first, the prototype's radio-card order) and `apps/mobile/__tests__/lib/delivery.test.ts:14`
// asserts `DELIVERY_ORDER[0] === 'AIR'`. A shared const of the same name with a different order
// collides with that import and breaks that test. The API's iteration order therefore stays
// server-side, in `apps/api/src/modules/delivery/delivery.constants.ts` (§3.5), under a different
// name, and is never published on the wire:
//   export const DELIVERY_TYPE_ORDER = [DeliveryType.TRUCK, DeliveryType.RAILWAY, DeliveryType.AIR] as const;

// ─── PR 2: Cart (extend existing) ───
// CartViewItem: + weightKg: number; + volumeM3: number   (per unit, effective: variant override ?? product ?? 0)

// ─── PR 2: Orders (extend existing) ───
// OrderItemView: + shipmentId: string | null; + warehouseId: string | null; + warehouseName: string | null
// OrderListItem: + warehouses: WarehouseSummary[]; + shipmentsCount: number
export interface ShipmentView {
  id: string; warehouse: WarehouseSummary; warehouseName: string; originCountry: Country; destinationCountry: Country;
  deliveryType: DeliveryType; status: ShipmentStatus; weightKg: number; volumeM3: number; deliveryCost: number;
  transitDaysMin: number | null; transitDaysMax: number | null; trackingNumber: string | null; carrier: string | null;
  shippedAt: string | null; deliveredAt: string | null; itemIds: string[];
}
// OrderDetail: + shipments: ShipmentView[]
export interface UpdateShipmentDto { status?: ShipmentStatus; trackingNumber?: string | null; carrier?: string | null }

// ─── PR 2: Notifications (extend existing) ───
// NotificationItem.type union: + 'shipment_status'
//   ⚠ the union is narrowed at runtime by KNOWN_TYPES in notifications.mapper.ts — extend that const in the same commit (§3.7)
```

Then `npm run types:build` and `docker restart zarify-api`.

---

## 3. API

### 3.1 Shared include extraction (favorites PR, prerequisite for everything else)

New file `apps/api/src/modules/products/products.includes.ts`. **Do NOT derive one constant from the other by spreading, and do not retype either shape from memory.** Declare them as two independent literals: `PRODUCT_INCLUDE` is the existing detail include at `apps/api/src/modules/products/products.service.ts` **L14-42 copied verbatim** (every nested `include` and every `orderBy` preserved — `characteristics.include.{characteristic,characteristicValue}`, `variantAxes.include.characteristic.include.values`, `variants.include.{values.include.{characteristic,characteristicValue},product}`), and `PRODUCT_LIST_INCLUDE` is the list literal at **L154-161 copied verbatim** (with `media: { orderBy, take: 1 }`). The only edits to the copies are the two additive ones marked below. Dropping a nested include here silently changes what `toProductDetail` receives and fails Prisma typing.

```ts
import { Prisma } from '@prisma/client';

// ── Copied verbatim from products.service.ts L154-161 (the list findMany include) ──
export const PRODUCT_LIST_INCLUDE = {
  media: { orderBy: { sortOrder: 'asc' }, take: 1 },   // thumbnail only for list
  priceTiers: { orderBy: { minQty: 'asc' } },
  subSubcategory: { include: { subcategory: { include: { category: true } } } },
  _count: { select: { variants: true, favorites: true } },   // + favorites (favorites PR)
  warehouses: { include: { warehouse: { select: { id: true, name: true, country: true, city: true, isActive: true, sortOrder: true } } } }, // + added in the warehouses PR
} satisfies Prisma.ProductInclude;
export type ProductListRow = Prisma.ProductGetPayload<{ include: typeof PRODUCT_LIST_INCLUDE }>;

// ── Copied verbatim from products.service.ts L14-42 (the detail include). NOT a spread of
// PRODUCT_LIST_INCLUDE: `media` here has NO `take` (the product page needs the full gallery,
// and update()/uploadMedia()/deleteMedia() re-read all media rows), and the nested includes
// below do not exist on the list include. ──
export const PRODUCT_INCLUDE = {
  media: { orderBy: { sortOrder: 'asc' } },             // no `take` — full gallery
  priceTiers: { orderBy: { minQty: 'asc' } },
  _count: { select: { variants: true, favorites: true } },   // + favorites (favorites PR)
  characteristics: {
    include: { characteristic: true, characteristicValue: true },
    orderBy: { sortOrder: 'asc' },
  },
  variantAxes: {
    include: { characteristic: { include: { values: true } } },
    orderBy: { sortOrder: 'asc' },
  },
  variants: {
    include: {
      values: { include: { characteristic: true, characteristicValue: true } },
      product: true,
    },
    orderBy: { sortOrder: 'asc' },
  },
  subSubcategory: { include: { subcategory: { include: { category: true } } } },
  warehouses: { include: { warehouse: { select: { id: true, name: true, country: true, city: true, isActive: true, sortOrder: true } } } }, // + added in the warehouses PR
} satisfies Prisma.ProductInclude;
export type ProductRow = Prisma.ProductGetPayload<{ include: typeof PRODUCT_INCLUDE }>;
```

- `products.service.ts`: replace the inline list include at **L154-161** (inside the `Promise.all` at L151-167) with `PRODUCT_LIST_INCLUDE` and import `PRODUCT_INCLUDE` from the new file (delete the module-level literal at **L14-42**).
- `cart.service.ts`: replace the **nested product include literal at `cart.service.ts:20-27`** (the object inside `product: { … }` in `this.prisma.cartItem.findMany`; there is **no** `CART_PRODUCT_INCLUDE` constant today) with the shared `PRODUCT_LIST_INCLUDE` — i.e. the lines become `product: { include: PRODUCT_LIST_INCLUDE },` — and leave the sibling `variant: { include: { values: { include: { characteristic: true, characteristicValue: true } }, product: true } }` include at `cart.service.ts:29-34` exactly as it is. One media row is correct for cart rows. The `warehouses` join added to `PRODUCT_LIST_INCLUDE` in the warehouses PR is what lets `toProductListItem` fill `ProductListItem.warehouses` on the wire (catalog list + cart rows); it is **not** what feeds the planner — `getCartForPlanner` (§3.6) runs its own `select`-based query.
- `products.mapper.ts`: **delete the two hand-written row types** — `ProductListRow` (the `Prisma.ProductGetPayload<{…}>` literal at `products.mapper.ts:15-24`) and `ProductRow` (the intersection at `products.mapper.ts:27-40`) — and import `ProductListRow` / `ProductRow` from `products.includes.ts` instead, where they are derived as `Prisma.ProductGetPayload<{ include: typeof PRODUCT_LIST_INCLUDE }>` and `Prisma.ProductGetPayload<{ include: typeof PRODUCT_INCLUDE }>`. Duplicating the include shape by hand is what lets the two drift. `toProductListItem` adds `likesCount: p._count.favorites` and `warehouses: (p.warehouses ?? []).filter(pw => pw.warehouse.isActive).map(pw => toWarehouseSummary(pw.warehouse))`. Until the warehouses PR, `warehouses: []`. `toWarehouseSummary` lives in `apps/api/src/modules/warehouses/warehouses.mapper.ts` (`{ id, name, country: w.country as Country, city }`).
- Spec (new `products.includes.spec.ts`, 2 cases): `the detail include returns every media row (no take)` — `expect((PRODUCT_INCLUDE.media as any).take).toBeUndefined()`; `the list include returns only the first media row` — `expect((PRODUCT_LIST_INCLUDE.media as any).take).toBe(1)`.

### 3.2 Favorites — `apps/api/src/modules/favorites/`

Files: `favorites.module.ts` (imports nothing; providers/exports `FavoritesService`), `favorites.controller.ts` (`@ApiTags('favorites') @ApiBearerAuth() @Controller('favorites')`, no `@Roles`, no `@Public`), `favorites.service.ts`, `dto/favorites.dto.ts`, `favorites.service.spec.ts`.

DTOs:

```ts
export class QueryFavoritesDto {
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional({ default: 20, maximum: 100 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}
export class SyncFavoritesDto {
  @ApiProperty({ type: [String] }) @IsArray() @IsString({ each: true }) @ArrayMaxSize(500) add: string[];
  @ApiProperty({ type: [String] }) @IsArray() @IsString({ each: true }) @ArrayMaxSize(500) remove: string[];
}
```

Service signature:

```ts
@Injectable()
export class FavoritesService {
  constructor(private readonly prisma: PrismaService) {}
  findAll(userId: string, query: QueryFavoritesDto): Promise<ApiResponse<ProductListItem[]>>;
  // `db` lets callers read through an open interactive transaction — `this.prisma` runs on a
  // different connection and would return pre-commit ids inside `$transaction`.
  ids(userId: string, db: Prisma.TransactionClient | PrismaService = this.prisma): Promise<FavoriteIdsResponse>;
  add(userId: string, productId: string): Promise<FavoriteToggleResult>;
  remove(userId: string, productId: string): Promise<FavoriteToggleResult>;
  sync(userId: string, dto: SyncFavoritesDto): Promise<FavoriteIdsResponse>;
}
```

| Method | Path | Guard | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | `/favorites` | JWT | `QueryFavoritesDto` | `ApiResponse<ProductListItem[]>` | — |
| GET | `/favorites/ids` | JWT | — | `FavoriteIdsResponse` | — |
| PUT | `/favorites/:productId` | JWT | — | `FavoriteToggleResult` | 404 `Product not found` |
| DELETE | `/favorites/:productId` | JWT | — | `FavoriteToggleResult` (`isFavorite: false`) | — |
| POST | `/favorites/sync` | JWT | `SyncFavoritesDto` | `FavoriteIdsResponse` | 400 validation |

Service logic:
- `findAll`: 1) `page = query.page ?? 1`, `pageSize = query.pageSize ?? 20`; 2) `where = { userId, product: { isActive: true, status: { not: 'ARCHIVED' } } }`; 3) `$transaction([favorite.findMany({ where, include: { product: { include: PRODUCT_LIST_INCLUDE } }, orderBy: { createdAt: 'desc' }, skip, take }), favorite.count({ where })])`; 4) `data = rows.map(r => toProductListItem(r.product))`, meta as usual.
- `ids(userId, db)`: `db.favorite.findMany({ where: { userId }, select: { productId: true } })` → `{ ids }`.
- `add`: 1) `product.findUnique({ where: { id: productId }, select: { id: true } })` → 404; 2) `favorite.upsert({ where: { userId_productId: { userId, productId } }, create: { userId, productId }, update: {} })`; 3) `likesCount = favorite.count({ where: { productId } })`; return `{ productId, isFavorite: true, likesCount }`.
- `remove`: `favorite.deleteMany({ where: { userId, productId } })` (idempotent), count, return `{ productId, isFavorite: false, likesCount }`.
- `sync`: in one `$transaction(async tx => …)`: 1) `existing = new Set((await tx.product.findMany({ where: { id: { in: [...add] } }, select: { id: true } })).map(p => p.id))`; 2) `tx.favorite.deleteMany({ where: { userId, productId: { in: remove } } })` **first**; 3) `tx.favorite.createMany({ data: add.filter(id => existing.has(id)).map(productId => ({ userId, productId })), skipDuplicates: true })` **second** (add wins when an id is in both lists; unknown ids silently dropped); 4) `return this.ids(userId, tx)` — **the transaction client**, so the just-applied add/remove are visible.

Spec `favorites.service.spec.ts` (prisma mock with `favorite.{findMany,count,upsert,deleteMany,createMany}`, `product.{findUnique,findMany}`, `$transaction` passthrough that calls the callback with the mock / resolves array inputs):
1. `PUT is idempotent — second add returns the same likesCount and calls upsert with update: {}`
2. `add throws NotFoundException for an unknown product`
3. `sync drops product ids that do not exist`
4. `sync applies remove before add so an id in both lists ends up favorited`
5. `sync reads the resulting ids through the transaction client` (assert `tx.favorite.findMany` was called, not the root client)
6. `list filters inactive and archived products via the where clause`
7. `remove is idempotent and returns isFavorite false`

### 3.3 Products module changes (`apps/api/src/modules/products/`)

`dto/product.dto.ts`:
- `QueryProductsDto.sortBy` union/enum adds `'likesCount'`; new field `@ApiPropertyOptional() @IsOptional() @IsString() warehouseId?: string;`
- `CreateProductDto` adds `@ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) @ArrayMaxSize(20) warehouseIds?: string[];` and `UpdateProductDto` redeclares it identically (as `status` is).
- New `QueryDeliveryEstimatesDto { @IsOptional() @IsIn(DESTINATION_COUNTRIES) country?: DestinationCountry; @IsOptional() @Type(() => Number) @IsInt() @Min(1) quantity?: number }`.

`products.service.ts`:
- `findAll`: `sortBy === 'likesCount'` → `orderBy = { favorites: { _count: sortOrder } }`; `query.warehouseId === 'default'` → `where.warehouses = { none: {} }`; any other value → `where.warehouses = { some: { warehouseId: query.warehouseId } }`.
- `create`/`update`: if `dto.warehouseIds !== undefined`: `validateWarehouseIds(ids)` = `warehouse.findMany({ where: { id: { in: ids }, isActive: true }, select: { id: true } })`; any missing id → 400 `` `Warehouse "${id}" not found or inactive` ``; persist `warehouses: { deleteMany: {}, create: ids.map(warehouseId => ({ warehouseId })) }` (on create: `create` only). `warehouseIds: []` is valid (= default warehouse).
- New `deliveryEstimates(productId, query): Promise<ProductDeliveryEstimate[]>` — steps: 1) load product with `warehouses: { include: { warehouse: true } }`, `weightKg`, `volumeM3` → 404 `Product not found`; 2) `country = query.country ?? 'RU'`; 3) `effective = product.warehouses.map(pw => pw.warehouse).filter(w => w.isActive).map(toPlannerWarehouse)`; if empty → `effective = [toPlannerWarehouse(await this.warehouses.getDefault())]` and the emitted options carry `isDefault: true` (`toPlannerWarehouse` from `warehouses.mapper.ts`, §3.4 — it is what casts the Prisma `$Enums.Country` to the shared `Country`; `ProductDeliveryEstimate.warehouse` itself is built with `toWarehouseSummary`); 4) `tariffs = deliveryService.findTariffsFor(country)` (all rows for destination); 5) for each warehouse × `DELIVERY_TYPE_ORDER` (imported from `apps/api/src/modules/delivery/delivery.constants.ts`, §3.5 — **not** from `@zarify/shared-types`): `tariff = tariffs.find(t => t.originCountry === w.country && t.deliveryType === type)`; option `{ deliveryType, available: !!tariff, originCountry: w.country, destinationCountry: country, transitDaysMin: tariff?.transitDaysMin ?? null, transitDaysMax: tariff?.transitDaysMax ?? null, estimatedCost }` where `estimatedCost = tariff && query.quantity && (weightKg || volumeM3) ? round2(max(q·w·ratePerKg, q·v·ratePerM3)) : null`. **The option carries no `ratePerKg`/`ratePerM3`/`fixedFee`** — this route is `@Public()` and must not publish the tariff table that `GET /delivery/tariffs` keeps behind auth — **and `fixedFee` is excluded from `estimatedCost`** because it is charged once per shipment, not per product (with the seeded CN→RU TRUCK tariff it would add 5000 to a one-item estimate).
- `ProductsService` constructor gains `WarehousesService` and `DeliveryService`; `ProductsModule` imports `WarehousesModule` and `DeliveryModule` (neither imports Products → no cycle).

Controller: `@Get(':id/delivery-estimates') @Public()` → `productsService.deliveryEstimates(id, query)`. Declaration order does not matter here: Nest matches the **full** path, and `products/:id/delivery-estimates` has one more segment than `products/:id`, so it can never be shadowed by it (unlike the existing `@Get('filter-options')` at `products.controller.ts:29`, a same-length literal that genuinely must stay above `@Get(':id')` at L38). Placing the new route next to `@Get(':id')` is a readability convention, not a correctness requirement.

Spec changes in `products.service.spec.ts`:
- **First**, extend the providers array (L27-33) with `{ provide: WarehousesService, useValue: { getDefault: jest.fn().mockResolvedValue({ id: 'wh-default', name: 'Основной склад', country: 'CN', city: 'Guangzhou', isActive: true, sortOrder: 0 }) } }` and `{ provide: DeliveryService, useValue: { findTariffsFor: jest.fn().mockResolvedValue([]) } }` — without this every existing search test fails with a Nest DI resolution error.
- Then add: `sortBy=likesCount orders by favorites _count`; `warehouseId=default filters products with no assignments`; `warehouseId=<id> filters by some assignment`; `update with unknown warehouse id throws BadRequestException`; `deliveryEstimates falls back to the default warehouse when the product has no assignments`.

### 3.4 Warehouses — `apps/api/src/modules/warehouses/`

Files: `warehouses.module.ts` (exports `WarehousesService`), `warehouses.controller.ts` (`@ApiTags('warehouses') @ApiBearerAuth() @Controller('warehouses') @Roles(Role.MANAGER, Role.OWNER)` on the class), `warehouses.service.ts`, `warehouses.mapper.ts` (`toWarehouseSummary`, `toWarehouseItem` with `productsCount: w._count.products`, and `toPlannerWarehouse` — see below), `dto/warehouse.dto.ts`, `warehouses.service.spec.ts`.

`warehouses.mapper.ts` also owns the Prisma-row → planner conversion, because `getDefault()` returns a raw `Warehouse` whose `country` is Prisma's `$Enums.Country` while `PlannerWarehouse.country` (§4.1) is the shared-types `Country` — the same `as SharedEnum` boundary §0.3 mandates everywhere else:

```ts
import type { Warehouse } from '@prisma/client';
import type { Country } from '@zarify/shared-types';
import type { PlannerWarehouse } from '../delivery/shipment-planner';   // type-only import of a pure module: no Nest dependency, no cycle

export function toPlannerWarehouse(w: Warehouse): PlannerWarehouse {
  return { id: w.id, name: w.name, country: w.country as Country, city: w.city, isActive: w.isActive, sortOrder: w.sortOrder };
}
```

Every `getDefault()` call that feeds the planner or an estimate goes through it: `DeliveryService.quote` (§3.5), `OrdersService.create` (§3.7) and `ProductsService.deliveryEstimates` (§3.3).

DTOs:

```ts
export class CreateWarehouseDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(120) name: string;
  @ApiProperty({ enum: Country }) @IsEnum(Country) country: Country;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(120) city: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) street?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) building?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) zipCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) contactName?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^\+?[0-9 ()-]{6,20}$/, { message: 'phone must be 6-20 digits' }) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(-90) @Max(90) latitude?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(-180) @Max(180) longitude?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isDefault?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}
export class UpdateWarehouseDto extends PartialType(CreateWarehouseDto) {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isDefault?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}
export class QueryWarehousesDto {
  @ApiPropertyOptional() @IsOptional() @Transform(({ value }) => value === 'true' || value === true) @IsBoolean() includeInactive?: boolean;
}
```

Service signature:

```ts
@Injectable()
export class WarehousesService {
  constructor(private readonly prisma: PrismaService) {}
  findAll(query: QueryWarehousesDto): Promise<WarehouseItem[]>;
  findOne(id: string): Promise<WarehouseItem>;
  create(dto: CreateWarehouseDto): Promise<WarehouseItem>;
  update(id: string, dto: UpdateWarehouseDto): Promise<WarehouseItem>;
  remove(id: string): Promise<{ deleted: true }>;
  getDefault(): Promise<Warehouse>;   // Prisma row
}
```

| Method | Path | DTO | Response | Errors |
|---|---|---|---|---|
| GET | `/warehouses` | `QueryWarehousesDto` | `WarehouseItem[]` ordered `sortOrder asc, name asc`; `where.isActive = true` unless `includeInactive` | — |
| GET | `/warehouses/:id` | — | `WarehouseItem` | 404 `Warehouse not found` |
| POST | `/warehouses` | `CreateWarehouseDto` | 201 `WarehouseItem` | 400 validation |
| PATCH | `/warehouses/:id` | `UpdateWarehouseDto` | `WarehouseItem` | 404; 400 `Set another warehouse as default first` (`isDefault:false` on the default); 400 `Default warehouse cannot be deactivated` |
| DELETE | `/warehouses/:id` | — | `{ deleted: true }` | 404; 400 `Cannot delete the default warehouse`; 409 `Warehouse has shipments — deactivate it instead` when `_count.shipments > 0` |

Logic:
- `create`: 1) `count = warehouse.count()`; `isDefault = dto.isDefault === true || count === 0`; 2) if `isDefault` → `$transaction([warehouse.updateMany({ where: { isDefault: true }, data: { isDefault: false } }), warehouse.create({ data: { ...dto, isDefault }, include: { _count: { select: { products: true } } } })])` (clearing the old default first is what keeps `warehouses_single_default_idx` satisfied); else plain create; 3) return `toWarehouseItem`.
- `update`: 1) `findOneRaw` → 404; 2) if `existing.isDefault && dto.isDefault === false` → 400; if `existing.isDefault && dto.isActive === false` → 400; 3) if `dto.isDefault === true && !existing.isDefault` → transaction as above (updateMany then update with `isDefault: true, isActive: true`); else plain update with conditional spreads; 4) return `findOne`.
- `remove`: 1) load with `_count: { select: { shipments: true } }` → 404; 2) `isDefault` → 400; 3) shipments > 0 → 409; 4) `warehouse.delete` (assignments cascade).
- `getDefault`: `findFirst({ where: { isDefault: true, isActive: true } })`; null → `InternalServerErrorException('No default warehouse configured')`.

Spec `warehouses.service.spec.ts`: `first warehouse is forced default`; `setting isDefault on another warehouse clears the previous default inside one transaction`; `unsetting isDefault on the default throws BadRequestException`; `deactivating the default throws BadRequestException`; `deleting the default throws BadRequestException`; `deleting a warehouse with shipments throws ConflictException`; `getDefault throws InternalServerErrorException when none configured`.

### 3.5 Delivery — `apps/api/src/modules/delivery/`

`dto/delivery.dto.ts`:
- `CreateDeliveryTariffDto` + `@IsOptional() @IsEnum(Country) originCountry?: Country;` `country` decorator becomes `@IsIn(DESTINATION_COUNTRIES)`; `+ @IsOptional() @IsInt() @Min(0) @Max(180) transitDaysMin?: number; transitDaysMax?: number` (same decorators).
- `UpdateDeliveryTariffDto` — NOT `PartialType` any more: only `ratePerKg?, ratePerM3?, fixedFee?, transitDaysMin?, transitDaysMax?` (origin/country/type immutable).
- `QueryTariffsDto { @ApiPropertyOptional({ enum: ORIGIN_COUNTRIES }) @IsOptional() @IsIn(ORIGIN_COUNTRIES) origin?: Country; @ApiPropertyOptional() @IsOptional() @Transform(({ value }) => value === 'true' || value === true) @IsBoolean() all?: boolean }`.
  **`GET /delivery/tariffs` stays backward compatible by default.** Already-installed mobile builds call it without parameters and cannot be upgraded (`apps/mobile/src/lib/api.ts:320` → `apps/mobile/app/checkout/delivery.tsx:91-93` decides which delivery types to offer with `tariffs.some(t => t.country === country && t.deliveryType === type)`; with every origin in the response a type looks available as soon as *any* origin has a tariff for it, even when the default origin has none). Therefore:
  | Query | Rows returned |
  |---|---|
  | *(none)* | only rows whose `originCountry` equals the default warehouse's country — one row per `(country, deliveryType)`, byte-for-byte the pre-migration shape |
  | `?origin=CN\|TR\|RU` | only that origin's rows |
  | `?all=true` | every row of every origin (the admin matrix, §5.5) |

  `origin` and `all` together → 400 `Pass either origin or all, not both`.
- `CalcDeliveryDto` + `@IsOptional() @IsEnum(Country) originCountry?: Country;` `country` → `@IsIn(DESTINATION_COUNTRIES)`.
- New `QuoteDeliveryDto { @IsString() @IsNotEmpty() addressId: string; @IsOptional() @IsEnum(DeliveryType) deliveryType?: DeliveryType }`.

New file `apps/api/src/modules/delivery/delivery.constants.ts` — the API's delivery-type iteration order, deliberately **not** in `packages/shared-types`:

```ts
import { DeliveryType } from '@zarify/shared-types';

/** Server-side quoting order. Never published on the wire. */
export const DELIVERY_TYPE_ORDER = [DeliveryType.TRUCK, DeliveryType.RAILWAY, DeliveryType.AIR] as const;
```

`DeliveryService.quote` (§3.5) and `ProductsService.deliveryEstimates` (§3.3) import it from here. Mobile keeps its own, differently ordered `DELIVERY_ORDER` (`apps/mobile/src/lib/delivery.ts:29`, AIR first) and never imports a shared one — see §2 and §7.6.

`delivery.service.ts` (`DeliveryModule` imports `CartModule`, `WarehousesModule`; exports `DeliveryService`):

```ts
findAll(query: QueryTariffsDto): Promise<DeliveryTariffDto[]>;           // orderBy originCountry, country, deliveryType
findOne(id: string): Promise<DeliveryTariffDto>;                         // UNCHANGED — exists today at delivery.service.ts L20-24
findTariffsFor(country: Country): Promise<DeliveryTariff[]>;             // all origins, all types for a destination (raw rows for the planner)
create(dto: CreateDeliveryTariffDto): Promise<DeliveryTariffDto>;
update(id: string, dto: UpdateDeliveryTariffDto): Promise<DeliveryTariffDto>;
remove(id: string): Promise<{ deleted: true }>;
calculate(dto: CalcDeliveryDto): Promise<DeliveryCalcResult>;
quote(userId: string, dto: QuoteDeliveryDto): Promise<DeliveryQuote>;
```

- `findAll`: build the `where` from the query, defaulting to the single legacy origin:

  ```ts
  async findAll(query: QueryTariffsDto): Promise<DeliveryTariffDto[]> {
    if (query.origin && query.all) {
      throw new BadRequestException('Pass either origin or all, not both');
    }
    const where: Prisma.DeliveryTariffWhereInput = query.all
      ? {}
      : { originCountry: query.origin ?? (await this.warehouses.getDefault()).country };
    const tariffs = await this.prisma.deliveryTariff.findMany({
      where,
      orderBy: [{ originCountry: 'asc' }, { country: 'asc' }, { deliveryType: 'asc' }],
    });
    return tariffs.map(toDeliveryTariffDto);
  }
  ```
- `create`: 1) `originCountry = dto.originCountry ?? (await warehouses.getDefault()).country`; 2) if both days given and `max < min` → 400 `transitDaysMax must be ≥ transitDaysMin`; 3) `deliveryTariff.create`; catch `P2002` → 409 `` `Tariff for ${originCountry} → ${dto.country} / ${dto.deliveryType} already exists` ``.
- `update`: 404 `Tariff not found`; days check as above against merged values.
- `calculate`: 1) `originCountry = dto.originCountry ?? default.country`; 2) `findUnique({ where: { originCountry_country_deliveryType: {...} } })` → 404 `` `No tariff found for ${originCountry} → ${dto.country} / ${dto.deliveryType}` ``; 3) formula unchanged (L70-90); result adds `originCountry, transitDaysMin, transitDaysMax`.
- `quote`: 1) `address = prisma.address.findFirst({ where: { id: dto.addressId, userId } })` → 404 `Address not found`; 2) `const { cart, lines } = await this.cartService.getCartForPlanner(userId)` — **the single source of `PlannerLine` (§3.6); never map `cart.items` here**, the wire `CartViewItem.product.warehouses` summary does not carry `isActive`/`sortOrder` — `lines.length === 0` → 400 `Cart is empty`; 3) `const tariffs = await this.findTariffsFor(address.country)` (raw Prisma rows); `const defaultWarehouse = toPlannerWarehouse(await this.warehouses.getDefault())` (`warehouses.mapper.ts`, §3.4 — `getDefault` returns a Prisma row whose `country` is `$Enums.Country`, `PlannerWarehouse.country` is the shared `Country`); 4) `types = dto.deliveryType ? [dto.deliveryType] : DELIVERY_TYPE_ORDER` (from `delivery.constants.ts`); 5) `results = types.map(type => planShipments({ lines, destination: address.country, deliveryType: type, tariffs: tariffs.filter(t => t.deliveryType === type).map(toPlannerTariff), defaultWarehouse }))` (`toPlannerTariff` from `delivery.mapper.ts`, defined below — the `Decimal → number` boundary); 6) return `toDeliveryQuote(address.country, dto.addressId, results)` (the mapper defined below — it is what strips `ratePerKg`/`ratePerM3`). Never throws for missing tariffs.

Controller: `GET /delivery/tariffs` (authenticated, `QueryTariffsDto` — no params ⇒ default origin only, see above), `POST /delivery/tariffs`, `PATCH /delivery/tariffs/:id`, `DELETE /delivery/tariffs/:id` (`@Roles(MANAGER, OWNER)`), `POST /delivery/calculate` (any authenticated; `@HttpCode(200)`), **new** `POST /delivery/quote` (any authenticated; `@HttpCode(200)`; `quote(user.sub, dto)`). The controller returns **only mapper output** for `/delivery/quote` — never the planner type, which carries per-kg/per-m³ rates that must not reach a buyer.

`delivery.mapper.ts`: `toDeliveryTariffDto` adds `originCountry, transitDaysMin, transitDaysMax`; `toDeliveryCalcResult` adds the same. Three **new** mappers strip the planner-internal rates (`PlannedShipment` carries `ratePerKg`/`ratePerM3`, `ShipmentQuote` must not), plus a fourth on the way **in** — `toPlannerTariff`, which converts a raw Prisma `DeliveryTariff` row (`ratePerKg`/`ratePerM3`/`fixedFee` are `Decimal`) into the planner's `PlannerTariff` (plain `number`s, §4.1). It is the **single** converter both `planShipments` callers use — `DeliveryService.quote` (§3.5) and `OrdersService.create` (§3.7) — so the two never disagree about the shape of `PlannerInput.tariffs`:

```ts
import type { DeliveryTariff } from '@prisma/client';
import type { Country } from '@zarify/shared-types';   // the SHARED enum — `t.originCountry` is Prisma's `$Enums.Country`
import type { PlannedShipment, PlannerResult, PlannerTariff } from './shipment-planner';

export function toPlannerTariff(t: DeliveryTariff): PlannerTariff {
  return {
    originCountry: t.originCountry as Country,
    ratePerKg: Number(t.ratePerKg),
    ratePerM3: Number(t.ratePerM3),
    fixedFee: Number(t.fixedFee),
    transitDaysMin: t.transitDaysMin,
    transitDaysMax: t.transitDaysMax,
  };
}

export function toShipmentQuote(p: PlannedShipment): ShipmentQuote {
  return {
    warehouse: p.warehouse,
    originCountry: p.originCountry,
    weightKg: p.weightKg,
    volumeM3: p.volumeM3,
    cost: p.cost,
    transitDaysMin: p.transitDaysMin,
    transitDaysMax: p.transitDaysMax,
    cartItemIds: p.cartItemIds,
    itemCount: p.itemCount,
    breakdown: p.breakdown,
  };   // ratePerKg / ratePerM3 deliberately absent
}

export function toDeliveryTypeQuote(r: PlannerResult): DeliveryTypeQuote {
  return r.available
    ? {
        deliveryType: r.deliveryType,
        available: true,
        totalCost: r.totalCost,
        shipments: r.shipments.map(toShipmentQuote),
        transitDaysMin: r.transitDaysMin,
        transitDaysMax: r.transitDaysMax,
      }
    : {
        deliveryType: r.deliveryType,
        available: false,
        reason: r.reason,
        unavailable: r.unavailable,
        shipments: r.shipments.map(toShipmentQuote),
      };
}

export function toDeliveryQuote(
  country: Country,
  addressId: string,
  results: PlannerResult[],
): DeliveryQuote {
  return { country, addressId, quotes: results.map(toDeliveryTypeQuote) };
}
```

New pure file `apps/api/src/modules/delivery/shipment-planner.ts` and `shipment-planner.spec.ts` — see §4.

Spec `delivery.service.spec.ts` (new, 11 cases): `findAll without query returns only the default warehouse origin`; `findAll with all true queries every origin`; `findAll with both origin and all throws BadRequestException`; `create without originCountry uses the default warehouse country`; `create maps P2002 to ConflictException`; `create rejects transitDaysMax below transitDaysMin`; `calculate without originCountry looks up the default origin`; `quote throws NotFoundException for an address of another user`; `quote throws BadRequestException on empty cart`; `quote returns one DeliveryTypeQuote per DELIVERY_TYPE_ORDER entry`; `quote never exposes ratePerKg or ratePerM3 on a shipment` (assert the returned shipment objects have no such keys — the mapper boundary of §3.5).

### 3.6 Cart — `apps/api/src/modules/cart/cart.service.ts`

- Replace the **nested product include literal at `cart.service.ts:20-27`** (the object inside `product: { … }` in `this.prisma.cartItem.findMany`, which today spells out `priceTiers`/`media take:1`/`subSubcategory`/`_count`) with the shared `PRODUCT_LIST_INCLUDE`, i.e. `product: { include: PRODUCT_LIST_INCLUDE },` — one media row is correct for cart rows. **Leave the sibling `variant: { include: { values: { include: { characteristic: true, characteristicValue: true } }, product: true } }` include at `cart.service.ts:29-34` untouched**: deleting it breaks `item.variant?.priceOverride` (L46-57), `item.variant?.weightKgOverride`/`volumeM3Override` (L60-69) and `toVariantItem(item.variant)` / `variantLabel` (L71-72) — every variant line would lose its override pricing and its label. There is no `CART_PRODUCT_INCLUDE` constant in the file today; this is a literal-to-constant replacement. `PRODUCT_LIST_INCLUDE` does carry a `warehouses: { include: { warehouse: … } }` join, but that one populates the wire `ProductListItem.warehouses`; `getCartForPlanner` deliberately runs a second, `select`-based query of its own (below) rather than reusing the `getCart` include, because it needs `warehouse.isActive`/`sortOrder`, which the wire `WarehouseSummary` drops.
- `CartViewItem` gains `weightKg`, `volumeM3` (per unit; already computed at L60-69).
- New `getCartForPlanner(userId)` — **the one and only producer of `PlannerLine`** (consumed by `DeliveryService.quote` §3.5 and `OrdersService.create` §3.7). It runs its own Prisma query rather than re-reading the wire `CartView`, because `ProductListItem.warehouses` is a `WarehouseSummary[]` (`{ id, name, country, city }`, already filtered to active rows) and the planner needs `isActive` + `sortOrder`:

  ```ts
  async getCartForPlanner(userId: string): Promise<{ cart: CartView; lines: PlannerLine[] }> {
    const cart = await this.getCart(userId);
    const rows = await this.prisma.cartItem.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },          // same order as getCart, so cartItemId ↔ line stays aligned
      select: {
        id: true,
        quantity: true,
        product: {
          select: {
            id: true,
            sku: true,
            name: true,
            warehouses: {                      // product_warehouses → warehouses
              include: {
                warehouse: {
                  select: { id: true, name: true, country: true, city: true, isActive: true, sortOrder: true },
                },
              },
            },
          },
        },
      },
    });
    const byCartItemId = new Map(cart.items.map((i) => [i.id, i]));
    const lines: PlannerLine[] = rows.map((row) => {
      const view = byCartItemId.get(row.id)!;   // per-unit weight/volume already resolved by getCart (variant override ?? product ?? 0)
      return {
        cartItemId: row.id,
        productId: row.product.id,
        sku: row.product.sku,
        name: row.product.name,
        quantity: row.quantity,
        weightKg: view.weightKg,
        volumeM3: view.volumeM3,
        warehouses: row.product.warehouses.map((pw) => ({
          id: pw.warehouse.id,
          name: pw.warehouse.name,
          country: pw.warehouse.country as Country,
          city: pw.warehouse.city,
          isActive: pw.warehouse.isActive,
          sortOrder: pw.warehouse.sortOrder,
        })),                                    // active AND inactive — the planner filters (§4.2 STEP 1)
      };
    });
    return { cart, lines };
  }
  ```

  No new endpoints and **no new constructor dependencies**, so `cart.service.spec.ts` keeps its provider list; it adds two cases: `getCart exposes per-unit weightKg and volumeM3 on each line` and `getCartForPlanner returns one line per cart item carrying every assigned warehouse including inactive ones`.

### 3.7 Orders — `apps/api/src/modules/orders/`

`dto/order.dto.ts`:
- `CreateOrderDto.country` → `@IsIn(DESTINATION_COUNTRIES)` (still required — unchanged for clients).
- `QueryOrdersDto` + `@IsOptional() @IsString() warehouseId?: string;` + `@IsOptional() @IsEnum(ShipmentStatus) shipmentStatus?: ShipmentStatus;`
- New `UpdateShipmentDto` — the two nullable fields carry a **three-state contract** that must be spelled out, because `ShipmentsService.updateShipment` branches on `!== undefined`:

  ```ts
  export class UpdateShipmentDto {
    @ApiPropertyOptional({ enum: ShipmentStatus })
    @IsOptional() @IsEnum(ShipmentStatus)
    status?: ShipmentStatus;

    @ApiPropertyOptional({ nullable: true, description: 'null clears the tracking number; omit the key to leave it unchanged' })
    @IsOptional() @IsString() @MaxLength(64)
    trackingNumber?: string | null;

    @ApiPropertyOptional({ nullable: true, description: 'null clears the carrier; omit the key to leave it unchanged' })
    @IsOptional() @IsString() @MaxLength(64)
    carrier?: string | null;
  }
  ```

  **`null` clears the value; an omitted key (`undefined`) leaves it unchanged; a string sets it.** `@IsOptional()` is what makes `null` legal: class-validator 0.14's implementation (`node_modules/class-validator/cjs/decorator/common/IsOptional.js` L20) skips **every** validator on the property when the value is `null` *or* `undefined`, so `{ trackingNumber: null }` reaches the service untouched while `{ trackingNumber: 123 }` still 400s on `@IsString()`. Do not "fix" this by dropping `@IsOptional()` or by adding `@ValidateIf` — the first breaks the clear path, the second is redundant.

Also `CreateAddressDto`/`UpdateAddressDto` (`apps/api/src/modules/addresses/dto/`): `country` → `@IsIn(DESTINATION_COUNTRIES)`. Because this starts rejecting `CN`, the clients that build their country lists from the full `Country` enum must switch to `DESTINATION_COUNTRIES` in the same PR (§6, §7.1 — web `AddressMapForm.tsx`, mobile `checkout/address.tsx`, `checkout/delivery.tsx`, `checkout/confirm.tsx`, `profile/addresses.tsx`).

`orders.includes.ts`:
- `ORDER_ITEMS_INCLUDE.items.include.shipment = { select: { id: true, warehouseId: true, warehouseName: true } }`.
- Both `ORDER_LIST_INCLUDE` and `ORDER_DETAIL_INCLUDE` add `shipments: { orderBy: { sortOrder: 'asc' }, include: { warehouse: { select: { id: true, name: true, country: true, city: true } }, items: { select: { id: true } } } }`.

`orders.mapper.ts`: **first replace the two hand-written row types** — `OrderListRow` (`orders.mapper.ts:19-30`) and `OrderDetailRow` (`orders.mapper.ts:33-44`), both of which spell the include shape out a second time — with `type OrderListRow = Prisma.OrderGetPayload<{ include: typeof ORDER_LIST_INCLUDE }>;` and `type OrderDetailRow = Prisma.OrderGetPayload<{ include: typeof ORDER_DETAIL_INCLUDE }>;` (import both constants from `orders.includes.ts`). Without this the new `shipments` include has to be typed twice and the mapper silently loses the field. Then: `toOrderItemView` + `shipmentId: i.shipment?.id ?? null, warehouseId: i.shipment?.warehouseId ?? null, warehouseName: i.shipment?.warehouseName ?? null`; `toOrderListItem` + `warehouses` (distinct `toWarehouseSummary(s.warehouse)` by id), `shipmentsCount: o.shipments.length`; `toOrderDetail` + `shipments: o.shipments.map(toShipmentView)` (`itemIds: s.items.map(i => i.id)`).

`orders.service.ts` `create(userId, dto)` — replace L31-108 with:
1. `address = prisma.address.findFirst({ where: { id: dto.addressId, userId } })` → 404 `Address not found`.
2. `destination = address.country`; if `dto.country !== destination` → `this.logger.warn(...)` and continue with `destination` (never 400).
3. `const { cart, lines } = await this.cartService.getCartForPlanner(userId)` (§3.6 — the same single `PlannerLine` producer `DeliveryService.quote` uses); `lines.length === 0` → 400 `Cart is empty`.
4. `const tariffs = (await this.delivery.findTariffsFor(destination)).filter(t => t.deliveryType === dto.deliveryType).map(toPlannerTariff);` — the **same** converter `DeliveryService.quote` uses (`delivery.mapper.ts`, §3.5); `findTariffsFor` returns raw rows whose `ratePerKg`/`ratePerM3`/`fixedFee` are `Decimal`, `PlannerTariff` declares them as `number`, so passing the rows through unmapped does not type-check. `const defaultWarehouse = toPlannerWarehouse(await this.warehouses.getDefault());` (`warehouses.mapper.ts`, §3.4).
5. `const quote = planShipments({ lines, destination, deliveryType: dto.deliveryType, tariffs, defaultWarehouse })`. **Narrow on the discriminant, never on a truthiness check** — `quote` is the `PlannerResult` union of §4.1:

   ```ts
   if (quote.available !== true) {
     throw new BadRequestException(
       quote.reason === 'EMPTY_CART'
         ? 'Cart is empty'
         : `Delivery type ${dto.deliveryType} is not available for: ${quote.unavailable.map((u) => u.sku).join(', ')}`,
     );
   }
   // from here TypeScript knows quote.totalCost is `number`, not `number | null`
   ```
6. `subtotal = new Decimal(cart.subtotal)`, `deliveryCost = new Decimal(quote.totalCost)` (no `!` assertion — step 5 narrowed it), `total = subtotal.add(deliveryCost)`.
7. Existing P2002 retry loop; inside `$transaction(async tx => …)`: a) `shipmentIds = quote.shipments.map(() => randomUUID())`; `shipmentIdByCartItemId = new Map(quote.shipments.flatMap((s, i) => s.cartItemIds.map(cid => [cid, shipmentIds[i]])))`; b) `created = tx.order.create({ data: { orderNumber, userId, addressId: dto.addressId, status: NEW, country: destination, deliveryType: dto.deliveryType, subtotal, deliveryCost, total, trackingNumber: null, shipments: { create: quote.shipments.map((s, i) => ({ id: shipmentIds[i], warehouseId: s.warehouse.id, warehouseName: s.warehouse.name, originCountry: s.originCountry, destinationCountry: destination, deliveryType: dto.deliveryType, weightKg: s.weightKg, volumeM3: s.volumeM3, ratePerKg: s.ratePerKg, ratePerM3: s.ratePerM3, fixedFee: s.breakdown.fixedFee, appliedCost: s.breakdown.appliedCost, deliveryCost: s.cost, transitDaysMin: s.transitDaysMin, transitDaysMax: s.transitDaysMax, sortOrder: i })) } }, select: { id: true } })` (items are NO LONGER nested); c) `tx.orderItem.createMany({ data: cart.items.map(item => ({ orderId: created.id, shipmentId: shipmentIdByCartItemId.get(item.id) ?? null, productId, variantId, name, sku, variantLabel, quantity, unitPrice, total })) })` — snapshot fields exactly as today; d) `tx.cartItem.deleteMany({ where: { userId } })`; e) `return tx.order.findUniqueOrThrow({ where: { id: created.id }, include: ORDER_DETAIL_INCLUDE })` → `toOrderDetail`.
8. Notifications exactly as today; the manager body appends `` ` (отправлений: ${n})` `` when `n > 1`.

The planner's `PlannedShipment` carries `ratePerKg/ratePerM3` (Decimal-safe numbers) on top of the wire `ShipmentQuote`, because `OrdersService.create` snapshots them onto the `Shipment` row (step 7b). They are **never** exposed on the wire: `delivery.mapper.ts`'s `toShipmentQuote` / `toDeliveryTypeQuote` / `toDeliveryQuote` (§3.5) are the only path from `PlannerResult` to a response, and they list the wire fields explicitly.

`findAll`: build **one** `some` clause from both query fields — reading `where.shipments?.some` back out does not compose and does not type-check (`Prisma.ShipmentListRelationFilter['some']` is not narrowed after assignment). The existing `const where = role === Role.BUYER ? { userId } : {};` at `orders.service.ts:160` must also be annotated so the new property is assignable:

```ts
const where: Prisma.OrderWhereInput = role === Role.BUYER ? { userId } : {};

const shipmentFilter: Prisma.ShipmentWhereInput = {
  ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
  ...(query.shipmentStatus ? { status: query.shipmentStatus } : {}),
};
if (Object.keys(shipmentFilter).length > 0) {
  where.shipments = { some: shipmentFilter };
}
```

The `userId` clause for buyers stays where it is and is ANDed with the shipment filter by Prisma.

`updateStatus` (existing): after the order update, if `dto.trackingNumber` and the order has exactly one shipment → `shipment.update({ trackingNumber })`; if `dto.status ∈ {SHIPPED, DELIVERED, CANCELLED}` → `shipment.updateMany({ where: { orderId, status: { notIn: ['DELIVERED','CANCELLED'] } }, data: { status, ...(SHIPPED && { shippedAt: now }), ...(DELIVERED && { deliveredAt: now }) } })`. Never errors for multi-shipment tracking (written to the order only).

**Notifications mapper**: `apps/api/src/modules/notifications/notifications.mapper.ts` — extend `const KNOWN_TYPES = ['order_status', 'new_order', 'new_message', 'shipment_status'] as const;`. Without this, `narrowType` silently rewrites every shipment notification to `'order_status'` and the widened `NotificationItem['type']` union stops matching `KnownType`. Add one spec assertion (new `notifications.mapper.spec.ts`, or a case in the existing notifications spec): `toNotificationItem keeps the shipment_status type`.

New provider `apps/api/src/modules/orders/shipments.service.ts` (+ `shipments.service.spec.ts`), registered in `OrdersModule.providers`:

```ts
@Injectable()
export class ShipmentsService {
  constructor(private readonly prisma: PrismaService, private readonly notifications: NotificationsService) {}
  updateShipment(orderId: string, shipmentId: string, dto: UpdateShipmentDto): Promise<OrderDetail>;
  static rollUp(orderStatus: OrderStatus, shipmentStatuses: ShipmentStatus[]): OrderStatus | null;  // pure, exported for tests
}
```

`updateShipment` steps: 1) `order = findUnique({ where: { id: orderId }, include: { shipments: true } })` → 404 `Order not found`; 2) `shipment = order.shipments.find(s => s.id === shipmentId)` → 404 `Shipment not found`; 3) `$transaction(async tx => { … })`: a) `tx.shipment.update({ where: { id }, data: { ...(dto.status && { status }), ...(dto.trackingNumber !== undefined && { trackingNumber }), ...(dto.carrier !== undefined && { carrier }), ...(dto.status === SHIPPED && !shipment.shippedAt && { shippedAt: now }), ...(dto.status === DELIVERED && !shipment.deliveredAt && { deliveredAt: now }) } })`; b) if `order.shipments.length === 1 && dto.trackingNumber !== undefined` → `tx.order.update({ data: { trackingNumber } })`; c) `next = rollUp(order.status, statusesAfterUpdate)`; if `next` → `tx.order.update({ data: { status: next } })`. `rollUp`: returns null unless `orderStatus ∈ {PAID, PROCESSING, SHIPPED}`; all `DELIVERED` → `DELIVERED` (unless already); else all ∈ `{SHIPPED, DELIVERED}` → `SHIPPED` (unless already SHIPPED); `CANCELLED` shipments never change the order; never downgrades. 4) post-commit `notifications.create(order.userId, { type: 'shipment_status', title: 'Статус отправления', body: `Отправление со склада ${warehouseName}: ${status}`, metadata: { orderId, shipmentId, status, trackingNumber, warehouseName, titleKey: 'notifications.shipmentStatusTitle' } })` only when `dto.status` changed; 5) return `toOrderDetail(findUniqueOrThrow(... ORDER_DETAIL_INCLUDE))`.

The `!== undefined` guards in 3a/3b are exactly what implements the three-state contract of `UpdateShipmentDto`: `null` passes the guard and is written through as `null` (clearing the column), an omitted key does not and the column is left alone.

Route in `orders.controller.ts`: `@Patch(':id/shipments/:shipmentId') @Roles(Role.MANAGER, Role.OWNER)` → `shipmentsService.updateShipment(id, shipmentId, dto)` → `OrderDetail`.

Specs:
- `orders.service.spec.ts` (new; prisma mock with `$transaction` passthrough, `address.findFirst`, `order.create/findUniqueOrThrow`, `orderItem.createMany`, `cartItem.deleteMany`, `user.findMany`; `CartService`, `DeliveryService`, `WarehousesService`, `NotificationsService` mocked): `single default warehouse creates exactly one shipment whose cost equals the legacy calculate formula`; `order.deliveryCost equals the sum of shipment costs and total equals subtotal plus deliveryCost`; `dto.country differing from the address is overridden by the address country`; `every order item receives the shipmentId of its planned shipment`; `unavailable delivery type throws BadRequestException listing SKUs`; `empty cart throws BadRequestException`.
- `shipments.service.spec.ts`: `rollUp returns DELIVERED when every shipment is delivered on a PAID order`; `rollUp returns SHIPPED when every shipment is shipped or delivered`; `rollUp returns null for a NEW order`; `rollUp never downgrades a DELIVERED order`; `cancelled shipment leaves the order status untouched`; `tracking number is mirrored to the order only for single-shipment orders`; `a null trackingNumber clears the stored value` (assert `shipment.update` was called with `data.trackingNumber === null`); `an omitted trackingNumber leaves the stored value unchanged` (assert `'trackingNumber' in data === false`).

### 3.8 Users / Dashboard

- `users.service.ts` `GET /users/:id/detail`: include `_count: { select: { favorites: true } }` → `favoritesCount`.
- `dashboard.service.ts`: `topLiked = prisma.favorite.groupBy({ by: ['productId'], _count: { productId: true }, orderBy: { _count: { productId: 'desc' } }, take: 5 })` + `product.findMany({ where: { id: { in } }, select: { id, name } })` → `[{ productId, name, likesCount }]` in `dashboard.mapper.ts`.

### 3.9 App wiring

`app.module.ts`: append under `// Sprint 5: Favorites & Warehouses` → `FavoritesModule, WarehousesModule`. `main.ts`: `.addTag('favorites', 'Buyer favorites')`, `.addTag('warehouses', 'Warehouse management')`.

### 3.10 E2E (`apps/api/test/`, run against `docker-compose.test.yml`; not in CI)

Rules for **both** specs (the `health.e2e-spec.ts` template does not cover them):

- The global ValidationPipe lives in `main.ts` only (L15-22), so `createNestApplication()` alone gives an app with **no** validation, no whitelist and no query transformation — `page`/`pageSize` arrive as strings and no 400-validation expectation can pass. **Extract it; there is no alternative branch.** In `apps/api/src/main.ts`, replace the inline `app.useGlobalPipes(...)` block with an exported function and call it from `bootstrap()`:

  ```ts
  // apps/api/src/main.ts
  export function configureApp(app: INestApplication): void {
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
  }

  async function bootstrap() {
    const app = await NestFactory.create(AppModule, { bufferLogs: true });
    app.useLogger(app.get(Logger));
    configureApp(app);          // was the inline useGlobalPipes block
    app.enableCors({ /* unchanged */ });
    // …Swagger + listen unchanged…
  }
  ```

  `configureApp` owns **global request-pipeline wiring only** (today: the pipe). CORS, Swagger and the Pino logger stay in `bootstrap()` — an e2e app needs none of them. Both specs then do:

  ```ts
  import { configureApp } from '../src/main';
  // …
  app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  ```

  Any future global pipe/interceptor/filter goes into `configureApp`, so the e2e apps never drift from production again.
- The test DB runs `prisma migrate deploy` only (no seed): every row a spec reads must be created by that spec.
- `wh-default` **already exists** (inserted by migration `20260911120000` with `is_default = true`) and `warehouses_single_default_idx` rejects a second default row — always `prisma.warehouse.upsert({ where: { id: 'wh-default' }, … })`, never `create`.
- Use a per-run unique buyer email (`buyer+${Date.now()}@e2e.test`) and delete everything the spec created in `afterAll` (orders → shipments cascade, order items, cart items, favorites, products/categories, tariffs, `wh-tr`, the buyer) so the tmpfs DB can be reused across runs.

Specs:
- `test/favorites.e2e-spec.ts`: `beforeAll` creates a category → subcategory → sub-subcategory → one product (small local `seedProduct()` helper in `test/helpers/seed.ts`, reused by the other spec) and registers a buyer. Then: `PUT /favorites/:id` 200 with `likesCount 1` → second PUT still 1 → `GET /favorites` lists it → `GET /favorites/ids` contains it → `POST /favorites/sync { add: [x, 'nope'], remove: [x] }` returns ids containing `x` → `POST /favorites/sync { add: [], remove: [], bogus: 1 }` → 400 (proves the pipe is wired) → `DELETE` → list empty → `GET /favorites` without token 401. `afterAll` deletes favorites, product and category chain, buyer.
- `test/orders-split.e2e-spec.ts`: `beforeAll` — `upsert` `wh-default` (CN, `isDefault: true`), `create` `wh-tr` (TR, `isDefault: false`); tariffs `CN→RU TRUCK` and `TR→RU TRUCK` **created by the spec with the exact rates its assertions use** (no dependency on the seed), deliberately no `TR→RU RAILWAY`; product A (no assignment), product B (assigned `wh-tr`) via the same helper; buyer with an RU address. Flow: add both to cart → `POST /delivery/quote` → `quotes` has TRUCK available with 2 shipments and RAILWAY `available:false` with B's sku in `unavailable` → `POST /orders { deliveryType: RAILWAY }` 400 → `POST /orders { deliveryType: TRUCK }` 201 with `shipments.length === 2`, `deliveryCost === Σ shipment costs`, every item has a `shipmentId` → `PATCH /orders/:id/shipments/:sid { status: SHIPPED }` as manager → 200; after both shipped and order PAID → order status SHIPPED. `afterAll` deletes the order, products, categories, tariffs, `wh-tr`, addresses and users it created.

---

## 4. Delivery calculation with warehouses

### 4.1 Location and signature

`apps/api/src/modules/delivery/shipment-planner.ts` — pure module (no Prisma, no Nest). Money is handled with `Decimal` from `@prisma/client/runtime/library` and rounded to 2 dp at the shipment boundary, exactly like `DeliveryService.calculate`.

```ts
export interface PlannerWarehouse { id: string; name: string; country: Country; city: string; isActive: boolean; sortOrder: number }
export interface PlannerLine { cartItemId: string; productId: string; sku: string; name: string; quantity: number; weightKg: number; volumeM3: number; warehouses: PlannerWarehouse[] }
export interface PlannerTariff { originCountry: Country; ratePerKg: number; ratePerM3: number; fixedFee: number; transitDaysMin: number | null; transitDaysMax: number | null }
export interface PlannerInput { lines: PlannerLine[]; destination: Country; deliveryType: DeliveryType; tariffs: PlannerTariff[]; defaultWarehouse: PlannerWarehouse }
export type PlannedShipment = ShipmentQuote & { ratePerKg: number; ratePerM3: number };
// Mirrors the DeliveryTypeQuote union of §2 (same `available` discriminant) but carries
// PlannedShipment, i.e. the wire shape PLUS ratePerKg/ratePerM3, which delivery.mapper.ts
// strips via toShipmentQuote (§3.5). `Omit<DeliveryTypeQuote, 'shipments'>` cannot be used:
// Omit collapses a union into a single non-discriminating object type.
export type PlannerResult =
  | {
      deliveryType: DeliveryType; available: true; totalCost: number;
      transitDaysMin: number | null; transitDaysMax: number | null; shipments: PlannedShipment[];
    }
  | {
      deliveryType: DeliveryType; available: false;
      reason: 'NO_TARIFF' | 'EMPTY_CART';
      unavailable: UnavailableLine[]; shipments: PlannedShipment[];
    };
export function planShipments(input: PlannerInput): PlannerResult;
```

**`PlannerLine.warehouses` has exactly one source: `CartService.getCartForPlanner(userId)` (§3.6).** It is built from the joined `product_warehouses → warehouses` rows, never from the wire `ProductListItem.warehouses` summary (which carries only `{ id, name, country, city }` and is already filtered to active warehouses, so the planner could not apply its own `isActive`/`sortOrder` rules). Both `DeliveryService.quote` (§3.5) and `OrdersService.create` (§3.7) obtain their lines from that one method.

`tariffs` = all rows for `(country = destination, deliveryType)` across every origin — the caller loads them once via the `(country, delivery_type)` index. **Neither `PlannerTariff` nor `PlannerWarehouse` is a Prisma row**: `ratePerKg`/`ratePerM3`/`fixedFee` are plain `number`s (the rows carry `Decimal`) and `country`/`originCountry` are the shared-types `Country` (the rows carry `$Enums.Country`). Both callers convert at the boundary with the two shared mappers — `toPlannerTariff` (`delivery.mapper.ts`, §3.5) and `toPlannerWarehouse` (`warehouses.mapper.ts`, §3.4) — and neither ever passes a raw row into `planShipments`.

### 4.2 Algorithm

```
tariffByOrigin = Map(tariffs by originCountry)
unavailable = []
candidatesByLine = []

STEP 1 — candidate origins per line
for each line (cart order):
  candidates = line.warehouses.filter(w => w.isActive)
  if candidates is empty: candidates = [defaultWarehouse]
  eligible = candidates.filter(w => tariffByOrigin.has(w.country))       // availability filtered FIRST
  if eligible is empty:
    unavailable.push({ productId, sku, name, warehouseName: candidates[0].name, originCountry: candidates[0].country })
    continue                                                              // never throw, never switch type
  candidatesByLine.push({ line, eligible })

STEP 2 — one warehouse per line, deterministic two-pass
used = Set()
Pass A: for lines with eligible.length === 1: chosen = eligible[0]; used.add(chosen.id)
Pass B: for remaining lines in cart order:
  r1 = eligible.filter(w => used.has(w.id));      if r1.length === 1 → chosen = r1[0]
  else pool = r1.length > 1 ? r1 : eligible
       sort pool by (sortOrder asc, name asc);      chosen = pool[0]
  used.add(chosen.id)

STEP 3 — group by chosen warehouse → shipments
groups ordered by (warehouse.sortOrder, name); sortOrder = index
for each group:
  W = Σ line.weightKg × qty  (Decimal, 3 dp);  V = Σ line.volumeM3 × qty  (Decimal, 4 dp)
  t = tariffByOrigin.get(warehouse.country)
  weightCost = W × t.ratePerKg; volumeCost = V × t.ratePerM3
  appliedCost = weightCost >= volumeCost ? 'weight' : 'volume'
  cost = round2(max(weightCost, volumeCost) + t.fixedFee)                 // fixed fee ONCE PER SHIPMENT
  shipment = { warehouse summary, originCountry: warehouse.country, weightKg: W, volumeM3: V, cost,
               transitDaysMin/Max: t.*, cartItemIds, itemCount, ratePerKg, ratePerM3,
               breakdown: { weightCost, volumeCost, appliedCost, fixedFee } }

STEP 4 — totals (the two branches of the PlannerResult union of §4.1)
if lines.length === 0:
  return { deliveryType, available: false, reason: 'EMPTY_CART', unavailable: [], shipments: [] }
if unavailable.length > 0:
  return { deliveryType, available: false, reason: 'NO_TARIFF', unavailable, shipments }
transitDaysMin = min over shipments (null if any is null); transitDaysMax = max (null if any is null)
return { deliveryType, available: true, totalCost: Σ shipment.cost, transitDaysMin, transitDaysMax, shipments }
```

### 4.3 Worked example (uses the real seeded tariffs of §1.7 — reproduces against the dev DB after `npm run db:seed`)

Tariffs for destination RU, type TRUCK: `CN→RU` ratePerKg **50**, ratePerM3 **3000**, fixedFee **5000**, days 10–20; `TR→RU` ratePerKg **45**, ratePerM3 **2700**, fixedFee **2500**, days 5–9. RAILWAY: only `CN→RU` (ratePerKg **35**, ratePerM3 **2000**, fixedFee **3000**, days 18–25) — there is deliberately no `TR→RU RAILWAY` row.

Cart: line 1 product A (no assignment → default CN), qty 100, 0.5 kg, 0.002 m³; line 2 product B (assigned `wh-istanbul`, TR, sortOrder 10), qty 20, 2 kg, 0.010 m³.

TRUCK: shipment CN: W = 50 kg, V = 0.2 m³ → weightCost 50 × 50 = 2500, volumeCost 0.2 × 3000 = 600 → weight → cost = 2500 + 5000 = **7500.00**; shipment TR: W = 40 kg, V = 0.2 m³ → weightCost 40 × 45 = 1800, volumeCost 0.2 × 2700 = 540 → weight → cost = 1800 + 2500 = **4300.00**; `totalCost = 11800.00`, days 5–20, `available: true`, 2 shipments.

RAILWAY: line 2 has no TR→RU tariff → `available: false`, `reason: 'NO_TARIFF'`, `unavailable: [{ sku: 'ZS-0041', warehouseName: 'Склад Стамбул', originCountry: 'TR' }]` (no `totalCost` field at all on this branch of the union), shipments = [CN shipment for line 1 only: weightCost 50 × 35 = 1750, volumeCost 0.2 × 2000 = 400 → weight → cost = 1750 + 3000 = **4750.00**].

Legacy comparison: with a single default warehouse the planner yields one shipment with `cost == calculate(...)` — e.g. a cart of only line 1 by TRUCK → 7500.00 both ways.

Consolidation: product C assigned to both CN (sortOrder 0) and TR (sortOrder 10) in a cart with product B (TR only): pass A fixes B → TR ∈ used; pass B for C: r1 = [TR] → C ships from TR despite CN's lower sortOrder (one fixed fee instead of two).

Note on fixtures: `shipment-planner.spec.ts` uses its own small synthetic tariffs (it is a pure unit test and must not depend on seed data), while `orders-split.e2e-spec.ts` creates the exact tariff rows its assertions expect (§3.10). Only this section and the manual checkpoints 2.2/2.4 use the seeded numbers above.

### 4.4 Fallbacks and edge cases

(a) product assigned to two countries, tariff only for one → the tariff'd one wins regardless of sortOrder; (b) all assigned warehouses inactive → default warehouse; (c) default warehouse country lacks a tariff for (dest, type) → that type unavailable; `POST /orders` with it → 400 with SKUs; (d) product reassigned between quote and order → the order recomputes; clients re-quote right before placing; (e) weight and volume both 0 → shipment cost = fixedFee; (f) empty cart → 400 `Cart is empty` at quote and order; (g) old mobile builds still call `POST /delivery/calculate` (single-origin; origin = `originCountry ?? default.country`) — the server always charges the planner result.

### 4.5 What the order stores

`Order`: `country = address.country`, `deliveryType`, `subtotal`, `deliveryCost = totalCost`, `total = subtotal + deliveryCost`, `trackingNumber = null`. One `Shipment` per planned group with `warehouseId`, snapshots `warehouseName/originCountry/destinationCountry`, `deliveryType`, `weightKg/volumeM3`, tariff snapshot `ratePerKg/ratePerM3/fixedFee/appliedCost`, `deliveryCost`, `transitDaysMin/Max`, `status PENDING`, `sortOrder`. Every `OrderItem.shipmentId` from the `cartItemId → shipmentId` map. Later tariff/warehouse edits never change a historical order.

### 4.6 Tests — `shipment-planner.spec.ts` (AAA, `test('…')` sentences)

1. `single default warehouse produces one shipment whose cost equals the legacy calculate formula`
2. `two warehouses produce two shipments and the fixed fee is charged twice`
3. `consolidation prefers an already-used warehouse over a lower sortOrder`
4. `tariff availability beats sortOrder and consolidation`
5. `a product without assignments ships from the default warehouse`
6. `a product whose assigned warehouses are all inactive falls back to the default warehouse`
7. `an unresolvable line yields available false with its sku listed and does not throw`
8. `grouping differs per delivery type when only one origin has a RAILWAY tariff`
9. `totals sum shipment costs and transit days take the min and max across shipments`
10. `zero weight and volume charge only the fixed fee`
11. `shipments are ordered by warehouse sortOrder then name with sequential sortOrder`
12. `an empty line list returns available false with reason EMPTY_CART` (the `available: false` branch of the union — `totalCost` does not exist on it, so a consumer cannot read a misleading 0)

---

## 5. Admin (`apps/admin/src`)

### 5.1 Shared changes

- `theme/index.ts`: `COUNTRY_CONFIG` gains `CN: { label: 'Китай', flag: '🇨🇳' }`; every `Record<Country, …>` compiles (`tsc --noEmit`).
- `lib/i18n.tsx`: add the keys of §5.9 to **en, ru, tr**.
- `components/layout/Sidebar.tsx` `menuItems`: `{ key: '/warehouses', icon: <InboxOutlined />, label: t('nav.warehouses') }` right after `/delivery` (MANAGER and OWNER).

### 5.2 `app/(dashboard)/warehouses/page.tsx` (new; clone of `banners/page.tsx`)

- Fetch `apiGet<WarehouseItem[]>('/warehouses', { includeInactive: true })`.
- Table columns: name (bold; gold `Tag` `t('warehouses.default')` when `isDefault`; grey `Tag` `t('warehouses.inactive')` when `!isActive`); country (`COUNTRY_CONFIG[c].flag + label`); address (`[city, [street, building].filter(Boolean).join(' '), zipCode].filter(Boolean).join(', ')`); contact (`contactName` + `formatPhone(phone)`); productsCount (link → `/products?warehouseId=<id>`); sortOrder; actions: edit; "make default" `Button size="small"` (hidden on the default) → `apiPatch('/warehouses/:id', { isDefault: true })`; delete `Popconfirm` (disabled + tooltip when `isDefault`; description `t('warehouses.deleteFallbackHint')`); a 409 is shown verbatim via `message.error(err.response.data.message)`.
- Modal `Form` fields: `name` (required), `country` (`Select` over `ORIGIN_COUNTRIES`, required), `city` (required), `street`, `building`, `zipCode`, `contactName`, `phone`, `latitude`/`longitude` (`InputNumber` pair, min/max ±90/±180), `isActive` (`Switch`, default true), `sortOrder` (`InputNumber` min 0, default 0). Submit: `apiPost('/warehouses', values)` / `apiPatch('/warehouses/:id', values)`; messages `warehouses.created|updated|deleted|loadError|saveError|deleteError`.
- This page does not read query params, so no Suspense wrapper is needed here.

### 5.3 `components/products/ProductForm.tsx`

- Mount effect (L106-109): `apiGet<WarehouseItem[]>('/warehouses').then(setWarehouses).catch(() => {})`.
- `form.setFieldsValue` (L119-131): `warehouseIds: product?.warehouses?.map(w => w.id) ?? []`.
- After the keywords `Form.Item` (L386-388): `<Form.Item name="warehouseIds" label={t('products.warehouses')}><Select mode="multiple" allowClear maxTagCount="responsive" placeholder={t('products.warehousesDefaultHint')} options={warehouses.filter(w => w.isActive || selected.includes(w.id)).map(w => ({ value: w.id, label: `${w.name} · ${w.country}` }))} /></Form.Item>` where `selected = Form.useWatch('warehouseIds', form) ?? []`. Payload spreads `rest` so `warehouseIds` flows unchanged.

### 5.4 `app/(dashboard)/products/page.tsx`

- Local `ProductListItem` (L20-35) + `likesCount: number; warehouses: WarehouseSummary[]`.
- Two columns after 'Вариантов' (L271-279): `{ title: t('products.likes'), key: 'likesCount', dataIndex: 'likesCount', width: 80, align: 'right', sorter: true, sortOrder: sortField === 'likesCount' ? sortDir : null, render: (v: number) => <span><HeartFilled style={{ color: 'var(--brand-primary)' }} /> {v}</span> }` and `{ title: t('products.warehouses'), key: 'warehouses', width: 160, render: (_, r) => r.warehouses.length ? r.warehouses.map(w => <Tag key={w.id}>{w.name}</Tag>) : <Tag>{t('products.defaultWarehouseTag')}</Tag> }`.
- `VariantRow` (L178-207): add `<span style={{ width: 80, flexShrink: 0 }} />` and `<span style={{ width: 160, flexShrink: 0 }} />` after the 'Вариантов' spacer.
- Toolbar: `Select allowClear placeholder={t('products.filterWarehouse')}` with options from `/warehouses` plus `{ value: 'default', label: t('products.defaultWarehouseOnly') }`; state `warehouseId` passed with the existing params (L80-82); initial value from `useSearchParams().get('warehouseId')` (the warehouses page links here with that param).
- **Suspense (required by Next 15)**: rename the current default export to `function ProductsPageInner()` — it keeps all the state, the `useSearchParams()` call and the JSX — and add at the bottom:
  ```tsx
  export default function ProductsPage() {
    return (
      <Suspense fallback={null}>
        <ProductsPageInner />
      </Suspense>
    );
  }
  ```
  Without the boundary `npm run admin:build` fails with "useSearchParams() should be wrapped in a suspense boundary". (Alternative, if the wrapper is unwanted: drop the hook and read `new URLSearchParams(window.location.search).get('warehouseId')` inside a mount `useEffect`.)

### 5.5 `app/(dashboard)/delivery/page.tsx`

- **The tariff fetch at `delivery/page.tsx:38` must opt into the full matrix**: `apiGet<Tariff[]>('/delivery/tariffs', { all: true })`. Without `all=true` the endpoint now returns only the default warehouse's origin (the backward-compatibility default of §3.5) and every non-default origin tab would render empty.
- Wrap the matrix (L81-133) in antd `Tabs`; tab keys = distinct `originCountry` of loaded tariffs ∪ countries of active warehouses (`apiGet<WarehouseItem[]>('/warehouses')`); "+ origin" `Dropdown` lists `ORIGIN_COUNTRIES` not yet present and adds an empty tab.
- `getTariff(origin, country, type)` replaces `getTariff(country, type)` (L49-50); columns = `DESTINATION_COUNTRIES`.
- Cell: rate/kg, rate/m³, fee (as today) + muted second line `{min}–{max} дн.` (or `—`).
- Edit modal (L122-147): + `transitDaysMin`, `transitDaysMax` `InputNumber` (0..180) with a rule `max ≥ min` (`t('delivery.daysInvalid')`); create posts `originCountry` = active tab; PATCH sends only rates/fee/days.

### 5.6 `app/(dashboard)/orders/page.tsx`

- `AdminFilters`/`EMPTY_FILTERS` (L35-50) + `warehouseIds: string[]`; filter `Space` (L505-564) adds `<Select mode="multiple" size="small" allowClear maxTagCount="responsive" placeholder={t('orders.filter.allWarehouses')} options={warehouses.map(w => ({ value: w.id, label: w.name }))} />`.
- `filtered` useMemo (L139-153): `if (filters.warehouseIds.length && !o.warehouses.some(w => filters.warehouseIds.includes(w.id))) return false;`.
- Main table column `t('orders.warehouse')` (width 160): `o.warehouses.map(w => <Tag key={w.id}>{w.name}</Tag>)` + `<Tag color="gold">{t('orders.shipmentsCount').replace('{n}', String(o.shipmentsCount))}</Tag>` when `shipmentsCount > 1`.
- `itemCols` (L256-290) + `{ title: t('orders.warehouse'), dataIndex: 'warehouseName', width: 140, render: (v: string | null) => v ?? '—' }`.

### 5.7 `app/(dashboard)/orders/[id]/page.tsx`

- After the Delivery card (ends L515): `<Card size="small" title={t('orders.shipments.title')}>` with a `Table` over `order.shipments`: warehouse (`name` + `COUNTRY_CONFIG[originCountry].flag → COUNTRY_CONFIG[destinationCountry].flag`), status `Select` over `ShipmentStatus` (`t('shipmentStatus.X')`, on change `apiPatch('/orders/:id/shipments/:sid', { status })`), items (`itemIds.length`), weight/volume (`weightKg === 0 && volumeM3 === 0 ? t('orders.shipments.legacy') : …`), `deliveryCost` (formatRub), transit `{min}–{max} дн.`, tracking `Input` + carrier `Input` + save icon `Button` (PATCH `{ trackingNumber, carrier }`), shippedAt/deliveredAt. Every PATCH → `setOrder(await apiGet<OrderDetail>('/orders/' + id))` (same as `changeStatus` L100-111); `message.success(t('orders.shipments.updated'))` / `message.error(t('orders.shipments.updateError'))`. Summary row Σ `deliveryCost`.
- Delivery card `trackingNumber` input (L505-509) rendered only when `order.shipments.length === 1`; otherwise `t('orders.shipments.seeBelow')`.
- Items table (L528-575): + `warehouseName` column; rows sorted by the shipment's `sortOrder` (lookup by `shipmentId`), `rowClassName` alternating per `shipmentId`.

### 5.8 Users / Dashboard

- `users/[id]/page.tsx` and `users/UserDrawer.tsx`: `Descriptions.Item label={t('users.favoritesCount')}` → `detail.favoritesCount`.
- `dashboard/page.tsx` (OWNER): a mini-list card `t('dashboard.topLiked')` from `metrics.topLiked` under the top-products card.

### 5.9 i18n keys (`src/lib/i18n.tsx`, en / ru / tr)

Existing top-level sections that are **extended**: `nav`, `products`, `orders` (incl. the existing `orders.filter` group), `users`. **New** top-level sections created by this plan: `warehouses`, `delivery`, `shipmentStatus`, `dashboard` — add them as new objects in all three dictionaries (en ~L14, ru ~L380, tr ~L746) and keep the key order identical across the three.

| Key | en | ru | tr |
|---|---|---|---|
| `nav.warehouses` | Warehouses | Склады | Depolar |
| `warehouses.title` | Warehouses | Склады | Depolar |
| `warehouses.add` | Add warehouse | Добавить склад | Depo ekle |
| `warehouses.edit` | Edit warehouse | Редактировать склад | Depoyu düzenle |
| `warehouses.name` | Name | Название | Ad |
| `warehouses.country` | Country | Страна | Ülke |
| `warehouses.city` | City | Город | Şehir |
| `warehouses.street` | Street | Улица | Sokak |
| `warehouses.building` | Building | Дом | Bina |
| `warehouses.zipCode` | ZIP | Индекс | Posta kodu |
| `warehouses.contactName` | Contact | Контакт | İletişim |
| `warehouses.phone` | Phone | Телефон | Telefon |
| `warehouses.coordinates` | Coordinates | Координаты | Koordinatlar |
| `warehouses.isActive` | Active | Активен | Aktif |
| `warehouses.sortOrder` | Sort order | Порядок | Sıra |
| `warehouses.default` | Default | По умолчанию | Varsayılan |
| `warehouses.inactive` | Inactive | Неактивен | Pasif |
| `warehouses.makeDefault` | Make default | Сделать основным | Varsayılan yap |
| `warehouses.productsCount` | Products | Товаров | Ürün |
| `warehouses.deleteConfirm` | Delete this warehouse? | Удалить склад? | Bu depo silinsin mi? |
| `warehouses.deleteFallbackHint` | Assigned products will ship from the default warehouse. | Привязанные товары будут отправляться с основного склада. | Atanan ürünler varsayılan depodan gönderilecek. |
| `warehouses.created` | Warehouse created | Склад создан | Depo oluşturuldu |
| `warehouses.updated` | Warehouse updated | Склад обновлён | Depo güncellendi |
| `warehouses.deleted` | Warehouse deleted | Склад удалён | Depo silindi |
| `warehouses.loadError` | Failed to load warehouses | Не удалось загрузить склады | Depolar yüklenemedi |
| `warehouses.saveError` | Failed to save warehouse | Не удалось сохранить склад | Depo kaydedilemedi |
| `warehouses.deleteError` | Failed to delete warehouse | Не удалось удалить склад | Depo silinemedi |
| `products.likes` | Likes | Лайки | Beğeni |
| `products.warehouses` | Warehouses | Склады | Depolar |
| `products.warehousesDefaultHint` | Empty = ships from the default warehouse | Пусто = отправка с основного склада | Boş = varsayılan depodan gönderilir |
| `products.defaultWarehouseTag` | Default warehouse | Основной склад | Varsayılan depo |
| `products.defaultWarehouseOnly` | Default warehouse only | Только основной склад | Yalnızca varsayılan depo |
| `products.filterWarehouse` | Warehouse | Склад | Depo |
| `delivery.origin` | Origin | Откуда | Çıkış |
| `delivery.addOrigin` | Add origin | Добавить страну отправки | Çıkış ekle |
| `delivery.transitDays` | Transit days | Срок, дн. | Süre, gün |
| `delivery.transitFrom` | From (days) | От (дн.) | En az (gün) |
| `delivery.transitTo` | To (days) | До (дн.) | En çok (gün) |
| `delivery.daysInvalid` | Max must be ≥ min | Макс. должно быть ≥ мин. | En çok ≥ en az olmalı |
| `orders.warehouse` | Warehouse | Склад | Depo |
| `orders.shipmentsCount` | {n} shipments | Отправлений: {n} | {n} gönderi |
| `orders.filter.allWarehouses` | All warehouses | Все склады | Tüm depolar |
| `orders.shipments.title` | Shipments | Отправления | Gönderiler |
| `orders.shipments.items` | Items | Позиций | Kalem |
| `orders.shipments.tracking` | Tracking | Трек-номер | Takip |
| `orders.shipments.carrier` | Carrier | Перевозчик | Taşıyıcı |
| `orders.shipments.status` | Status | Статус | Durum |
| `orders.shipments.shippedAt` | Shipped | Отправлено | Gönderildi |
| `orders.shipments.deliveredAt` | Delivered | Доставлено | Teslim |
| `orders.shipments.legacy` | legacy | архивное | eski |
| `orders.shipments.seeBelow` | See shipments below | См. отправления ниже | Aşağıdaki gönderilere bakın |
| `orders.shipments.updated` | Shipment updated | Отправление обновлено | Gönderi güncellendi |
| `orders.shipments.updateError` | Failed to update shipment | Не удалось обновить отправление | Gönderi güncellenemedi |
| `shipmentStatus.PENDING` | Preparing | Готовится | Hazırlanıyor |
| `shipmentStatus.SHIPPED` | Shipped | Отправлено | Gönderildi |
| `shipmentStatus.DELIVERED` | Delivered | Доставлено | Teslim edildi |
| `shipmentStatus.CANCELLED` | Cancelled | Отменено | İptal edildi |
| `users.favoritesCount` | Favorites | Избранное | Favoriler |
| `dashboard.topLiked` | Top liked | Топ по лайкам | En çok beğenilen |

### 5.10 Role gating and tests

The API enforces `@Roles(MANAGER, OWNER)` on `/warehouses` and shipment PATCH; the admin shows the nav item to both roles. No admin test runner exists; gates are `npx tsc --noEmit -p apps/admin/tsconfig.json`, `npm run lint -w apps/admin`, `npm run admin:build` (this is what catches a missing Suspense boundary), plus the manual QA checklist (§10).

---

## 6. Web storefront (`apps/web/src`)

### 6.1 API client (`lib/api.ts`)

```ts
export const favoritesApi = {
  list: async (p?: { page?: number; pageSize?: number }) => {
    const res = await api.get<{ data: ProductListItem[]; meta: PaginationMeta }>('/favorites', { params: p });
    return { products: res.data.data ?? [], total: res.data.meta?.total ?? 0, totalPages: res.data.meta?.totalPages ?? 1 };
  },
  ids: async () => (await api.get<FavoriteIdsResponse>('/favorites/ids')).data.ids,
  add: async (id: string) => (await api.put<FavoriteToggleResult>(`/favorites/${id}`)).data,
  remove: async (id: string) => (await api.delete<FavoriteToggleResult>(`/favorites/${id}`)).data,
  sync: async (add: string[], remove: string[]) => (await api.post<FavoriteIdsResponse>('/favorites/sync', { add, remove })).data.ids,
};
// deliveryApi
quote: async (addressId: string) => (await api.post<DeliveryQuote>('/delivery/quote', { addressId })).data,
// productsApi
deliveryEstimates: async (id: string, country: DestinationCountry, quantity?: number) =>
  (await api.get<ProductDeliveryEstimate[]>(`/products/${id}/delivery-estimates`, { params: { country, quantity } })).data,
```

### 6.2 Store `store/favorites.ts` (new)

zustand `persist` + `createJSONStorage(() => localStorage)`, `name: 'zarify-favorites'`, `partialize: ({ ids }) => ({ ids })`.

```ts
interface FavoritesState {
  ids: string[]; hydrated: boolean;
  isFavorite(id: string): boolean;
  toggle(product: ProductListItem): Promise<void>;
  syncWithServer(): Promise<void>;
  mergeLocalToServer(): Promise<void>;
  reset(): void;
}
```

- Guest (`!useAuthStore.getState().isAuthenticated`): `toggle` updates `ids` immutably + `toast.success(t('favorites.added'|'removed'))` — the store reads the current locale dictionary through a small `getT()` helper exported from `lib/i18n.tsx` (add `export function translate(locale, key)` and read the locale from `localStorage 'zarify-locale'` with fallback `'ru'`). **No API call is made for a guest.**
- Authenticated: optimistic `ids` update, then `favoritesApi.add/remove`; on failure revert + `toast.error(t('favorites.error'))`.
- `syncWithServer` → `ids = await favoritesApi.ids()`, `hydrated = true`. `mergeLocalToServer` → `ids = await favoritesApi.sync(localIds, [])`; called in `store/auth.ts` login/register right after `mergeLocalCartToServer`. `reset()` called from `auth.ts logout`. `Header.tsx` calls `syncWithServer()` in the same effect as the cart's `syncWithServer` (L176-179), gated on `isAuthenticated`.

### 6.3 `components/catalog/FavoriteButton.tsx` (new) and `ProductCard.tsx`

```tsx
export function FavoriteButton({ product, size = 'sm', className }: { product: ProductListItem; size?: 'sm' | 'md'; className?: string })
```
Renders `<button type="button" aria-pressed={isFav} aria-label={t(isFav ? 'favorites.removeLabel' : 'favorites.addLabel')} onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggle(product); }} className={cn('grid place-items-center rounded-full border border-primary/20 bg-surface/80 text-cream/70 backdrop-blur-sm transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary', size === 'sm' ? 'h-8 w-8' : 'h-10 w-10', isFav && 'text-primary', className)}><Heart className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} fill={isFav ? 'currentColor' : 'none'} /></button>`; `isFav = useFavoritesStore((s) => s.ids.includes(product.id))`.

`ProductCard.tsx`: wrap in `<div className="group relative">` containing the existing `<Link …>` (content unchanged) and `<FavoriteButton product={product} className="absolute left-2 top-2 z-10" />` as a **sibling after** the Link (no button inside an anchor). The in-cart sticker stays at `right-2 top-2`.

### 6.4 Product page `app/(shop)/product/[id]/page.tsx`

- `<FavoriteButton size="md" product={product} />` next to the `<h1>` (flex row `justify-between items-start gap-3`).
- New "Ships from" card (`mb-6 rounded-2xl border border-primary/10 bg-surface-deep p-6`) under the volume-pricing block: header `t('product.shipsFrom')`; `<select>` over `DESTINATION_COUNTRIES` labelled `t('product.destination')` (default = primary address country from `addressApi.list()` when signed in, else `'RU'`; persisted in `localStorage 'zarify-dest'`); data from `productsApi.deliveryEstimates(id, country, quantity)` debounced 300 ms on `quantity`; one row per estimate: `<MapPin className="h-4 w-4" /> {warehouse.name} · {warehouse.city}, {t('countries.' + warehouse.country)}` and three chips (Truck/Train/Plane icons, `t('checkout.deliveryTruck|deliveryRail|deliveryAir')`) showing `{transitDaysMin}–{transitDaysMax} {t('checkout.businessDays')}` and, when `estimatedCost !== null`, `t('product.approxCost').replace('{price}', formatPrice(o.estimatedCost))` — whose copy reads **“from {price} · per-shipment fee not included”** (ru «от {price} · без сбора за отправление», tr “{price} üzerinden · gönderi ücreti hariç”), because `estimatedCost` is the variable cost only (§2) and the real per-shipment fixed fee is added once at checkout. The option carries no rates, so nothing rate-shaped can be rendered here. `available === false` → `text-cream/25` + `t('product.deliveryUnavailable')`.

### 6.5 Favorites page `app/(shop)/favorites/page.tsx` (new) and the login `next` redirect

Favorites page — template: `orders/page.tsx` gate + `CategoryNav.tsx` grid/pagination. Guests → `router.replace('/login?next=/favorites')`. Fetch `favoritesApi.list({ page, pageSize: 24 })`; grid `grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4` of `<ProductCard>`; removal via the card heart — the page filters `products` by `ids` selector so the card disappears; when the page becomes empty and `page > 1` → `setPage(p => p - 1)` and refetch; skeleton grid while loading; empty state `<Heart className="mb-4 h-16 w-16 text-cream/15" />` + `favorites.emptyTitle/emptyHint` + `<Link href="/catalog"><Button>{t('orders.browseCatalog')}</Button></Link>`; Prev/Next pagination as CategoryNav L370-414. This page uses `useRouter`, not `useSearchParams`, so it needs no Suspense boundary.

`app/(auth)/login/page.tsx` — restructure **before** adding the hook:

```tsx
function LoginForm() {
  const searchParams = useSearchParams();
  // …all of today's state and handlers (L14-31)…
  const next = searchParams.get('next');
  const target = next && next.startsWith('/') ? next : '/catalog';   // today's L27 destination is '/catalog'
  await login(email, password);
  router.push(target);
  // …today's JSX unchanged…
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
```

Only paths starting with `/` are accepted (no protocol-relative `//host`, no absolute URLs). Without the boundary `npm run web:build` fails with "useSearchParams() should be wrapped in a suspense boundary". (Alternative: keep the single component and read `new URLSearchParams(window.location.search).get('next')` in a mount `useEffect` into state.) The same restructure applies to `register/page.tsx` only if it is given a `next` param — it is not in this plan.

### 6.6 Header / Footer

`Header.tsx` (L217-235): before the Cart icon `<Link href="/favorites"><Button variant="ghost" size="icon" aria-label={t('favorites.title')} className="relative"><Heart className="h-5 w-5" />{count > 0 && <span className="… cart badge classes …">{count}</span>}</Button></Link>` for everyone (guests land on login). `Footer.tsx`: `<Link href="/favorites">{t('favorites.title')}</Link>` next to Orders.

Both the header `aria-label` and the footer link text use **`favorites.title`**. **No `header.favorites` key is added** — it would be a second spelling of the same string with nothing rendering it, and §6.9 lists no renderer for it. `header` therefore does not become a new section in the web dictionaries.

### 6.7 Checkout `app/(shop)/checkout/page.tsx`

Replace the fixedFee-only fee and the `country: tariff.country` bug (L45/L60/L131): once `selectedAddress` is set → `deliveryApi.quote(selectedAddress)` (refetch on address change and on cart `items` change); state `selectedType: DeliveryType | null` replaces `selectedTariff`; the three buttons read `const q = quote.quotes.find(x => x.deliveryType === type)`. **`DeliveryTypeQuote` is a discriminated union (§2) — branch on `q?.available === true`, never on `q.totalCost != null`:** inside `if (q?.available === true)` the button is enabled and `q.totalCost` is a plain `number` (`formatPrice(q.totalCost)` plus `{q.transitDaysMin}–{q.transitDaysMax} {t('checkout.businessDays')}`); in the `else` branch TypeScript exposes `q.unavailable`, so the disabled button's `title` tooltip is `t('checkout.typeUnavailable') + ': ' + q.unavailable.map(u => u.name).join(', ')`. Under the buttons, one row per shipment of the selected (available) type: `t('checkout.shipmentFrom')} {name} · {itemCount} {t('checkout.items')} · {transitDaysMin}–{transitDaysMax} {t('checkout.businessDays')} · {formatPrice(cost)}`. `selectedQuote` is stored as the narrowed available variant, so `deliveryFee = selectedQuote.totalCost` needs no `!`; `grandTotal = cartTotal + deliveryFee`; `ordersApi.create({ addressId: selectedAddress, country: address.country, deliveryType: selectedType })`. Auto-select the first available type. If the quote request fails → `toast.error(t('checkout.quoteError'))` and the Place-order button stays disabled.

`components/ui/AddressMapForm.tsx` — **required, not optional**: line 24 is `const SUPPORTED_COUNTRIES = new Set<string>(Object.values(Country));` and `resolveCountry(isoCode)` (L26-28) casts any member of that set straight through to `Country`. Replace the set with `DESTINATION_COUNTRIES` and swap the import on line 10 accordingly:

```ts
import { Country, DESTINATION_COUNTRIES } from '@zarify/shared-types';
// …
const SUPPORTED_COUNTRIES = new Set<string>(DESTINATION_COUNTRIES);
```

`resolveCountry` is unchanged — it already falls back to `Country.RU` for anything outside the set. Once `Country.CN` exists, `Object.values(Country)` includes it, so a Yandex-geocoded Chinese address resolves to `country: 'CN'` and `POST /addresses` 400s under the new `@IsIn(DESTINATION_COUNTRIES)` (§3.7). The mobile equivalents of this guard are the local `COUNTRIES` consts behind each screen's `isCountry` (§7.1).

### 6.8 Order pages

`app/(shop)/orders/[id]/page.tsx`: when `order.shipments.length > 0` render a card per shipment — title `t('orders.shipmentFrom').replace('{name}', warehouseName)`, `t('countries.'+origin) → t('countries.'+destination)`, status pill `t('shipmentStatus.X')`, tracking labelled **`t('orders.trackingNumber')`** with a copy button (`navigator.clipboard.writeText`), carrier labelled `t('orders.carrier')`, ETA labelled `t('orders.eta')` with `{min}–{max}` — under a card heading `t('orders.shipments')`, with items grouped by `shipmentId`; the legacy single tracking line only when `shipments.length <= 1`. **`orders.trackingNumber` already exists in all three web dictionaries** (en L162, ru L435, tr L708 of `lib/i18n.tsx`) — reuse it; do **not** introduce an `orders.tracking` key (§6.9). `orders/page.tsx`: row shows `t('orders.shipmentsCount')` with `{n}` replaced when `shipmentsCount > 1`.

### 6.9 i18n keys (`lib/i18n.tsx`, en / ru / tr; `{n}`/`{name}` are replaced with `.replace()` at render time)

Existing sections that are **extended**: `product`, `checkout`, `orders`. **New** top-level sections: `favorites`, `countries`, `shipmentStatus` — declare them in all three dictionaries with identical key order. (There is deliberately **no** new `header` section: the header and footer both render `favorites.title`, §6.6.)

Every key below has a named renderer. **A key with no renderer does not get added** — dead dictionary entries are how three parallel dictionaries drift.

| Key | Rendered by | en | ru | tr |
|---|---|---|---|---|
| `favorites.title` | `layout/Header.tsx` `aria-label` · `layout/Footer.tsx` link · `app/(shop)/favorites/page.tsx` heading | Favorites | Избранное | Favoriler |
| `favorites.emptyTitle` | `app/(shop)/favorites/page.tsx` empty state | Nothing here yet | Пока пусто | Henüz bir şey yok |
| `favorites.emptyHint` | `app/(shop)/favorites/page.tsx` empty state | Add products to favorites — tap the heart on a product. | Добавляйте товары в избранное — нажмите на сердечко. | Ürünleri favorilere ekleyin — ürün üzerindeki kalbe dokunun. |
| `favorites.added` | `store/favorites.ts` `toggle` guest toast | Added to favorites | Добавлено в избранное | Favorilere eklendi |
| `favorites.removed` | `store/favorites.ts` `toggle` guest toast | Removed from favorites | Удалено из избранного | Favorilerden kaldırıldı |
| `favorites.addLabel` | `catalog/FavoriteButton.tsx` `aria-label` | Add to favorites | В избранное | Favorilere ekle |
| `favorites.removeLabel` | `catalog/FavoriteButton.tsx` `aria-label` | Remove from favorites | Убрать из избранного | Favorilerden kaldır |
| `favorites.error` | `store/favorites.ts` revert `toast.error` | Could not update favorites | Не удалось обновить избранное | Favoriler güncellenemedi |
| `product.shipsFrom` | `app/(shop)/product/[id]/page.tsx` ships-from card header | Ships from | Отправка со склада | Gönderim yeri |
| `product.destination` | `app/(shop)/product/[id]/page.tsx` destination `<select>` label | Deliver to | Доставка в | Teslimat ülkesi |
| `product.deliveryUnavailable` | `app/(shop)/product/[id]/page.tsx` dimmed chip | Not available | Недоступно | Uygun değil |
| `product.approxCost` | `app/(shop)/product/[id]/page.tsx` chip, `estimatedCost !== null` | from {price} · per-shipment fee not included | от {price} · без сбора за отправление | {price} üzerinden · gönderi ücreti hariç |
| `countries.RU` / `BY` / `TR` / `CN` | `product/[id]/page.tsx` ships-from row · `orders/[id]/page.tsx` origin → destination | Russia / Belarus / Turkey / China | Россия / Беларусь / Турция / Китай | Rusya / Belarus / Türkiye / Çin |
| `checkout.shipments` | `app/(shop)/checkout/page.tsx` heading above the shipment rows | Shipments | Отправления | Gönderiler |
| `checkout.shipmentFrom` | `app/(shop)/checkout/page.tsx` shipment row | From | Со склада | Depo: |
| `checkout.items` | `app/(shop)/checkout/page.tsx` shipment row | items | поз. | kalem |
| `checkout.typeUnavailable` | `app/(shop)/checkout/page.tsx` disabled button `title` | Not available for part of your cart | Недоступно для части корзины | Sepetin bir kısmı için uygun değil |
| `checkout.quoteError` | `app/(shop)/checkout/page.tsx` quote-failure `toast.error` | Could not calculate delivery | Не удалось рассчитать доставку | Teslimat hesaplanamadı |
| `orders.shipments` | `app/(shop)/orders/[id]/page.tsx` shipments card heading | Shipments | Отправления | Gönderiler |
| `orders.shipmentFrom` | `app/(shop)/orders/[id]/page.tsx` per-shipment card title | Shipment from {name} | Отправление со склада {name} | {name} deposundan gönderi |
| `orders.shipmentsCount` | `app/(shop)/orders/page.tsx` list row, `shipmentsCount > 1` | {n} shipments | Отправлений: {n} | {n} gönderi |
| `orders.carrier` | `app/(shop)/orders/[id]/page.tsx` shipment carrier line | Carrier | Перевозчик | Taşıyıcı |
| `orders.eta` | `app/(shop)/orders/[id]/page.tsx` shipment ETA line | Estimated | Ожидаемый срок | Tahmini süre |
| `shipmentStatus.PENDING/SHIPPED/DELIVERED/CANCELLED` | `app/(shop)/orders/[id]/page.tsx` status pill | Preparing / Shipped / Delivered / Cancelled | Готовится / Отправлено / Доставлено / Отменено | Hazırlanıyor / Gönderildi / Teslim edildi / İptal edildi |

**Keys deliberately NOT added:**
- **`orders.tracking`** — `orders.trackingNumber` already exists in all three dictionaries (`lib/i18n.tsx` en L162 `'Tracking'`, ru L435 `'Трек-номер'`, tr L708 `'Takip No'`) and is what the shipment tracking line renders (§6.8). Adding a second key for the same string is pure drift; re-declaring the existing one in the same object literal is a TS1117 error.
- **`header.favorites`** — the header link's `aria-label` and the footer link both render `favorites.title` (§6.6).
- **`favorites.signInHint`** — web has no guest-facing favorites surface: `/favorites` redirects guests to `/login?next=/favorites` (§6.5) and the guest heart only raises a toast (§6.2), so nothing would ever render it. (Mobile *does* render its own `favorites.signInHint` on the guest favorites tab — §7.6 — and keeps it in the mobile bundles; the two apps have separate dictionaries.)

`orders.carrier` is genuinely new (grep confirms no `carrier` key in `apps/web/src/lib/i18n.tsx`). The `orders` section already carries `countryRU`/`countryBY`/`countryTR`; those are a different key path from the new `countries.*` section, do not collide, and stay as they are.

### 6.10 Auth handling and tests

`isAuthenticated` is false on first render; the favorites page returns `null` until `hydrated` from `auth.loadUser()` resolves (`isLoading === false`), then redirects guests. Web has no test runner: gates are `npx tsc --noEmit -p apps/web/tsconfig.json`, `npm run lint -w apps/web`, `npm run web:build` (the build is what proves the Suspense boundaries are in place).

---

## 7. Mobile (`apps/mobile`)

### 7.1 Types (`src/types/index.ts`)

PR 1: `ProductListItemWire` + `likesCount: number; warehouses: WarehouseSummary[]` and the new `WarehouseSummary` mirror (both members exist in shared-types from PR 1 step 1, so the drift guards at L257-278 compile); view model `Product` (L229) + `warehouses: WarehouseSummary[]` (`mapListItem`/`mapDetail` copy it, default `[]`).

PR 2: `Country` union + `'CN'`; `export const DESTINATION_COUNTRIES: readonly Country[] = ['RU','BY','TR']`; new `ShipmentStatus`, `ShipmentView`, `DeliveryQuote`, `DeliveryTypeQuote`, `ShipmentQuote`, `UnavailableLine`, `ProductDeliveryEstimate`, `ProductDeliveryEstimateOption` (mirrors of §2); `DeliveryTariff` + `originCountry, transitDaysMin, transitDaysMax`; `DeliveryCalcResult` + same; `OrderDetail` + `shipments: ShipmentView[]`. Update the drift guards. Every local country list switches to `DESTINATION_COUNTRIES` so `isCountry` can never accept `CN`: `COUNTRY_CODES` in `app/checkout/address.tsx` (L19) and `app/profile/addresses.tsx`, **and** the local `COUNTRIES` consts in `app/checkout/delivery.tsx` (L16) and `app/checkout/confirm.tsx` (L23).

### 7.2 API (`src/lib/api.ts`)

```ts
export const favoritesApi = {
  list: async (page = 1, pageSize = 100) => { const res = await api.get<{ data: ProductListItemWire[]; meta: PaginationMeta }>('/favorites', { params: { page, pageSize } }); return { items: (res.data.data ?? []).map(mapListItem), total: res.data.meta?.total ?? 0, totalPages: res.data.meta?.totalPages ?? 1 }; },
  ids: async () => (await api.get<{ ids: string[] }>('/favorites/ids')).data.ids,
  add: async (productId: string) => (await api.put<FavoriteToggleResult>(`/favorites/${productId}`)).data,
  remove: async (productId: string) => (await api.delete<FavoriteToggleResult>(`/favorites/${productId}`)).data,
  sync: async (body: { add: string[]; remove: string[] }) => (await api.post<{ ids: string[] }>('/favorites/sync', body)).data.ids,
};
// deliveryApi.quote(addressId) → POST /delivery/quote ; productsApi.deliveryEstimates(id, country, quantity?) → GET /products/:id/delivery-estimates
```
Retry stays GET-only. Note the 401 interceptor (L61-67): with no refresh token it calls `forceLogout()` → `performLogout()` → `router.replace('/(auth)/login')` **before** rejecting, so any favorites request fired while signed out bounces the user to the login screen — this is why §7.4/§7.5 gate the flusher on auth. `__tests__/lib/api-endpoints.test.ts` adds: `favoritesApi.list hits GET /favorites with page and pageSize`, `ids`, `add uses PUT`, `remove uses DELETE`, `sync posts add and remove arrays`, `deliveryApi.quote posts addressId`, `productsApi.deliveryEstimates passes country and quantity`.

### 7.3 Store `src/store/favorites.ts` → persist `version: 2`, key unchanged `'zarify-favorites'`

```ts
export interface PendingOp { op: 'add' | 'remove'; productId: string; at: number }
interface FavoritesState {
  items: Product[]; pending: PendingOp[]; lastSyncedAt: number | null;
  syncStatus: 'idle' | 'syncing' | 'offline' | 'error';
  isFavorite(id: string): boolean; toggle(product: Product): void; remove(id: string): void; count(): number;   // unchanged signatures
  applyServer(products: Product[]): void;          // items = reconcile(items, products, pending)
  clearPending(flushed: PendingOp[]): void; setSyncStatus(s: FavoritesState['syncStatus']): void; markSynced(): void; reset(): void;
}
```
- `toggle`/`remove` stay synchronous, optimistic, immutable and also `pending = enqueue(pending, { op, productId, at: Date.now() })`, then call `requestFlush()` (from §7.4; injected via `setFlusher(fn)` to keep the store testable). `requestFlush` is a no-op when no flusher is installed — which is exactly the guest/logged-out case (§7.5).
- `partialize: ({ items, pending, lastSyncedAt }) => ({ items, pending, lastSyncedAt })`.
- `migrate: (state: any, version) => version < 2 ? { items: state?.items ?? [], pending: (state?.items ?? []).map((p) => ({ op: 'add', productId: p.id, at: Date.now() })), lastSyncedAt: null } : state` — device → server migration: everything on the device is queued as adds and pushed on the first flush after upgrade.
- `src/lib/session.ts performLogout` (L48-55): add `import('@/store/favorites')` → `useFavoritesStore.getState().reset()` **and `setFlusher(null)`**, so a post-logout heart tap never fires an unauthenticated request.

### 7.4 Pure sync module `src/lib/favoritesSync.ts`

```ts
export function enqueue(pending: PendingOp[], op: PendingOp): PendingOp[];           // last op per productId wins; add→remove of a never-synced id collapses to nothing
export function flushPlan(pending: PendingOp[]): { add: string[]; remove: string[] };
export function reconcile(local: Product[], server: Product[], pending: PendingOp[]): Product[];  // server is truth for ids not in pending; pending adds kept in front; pending removes hidden
export function createFlusher(deps: {
  api: { sync(body: { add: string[]; remove: string[] }): Promise<string[]> };
  isAuthenticated: () => Promise<boolean>;        // wraps getAccessToken() from src/lib/auth
  getState: () => Pick<FavoritesState, 'pending'>;
  setState: (patch: { pending?: PendingOp[]; syncStatus?: FavoritesState['syncStatus']; lastSyncedAt?: number | null }) => void;
  debounceMs?: number;
}): () => Promise<void>;
```
`createFlusher` returns `requestFlush()`: debounced (500 ms), single-flight. **First it awaits `isAuthenticated()`; when false it returns immediately — no request, queue untouched, `syncStatus: 'idle'`** (a guest must never hit `/favorites/sync`, because the 401 interceptor would log them out and push them to the login screen). Otherwise it POSTs `flushPlan(pending)`; success → remove flushed ops from `pending`, `syncStatus 'idle'`, `lastSyncedAt = Date.now()`; network error (no `response`) → `syncStatus 'offline'`, queue kept; HTTP error → `syncStatus 'error'`, queue kept.

Tests `__tests__/lib/favoritesSync.test.ts`: `enqueue keeps only the last op per product`; `an add followed by a remove of a never-synced id collapses to nothing`; `flushPlan splits pending into add and remove arrays`; `reconcile trusts the server for ids without pending ops`; `reconcile keeps pending adds and hides pending removes`; `flusher runs a single request for concurrent calls`; `flusher keeps the queue and marks offline on a network error`; **`flusher does not call the API for a guest and keeps the queue`**. Extend `__tests__/store/favorites.test.ts`: `migrate from v1 queues every stored item as an add`; `toggle appends a pending op`; `toggle without an installed flusher does not throw`; `applyServer keeps pending adds`; `reset clears items and pending`.

### 7.5 `src/components/FavoritesBootstrap.tsx` (render-null, mounted in `app/_layout.tsx` next to `CurrencyBootstrap` at L171)

It owns its own auth check — `['me']` is otherwise only queried inside `profile.tsx` (L46), `chat.tsx` (L57) and `(tabs)/index.tsx` (L84), so relying on those would leave the bootstrap dead on a cold start:

```tsx
const [hasToken, setHasToken] = useState<boolean | null>(null);
useEffect(() => { getAccessToken().then((t) => setHasToken(!!t)); }, []);
const me = useQuery({ queryKey: ['me'], queryFn: authApi.me, enabled: hasToken === true, retry: false });
```

When `me.isSuccess`: (a) `setFlusher(requestFlush)` (created once with `isAuthenticated: async () => !!(await getAccessToken())`); (b) if `pending.length` → `await requestFlush()`; (c) `favoritesApi.list(page, 100)` pages until `totalPages` or `CONFIG.FAVORITES_CACHE_LIMIT = 500` items (add the constant to `src/lib/config.ts`) → `applyServer(all)`; `markSynced()`. Subscribes to `NetInfo.addEventListener` (flush when `isConnected` flips to true and `pending.length > 0`) and `AppState` `'active'` (re-run when `lastSyncedAt` older than `CONFIG.QUERY_STALE_TIME`). When `hasToken === false` or `me.isError`, the component installs **no** flusher and only renders the persisted local list. Errors → `setSyncStatus('error')`, `console.warn` only in `__DEV__`; persisted items keep rendering. Query key `['favorites']` so `queryClient.invalidateQueries({ queryKey: ['favorites'] })` re-runs it.

### 7.6 Screens

- `ProductCard.tsx`, `product/[id].tsx`, `cart.tsx`, `profile.tsx`, `index.tsx` keep their `items/toggle` selectors unchanged.
- `app/(tabs)/favorites.tsx`: FlatList over `items` + `RefreshControl` (→ `invalidateQueries(['favorites'])`); thin status line under the header: `ActivityIndicator` + `t('favorites.syncing')` while `syncStatus === 'syncing'`; `t('favorites.pendingSync', { count })` when `pending.length > 0 && syncStatus === 'offline'`; `t('favorites.syncFailed')` on `'error'`; "Load more" footer (`t('favorites.loadMore')`, `favoritesApi.list(page + 1, 100)` merged via `applyServer`) only when online, signed in and `total > items.length`; guests see the local list + `t('favorites.signInHint')` and no sync line.
- `product/[id].tsx` under the stock line (~L388): "Ships from" section — `useQuery({ queryKey: ['product-delivery', id, country, qty], queryFn: () => productsApi.deliveryEstimates(id, country, qty) })`; `country` = primary address country from `['addresses']` when logged in else `'RU'`, switchable via a segmented control over `DESTINATION_COUNTRIES` labelled `t('product.destination')`; per warehouse `t('product.shipsFrom', { name, city, country: t('countries.' + c) })`; per type `DELIVERY_META[type].icon` + `t(meta.labelKey)` + `transitLabel(o.transitDaysMin, o.transitDaysMax, meta.fallbackDays)` + `t('product.approxCost', { price, qty })` when `o.estimatedCost !== null` — the copy reads “from {{price}} for {{qty}} pcs · per-shipment fee not included”, because `estimatedCost` excludes the per-shipment fixed fee (§2); unavailable dimmed with `t('product.deliveryUnavailable')`. The option type carries no `ratePerKg`/`ratePerM3`/`fixedFee`, so no rate can be rendered on this public screen.
- `checkout/delivery.tsx`: replace `tariffsQuery + calcQuery` with `quoteQuery = useQuery({ queryKey: ['delivery-quote', addressId, cart?.itemCount, cart?.totalWeight], queryFn: () => deliveryApi.quote(addressId), enabled: paramsValid && cart !== undefined, retry: false })` after the cart-sync query; `availableTypes = DELIVERY_ORDER.filter(t => quote.quotes.find(q => q.deliveryType === t)?.available === true)`. **`DELIVERY_ORDER` keeps coming from the existing `import { DELIVERY_META, DELIVERY_ORDER } from '@/lib/delivery'` at `checkout/delivery.tsx:13`** — the screen's display order stays the mobile one (`apps/mobile/src/lib/delivery.ts:29`, `['AIR','TRUCK','RAILWAY']`, fastest first, asserted by `__tests__/lib/delivery.test.ts:14`). There is no `DELIVERY_ORDER` in `@zarify/shared-types` and mobile must never import one: the API's own order lives in `apps/api/src/modules/delivery/delivery.constants.ts` as `DELIVERY_TYPE_ORDER` (§2, §3.5) and only fixes the order of `quote.quotes`, which this screen re-orders anyway. **`DeliveryTypeQuote` is a discriminated union (§2)** — a card renders `q.totalCost` and `transitLabel(q.transitDaysMin, q.transitDaysMax, meta.fallbackDays)` only inside an `if (q.available === true)` guard (which is also what makes `totalCost` a plain `number`), while the disabled card reads `q.unavailable` in the `else` branch; when `q.shipments.length > 1` list `t('checkout.shipmentFrom', { name })` · `itemCount` · days and `t('checkout.shipmentsCount', { count })`; unavailable types disabled with `t('checkout.typeUnavailable')`. Missing/failed quote keeps the existing `deliveryTbd` degrade path. `checkout/confirm.tsx` reuses the same query key; route params and `ordersApi.create` payload unchanged.
- `src/lib/delivery.ts`: `DELIVERY_META.days` → `fallbackDays`; `export function transitLabel(min: number | null, max: number | null, fallback: string): string` → `min != null && max != null ? isolateLTR(`${min}–${max}`) : fallback`. `__tests__/lib/delivery.test.ts`: regex moves to `fallbackDays`; add `transitLabel returns the isolated range when both bounds exist` and `transitLabel falls back when a bound is null`.
- `app/orders/[id].tsx`: when `order.shipments?.length > 1` render the per-shipment list (warehouse, `t('shipmentStatus.X')`, tracking — **reuse the existing `orders.tracking` key** —, `t('orders.eta', { days })`, items grouped); otherwise unchanged.
- **Notifications**: there is no notifications-list screen in `apps/mobile/app`; `useNotificationsStore` only feeds the `orderBadge` counter used by `(tabs)/index.tsx` and `orders/index.tsx`. The only change is in `src/store/notifications.ts`: treat `type === 'shipment_status'` exactly like `'order_status'` when computing `orderBadge` (one added case in the type check), so shipment updates raise the orders badge. `metadata.titleKey` is written by the API for a future list screen and is not read by the app in this plan.

### 7.7 i18n (`src/lib/i18n.ts`, all FOUR bundles)

Sections that are **extended** (add keys inside the existing object — never redeclare the section): `favorites`, `product`, `checkout`, `orders`, `countries`. Sections that are **new**: `shipmentStatus`, `notifications`. `orders.tracking` **already exists** in all four bundles (en L197, ru L497, tr L797, fa L1097) and is reused as-is — re-adding it would be a duplicate property (TS1117) and break `tsc --noEmit`. `product.destination` is new and distinct from the existing `checkout.destination` (L119).

**Parity test (new, replaces the "covered by the existing test" assumption — `__tests__/lib/i18n.test.ts` has no such assertion today).** `resources` is already a module-level const at `src/lib/i18n.ts:8` (the four `<lng>.translation` objects are written out in place) and is passed by shorthand to `i18n.init` at L1226 — just add the `export` keyword to that declaration (`export const resources = {`). No restructuring of the bundles is needed; the parity test reads `resources[lng].translation`. Then append to `__tests__/lib/i18n.test.ts`:

```ts
const flatten = (obj: Record<string, unknown>, prefix = ''): string[] =>
  Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? flatten(v as Record<string, unknown>, `${prefix}${k}.`)
      : [`${prefix}${k}`]);

describe('bundle parity', () => {
  test.each(['ru', 'tr', 'fa'] as const)('%s has exactly the keys of en', (lng) => {
    expect(flatten(resources[lng].translation).sort()).toEqual(flatten(resources.en.translation).sort());
  });
});
```

| Key | en | ru | tr | fa |
|---|---|---|---|---|
| `favorites.syncing` | Syncing favorites… | Синхронизация избранного… | Favoriler eşitleniyor… | در حال همگام‌سازی علاقه‌مندی‌ها… |
| `favorites.pendingSync` | {{count}} changes waiting to sync | {{count}} изменений ждут синхронизации | {{count}} değişiklik eşitleme bekliyor | {{count}} تغییر در انتظار همگام‌سازی |
| `favorites.syncFailed` | Could not sync favorites | Не удалось синхронизировать избранное | Favoriler eşitlenemedi | همگام‌سازی علاقه‌مندی‌ها انجام نشد |
| `favorites.signInHint` | Sign in to keep favorites on all your devices | Войдите, чтобы избранное было на всех устройствах | Favorileri tüm cihazlarda görmek için giriş yapın | برای دیدن علاقه‌مندی‌ها در همه دستگاه‌ها وارد شوید |
| `favorites.loadMore` | Load more | Показать ещё | Daha fazla yükle | موارد بیشتر |
| `product.shipsFrom` | Ships from {{name}} · {{city}}, {{country}} | Отправка со склада {{name}} · {{city}}, {{country}} | {{name}} deposundan gönderilir · {{city}}, {{country}} | ارسال از انبار {{name}} · {{city}}، {{country}} |
| `product.destination` | Deliver to | Доставка в | Teslimat ülkesi | تحویل به |
| `product.deliveryUnavailable` | Not available | Недоступно | Uygun değil | در دسترس نیست |
| `product.approxCost` | from {{price}} for {{qty}} pcs · per-shipment fee not included | от {{price}} за {{qty}} шт. · без сбора за отправление | {{qty}} adet için {{price}} üzerinden · gönderi ücreti hariç | از {{price}} برای {{qty}} عدد · بدون هزینه هر مرسوله |
| `checkout.shipmentFrom` | From {{name}} | Со склада {{name}} | {{name}} deposundan | از انبار {{name}} |
| `checkout.shipmentsCount` | {{count}} shipments | Отправлений: {{count}} | {{count}} gönderi | {{count}} مرسوله |
| `checkout.typeUnavailable` | Not available for part of your cart | Недоступно для части корзины | Sepetin bir kısmı için uygun değil | برای بخشی از سبد در دسترس نیست |
| `orders.shipments` | Shipments | Отправления | Gönderiler | مرسوله‌ها |
| `orders.shipmentFrom` | Shipment from {{name}} | Отправление со склада {{name}} | {{name}} deposundan gönderi | مرسوله از انبار {{name}} |
| `orders.eta` | Estimated {{days}} days | Ожидаемый срок {{days}} дн. | Tahmini {{days}} gün | تخمین {{days}} روز |
| `shipmentStatus.PENDING` | Preparing | Готовится | Hazırlanıyor | در حال آماده‌سازی |
| `shipmentStatus.SHIPPED` | Shipped | Отправлено | Gönderildi | ارسال شد |
| `shipmentStatus.DELIVERED` | Delivered | Доставлено | Teslim edildi | تحویل شد |
| `shipmentStatus.CANCELLED` | Cancelled | Отменено | İptal edildi | لغو شد |
| `countries.CN` | China | Китай | Çin | چین |
| `notifications.shipmentStatusTitle` | Shipment update | Статус отправления | Gönderi durumu | وضعیت مرسوله |

(`orders.tracking` is intentionally absent from this table — it already exists.)

### 7.8 Coverage

`src/lib/favoritesSync.ts`, `src/lib/delivery.ts`, `src/store/favorites.ts` sit inside the 80 % gate; `FavoritesBootstrap` (component) only wires the pure module to NetInfo/AppState.

---

## 8. Step-by-step execution order

Two independent PRs; inside each: shared-types → migrations → API → admin → web → mobile. Every checkpoint keeps every app buildable and every current client working.

### PR 1 — FAVORITES

**Phase 1.1 — Types + schema + API**
1. `packages/shared-types/src/index.ts`: add `WarehouseSummary`, `FavoriteIdsResponse`, `FavoriteToggleResult`, `SyncFavoritesDto`, `ProductListItem.likesCount`, **`ProductListItem.warehouses: WarehouseSummary[]`**, `DashboardMetrics.topLiked`, `favoritesCount` on the user-detail type. (`WarehouseSummary`/`warehouses` land here, not in PR 2, because step 3's mapper and step 9's mobile drift guards reference them — otherwise `api:build` reports an excess property and the mobile guard fails.) Run `npm run types:build`.
2. `apps/api/prisma/schema.prisma`: `Favorite` model + relations (§1.2). Create `migrations/20260911100000_add_favorites/{migration.sql,down.sql}`. Run `cd apps/api && npx prisma validate && npx prisma migrate deploy && npx prisma generate`.
3. Create `products/products.includes.ts` by **copying `products.service.ts` L14-42 verbatim into `PRODUCT_INCLUDE` and L154-161 verbatim into `PRODUCT_LIST_INCLUDE`** — two independent literals, no spread, every nested include and `orderBy` preserved, `warehouses` include not added yet (§3.1) — plus `products.includes.spec.ts`; switch `products.service.ts` (L14-42 and L154-161), `cart.service.ts` (the nested product include literal at L20-27 only — the sibling `variant` include at L29-34 stays as it is) and `products.mapper.ts` (delete its hand-written `ProductListRow` L15-24 / `ProductRow` L27-40 and import the derived types) to it; mapper adds `likesCount`, `warehouses: []`. `QueryProductsDto.sortBy` + `'likesCount'`.
4. Create `modules/favorites/*` (§3.2); register in `app.module.ts`; Swagger tag; `ProductCascadeService` + `favorite.deleteMany`; `users.service.ts` `favoritesCount`; `dashboard.service.ts`/`dashboard.mapper.ts` `topLiked`.
5. Specs: `favorites.service.spec.ts` (7 cases), `products.includes.spec.ts` (2 cases), `products.service.spec.ts` (+ likesCount sort case — no new providers needed yet, `ProductsService` gains its new deps only in PR 2 step 18).

**Checkpoint 1.1**: `npm run api:lint && npm run api:test && npm run api:build` green; `npx prisma migrate diff …` shows no new drift; `curl -H "Authorization: Bearer <buyer>" localhost:3000/favorites` returns `{ data: [], meta }`; existing `GET /products` payload has `likesCount: 0` and `warehouses: []`; `GET /products/:id` still returns the full media gallery (more than one row where the product has several); **the include extraction changed no SQL** — with `DEBUG=prisma:query` (or `log: ['query']`), the statements emitted by `GET /products/:id` before and after the refactor are identical apart from the added `favorites` count, and `git diff apps/api/src/modules/products/products.service.ts` shows the L14-42 / L154-161 literals moved, not edited.

**Phase 1.2 — Admin**
6. `products/page.tsx` likes column + sorter + `VariantRow` 80 px spacer; `users/[id]/page.tsx` + `UserDrawer.tsx` favorites count; `dashboard/page.tsx` top-liked; i18n keys `products.likes`, `users.favoritesCount`, `dashboard.topLiked` (en/ru/tr; `dashboard` is a new section).

**Checkpoint 1.2**: `npx tsc --noEmit -p apps/admin/tsconfig.json && npm run lint -w apps/admin && npm run admin:build`.

**Phase 1.3 — Web**
7. `lib/api.ts` `favoritesApi`; `store/favorites.ts`; `lib/i18n.tsx` `translate()` helper + the new `favorites.*` section (**no `header` section** — the header/footer links render `favorites.title`, §6.6/§6.9); `store/auth.ts` merge/reset hooks; `Header.tsx` sync + icon; `Footer.tsx` link.
8. `components/catalog/FavoriteButton.tsx`; `ProductCard.tsx` restructure; product page heart; `app/(shop)/favorites/page.tsx`; **login `next` redirect with the `LoginForm` + `<Suspense>` split of §6.5** (default target `'/catalog'`, only `/`-prefixed paths accepted).

**Checkpoint 1.3**: `npx tsc --noEmit -p apps/web/tsconfig.json && npm run lint -w apps/web && npm run web:build` (the build proves the Suspense boundary); manual: guest heart persists in localStorage and fires no request; login merges; `/favorites` paginates; `/login?next=/favorites` returns to the favorites page.

**Phase 1.4 — Mobile**
9. `src/types/index.ts` (`likesCount`, `warehouses` on wire + view + drift guards — they resolve against the PR-1 shared-types of step 1); `src/lib/api.ts` `favoritesApi`; `src/lib/config.ts` `FAVORITES_CACHE_LIMIT`.
10. `src/lib/favoritesSync.ts` (with the `isAuthenticated` guard) + tests; `src/store/favorites.ts` v2 + migrate + tests; `src/lib/session.ts` `reset()` + `setFlusher(null)`.
11. `src/components/FavoritesBootstrap.tsx` (own `['me']` query gated on `getAccessToken()`; installs the flusher only on success) + mount in `app/_layout.tsx`; `app/(tabs)/favorites.tsx` status line/refresh/load-more; i18n `favorites.syncing|pendingSync|syncFailed|signInHint|loadMore` in en/ru/tr/fa; **export `resources` from `src/lib/i18n.ts` and add the `describe('bundle parity')` test of §7.7 to `__tests__/lib/i18n.test.ts`**; `api-endpoints.test.ts` favorites cases.

**Checkpoint 1.4**: `npx tsc --noEmit -p apps/mobile/tsconfig.json && npm run test:coverage -w apps/mobile` (≥ 80 % lines on src/lib + src/store; the new bundle-parity test green for ru/tr/fa); manual: a signed-out heart tap does **not** bounce to the login screen.

**Phase 1.5 — E2E**: extract `configureApp(app)` from `main.ts` (§3.10) and write `test/favorites.e2e-spec.ts` (calls `configureApp(app)` before `app.init()`; its own category→product seed) against `docker-compose.test.yml` → green. Commit PR 1 (`feat: server-side favorites with offline mobile sync`).

### PR 2 — WAREHOUSES

**Phase 2.1 — Types + schema + migrations**
12. `packages/shared-types/src/index.ts`: `Country.CN`, `DESTINATION_COUNTRIES`, `ORIGIN_COUNTRIES`, `DestinationCountry`, `ShipmentStatus`, `WarehouseItem`, shipment/quote/estimate types, additive fields on `CartViewItem`, `OrderItemView`, `OrderListItem`, `OrderDetail`, `DeliveryTariffDto`, `DeliveryCalcResult`, `NotificationItem.type`, `UpdateShipmentDto`. (`WarehouseSummary` and `ProductListItem.warehouses` already shipped in PR 1. **No `DELIVERY_ORDER`** — that name is taken by `apps/mobile/src/lib/delivery.ts:29`; the API's order is `DELIVERY_TYPE_ORDER` in `apps/api/src/modules/delivery/delivery.constants.ts`, added in step 16.) `npm run types:build`. **In the same commit**, widen the mobile mirror so the two unions never sit out of step: `apps/mobile/src/types/index.ts:11` `export type Country = 'RU' | 'BY' | 'TR' | 'CN';` (the rest of the mobile PR-2 mirrors follow in step 25). The drift guards at `apps/mobile/src/types/index.ts:257-278` will **not** catch this on their own — `type Extends<A, B> = A extends B ? true : never` is a distributive conditional over a naked type parameter, so a widened `SharedCountry` resolves `_G4` to `true | never` = `true`, and a guard that resolved to `never` would still be a legal type alias rather than a compile error. Keeping both edits in one commit is the actual protection.
13. `schema.prisma`: enums, `Warehouse`, `ProductWarehouse`, `DeliveryTariff` rewrite, `Shipment`, `OrderItem.shipmentId`, relations (§1.1-1.5). Create `migrations/20260911110000_add_country_cn/` and `migrations/20260911120000_add_warehouses_and_shipments/` (+ `down.sql`), `prisma/README.md`. Run `npx prisma validate && npx prisma migrate deploy && npx prisma generate`; run the four verification queries (§1.6).
14. `prisma/seed.ts` changes (§1.7 — `wh-default` is **upserted**, TR rows use the scaled rates); `npm run db:seed`.

**Checkpoint 2.1**: API compiles except the two compound-key call sites → fix in step 16 immediately; `SELECT count(*) FROM warehouses WHERE is_default` = 1 (the seed did not create a second default).

**Phase 2.2 — API**
15. `modules/warehouses/*` (§3.4); `warehouses.mapper.ts` `toWarehouseSummary` **and `toPlannerWarehouse`** (the Prisma-row → `PlannerWarehouse` boundary used by §3.3/§3.5/§3.7); register module + Swagger tag; `ProductCascadeService` + `productWarehouse.deleteMany`.
16. Delivery: **new `delivery.constants.ts` with `DELIVERY_TYPE_ORDER`** (§3.5 — server-side only, never exported from shared-types), DTOs (`QueryTariffsDto` with `origin`/`all`), `delivery.service.ts` (key rename L59, `findAll` default-origin filter, `findOne` unchanged, `findTariffsFor`, origin default, 409, days validation, `quote` built on `getCartForPlanner`), `delivery.mapper.ts` (`toShipmentQuote`/`toDeliveryTypeQuote`/`toDeliveryQuote` — the rate-stripping boundary — plus `toPlannerTariff`, the `Decimal → number` row→`PlannerTariff` converter shared with `OrdersService.create`), `shipment-planner.ts` + spec (12 cases), `delivery.service.spec.ts` (11 cases), controller `POST /delivery/quote`; `DeliveryModule` imports `CartModule`, `WarehousesModule`.
17. Cart: add the `warehouses` include to `PRODUCT_LIST_INCLUDE` (the nested product include literal at `cart.service.ts:20-27` was already replaced by that constant in step 3 — there is no `CART_PRODUCT_INCLUDE`); `CartViewItem.weightKg/volumeM3`; `getCartForPlanner` with the `select`/mapping of §3.6 — the single producer of `PlannerLine`; two spec cases (no provider changes).
18. Products: mapper `warehouses`, DTO `warehouseIds`/`warehouseId`/`QueryDeliveryEstimatesDto`, service validation + persistence + `deliveryEstimates` (no tariff rates on the wire, no `fixedFee` in `estimatedCost` — §3.3), controller route (placement free — `:id/delivery-estimates` is not shadowed by `:id`), module imports `WarehousesModule` + `DeliveryModule`. **Before touching the spec cases, add `{ provide: WarehousesService, useValue: { getDefault: jest.fn() } }` and `{ provide: DeliveryService, useValue: { findTariffsFor: jest.fn().mockResolvedValue([]) } }` to the providers array of `products.service.spec.ts` (L27-33)** — `ProductsService` now has those constructor deps and every existing search test fails without them. Then add the new cases (§3.3).
19. Orders: DTOs (`@IsIn(DESTINATION_COUNTRIES)`, `warehouseId`, `shipmentStatus`, `UpdateShipmentDto`), addresses DTOs `@IsIn`, includes, mapper, `create` rewrite, `findAll` filters, `updateStatus` cascade, **`notifications.mapper.ts` `KNOWN_TYPES` + `'shipment_status'` (+ the mapper spec assertion)**, `shipments.service.ts` + spec, controller route; `orders.service.spec.ts` (6 cases). `OrdersModule` imports `WarehousesModule`.

**Checkpoint 2.2**: `npm run api:lint && npm run api:test && npm run api:build`; `POST /delivery/calculate` without `originCountry` returns the same numbers as before the migration; **`GET /delivery/tariffs` with no query parameters returns exactly 9 rows, all `originCountry: 'CN'`** (the pre-migration payload) while `?all=true` returns 11 and `?origin=TR` returns 2; `GET /products/:id/delivery-estimates` contains no `ratePerKg`/`ratePerM3`/`fixedFee` key and its `estimatedCost` excludes the fixed fee; `POST /orders` with the seeded buyer cart (products from both warehouses) creates two shipments whose costs match §4.3 (7500.00 + 4300.00 = 11800.00 for that cart); a shipment notification comes back with `type: 'shipment_status'`; `npx prisma migrate diff …` shows only the documented partial-index drift.

**Phase 2.3 — Admin**
20. `theme/index.ts` `CN`; i18n keys (§5.9 — `warehouses`, `delivery`, `shipmentStatus` are new sections); `Sidebar.tsx`; `warehouses/page.tsx`.
21. `ProductForm.tsx` multi-select; `products/page.tsx` warehouses column + 160 px spacer + warehouse filter **plus the `ProductsPageInner` + `<Suspense>` split of §5.4** (required by the `useSearchParams()` read of `?warehouseId=`).
22. `delivery/page.tsx` **tariff fetch → `apiGet<Tariff[]>('/delivery/tariffs', { all: true })`** + origin tabs + transit days; `orders/page.tsx` filter/columns; `orders/[id]/page.tsx` shipments card + tracking gating + items warehouse column.

**Checkpoint 2.3**: `npx tsc --noEmit -p apps/admin/tsconfig.json && npm run lint -w apps/admin && npm run admin:build` (fails loudly if the Suspense boundary is missing); manual: create TR warehouse → empty TR tab appears in Delivery; the warehouses page "Products" link opens `/products?warehouseId=…` with the filter preselected.

**Phase 2.4 — Web**
23. `lib/api.ts` `deliveryApi.quote`, `productsApi.deliveryEstimates`; i18n keys (§6.9 product/countries/checkout/orders/shipmentStatus); **`components/ui/AddressMapForm.tsx` `SUPPORTED_COUNTRIES` → `new Set<string>(DESTINATION_COUNTRIES)`** so a geocoded Chinese address can no longer be submitted into the now-`@IsIn`-guarded address endpoints.
24. `checkout/page.tsx` quote-based flow; product page ships-from card; `orders/[id]/page.tsx` shipments; `orders/page.tsx` count.

**Checkpoint 2.4**: `npx tsc --noEmit -p apps/web/tsconfig.json && npm run lint -w apps/web && npm run web:build`; manual: two-warehouse cart shows two shipment rows and two fixed fees (7500 + 4300 with the seeded tariffs); RAILWAY greyed with product names; a Chinese address in the map form is rejected client-side instead of 400-ing.

**Phase 2.5 — Mobile**
25. Types — the rest of the §7.1 PR-2 mirrors (`ShipmentStatus`, `ShipmentView`, `DeliveryQuote`, `DeliveryTypeQuote`, `ShipmentQuote`, `UnavailableLine`, `ProductDeliveryEstimate`, `ProductDeliveryEstimateOption`, `DESTINATION_COUNTRIES`, the `DeliveryTariff`/`DeliveryCalcResult`/`OrderDetail` additions and the drift guards); the `Country` union already gained `'CN'` in step 12. Then every `COUNTRY_CODES`/`COUNTRIES` const switched to `DESTINATION_COUNTRIES` (`checkout/address.tsx` L19, `checkout/delivery.tsx` L16, `checkout/confirm.tsx` L23, `profile/addresses.tsx`) so each screen's local `isCountry` type guard can never accept `'CN'`; `api.ts` quote/estimates; `delivery.ts` `fallbackDays` + `transitLabel`; i18n (§7.7 — extend `favorites`/`product`/`checkout`/`orders`/`countries`, add `shipmentStatus`/`notifications`, **do not re-add `orders.tracking`**); tests (`delivery.test.ts`, `api-endpoints.test.ts`, and the `bundle parity` describe added in step 11 now guards the new keys across ru/tr/fa).
26. `checkout/delivery.tsx`, `checkout/confirm.tsx`, `product/[id].tsx`, `orders/[id].tsx`, `src/store/notifications.ts` (`shipment_status` counts toward `orderBadge`).

**Checkpoint 2.5**: `npx tsc --noEmit -p apps/mobile/tsconfig.json && npm run test:coverage -w apps/mobile` (parity test green — a missing fa/tr key fails the suite).

**Phase 2.6 — E2E**: `test/orders-split.e2e-spec.ts` green (`configureApp(app)` called before `app.init()`, `wh-default` upserted, `wh-tr` created non-default, own tariff rows, `afterAll` cleanup). Commit PR 2 (`feat: warehouses, origin-aware tariffs and per-warehouse shipments`).

Deployment order for each PR: API image (migrations run by `prisma migrate deploy` in the Dockerfile.dev CMD / release step) → admin → web → mobile EAS release. Never deploy a client that sends `warehouseIds`, `originCountry`, `warehouseId`, `quantity`, or `POST /delivery/quote` before the API.

---

## 9. Risks, rollback, feature flags, follow-ups

**Risks**
- Origin assumption: default warehouse and tariff backfill hard-code `CN` / Guangzhou (migration §1.6 step 5 and seed). If the supplier ships from elsewhere, change the literal in both places before deploying.
- `ALTER TYPE "Country" ADD VALUE 'CN'` must stay in its own migration folder; combining it with the warehouses migration fails with "unsafe use of new value".
- `warehouses_single_default_idx` and `products.search_vector` are unmanaged by Prisma; future `prisma migrate dev` diffs emit DROPs that must be stripped (documented in `prisma/README.md`). The same index makes any second `isDefault: true` insert fail with P2002 — seeds and tests must upsert `wh-default`.
- Forgetting `npm run types:build` + `docker restart zarify-api` after shared-types edits yields confusing type errors.
- Fixed fee per shipment: a cart spanning two warehouses pays two fixed fees; every checkout UI itemises shipments. Old mobile builds still show the single-origin `calculate` estimate and may under-show the total — the server always charges the planner result.
- Web checkout totals rise for all orders once the quote replaces the fixedFee-only display (the old page under-reported delivery).
- Consolidation rule: the origin of a multi-warehouse product depends on the rest of the cart (documented in the planner file header).
- Managers can create unshippable states (products assigned only to an origin without tariffs); mitigated by the empty origin tab, `unavailable[]` with SKUs, greyed types — not prevented.
- Order-status roll-up is guarded (PAID/PROCESSING/SHIPPED, never downgrades); the manager shortcut (order SHIPPED cascades to shipments) can mark shipments SHIPPED without tracking numbers.
- Deleting a warehouse with no shipments cascades assignments; products silently fall back to the default warehouse (confirm text states it; no undo).
- Public `GET /products` exposes `likesCount` and warehouse `{id, name, country, city}`; street/contact data stays manager-only.
- Mobile favorites migration pushes every device-local favorite on the first login after upgrade; on a shared device the first account absorbs them (accepted; `reset()` + `setFlusher(null)` on logout going forward). Pending ops stay queued while the app is never reopened online — acceptable for favorites; do not copy this pattern for orders. Offline cache capped at 500.
- Mobile 401 handling: any favorites request made while signed out logs the user out and navigates to the login screen. The flusher's `isAuthenticated` guard plus the bootstrap-only installation are what keep guests out of that path — do not remove either, and do not call `favoritesApi.*` directly from a screen.
- Legacy shipments have zero weight/volume/rates (labelled "legacy" in admin). `order_items.shipment_id` is nullable; a hand-deleted shipment leaves items rendering `—`.
- Admin orders page still loads the full list plus shipments; the API already accepts `warehouseId`/`shipmentStatus` for a later switch to server-side filtering.
- `@IsIn(DESTINATION_COUNTRIES)` on address/order/calc DTOs rejects `CN`. Clients that derive their country list from the whole `Country` enum **can** send it once `CN` exists — `apps/web/src/components/ui/AddressMapForm.tsx:24` builds `SUPPORTED_COUNTRIES` from `Object.values(Country)` and would accept a Yandex-geocoded Chinese address. The mobile screens are guarded by hand-written lists instead (`app/checkout/delivery.tsx:16` and `app/checkout/confirm.tsx:23` both declare `const COUNTRIES: readonly Country[] = ['RU','BY','TR']` feeding a local `isCountry`, plus `COUNTRY_CODES` in `app/checkout/address.tsx:19` and `app/profile/addresses.tsx`) — those are correct today only by coincidence and go stale the moment someone regenerates them from the widened union. Phase 2.4 (step 23) and Phase 2.5 (step 25) switch every one of them to `DESTINATION_COUNTRIES`; if one is missed, the symptom is a 400 on `POST /addresses`.
- Next 15 fails the build on an unwrapped `useSearchParams()`; the two pages that read query params (web login, admin products) must keep their Suspense boundaries.
- `orderBy: { favorites: { _count } }` is a JOIN + GROUP BY; fine at the current catalog size.

**Rollback**
- PR 1: redeploy the previous API image; `favorites` table stays unused. Full DB reversal: `down.sql`.
- PR 2: redeploy the previous API image — extra tables/columns stay unused, `order_items.shipment_id` is nullable so order creation works, the old client's `findUnique({ country_deliveryType })` still finds one row per (country, type) while a single origin exists (do NOT create a second origin's tariffs before the admin build is deployed). Note that the *new* API image is safe to keep serving old clients even after a second origin exists, because `GET /delivery/tariffs` defaults to the default warehouse's origin (§3.5); the "single origin only" caution above applies to rolling **back** to the old image. Full DB reversal via the three `down.sql` files in reverse order (the `CN` enum value cannot be dropped — harmless).

**Feature flags**: none. Backward compatibility is guaranteed by additive contracts and defaults (§1.8); admin and web ship behind normal deploy order. The one endpoint whose **response** could have changed shape for existing clients is `GET /delivery/tariffs`; it is held to the old single-origin payload unless the caller passes `origin` or `all=true` (§3.5), so no already-installed mobile build sees a different list. Everything else added to existing responses is a new field on an object clients already ignore-by-default.

**Follow-ups (not in this plan)**: **extend `.github/workflows/ci.yml` so the client apps stop being unverified** — today `lint-and-test` covers only the API (§0.2), so the admin/web/mobile correctness of this plan rests entirely on local gates a reviewer cannot see. Add a `clients` job (needs: nothing beyond `npm ci` + `npm run types:build`) running `npx tsc --noEmit -p apps/mobile/tsconfig.json`, `npm test -w apps/mobile`, `npm run admin:build` and `npm run web:build`; the two `next build` steps are what would catch a missing `<Suspense>` boundary in CI instead of at deploy time. Optionally a second job for the API e2e specs against `docker-compose.test.yml`. A mobile notifications-list screen that renders `metadata.titleKey` (the API already writes it); optional-auth `isFavorite` on public product routes if warehouse name/city must be hidden from guests; cost-optimal warehouse choice (contained in planner pass B); server-side filtering on the admin orders page; per-shipment delivery type; stock per warehouse.

---

## 10. Definition of done

- [ ] `packages/shared-types` contains every type of §2, with `WarehouseSummary` + `ProductListItem.warehouses` shipped in PR 1; `npm run types:build` succeeds.
- [ ] `schema.prisma` contains §1.1-1.5 verbatim; three migration folders exist with `migration.sql` + `down.sql`; `prisma/README.md` documents intentional drift and the `wh-default` upsert rule; `npx prisma validate`, `migrate deploy`, `generate` succeed; the four verification queries hold on dev DB after seed.
- [ ] `npm run api:lint`, `npm run api:test`, `npm run api:build` green; new specs exist: `favorites.service.spec.ts`, `products.includes.spec.ts`, `warehouses.service.spec.ts`, `delivery/shipment-planner.spec.ts`, `delivery.service.spec.ts`, `orders.service.spec.ts`, `orders/shipments.service.spec.ts`, the notifications-mapper assertion, plus the added cases in `products.service.spec.ts` (**with its providers array extended by `WarehousesService` and `DeliveryService`**) and `cart.service.spec.ts`.
- [ ] `GET /products/:id` returns all media rows (the detail include has no `take` on `media`), while `GET /products` returns one.
- [ ] `test/favorites.e2e-spec.ts` and `test/orders-split.e2e-spec.ts` pass against `docker-compose.test.yml`, both calling the `configureApp(app)` exported from `main.ts` before `app.init()`, seeding their own catalog rows, upserting `wh-default`, and cleaning up in `afterAll`.
- [ ] Swagger at `/docs` lists tags `favorites` and `warehouses` and the routes: `GET/PUT/DELETE /favorites…`, `POST /favorites/sync`, `GET /products/:id/delivery-estimates`, `GET/POST /warehouses`, `GET/PATCH/DELETE /warehouses/:id`, `POST /delivery/quote`, `PATCH /orders/:id/shipments/:shipmentId`.
- [ ] `POST /delivery/calculate` without `originCountry` returns the pre-migration numbers; **`GET /delivery/tariffs` with no query parameters returns only the default warehouse origin (the pre-migration payload), `?origin=` one other origin and `?all=true` the full matrix**; `POST /orders` with the current web/mobile payload still creates orders (single shipment when one warehouse); a shipment status change produces a notification whose `type` stays `shipment_status`.
- [ ] `DeliveryTypeQuote` and `PlannerResult` are discriminated unions on `available`; no consumer in the API, web or mobile uses a `!` assertion on `totalCost`, and `PATCH /orders/:id/shipments/:shipmentId` with `{ "trackingNumber": null }` clears the tracking number while omitting the key leaves it unchanged (both covered by `shipments.service.spec.ts`).
- [ ] `GET /products/:id/delivery-estimates` is `@Public()` and leaks no tariff rates: the response has no `ratePerKg`, `ratePerM3` or `fixedFee`, and `estimatedCost` is the variable cost only, labelled in the UI as excluding the per-shipment fee.
- [ ] `PlannerLine` has exactly one producer — `CartService.getCartForPlanner` — used by both `DeliveryService.quote` and `OrdersService.create`; no code path builds planner lines from `cart.items` / `ProductListItem.warehouses`.
- [ ] `products.includes.ts` reproduces the pre-refactor includes verbatim (`git diff` on `products.service.ts` shows the two literals moved, not edited) and `products.mapper.ts` / `orders.mapper.ts` derive their row types from `typeof PRODUCT_INCLUDE` · `typeof PRODUCT_LIST_INCLUDE` · `typeof ORDER_LIST_INCLUDE` · `typeof ORDER_DETAIL_INCLUDE` instead of restating them.
- [ ] Admin: `tsc --noEmit`, `next lint`, `next build` green (the products page renders inside `<Suspense>`); every new string in en/ru/tr with `warehouses`/`delivery`/`shipmentStatus`/`dashboard` added as new sections; `COUNTRY_CONFIG.CN` present; manual QA: warehouses CRUD + make-default + delete guards (400/409 surfaced); product assignment round-trip; tariff matrix with two origins + transit days; orders warehouse filter; shipment status/tracking PATCH refreshes the order; single-shipment tracking mirrored to `order.trackingNumber`; roll-up on a PAID order and no roll-up on a NEW order.
- [ ] `packages/shared-types` exports **no** `DELIVERY_ORDER`; the API's quoting order is `DELIVERY_TYPE_ORDER` in `apps/api/src/modules/delivery/delivery.constants.ts`; `apps/mobile/src/lib/delivery.ts:29` still owns the AIR-first `DELIVERY_ORDER` and `__tests__/lib/delivery.test.ts` (`DELIVERY_ORDER[0] === 'AIR'`) is green.
- [ ] Web: `tsc --noEmit`, `next lint`, `next build` green (login page wrapped in `<Suspense>`, `next` defaults to `/catalog`); guest heart persists with no network call → login merges → `/favorites` paginated and removal works; checkout shows per-type totals, shipments, greyed unavailable types, and sends `address.country`; `AddressMapForm` offers only `DESTINATION_COUNTRIES`; product page shows ships-from estimates; order detail shows shipments; **every key added to `apps/web/src/lib/i18n.tsx` has the renderer named in §6.9** — no `orders.tracking` (the shipment tracking line reuses the pre-existing `orders.trackingNumber`), no `header.favorites`, no web-side `favorites.signInHint`.
- [ ] Mobile: `tsc --noEmit` green; `npm run test:coverage -w apps/mobile` ≥ 80 % lines on `src/lib` + `src/store`; **`__tests__/lib/i18n.test.ts` contains the `bundle parity` describe and it passes for ru/tr/fa against en** (with `resources`/`getBundle` exported from `src/lib/i18n.ts`); no duplicate `orders.tracking` key; store v1 → v2 migration queues adds; a guest heart tap makes no request and does not navigate to login; offline toggle → reconnect flush verified manually; checkout uses `POST /delivery/quote`; product page ships-from section; order detail shipments; `performLogout` resets favorites and clears the flusher; `shipment_status` notifications raise the orders badge.
- [ ] `ProductCascadeService` deletes favorites and product_warehouses rows in its transaction.
- [ ] No existing column renamed or dropped; `products` table untouched; `seed-catalog.ts` and `reseed-products.ts` untouched.
- [ ] Commit messages follow `feat: …` convention; PR descriptions include the operational checklist: rename `wh-default` to the real address/contact in admin; fill tariffs for any new origin BEFORE assigning products; audit with the "default warehouse only" product filter.