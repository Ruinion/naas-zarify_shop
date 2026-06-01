-- Wipe all product-dependent data so we can switch the FK chain cleanly.
DELETE FROM "cart_items";
DELETE FROM "order_items";
DELETE FROM "orders";
DELETE FROM "products";

-- Create sub_subcategories table
CREATE TABLE "sub_subcategories" (
  "id"             TEXT          NOT NULL,
  "subcategory_id" TEXT          NOT NULL,
  "name"           TEXT          NOT NULL,
  "icon_url"       TEXT,
  "sort_order"     INTEGER       NOT NULL DEFAULT 0,
  "created_at"     TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"     TIMESTAMP(3)  NOT NULL,
  CONSTRAINT "sub_subcategories_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "sub_subcategories_subcategory_id_idx" ON "sub_subcategories"("subcategory_id");

ALTER TABLE "sub_subcategories"
  ADD CONSTRAINT "sub_subcategories_subcategory_id_fkey"
  FOREIGN KEY ("subcategory_id") REFERENCES "subcategories"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- Switch products FK: drop subcategory_id, add sub_subcategory_id
DROP INDEX IF EXISTS "products_subcategoryId_idx";
DROP INDEX IF EXISTS "products_subcategory_id_idx";
ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "products_subcategory_id_fkey";
ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "products_subcategoryId_fkey";
ALTER TABLE "products" DROP COLUMN IF EXISTS "subcategory_id";

ALTER TABLE "products" ADD COLUMN "sub_subcategory_id" TEXT NOT NULL;

CREATE INDEX "products_sub_subcategory_id_idx" ON "products"("sub_subcategory_id");

ALTER TABLE "products"
  ADD CONSTRAINT "products_sub_subcategory_id_fkey"
  FOREIGN KEY ("sub_subcategory_id") REFERENCES "sub_subcategories"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
