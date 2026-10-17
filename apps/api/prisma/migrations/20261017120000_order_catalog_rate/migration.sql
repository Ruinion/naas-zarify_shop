-- Catalog prices are yuan; orders are charged in roubles. The rate an order's
-- lines were converted at (roubles per yuan) is kept on the order. Orders placed
-- before this change took their prices as roubles and keep NULL.
ALTER TABLE "orders" ADD COLUMN "catalog_rate" DECIMAL(12,6);
