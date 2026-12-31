-- Delivery priced per warehouse × destination zone × transport, replacing the
-- single country × transport tariff.

-- CreateTable
CREATE TABLE "warehouses" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "address" TEXT,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "warehouses_pkey" PRIMARY KEY ("id")
);

-- prisma-drift: intentional, do not drop. At most one default warehouse;
-- Prisma cannot express partial indexes.
CREATE UNIQUE INDEX "warehouses_single_default_idx" ON "warehouses"("is_default") WHERE "is_default" = true;

-- CreateTable
CREATE TABLE "product_warehouses" (
    "product_id" TEXT NOT NULL,
    "warehouse_id" TEXT NOT NULL,

    CONSTRAINT "product_warehouses_pkey" PRIMARY KEY ("product_id","warehouse_id")
);

-- CreateIndex
CREATE INDEX "product_warehouses_warehouse_id_idx" ON "product_warehouses"("warehouse_id");

-- AddForeignKey
ALTER TABLE "product_warehouses" ADD CONSTRAINT "product_warehouses_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_warehouses" ADD CONSTRAINT "product_warehouses_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "delivery_zones" (
    "id" TEXT NOT NULL,
    "country" "Country" NOT NULL,
    "name" TEXT NOT NULL,
    "cities" TEXT[],
    "is_fallback" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_zones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "delivery_zones_country_idx" ON "delivery_zones"("country");

-- prisma-drift: intentional, do not drop. One "rest of the country" zone per country.
CREATE UNIQUE INDEX "delivery_zones_single_fallback_idx" ON "delivery_zones"("country") WHERE "is_fallback" = true;

-- CreateTable
CREATE TABLE "delivery_rates" (
    "id" TEXT NOT NULL,
    "warehouse_id" TEXT NOT NULL,
    "zone_id" TEXT NOT NULL,
    "delivery_type" "DeliveryType" NOT NULL,
    "rate_per_kg" DECIMAL(10,2) NOT NULL,
    "rate_per_m3" DECIMAL(10,2) NOT NULL,
    "fixed_fee" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "min_charge" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "transit_days_min" INTEGER,
    "transit_days_max" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_rates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "delivery_rates_warehouse_id_zone_id_delivery_type_key" ON "delivery_rates"("warehouse_id", "zone_id", "delivery_type");
CREATE INDEX "delivery_rates_zone_id_idx" ON "delivery_rates"("zone_id");

-- AddForeignKey
ALTER TABLE "delivery_rates" ADD CONSTRAINT "delivery_rates_warehouse_id_fkey" FOREIGN KEY ("warehouse_id") REFERENCES "warehouses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "delivery_rates" ADD CONSTRAINT "delivery_rates_zone_id_fkey" FOREIGN KEY ("zone_id") REFERENCES "delivery_zones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN "delivery_breakdown" JSONB;

-- Carry existing country tariffs over, so a database that had prices keeps
-- quoting the same numbers: one default warehouse, one fallback zone per
-- country, one rate per old tariff. A database without tariffs (production
-- started empty) gets nothing and the owner sets everything up in the admin.
INSERT INTO "warehouses" ("id", "name", "country", "city", "is_default", "updated_at")
SELECT 'wh-default', 'Основной склад', 'CN', 'Guangzhou', true, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "delivery_tariffs");

INSERT INTO "delivery_zones" ("id", "country", "name", "cities", "is_fallback", "updated_at")
SELECT 'zone-' || lower(c.country::text), c.country,
       CASE c.country::text WHEN 'RU' THEN 'Вся Россия' WHEN 'BY' THEN 'Вся Беларусь' WHEN 'TR' THEN 'Вся Турция' ELSE c.country::text END,
       ARRAY[]::TEXT[], true, CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "country" FROM "delivery_tariffs") c;

INSERT INTO "delivery_rates" ("id", "warehouse_id", "zone_id", "delivery_type", "rate_per_kg", "rate_per_m3", "fixed_fee", "transit_days_min", "transit_days_max", "updated_at")
SELECT t."id", 'wh-default', 'zone-' || lower(t."country"::text), t."delivery_type", t."rate_per_kg", t."rate_per_m3", t."fixed_fee",
       CASE t."delivery_type" WHEN 'AIR' THEN 7 WHEN 'TRUCK' THEN 10 ELSE 18 END,
       CASE t."delivery_type" WHEN 'AIR' THEN 12 WHEN 'TRUCK' THEN 20 ELSE 25 END,
       CURRENT_TIMESTAMP
FROM "delivery_tariffs" t;

-- DropTable
DROP TABLE "delivery_tariffs";
