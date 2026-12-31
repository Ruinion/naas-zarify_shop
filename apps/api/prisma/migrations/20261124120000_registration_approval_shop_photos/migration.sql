-- Registration approval workflow + shop photos for new sign-ups.
-- Existing users (buyers and staff) are backfilled to APPROVED so login keeps working.

CREATE TYPE "RegistrationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'RESUBMIT_REQUIRED');

ALTER TABLE "users"
  ADD COLUMN "registration_status" "RegistrationStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "registration_note" TEXT,
  ADD COLUMN "registration_reviewed_at" TIMESTAMP(3),
  ADD COLUMN "registration_reviewed_by_id" TEXT;

-- Legacy accounts stay usable; only registrations created after this migration start PENDING.
UPDATE "users" SET "registration_status" = 'APPROVED';

ALTER TABLE "users"
  ADD CONSTRAINT "users_registration_reviewed_by_id_fkey"
  FOREIGN KEY ("registration_reviewed_by_id") REFERENCES "users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "users_registration_status_created_at_idx"
  ON "users"("registration_status", "created_at");

CREATE TABLE "shop_photos" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "shop_photos_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "shop_photos_user_id_idx" ON "shop_photos"("user_id");

ALTER TABLE "shop_photos"
  ADD CONSTRAINT "shop_photos_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
