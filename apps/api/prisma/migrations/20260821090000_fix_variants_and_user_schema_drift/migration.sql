-- This migration reconciles the migration history with schema.prisma.
-- The "characteristics + variants" feature and several user/order columns
-- were previously applied to dev databases via `prisma db push` and never
-- captured as a migration file. This adds them for real from a clean install.
-- (Note: "products.search_vector" and its index/trigger are intentionally
-- excluded here — they are managed outside Prisma by the
-- 20260610000000_add_fulltext_search / 20260611000000_fix_search_vector_trigger
-- migrations and are not modeled in schema.prisma.)

-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('INDIVIDUAL', 'LEGAL');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('UNPAID', 'PARTIAL', 'PAID');

-- CreateEnum
CREATE TYPE "CharacteristicType" AS ENUM ('STATIC', 'VARIANT');

-- DropIndex
DROP INDEX "cart_items_user_id_product_id_key";

-- AlterTable
ALTER TABLE "addresses" ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "cart_items" ADD COLUMN     "variant_id" TEXT;

-- AlterTable
ALTER TABLE "order_items" ADD COLUMN     "variant_id" TEXT,
ADD COLUMN     "variant_label" TEXT;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "payment_status" "PaymentStatus" NOT NULL DEFAULT 'UNPAID';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "account_type" "AccountType" NOT NULL DEFAULT 'INDIVIDUAL',
ADD COLUMN     "consent_at" TIMESTAMP(3),
ADD COLUMN     "consent_offer" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "consent_personal_data" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "consent_processing" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "first_name" TEXT,
ADD COLUMN     "is_blocked" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "last_name" TEXT,
ADD COLUMN     "middle_name" TEXT;

-- CreateTable
CREATE TABLE "characteristics" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "name_ru" TEXT,
    "name_tr" TEXT,
    "unit" TEXT,
    "type" "CharacteristicType" NOT NULL DEFAULT 'STATIC',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "characteristics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "characteristic_values" (
    "id" TEXT NOT NULL,
    "characteristic_id" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "value_ru" TEXT,
    "value_tr" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "characteristic_values_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_characteristics" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "characteristic_id" TEXT NOT NULL,
    "characteristic_value_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "product_characteristics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_variant_axes" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "characteristic_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "product_variant_axes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_variants" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "price_override" DECIMAL(12,2),
    "weight_kg_override" DECIMAL(8,3),
    "volume_m3_override" DECIMAL(8,4),
    "min_order_qty_override" INTEGER,
    "thumbnail_url" TEXT,
    "status" "ProductStatus" NOT NULL DEFAULT 'ACTIVE',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_variant_values" (
    "id" TEXT NOT NULL,
    "variant_id" TEXT NOT NULL,
    "characteristic_id" TEXT NOT NULL,
    "characteristic_value_id" TEXT NOT NULL,

    CONSTRAINT "product_variant_values_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "characteristic_values_characteristic_id_idx" ON "characteristic_values"("characteristic_id");

-- CreateIndex
CREATE INDEX "product_characteristics_product_id_idx" ON "product_characteristics"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_characteristics_product_id_characteristic_value_id_key" ON "product_characteristics"("product_id", "characteristic_value_id");

-- CreateIndex
CREATE INDEX "product_variant_axes_product_id_idx" ON "product_variant_axes"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_variant_axes_product_id_characteristic_id_key" ON "product_variant_axes"("product_id", "characteristic_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_variants_sku_key" ON "product_variants"("sku");

-- CreateIndex
CREATE INDEX "product_variants_product_id_idx" ON "product_variants"("product_id");

-- CreateIndex
CREATE INDEX "product_variants_sku_idx" ON "product_variants"("sku");

-- CreateIndex
CREATE INDEX "product_variants_status_idx" ON "product_variants"("status");

-- CreateIndex
CREATE INDEX "product_variant_values_variant_id_idx" ON "product_variant_values"("variant_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_variant_values_variant_id_characteristic_id_key" ON "product_variant_values"("variant_id", "characteristic_id");

-- CreateIndex
CREATE UNIQUE INDEX "cart_items_user_id_product_id_variant_id_key" ON "cart_items"("user_id", "product_id", "variant_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- AddForeignKey
ALTER TABLE "characteristic_values" ADD CONSTRAINT "characteristic_values_characteristic_id_fkey" FOREIGN KEY ("characteristic_id") REFERENCES "characteristics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_characteristics" ADD CONSTRAINT "product_characteristics_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_characteristics" ADD CONSTRAINT "product_characteristics_characteristic_id_fkey" FOREIGN KEY ("characteristic_id") REFERENCES "characteristics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_characteristics" ADD CONSTRAINT "product_characteristics_characteristic_value_id_fkey" FOREIGN KEY ("characteristic_value_id") REFERENCES "characteristic_values"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variant_axes" ADD CONSTRAINT "product_variant_axes_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variant_axes" ADD CONSTRAINT "product_variant_axes_characteristic_id_fkey" FOREIGN KEY ("characteristic_id") REFERENCES "characteristics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variant_values" ADD CONSTRAINT "product_variant_values_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variant_values" ADD CONSTRAINT "product_variant_values_characteristic_id_fkey" FOREIGN KEY ("characteristic_id") REFERENCES "characteristics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_variant_values" ADD CONSTRAINT "product_variant_values_characteristic_value_id_fkey" FOREIGN KEY ("characteristic_value_id") REFERENCES "characteristic_values"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE SET NULL ON UPDATE CASCADE;
