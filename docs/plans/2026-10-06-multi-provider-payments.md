# Zarify Shop — Multi-Provider Payments with Deposit + Balance

> **Date:** 2026-10-06 · **Base:** `a61eb46` (= `b2b_shop` main `f3113b1c`)
> **Companion:** `docs/plans/2026-10-06-cloud-staging-and-google-play-testing.md`. This plan also closes that plan's blocker **B2**, the public `mock-callback` endpoint.

## Status

| PR | State |
|---|---|
| **A — Payments core** | **Implemented 2026-10-06**, then hardened after a security review on 2026-10-07 (see below). Uncommitted on `claude/zarify-deployment-store-plan-667988`. API: 24 suites / 306 tests green. **E2E green on 2026-10-07** against real PostgreSQL (2 suites / 6 tests; the run exits cleanly without `--forceExit`). It shows that all 11 migrations apply to an empty database; the reference rows exist; the deposit → confirm → balance flow ends `PAID`; the pending-attempt reuse works with Decimal filters; and the row lock counts 5 concurrent completions once. |
| B — YooKassa | Not started. The `yookassa` method row exists and is listed as "not configured" until the adapter lands. |
| **C — Admin** | **Implemented 2026-10-07.** Order payments panel (confirm with final price, record a manual payment, mark a bank transfer received, cancel an attempt). Payment-stage column and filter on the orders list. **Payments** page: deposit % (owner), methods table with on/off toggle, readiness, a per-method editor, and "add bank account". `tsc` and `next build` pass. |
| **D — Buyer apps** | **Implemented 2026-10-07.** Mobile: `orders/[id]/pay` screen (method picker, `expo-web-browser` auth session, polling every 2 s within a time budget, bank-transfer requisites with copy), payment card on the order screen, checkout lands on the pay screen, i18n in en/ru/tr/fa. Web: `/orders/[id]/pay` with the same flow (full-page redirect + `?paymentId=` return), stage badge and filter in the orders list, i18n in en/ru/tr. Mobile: 26 suites / 368 tests. Web `next build` passes. |

Security hardening of part A (2026-10-07):
- **Stale attempts.** When a sibling attempt succeeds, a newer attempt supersedes it, or the order is confirmed, cancelled or paid manually, our own PENDING `BANK_TRANSFER`/`TEST` attempts are voided (`stale-attempts.ts`). Real-provider attempts are never voided locally.
- **Every money write locks the order row** (`SELECT … FOR UPDATE`, `order-lock.ts`). Attempt creation re-derives the amount under that lock.
- **Manual payments.** Rejected on cancelled orders, on a duplicate reference, and above what is still owed. A received date more than 5 minutes in the future is rejected.
- **Rate limit.** At most 10 attempts per order per minute, counted in Redis. It fails open if Redis is down.
- **Return URLs** are validated at boot. Bare `http(s):`/`javascript:`-style schemes are refused, plain `http` is allowed only for localhost/emulator, and a prefix must end with `/`.
- **The buyer sees only whitelisted failure codes.** Everything else reads `payment_failed`.
- **Money inputs pass through `@IsMoney()`:** positive, at most 2 decimals, bounded.
- **Test checkout links** are HMAC-signed and expire after 30 minutes. The `sig` value is redacted from logs along with auth headers and cookies.
- **Database CHECKs:** amount > 0, `paid_amount` ≥ 0, deposit 0–100, singleton settings row.

Fixes from the parts C/D code review (2026-10-07):
- **Admin "received on" date.** It used to send noon UTC, which the API refused as "in the future" until 15:00 Moscow time. The date is now the manager's local day, clamped to now.
- **Mobile pay screen could spin forever.** Polling now runs on a time budget: 30 s after the checkout sends the buyer back, 6 s after they close it themselves. It stops on a read error. A new "Payment not completed" state offers "Try again".
- **Order status rules in the API.** A `NEW` order can only be cancelled, because fulfilment waits for the confirmed price. `CANCELLED` is final. The other manual moves stay free. Both admin pages follow these rules.
- **Overpayments can be recorded.** "Record payment" above what is owed needs an explicit `allowOverpayment` tick; the order then reads as overpaid. The 409 on a voided invoice now points to recording a manual payment.
- **Fresher data on mobile.** Order screens always revalidate, and order-update pushes invalidate the cache. The method list is keyed by payment stage.
- **Web pay page.** Polling uses a time budget and retries transient errors. The timer is cleared on unmount. A failed load offers a retry instead of redirecting to `/orders`. The busy button is reset after a back-forward cache restore.
- **Smaller fixes:**
  - `@IsMoney` tolerance now scales with the amount (it used to reject e.g. 270000000.03).
  - The confirmation notification is shown in the buyer's language on web.
  - Admin shows exact kopecks in the "Due" tooltip.
  - Accessibility labels added; copy failures handled.

Open follow-ups:
- **M5:** price-change audit log, plus an owner-approval threshold for large adjustments at confirmation.
- **Legacy `PARTIAL` orders:** the backfill can't know how much was paid, so they read as "balance due". A manager should record the real amount.
- **Staff see `payment_failed` too.** The public failure-code whitelist is also applied to the admin view. Managers should get the raw provider reason; this matters once YooKassa (part B) lands.
- **`NODE_ENV` defaults to `development`** when unset, which would let the test-provider guard pass. Set `NODE_ENV=production` explicitly in staging and prod images.
- Unused i18n keys (`payments.history`, `attemptStatus`, `purpose` in buyer apps): remove them, or use them for an attempt-history list.

