-- Spreadsheet keys for the catalog tree ("01", "01.02", "01.02.03"), so the
-- owner's catalog CSV can be re-imported without duplicating nodes. Nullable:
-- categories created in the admin panel have none.

-- AlterTable
ALTER TABLE "categories" ADD COLUMN     "code" TEXT;

-- AlterTable
ALTER TABLE "subcategories" ADD COLUMN     "code" TEXT;

-- AlterTable
ALTER TABLE "sub_subcategories" ADD COLUMN     "code" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "categories_code_key" ON "categories"("code");

-- CreateIndex
CREATE UNIQUE INDEX "subcategories_code_key" ON "subcategories"("code");

-- CreateIndex
CREATE UNIQUE INDEX "sub_subcategories_code_key" ON "sub_subcategories"("code");
