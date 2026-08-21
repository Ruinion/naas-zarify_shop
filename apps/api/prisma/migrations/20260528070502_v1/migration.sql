/*
  Warnings:

  - You are about to drop the column `search_vector` on the `products` table. All the data in the column will be lost.

*/
-- DropIndex
DROP INDEX IF EXISTS "idx_products_search_vector";

-- AlterTable
ALTER TABLE "products" DROP COLUMN IF EXISTS "search_vector";
