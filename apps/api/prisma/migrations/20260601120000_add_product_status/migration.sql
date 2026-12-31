-- CreateEnum
CREATE TYPE "ProductStatus" AS ENUM ('ACTIVE', 'HIDDEN', 'OUT_OF_STOCK', 'ARCHIVED');

-- AlterTable: add status column, default ACTIVE
ALTER TABLE "products"
  ADD COLUMN "status" "ProductStatus" NOT NULL DEFAULT 'ACTIVE';

-- Backfill from existing isActive + stock:
--   inactive          -> HIDDEN
--   active & stock=0  -> OUT_OF_STOCK
--   active & stock>0  -> ACTIVE
UPDATE "products"
SET "status" = CASE
  WHEN "is_active" = false   THEN 'HIDDEN'::"ProductStatus"
  WHEN "stock"     = 0       THEN 'OUT_OF_STOCK'::"ProductStatus"
  ELSE                            'ACTIVE'::"ProductStatus"
END;

-- CreateIndex
CREATE INDEX "products_status_idx" ON "products"("status");
