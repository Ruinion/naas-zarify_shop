-- Product rating (1–5): a shop baseline per product and buyers' ratings.
--
-- rating_base is drawn once per row between 4.70 and 4.90. The default is
-- volatile, so Postgres evaluates it for every existing product while adding
-- the column (each product gets its own value) and for every new product later.
ALTER TABLE "products"
  ADD COLUMN "rating_base" DECIMAL(3,2) NOT NULL DEFAULT round(((4.7 + (random() * 0.2)))::numeric, 2),
  ADD COLUMN "rating_sum" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "rating_count" INTEGER NOT NULL DEFAULT 0;

-- One rating per buyer per product, given after a delivered order.
CREATE TABLE "product_ratings" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "order_id" TEXT,
    "value" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_ratings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "product_ratings_value_check" CHECK ("value" BETWEEN 1 AND 5)
);

CREATE UNIQUE INDEX "product_ratings_product_id_user_id_key" ON "product_ratings"("product_id", "user_id");
CREATE INDEX "product_ratings_user_id_idx" ON "product_ratings"("user_id");

ALTER TABLE "product_ratings" ADD CONSTRAINT "product_ratings_product_id_fkey"
  FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_ratings" ADD CONSTRAINT "product_ratings_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_ratings" ADD CONSTRAINT "product_ratings_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
