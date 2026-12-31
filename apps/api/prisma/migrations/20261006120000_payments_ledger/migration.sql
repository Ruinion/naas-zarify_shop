-- Payments ledger: deposit → manager confirmation → balance, paid through
-- pluggable providers (docs/plans/2026-10-06-multi-provider-payments.md).
--
-- DDL below is `prisma migrate diff` output, except that CONFIRMED is placed
-- AFTER 'NEW' to match the order the schema declares it in. The backfill and
-- reference rows at the end are hand-written.

-- CreateEnum
CREATE TYPE "PaymentProvider" AS ENUM ('TEST', 'BANK_TRANSFER', 'YOOKASSA');

-- CreateEnum
CREATE TYPE "PaymentPurpose" AS ENUM ('DEPOSIT', 'BALANCE');

-- CreateEnum
CREATE TYPE "PaymentTxStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED', 'CANCELED');

-- AlterEnum (the new value is not used anywhere in this migration, so it is
-- safe even when the migration runs inside a transaction)
ALTER TYPE "OrderStatus" ADD VALUE 'CONFIRMED' AFTER 'NEW';

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "adjustment_note" TEXT,
ADD COLUMN     "confirmed_at" TIMESTAMP(3),
ADD COLUMN     "confirmed_by_id" TEXT,
ADD COLUMN     "currency" "Currency" NOT NULL DEFAULT 'RUB',
ADD COLUMN     "deposit_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "deposit_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
ADD COLUMN     "final_delivery_cost" DECIMAL(14,2),
ADD COLUMN     "final_total" DECIMAL(14,2),
ADD COLUMN     "paid_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
ADD COLUMN     "price_adjustment" DECIMAL(14,2);

