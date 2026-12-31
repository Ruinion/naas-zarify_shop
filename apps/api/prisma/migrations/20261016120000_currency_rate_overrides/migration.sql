-- Manual exchange rates: the owner's own rate for a currency (roubles per one
-- unit), used instead of the Central Bank's until the owner updates all rates
-- from the Central Bank again.
CREATE TABLE "currency_rate_overrides" (
    "code" TEXT NOT NULL,
    "rate_to_rub" DECIMAL(12,6) NOT NULL,
    "updated_by_id" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "currency_rate_overrides_pkey" PRIMARY KEY ("code")
);
