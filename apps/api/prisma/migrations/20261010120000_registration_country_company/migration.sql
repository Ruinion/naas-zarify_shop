-- Sign-up country and the company data confirmed by the state register.
-- All nullable: existing accounts predate the country step.
ALTER TABLE "users"
  ADD COLUMN "country" "Country",
  ADD COLUMN "ogrn" TEXT,
  ADD COLUMN "legal_address" TEXT,
  ADD COLUMN "company_status" TEXT,
  ADD COLUMN "company_source" TEXT,
  ADD COLUMN "company_verified_at" TIMESTAMP(3);