Deviations from the plan below, decided during part A:
- **Reference rows live in the migration**, not `seed.ts`: payment settings (5%) and the `yookassa` / `bank_transfer` / `test` methods must exist in every environment, including ones that never run the demo seed.
- **The server appends `?paymentId=<id>` to the return URL** it hands a provider (`return-url.ts → withPaymentId`). The client picks the URL before the attempt exists, and a web page returning from a hosted checkout has lost its state.
- **Order creation now derives the country from the buyer's own address** and rejects someone else's address (it previously trusted both `addressId` and `country`).
- **Mobile contract drift guards were inert** (`Extends<>` resolving to `never` compiles); they now fail the build on a mismatch, which is how the missing `CONFIRMED` was caught.
- Pre-existing, **not fixed**: shared-types `AdminUser*.accountType` says `'COMPANY'` where the database says `LEGAL`; the order-created notification labels a RUB amount with the buyer's display currency.

## Goal

Buyers pay through **whichever methods the owner has enabled for the order's region**, using a payment flow built for wholesale:

1. **5% deposit right after ordering.** The order is created as today and the deposit is payable immediately.
2. **The manager confirms the order and sets the final price.** This means the final delivery cost and an optional ± adjustment with a reason.
3. **The buyer pays the remaining balance** (final price − deposit). When the balance arrives, the order becomes `PAID` automatically.

Providers are pluggable adapters. The owner selects in the admin which methods are offered in which country. Adding a provider means writing one adapter class plus one database row. No checkout code changes.

## Decisions taken (2026-10-06)

| Topic | Decision |
|---|---|
| Russia | **YooKassa** (hosted page: cards, SBP, SberPay, T-Pay) + bank transfer by invoice |
| Belarus | **Bank transfer only** for now. bePaid (cards + ERIP) is the planned next adapter. |
| Turkey | **Bank transfer only** for now. iyzico/PayTR need a Turkish legal entity. |
| Timing | **5% deposit after ordering → manager confirms final price → balance** |
| Everywhere | **Test provider** (fake hosted checkout) on dev/staging only, replacing `POST /payments/mock-callback` |

## Defaults I'm assuming (change any of these before PR A merges)