-- CreateTable
CREATE TABLE "payment_methods" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "provider_method" TEXT,
    "countries" "Country"[],
    "account_types" "AccountType"[],
    "purposes" "PaymentPurpose"[],
    "min_amount" DECIMAL(14,2),
    "max_amount" DECIMAL(14,2),
    "is_enabled" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "name" TEXT NOT NULL,
    "name_en" TEXT,
    "name_tr" TEXT,
    "name_fa" TEXT,
    "description" TEXT,
    "description_en" TEXT,
    "description_tr" TEXT,
    "description_fa" TEXT,
    "settings" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_methods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "method_id" TEXT,
    "provider" "PaymentProvider" NOT NULL,
    "purpose" "PaymentPurpose" NOT NULL,
    "status" "PaymentTxStatus" NOT NULL DEFAULT 'PENDING',
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" "Currency" NOT NULL,
    "provider_payment_id" TEXT,
    "provider_status" TEXT,
    "confirmation_url" TEXT,
    "return_url" TEXT,
    "failure_reason" TEXT,
    "reference" TEXT,
    "created_by_id" TEXT NOT NULL,
    "recorded_by_id" TEXT,
    "expires_at" TIMESTAMP(3),
    "paid_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_events" (
    "id" TEXT NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "event_type" TEXT NOT NULL,
    "provider_object_id" TEXT,
    "payment_id" TEXT,
    "payload" JSONB NOT NULL,
    "error" TEXT,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "deposit_percent" DECIMAL(5,2) NOT NULL DEFAULT 5,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "payment_methods_code_key" ON "payment_methods"("code");

-- CreateIndex
CREATE INDEX "payments_order_id_idx" ON "payments"("order_id");

-- CreateIndex
CREATE INDEX "payments_status_created_at_idx" ON "payments"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payments_provider_provider_payment_id_key" ON "payments"("provider", "provider_payment_id");

-- CreateIndex
CREATE INDEX "payment_events_provider_object_id_idx" ON "payment_events"("provider_object_id");

-- CreateIndex
CREATE INDEX "payment_events_payment_id_idx" ON "payment_events"("payment_id");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_method_id_fkey" FOREIGN KEY ("method_id") REFERENCES "payment_methods"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ─── Invariants Prisma cannot express (it ignores CHECK constraints) ───

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_amount_positive" CHECK ("amount" > 0);

ALTER TABLE "orders"
  ADD CONSTRAINT "orders_paid_amount_not_negative" CHECK ("paid_amount" >= 0),
  ADD CONSTRAINT "orders_deposit_percent_range" CHECK ("deposit_percent" BETWEEN 0 AND 100),
  ADD CONSTRAINT "orders_deposit_amount_not_negative" CHECK ("deposit_amount" >= 0),
  ADD CONSTRAINT "orders_final_total_positive" CHECK ("final_total" IS NULL OR "final_total" > 0),
  ADD CONSTRAINT "orders_final_delivery_cost_not_negative"
    CHECK ("final_delivery_cost" IS NULL OR "final_delivery_cost" >= 0);

ALTER TABLE "payment_settings"
  ADD CONSTRAINT "payment_settings_singleton" CHECK ("id" = 1),
  ADD CONSTRAINT "payment_settings_deposit_percent_range" CHECK ("deposit_percent" BETWEEN 0 AND 100);

-- ─── Backfill: orders placed before the ledger existed ───
--
-- They had no deposit, so read them as confirmed at their checkout total.
-- Orders a manager had already marked paid get one synthetic SUCCEEDED row,
-- which keeps the invariant paid_amount = Σ succeeded payments: the next
-- recompute on such an order must not silently reset it to unpaid.
-- Legacy PARTIAL orders carry no amount, so they stay PARTIAL with
-- paid_amount 0 until a manager records what actually arrived.

INSERT INTO "payments" (
  "id", "order_id", "provider", "purpose", "status", "amount", "currency",
  "reference", "created_by_id", "paid_at", "created_at", "updated_at"
)
SELECT
  gen_random_uuid()::text, o."id", 'BANK_TRANSFER', 'BALANCE', 'SUCCEEDED', o."total", 'RUB',
  'legacy: marked paid before the payments ledger existed', 'system',
  COALESCE(o."paid_at", o."updated_at"), CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "orders" o
WHERE (o."payment_status" = 'PAID' OR o."status" = 'PAID') AND o."total" > 0;

UPDATE "orders" o
SET "final_total" = CASE WHEN o."total" > 0 THEN o."total" END, -- keeps orders_final_total_positive
    "paid_amount" = COALESCE(
      (SELECT SUM(p."amount") FROM "payments" p
        WHERE p."order_id" = o."id" AND p."status" = 'SUCCEEDED'),
      0
    );

UPDATE "orders"
SET "payment_status" = 'PAID',
    "paid_at" = COALESCE("paid_at", "updated_at")
WHERE "paid_amount" > 0 AND "paid_amount" >= "final_total";

-- ─── Reference rows (every environment needs them, not only seeded ones) ───

INSERT INTO "payment_settings" ("id", "deposit_percent", "updated_at")
VALUES (1, 5, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

-- Availability also requires the adapter to be registered and configured, so:
--   test          → only offered where PAYMENTS_TEST_PROVIDER_ENABLED=true
--   yookassa      → only offered once YOOKASSA_* keys exist (part B)
--   bank_transfer → disabled until the owner enters the bank requisites
INSERT INTO "payment_methods" (
  "id", "code", "provider", "countries", "account_types", "purposes",
  "is_enabled", "sort_order",
  "name", "name_en", "name_tr", "name_fa",
  "description", "description_en", "description_tr", "description_fa",
  "updated_at"
) VALUES
(
  gen_random_uuid()::text, 'yookassa', 'YOOKASSA', ARRAY['RU']::"Country"[], ARRAY[]::"AccountType"[], ARRAY[]::"PaymentPurpose"[],
  true, 10,
  'Банковская карта, СБП, SberPay', 'Bank card, SBP, SberPay', 'Banka kartı, SBP, SberPay', 'کارت بانکی، SBP، SberPay',
  'Оплата через ЮKassa', 'Paid securely via YooKassa', 'YooKassa ile güvenli ödeme', 'پرداخت امن از طریق YooKassa',
  CURRENT_TIMESTAMP
),
(
  gen_random_uuid()::text, 'bank_transfer', 'BANK_TRANSFER', ARRAY['RU', 'BY', 'TR']::"Country"[], ARRAY[]::"AccountType"[], ARRAY[]::"PaymentPurpose"[],
  false, 20,
  'Банковский перевод по счёту', 'Bank transfer (invoice)', 'Banka havalesi (fatura)', 'انتقال بانکی (فاکتور)',
  'Менеджер подтвердит поступление в течение рабочего дня', 'A manager confirms receipt within one business day',
  'Bir yönetici ödemeyi bir iş günü içinde onaylar', 'مدیر دریافت وجه را ظرف یک روز کاری تأیید می‌کند',
  CURRENT_TIMESTAMP
),
(
  gen_random_uuid()::text, 'test', 'TEST', ARRAY['RU', 'BY', 'TR']::"Country"[], ARRAY[]::"AccountType"[], ARRAY[]::"PaymentPurpose"[],
  true, 90,
  'Тестовая оплата', 'Test payment', 'Test ödemesi', 'پرداخت آزمایشی',
  'Только для тестовой среды — деньги не списываются', 'Test environment only — no money is charged',
  'Yalnızca test ortamı — para çekilmez', 'فقط محیط آزمایشی — هیچ پولی کسر نمی‌شود',
  CURRENT_TIMESTAMP
)
ON CONFLICT ("code") DO NOTHING;
