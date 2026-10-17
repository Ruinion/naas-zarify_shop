-- Catalog prices are yuan; orders are charged in roubles. The rate an order's
-- lines were converted at (roubles per yuan) is kept on the order. Orders placed
-- before this change took their prices as roubles and keep NULL.
ALTER TABLE "orders" ADD COLUMN "catalog_rate" DECIMAL(12,6);

-- Cart lines are now whole lots of the minimum order quantity (the variant's
-- own minimum when it has one). Round the lines saved before that to the
-- nearest lot, at least one lot — the rule the clients' steppers apply — so no
-- buyer meets the refusal at checkout for a cart they built earlier.
UPDATE "cart_items" AS ci
SET "quantity" = GREATEST(l.lot, (ROUND(ci."quantity"::numeric / l.lot) * l.lot)::integer)
FROM (
  SELECT c."id", GREATEST(1, COALESCE(v."min_order_qty_override", p."min_order_qty")) AS lot
  FROM "cart_items" c
  JOIN "products" p ON p."id" = c."product_id"
  LEFT JOIN "product_variants" v ON v."id" = c."variant_id"
) AS l
WHERE l."id" = ci."id"
  AND ci."quantity" % l.lot <> 0;