| # | Question | Default |
|---|---|---|
| A1 | What is the buyer's "region"? | The order's **destination country**, which is the delivery address country. The server now **derives** it from the address instead of trusting the client's `country` field (`orders/dto/order.dto.ts:34-36`). |
| A2 | Can a manager confirm before the deposit is paid? | **No.** An off-system deposit (bank transfer) is recorded by the manager first ("Record payment"), and then confirmation is allowed. |
| A3 | What can the manager change at confirmation? | **Final delivery cost** and **one adjustment** (± amount + reason, e.g. a discount or surcharge). Editing line items or quantities is out of scope. |
| A4 | Deposit percent | A global **owner setting, default 5%**. It is snapshotted on every order (`depositPercent`, `depositAmount`), so changing the setting never alters existing orders. 0% skips the deposit stage. |
| A5 | Order cancelled after the deposit was paid | No automatic refund. The order shows **"Refund review"** to managers, and refunds are manual. A YooKassa refund API call is a follow-up. |
| A6 | Charge currency | **RUB** for every method, because order totals are stored in RUB (`currency.service.ts:12-17`). The schema already carries `currency` on each payment for future BYN/TRY adapters. |
| A7 | 54-FZ fiscal receipts | **Not in v1** (the YooKassa *test shop* doesn't need them). **A blocker for production card/SBP payments from individuals.** The deposit scheme ("аванс/частичная предоплата" receipt, then a settlement receipt at shipment) needs the accountant's sign-off. Tracked as follow-up F1. |

---

## 1. Current state (what we build on)

- **Order money:**
  - `subtotal`, `deliveryCost` and `total` are in **RUB** (`schema.prisma:455-479`). There is no currency column.
  - `paymentStatus` (UNPAID/PARTIAL/PAID) exists, but `PARTIAL` has no `paidAmount` behind it (`shared-types/src/index.ts:21-28`).
- **Payment status is hand-toggled:**
  - Admin flips payment status through `PATCH /orders/:id/status` (`orders.service.ts:219-239`; admin `orders/[id]/page.tsx:174-206`).
  - `OrderStatus.PAID` is also set by hand.
- **Payments module:**
  - The only payment code is the public `mock-callback` (`payments.controller.ts:28-36`).
- **Checkout:**
  - Mobile: address → delivery → confirm → `POST /orders` → `/orders` (`apps/mobile/app/checkout/confirm.tsx:159-174`).
  - Web: same shape in `apps/web/src/app/(shop)/checkout/page.tsx`. Neither has a payment step.
- **Infrastructure we can reuse:**
  - `@nestjs/schedule` + Redis locks (`currency.service.ts` cron pattern).
  - Node 22 global `fetch` (no HTTP client dependency needed).
  - `expo-linking` is installed. `expo-web-browser` is **not**; add it with `npx expo install expo-web-browser`.

---

## 2. Domain model

### 2.1 Money stages (pure function, single source of truth)

```
                 create order
                      │  depositAmount = round(total × depositPercent%)
                      ▼
   ┌──────────── AWAITING_DEPOSIT ────────────┐   (skipped when depositAmount = 0)
   │                  │ paidAmount ≥ depositAmount
   │                  ▼
   │        AWAITING_CONFIRMATION                 manager: POST /orders/:id/confirm
   │                  │ finalTotal = subtotal + finalDeliveryCost + adjustment
   │                  ▼
   │          AWAITING_BALANCE ──────────────────┐ paidAmount ≥ finalTotal
   │                                             ▼
   │                                           PAID  (OVERPAID if paidAmount > finalTotal)
   └── order CANCELLED: NONE (nothing paid) or REFUND_REVIEW (paidAmount > 0)
```

`apps/api/src/modules/payments/payment-state.ts` is the only place that interprets money:

```ts
export type PaymentStage =
  | 'AWAITING_DEPOSIT' | 'AWAITING_CONFIRMATION' | 'AWAITING_BALANCE'
  | 'PAID' | 'OVERPAID' | 'REFUND_REVIEW' | 'NONE';

export interface OrderMoney {
  status: OrderStatus;
  total: Decimal;              // estimate at checkout
  depositAmount: Decimal;
  finalTotal: Decimal | null;  // set at confirmation
  paidAmount: Decimal;         // Σ SUCCEEDED payments
}

export function derivePaymentState(o: OrderMoney): {
  stage: PaymentStage;
  amountDue: Decimal;                 // what the buyer can pay right now (0 when nothing is payable)
  purpose: PaymentPurpose | null;     // DEPOSIT | BALANCE | null
  paymentStatus: PaymentStatus;       // legacy enum kept in sync: UNPAID | PARTIAL | PAID
};
```

The legacy fields are **derived, never set by hand**:
- `paymentStatus` is UNPAID when paid = 0, PAID when confirmed and paid ≥ finalTotal, and PARTIAL otherwise.
- `paidAt` is the timestamp of the payment that completed the order.

Rounding: `Decimal`, half-up, 2 decimals (kopecks). The deposit is computed once at creation.

### 2.2 Order status changes

- Add **`OrderStatus.CONFIRMED`** between `NEW` and `PAID`.
- `CONFIRMED` is reachable **only** through `POST /orders/:id/confirm`.
- `PAID` is reachable **only** automatically, when the balance is fully paid (by any provider, including a manual record).
- The generic `PATCH /orders/:id/status` keeps today's free transitions for the other statuses (PROCESSING, SHIPPED, DELIVERED, CANCELLED).
- Sending a `PaymentStatus` value, `CONFIRMED` or `PAID` to that endpoint returns **400** with a pointer to the new endpoints.

### 2.3 Prisma schema (one migration, `20261006120000_payments_ledger`)

```prisma
enum OrderStatus { NEW CONFIRMED PAID PROCESSING SHIPPED DELIVERED CANCELLED }

enum PaymentProvider  { TEST BANK_TRANSFER YOOKASSA }   // + BEPAID, IYZICO … later (one enum value + adapter)
enum PaymentPurpose   { DEPOSIT BALANCE }
enum PaymentTxStatus  { PENDING SUCCEEDED FAILED CANCELED }

model Order {
  // … existing fields …
  currency          Currency  @default(RUB)
  depositPercent    Decimal   @default(0) @map("deposit_percent")     @db.Decimal(5, 2)
  depositAmount     Decimal   @default(0) @map("deposit_amount")      @db.Decimal(14, 2)
  finalDeliveryCost Decimal?  @map("final_delivery_cost")             @db.Decimal(14, 2)
  priceAdjustment   Decimal?  @map("price_adjustment")                @db.Decimal(14, 2) // signed
  adjustmentNote    String?   @map("adjustment_note")
  finalTotal        Decimal?  @map("final_total")                     @db.Decimal(14, 2)
  confirmedAt       DateTime? @map("confirmed_at")
  confirmedById     String?   @map("confirmed_by_id")
  paidAmount        Decimal   @default(0) @map("paid_amount")         @db.Decimal(14, 2)
  payments          Payment[]
}

/// What buyers can pick. Admin-managed; secrets never live here (env only).
model PaymentMethod {
  id             String          @id @default(uuid())
  code           String          @unique            // 'yookassa', 'bank_transfer_ru', 'test'
  provider       PaymentProvider
  providerMethod String?         @map("provider_method") // adapter preselect, e.g. 'sbp' | 'bank_card'; null = provider page decides
  countries      Country[]
  accountTypes   AccountType[]   @map("account_types")  // empty = everyone
  purposes       PaymentPurpose[]                       // empty = deposit and balance
  minAmount      Decimal?        @map("min_amount") @db.Decimal(14, 2)
  maxAmount      Decimal?        @map("max_amount") @db.Decimal(14, 2)
  isEnabled      Boolean         @default(false) @map("is_enabled")
  sortOrder      Int             @default(0) @map("sort_order")
  // Translations follow the catalog's sibling-column convention (Russian source + nullable siblings).
  name           String
  nameEn         String?         @map("name_en")
  nameTr         String?         @map("name_tr")
  nameFa         String?         @map("name_fa")
  description    String?
  descriptionEn  String?         @map("description_en")
  descriptionTr  String?         @map("description_tr")
  descriptionFa  String?         @map("description_fa")
  settings       Json?           // non-secret, provider-validated (bank requisites for BANK_TRANSFER)
  createdAt      DateTime        @default(now()) @map("created_at")
  updatedAt      DateTime        @updatedAt @map("updated_at")
  payments       Payment[]
  @@map("payment_methods")
}

/// One attempt to move money for one order stage. Immutable once final.
model Payment {
  id                String          @id @default(uuid())   // also the provider idempotency key
  orderId           String          @map("order_id")
  methodId          String?         @map("method_id")      // null = manual record without a method
  provider          PaymentProvider
  purpose           PaymentPurpose
  status            PaymentTxStatus @default(PENDING)
  amount            Decimal         @db.Decimal(14, 2)
  currency          Currency
  providerPaymentId String?         @map("provider_payment_id")
  providerStatus    String?         @map("provider_status")   // raw, for support/debugging
  confirmationUrl   String?         @map("confirmation_url")
  returnUrl         String?         @map("return_url")
  failureReason     String?         @map("failure_reason")
  reference         String?                                  // bank payment-order number etc.
  createdById       String          @map("created_by_id")    // buyer or manager
  recordedById      String?         @map("recorded_by_id")   // manager who confirmed a manual payment
  expiresAt         DateTime?       @map("expires_at")
  paidAt            DateTime?       @map("paid_at")
  createdAt         DateTime        @default(now()) @map("created_at")
  updatedAt         DateTime        @updatedAt @map("updated_at")
  order             Order           @relation(fields: [orderId], references: [id])
  method            PaymentMethod?  @relation(fields: [methodId], references: [id])
  @@unique([provider, providerPaymentId])
  @@index([orderId])
  @@index([status, createdAt])
  @@map("payments")
}

/// Append-only log of every webhook / provider sync (audit + debugging + dispute evidence).
model PaymentEvent {
  id               String          @id @default(uuid())
  provider         PaymentProvider
  eventType        String          @map("event_type")
  providerObjectId String?         @map("provider_object_id")
  paymentId        String?         @map("payment_id")
  payload          Json
  error            String?
  receivedAt       DateTime        @default(now()) @map("received_at")
  @@index([providerObjectId])
  @@map("payment_events")
}

/// Singleton (id = 1), OWNER-editable.
model PaymentSettings {
  id             Int      @id @default(1)
  depositPercent Decimal  @default(5) @map("deposit_percent") @db.Decimal(5, 2)
  updatedAt      DateTime @updatedAt @map("updated_at")
  @@map("payment_settings")
}
```

**Backfill for existing orders** (all staging/dev data): `depositPercent = 0`, `depositAmount = 0`, `finalTotal = total`, `paidAmount = (paymentStatus = 'PAID' OR status = 'PAID') ? total : 0`. Existing orders therefore read as "confirmed, balance due" or "paid", and nothing becomes unpayable.

Also fix the stale schema comment on `Currency.CNY`. **RUB** is the stored and charged base, per `currency.service.ts:12-17`.

---

## 3. Provider architecture

```
payments/
  payments.module.ts
  payment-state.ts                 ← pure (2.1)
  method-availability.ts           ← pure: which methods a given order can use
  return-url.ts                    ← pure: allowlist check
  payments.service.ts              ← orchestration: attempts, apply status, ledger, notifications
  payment-methods.service.ts       ← admin CRUD + localization
  payment-settings.service.ts
  payments-reconcile.cron.ts       ← sync PENDING online attempts (missed webhooks)
  controllers/
    order-payments.controller.ts   ← buyer + manager routes under /orders/:id
    payment-methods.controller.ts  ← admin
    payment-webhooks.controller.ts ← public, per provider
    test-checkout.controller.ts    ← dev/staging only
  providers/
    payment-provider.ts            ← interface + DI token
    provider-registry.ts
    test/test.provider.ts
    bank-transfer/bank-transfer.provider.ts (+ settings schema)
    yookassa/yookassa.provider.ts, yookassa.client.ts, yookassa.types.ts, yookassa-ip.ts
```

### 3.1 Adapter contract

```ts
export const PAYMENT_PROVIDERS = Symbol('PAYMENT_PROVIDERS');

export type ProviderAction =
  | { type: 'redirect'; url: string }
  | { type: 'bank_transfer'; instructions: BankTransferInstructions }
  | { type: 'none' };

export interface ProviderStatus {
  providerPaymentId: string;
  status: PaymentTxStatus;           // normalized
  providerStatus: string;            // raw
  amount: string;                    // "61.73"
  currency: Currency;
  failureReason?: string;
  paidAt?: Date;
}

export interface PaymentProviderAdapter {
  readonly provider: PaymentProvider;
  readonly kind: 'online' | 'offline';
  /** Env credentials present (online) — unavailable methods are hidden, never errored at runtime. */
  isConfigured(): boolean;
  /** Validates PaymentMethod.settings when the admin saves it; returns error messages. */
  validateSettings(settings: unknown): string[];
  createPayment(input: CreatePaymentInput): Promise<{ action: ProviderAction; status?: ProviderStatus; expiresAt?: Date }>;
  /** Online only: authoritative status read from the provider API. */
  fetchStatus?(providerPaymentId: string): Promise<ProviderStatus>;
  /** Online only: authenticate + parse a webhook; returns provider ids whose status must be (re)read. */
  parseWebhook?(req: { headers: Record<string, string | string[] | undefined>; rawBody: Buffer; ip: string }): Promise<{ eventType: string; providerPaymentIds: string[] }>;
}
```

Adapters are Nest providers collected into `PAYMENT_PROVIDERS` (a multi-provider factory) and resolved by `ProviderRegistry.get(provider)`. Registration is conditional: `TestProvider` is registered only when `PAYMENTS_TEST_PROVIDER_ENABLED=true`.

### 3.2 Method availability (pure, unit-tested)

A method is offered for an order when **all** of these hold:
- `isEnabled`;
- its adapter is registered and `isConfigured()`;
- `validateSettings(settings)` is empty;
- `order.country ∈ countries`;
- `accountTypes` is empty or contains the buyer's `accountType`;
- `purposes` is empty or contains the current `purpose`;
- `minAmount ≤ amountDue ≤ maxAmount` when those bounds are set.

Methods are sorted by `sortOrder`, then `code`. Names come back in the request language (`Accept-Language`, the same resolution the catalog uses) with a Russian fallback.

Seeded rows:
- `test`: TEST, RU/BY/TR, enabled.
- `yookassa`: YOOKASSA, RU, enabled, and hidden until the env keys exist.
- `bank_transfer`: BANK_TRANSFER, RU/BY/TR, **disabled** until the owner enters the bank requisites.

### 3.3 Status application: idempotent by construction

`PaymentsService.applyProviderStatus(paymentId, s: ProviderStatus)` runs inside **one transaction**:

1. **Guard the transition.** `UPDATE payments SET status=… WHERE id=:id AND status='PENDING'`. If 0 rows were affected, the payment is already final, so return (this absorbs duplicate webhooks and races between webhooks and the cron).
2. **Check the amount.** For SUCCEEDED, the provider's `amount`/`currency` must equal the row's. On a mismatch, do not apply: write a `PaymentEvent` with `error`, log it at error level, and leave the payment PENDING for review.
3. **Recompute the ledger.** `paidAmount = SUM(amount) WHERE status='SUCCEEDED'`. It is recomputed, never incremented. Then derive `paymentStatus`/`paidAt` through `derivePaymentState`. If the order is `CONFIRMED` and fully paid, set `status = PAID`.
4. **Notify.** After commit, notify the buyer ("Deposit received", "Payment received, order paid") and the managers.

### 3.4 Creating an attempt (buyer)

`POST /orders/:id/payments { methodCode, returnUrl? }`:

- **Ownership.** The order must belong to the caller.
- **Amount and purpose.** Both come from `derivePaymentState`, **never from the client**. If `amountDue = 0`, return 409.
- **Method.** The method must be in the available list (3.2). If it isn't, return 400.
- **Return URL.** `returnUrl` must match a `PAYMENT_RETURN_URL_PREFIXES` entry (`zarify://`, `exp://` in dev, `https://shop.<domain>/`); otherwise return 400. This prevents open redirects.
- **Reuse.** If a PENDING attempt exists for the same order + purpose + method and is not expired, return it unchanged. This makes double-taps idempotent.
- **Create.** Otherwise insert a `Payment` (id = idempotency key) and call `adapter.createPayment`.
  - On a provider 4xx, mark the attempt FAILED with the reason and return 502 with a friendly message.
  - On a timeout or 5xx, retry once **with the same idempotency key**, then mark it FAILED (`provider_unavailable`).
- **Response.** `201 { payment: PaymentView, action }`.
- **Polling.** `GET /orders/:id/payments/:paymentId` lets the buyer poll. For a PENDING online attempt older than 5 seconds, the read also calls `fetchStatus`, throttled to once every 5 seconds per payment through Redis. The return screen therefore resolves even when the webhook is late.

### 3.5 Providers in v1

**TEST** (online; dev and staging only)
- **Create.** `createPayment` returns `redirect` to `${API_PUBLIC_URL}/payments/test-checkout/:paymentId?sig=<HMAC(paymentId)>`.
- **Page.** A minimal HTML page shows the order number, amount and two buttons: **Pay** and **Decline**.
- **Complete.** `POST …/complete` re-checks the HMAC, applies SUCCEEDED or FAILED through `applyProviderStatus`, and returns a 303 redirect to the attempt's `returnUrl`.
- **Outcome.** Testers on staging exercise the real redirect flow on Android and web without a merchant account. This **replaces** `POST /payments/mock-callback`, which is deleted.

**BANK_TRANSFER** (offline)
- **Settings** (validated): `recipient`, `inn`, `kpp?`, `bankName`, `bik`, `account`, `corrAccount`, `swift?`, `iban?`, `currency` (RUB in v1).
- **Create.** `createPayment` returns `bank_transfer` instructions: requisites, the amount, and the payment purpose (`Оплата по заказу ZS-20261007-0001 (предоплата 5%)`). It includes no PDF in v1 (follow-up F2). The attempt stays **PENDING**.
- **Manager actions:**
  - `POST /payments/:id/mark-received { reference, receivedAt? }` → SUCCEEDED.
  - `POST /payments/:id/cancel` → CANCELED.
- **Manual record.** `POST /orders/:id/payments/manual { amount, purpose, reference, receivedAt? }` records money that arrived outside the app (a manager action that creates a SUCCEEDED BANK_TRANSFER row with `recordedById`).

**YOOKASSA** (online; RU)
- **Client.** `POST https://api.yookassa.ru/v3/payments` with Basic `YOOKASSA_SHOP_ID:YOOKASSA_SECRET_KEY` and `Idempotence-Key: <payment.id>`. The body:
  - `amount: { value: "61.73", currency: "RUB" }`;
  - `capture: true`;
  - `confirmation: { type: "redirect", return_url }`;
  - `description: "Заказ ZS-… — предоплата"` (trimmed to 128 characters);
  - `metadata: { paymentId, orderId, orderNumber }`;
  - `payment_method_data: { type: providerMethod }` only when the method preselects one.
- **Status mapping:**
  - `pending` and `waiting_for_capture` → PENDING. With `capture: true`, `waiting_for_capture` is unexpected, so log it.
  - `succeeded` → SUCCEEDED.
  - `canceled` → CANCELED, with `cancellation_details.reason` stored as the failure reason.
- **Webhook** `POST /payments/webhooks/yookassa`:
  - YooKassa webhooks are **unsigned**. Authenticity therefore rests on two checks:
    1. The source IP must be in YooKassa's published ranges (`185.71.76.0/27`, `185.71.77.0/27`, `77.75.153.0/25`, `77.75.156.11`, `77.75.156.35`, `77.75.154.128/25`, `2a02:5180::/32`). This requires `trust proxy` behind Caddy and can be switched off with `YOOKASSA_WEBHOOK_IP_CHECK=false` for local tunnels.
    2. **We never trust the body.** We re-read the payment through `GET /v3/payments/{id}` and apply only that result.
  - Every webhook is logged in `PaymentEvent`.
  - The response is **200** for handled and ignored events. Return **500 only on our own transient failure**, such as the DB being down, so YooKassa retries; it keeps retrying for 24 hours.
- **Reconciliation cron** (every 10 minutes, behind a Redis lock, the same pattern as the CBR cron): PENDING YooKassa attempts aged 2 minutes to 48 hours go through `fetchStatus` and `apply`. PENDING attempts older than 48 hours are marked CANCELED (`expired`).
- **Test shop setup** goes into `apps/api/README` or the runbook: create a YooKassa test shop, put its keys in the staging env, set the webhook URL to `https://api.staging.<domain>/payments/webhooks/yookassa`, and use the YooKassa test cards.

---

## 4. API surface

| Method & path | Who | Purpose |
|---|---|---|
| `GET /orders/:id` (extended) | buyer (own) / manager | `OrderDetail.payment: OrderPaymentSummary` (stage, currency, depositPercent, depositAmount, finalDeliveryCost, priceAdjustment, adjustmentNote, finalTotal, paidAmount, amountDue, purpose, payments[]) |
| `GET /orders` (extended) | buyer / manager | `OrderListItem.paymentStage`, `amountDue` |
| `GET /orders/:id/payment-methods` | buyer (own) | Available methods for the current stage (3.2), localized |
| `POST /orders/:id/payments` | buyer (own) | Create or reuse an attempt (3.4) → `{ payment, action }` |
| `GET /orders/:id/payments/:paymentId` | buyer (own) / manager | Poll one attempt (with throttled provider sync) |
| `POST /orders/:id/confirm` | MANAGER, OWNER | `{ finalDeliveryCost?, priceAdjustment?, adjustmentNote? }`. Requires `NEW` + deposit covered; sets `finalTotal`, moves to `CONFIRMED` (or straight to `PAID` if already covered); notifies the buyer with the balance due |
| `POST /orders/:id/payments/manual` | MANAGER, OWNER | Record off-system money |
| `POST /payments/:id/mark-received` · `POST /payments/:id/cancel` | MANAGER, OWNER | Bank-transfer attempt lifecycle |
| `GET /payment-methods` · `PATCH /payment-methods/:id` · `POST /payment-methods` | OWNER (MANAGER read-only) | Admin catalog; settings are validated by the adapter |
| `GET /payment-settings` · `PATCH /payment-settings` | OWNER | `depositPercent` (0–100) |
| `POST /payments/webhooks/yookassa` | public (IP + re-fetch) | Provider webhook |
| `GET/POST /payments/test-checkout/:paymentId[/complete]` | public (HMAC), test only | Fake hosted checkout |
| ~~`POST /payments/mock-callback`~~ | — | **Deleted** |

Confirmation validation:
- `finalDeliveryCost ≥ 0`.
- `adjustmentNote` is required when `priceAdjustment ≠ 0`.
- `finalTotal = subtotal + finalDeliveryCost + priceAdjustment` must be **> 0**.
- If `finalTotal < paidAmount`, the order goes straight to OVERPAID/PAID and managers see "Refund review".

Shared types go into `@zarify/shared-types`:
- `PaymentStage`, `PaymentPurpose`, `PaymentTxStatus` and `PaymentProvider` as string unions or enums;
- `OrderPaymentSummary`, `PaymentView` (buyer-safe: no `providerStatus` or `recordedById`), `PaymentMethodOption`, `PaymentAction`, `BankTransferInstructions`.
- `OrderStatus` gains `CONFIRMED`. Mobile's `src/types/index.ts` drift guards must be updated in the same PR.

---

## 5. Client UX

**Mobile (`apps/mobile`)**
- **After placing an order** (`checkout/confirm.tsx` `onSuccess`), go to the new **`/orders/[id]/pay`** screen instead of `/orders`.
  - Header: "Order ZS-… placed. Pay the 5% deposit to send it to a manager." If the deposit is 0%, the order goes to confirmation directly.
  - Below: the method list from `payment-methods` (radio cards with localized name and description), the **amount in RUB**, and the buyer's display currency as "≈" via `usePrice`.
  - Actions: **Pay** (CTA) and **Pay later** (to the order detail).
- **Redirect methods.** `WebBrowser.openAuthSessionAsync(action.url, returnUrl)`, where `returnUrl = Linking.createURL('/orders/<id>/pay', { queryParams: { paymentId } })`. Afterwards, whether the buyer returned or dismissed the browser, poll `GET …/payments/:paymentId` every 2 seconds for up to 30 seconds, then show **Success / Declined / Still processing** (the last one: "we'll notify you").
- **Bank transfer.** An instructions view with copy buttons for each requisite, the amount and the payment purpose (uses `expo-clipboard`, installed with `npx expo install` if missing), plus the note "a manager confirms receipt within 1 business day".
- **Order detail.** A payment card with the stage chip, the deposit (paid ✓ or due), the final total once confirmed (with the adjustment note), the amount paid and the amount due, plus a **Pay deposit** or **Pay balance** CTA when `amountDue > 0`.
- **Notifications.** The "Order confirmed, balance X due" notification opens the order detail.
- **Copy.** "Pay {{total}}" on checkout becomes **"Place order"** (deployment plan 2.M8).
- **i18n** in all four bundles; RTL checked in Farsi.
- **Dependencies.** `npx expo install expo-web-browser` (a native module, so a new EAS build is needed; this fits the Play test cycle).

**Web (`apps/web`)**
- After placing the order, go to `/orders/[id]/pay`. Same content as mobile.
- Redirect methods use `window.location.assign(action.url)`, with `returnUrl = https://shop.<domain>/orders/<id>/pay?paymentId=…`; the page polls when it loads with `paymentId`.
- The order detail gets the same payment card and CTA.

**Admin (`apps/admin`)**
- **Order detail:**
  - The manual payment-status toggle (`orders/[id]/page.tsx:174-246`) is replaced by a **Payments panel**: stage, deposit, final total breakdown, paid, due, and an attempts table (provider, purpose, amount, status, reference, created and paid timestamps).
  - Actions:
    - **Confirm & set final price** opens a dialog prefilled with the current delivery cost, an adjustment with a reason, and a live preview of the final total and balance.
    - **Record payment.**
    - **Mark received** and **Cancel** on pending bank transfers.
- **Orders list.** A "Payment stage" column and filter. The counters use the stage, and the old `paymentStatus` filter maps onto it.
- **Settings → Payments** (OWNER):
  - The deposit %.
  - A methods table: enable toggle, countries (RU/BY/TR), account types, purposes, sort order, names and descriptions ×4, min/max amounts.
  - A provider status badge: "Configured" or "Missing env keys".
  - A bank-requisites form for bank-transfer methods.
- **i18n** in en/ru/tr.

---

## 6. Configuration

| Env var | Where | Notes |
|---|---|---|
| `PAYMENTS_TEST_PROVIDER_ENABLED` | dev `true`, staging `true`, prod `false` | Registers TEST provider + test-checkout routes |
| `PAYMENTS_TEST_SIGNING_SECRET` | dev/staging | HMAC for test-checkout links (≥32 chars) |
| `API_PUBLIC_URL` | all | e.g. `https://api.staging.<domain>`; builds test-checkout URLs |
| `PAYMENT_RETURN_URL_PREFIXES` | all | comma list; dev `zarify://,exp://,http://localhost:3002/`, staging `zarify://,https://shop.staging.<domain>/` |
| `YOOKASSA_SHOP_ID`, `YOOKASSA_SECRET_KEY` | staging (test shop), prod | Absent → YooKassa method hidden |
| `YOOKASSA_API_URL` | optional | default `https://api.yookassa.ru/v3` |
| `YOOKASSA_WEBHOOK_IP_CHECK` | optional | default `true`; needs `trust proxy` (deployment plan 1.7) |

All of these are added to `env.validation.ts` with conditional requirements: the YooKassa pair is all-or-nothing, and the test secret is required when the test provider is enabled.

---

## 7. Security checklist (payment-specific)

- **Amounts.** The server computes every amount, and the provider-reported amount must match the attempt before it is applied.
- **Webhooks.** Authenticity comes from the IP allowlist plus a re-fetch through the authenticated API. Every event is logged in `PaymentEvent`. The secret key never leaves the env, is never logged, and is never returned by an API.
- **Ownership.** Every buyer route checks `order.userId === caller`. Manager routes go through `@Roles(MANAGER, OWNER)`, and method/setting writes are OWNER-only.
- **Idempotency and races.**
  - Provider calls use idempotency keys.
  - Status transitions are guarded (`WHERE status='PENDING'`).
  - The ledger is recomputed from the rows, never incremented.
  - Attempts are reused on double-tap.
- **Redirects.** The return-URL allowlist stops open redirects. Test-checkout links are HMAC-signed and the routes don't exist in production.
- **Rate limits.** Throttle `POST /orders/:id/payments` (5/min per user) and the webhook route (protected by the IP allowlist).
- **Mock endpoint.** The public `mock-callback` is removed, which closes deployment blocker **B2**.

---

## 8. Testing (TDD: tests first for every pure module and service rule)

| Layer | Tests |
|---|---|
| Pure | `payment-state.spec.ts`: every stage incl. 0% deposit, exact-deposit, overpay, cancel with/without money, rounding (`1234.57 × 5% = 61.73`). `method-availability.spec.ts`: each filter + sort + i18n fallback. `return-url.spec.ts`. `yookassa-ip.spec.ts` (IPv4 CIDR, single IPs, IPv6 `/32`, `::ffff:` mapped). YooKassa status mapping. Test-checkout HMAC sign/verify. |
| Service (Prisma + adapter mocked) | Attempt creation uses server amount; reuse of pending attempt; 409 when nothing due; foreign order → 403; provider 4xx → FAILED; 5xx → retry with same key. `applyProviderStatus`: duplicate webhook applies once; amount mismatch not applied; deposit → `AWAITING_CONFIRMATION` + PARTIAL; balance → `PAID` + `paidAt`. Confirm: requires NEW + deposit; computes finalTotal; note required with adjustment; covered-already → PAID. Manual record + mark-received. Order create snapshots depositPercent/amount and derives `country` from the address. |
| Adapter | `yookassa.client.spec.ts` with mocked `fetch`: auth header, `Idempotence-Key`, body shape (amount string, capture, confirmation, metadata, optional `payment_method_data`), error mapping, timeout. |
| E2E (`docker-compose.test.yml`) | `payments.e2e-spec.ts`: order → methods (TEST visible, YooKassa hidden without keys) → create attempt → test-checkout complete → stage `AWAITING_CONFIRMATION` → manager confirm with adjustment → balance attempt → complete → `PAID`. Security: buyer can't confirm/record/mark; buyer B can't pay buyer A's order; webhook from a non-YooKassa IP is ignored. |
| Mobile | Pure helpers (`paymentStageLabel`, poll state machine, amount formatting) + API wrappers, in `__tests__` with the `disable-expo-lazy-fetch` helper import first. |
| Web / Admin | `tsc --noEmit` + `next build`; manual QA script below. |

Coverage gate: ≥ 80% lines on `apps/api/src/modules/payments/**`.

**Running the e2e suites** (throwaway Postgres on 5433 and Redis on 6380, both on tmpfs; the dev database on 5432 is never touched). The run needs these variables set before Jest starts:
- `DATABASE_URL`, `REDIS_URL`
- the S3 settings
- both JWT secrets
- `PAYMENTS_TEST_PROVIDER_ENABLED=true`, `PAYMENTS_TEST_SIGNING_SECRET`
- `API_PUBLIC_URL`, `PAYMENT_RETURN_URL_PREFIXES`

The values used are in the `ENV_DEFAULTS` block at the top of `apps/api/test/payments.e2e-spec.ts`. Set them in the shell rather than relying on those defaults: `health.e2e-spec.ts` imports the app before any default is applied.

```bash
docker compose -p zarify-test -f docker-compose.test.yml up -d --wait --force-recreate
DATABASE_URL=postgresql://zarify_test:test_secret@localhost:5433/zarify_test_db?schema=public \
  npx prisma migrate deploy --schema apps/api/prisma/schema.prisma
npm run test:e2e -w apps/api -- --runInBand
```

Booting the whole app under ts-jest takes about 40 s, hence `testTimeout: 120000` in `test/jest-e2e.json`.

**Manual QA (staging):**
- A buyer in RU sees YooKassa + Test + bank transfer; a buyer in BY or TR sees bank transfer + Test.
- Pay the deposit with a YooKassa test card, decline a payment, and return via the Android back button mid-checkout.
- Bank-transfer deposit → manager marks it received.
- Confirm with a −2,000 ₽ discount → balance paid → order `PAID`.
- Cancel an order after the deposit → "Refund review".
- Change the deposit to 10% → only new orders are affected.

---

## 9. Delivery plan

| PR | Content | Estimate |
|---|---|---|
| **A — Payments core (API)** | Schema + migration + backfill; `payment-state`, `method-availability`, `return-url`; `PaymentsService` ledger + confirm + manual; TEST + BANK_TRANSFER adapters; methods/settings admin endpoints; order create/detail/list changes; remove `mock-callback`; seed rows; shared types; unit + e2e tests | 4–5 days |
| **B — YooKassa (API)** | Client, adapter, webhook route + IP check, `rawBody` + `trust proxy` wiring, reconcile cron, env validation, test-shop runbook | 2 days |
| **C — Admin** | Payments panel, confirm dialog, record/mark-received, list stage column/filter, Settings → Payments | 2–3 days |
| **D — Buyer apps** | Mobile pay screen + order card + polling + bank instructions + `expo-web-browser`; web equivalents; i18n ×4 | 3–4 days |

Order: **A → B** (each mergeable alone; A already lets staging testers pay with the Test provider) → **C ∥ D**. Every PR follows the repo flow: monorepo commit, then fetch and diff `b2b_shop`, then a `commit-tree` push. CI must be green.

## 10. Follow-ups (not in this plan)

- **F1** 54-FZ fiscalization for YooKassa (advance receipt + settlement receipt at shipment). Needs the accountant; **production blocker** for card/SBP from individuals.
- **F2** PDF invoice (счёт на оплату) for bank transfers, emailed to legal entities.
- **F3** bePaid adapter (BY: cards + ERIP, BYN): needs `BYN` in `Currency` + CBR rate + a conversion snapshot on `Payment` (`exchangeRate`, `baseAmount`).
- **F4** iyzico/PayTR adapter (TR) once a Turkish entity exists.
- **F5** Refunds through the provider API (YooKassa `POST /v3/refunds`) from the "Refund review" state.
- **F6** YooKassa `b2b_sberbank` (SberBusiness invoice payment from a company account, with VAT data).
- **F7** Auto-cancel orders whose deposit is unpaid after N days (owner setting).
