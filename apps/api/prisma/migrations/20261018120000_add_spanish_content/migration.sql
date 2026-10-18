-- Spanish as a fifth content language: one more sibling column next to each
-- en/tr/fa translation, with the same rules as 20260918120000_add_catalog_translations.
-- Pure ADD COLUMN, nothing backfilled: a missing translation is SQL NULL and
-- the reader falls back to the Russian source. Each scalar column carries the
-- not-blank CHECK, so '' can never pass for a translation.

-- ─── categories / subcategories / sub_subcategories ───

ALTER TABLE "categories" ADD COLUMN "name_es" TEXT;
ALTER TABLE "categories"
  ADD CONSTRAINT "categories_name_es_not_blank" CHECK ("name_es" IS NULL OR btrim("name_es") <> '');

ALTER TABLE "subcategories" ADD COLUMN "name_es" TEXT;
ALTER TABLE "subcategories"
  ADD CONSTRAINT "subcategories_name_es_not_blank" CHECK ("name_es" IS NULL OR btrim("name_es") <> '');

ALTER TABLE "sub_subcategories" ADD COLUMN "name_es" TEXT;
ALTER TABLE "sub_subcategories"
  ADD CONSTRAINT "sub_subcategories_name_es_not_blank" CHECK ("name_es" IS NULL OR btrim("name_es") <> '');

-- ─── products ───

ALTER TABLE "products"
  ADD COLUMN "name_es" TEXT,
  ADD COLUMN "description_es" TEXT,
  -- No NOT NULL, like keywords_en/tr/fa: Prisma never emits it for array columns.
  ADD COLUMN "keywords_es" TEXT[] DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "products"
  ADD CONSTRAINT "products_name_es_not_blank" CHECK ("name_es" IS NULL OR btrim("name_es") <> ''),
  ADD CONSTRAINT "products_description_es_not_blank" CHECK ("description_es" IS NULL OR btrim("description_es") <> '');

-- ─── characteristics / characteristic_values ───
-- `name`/`value` hold English here and Russian lives in name_ru/value_ru.

ALTER TABLE "characteristics" ADD COLUMN "name_es" TEXT;
ALTER TABLE "characteristics"
  ADD CONSTRAINT "characteristics_name_es_not_blank" CHECK ("name_es" IS NULL OR btrim("name_es") <> '');

ALTER TABLE "characteristic_values" ADD COLUMN "value_es" TEXT;
ALTER TABLE "characteristic_values"
  ADD CONSTRAINT "characteristic_values_value_es_not_blank" CHECK ("value_es" IS NULL OR btrim("value_es") <> '');

-- ─── payment_methods ───
-- The en/tr/fa siblings here have no CHECK (20261006120000_payments_ledger);
-- the Spanish ones follow them.

ALTER TABLE "payment_methods"
  ADD COLUMN "name_es" TEXT,
  ADD COLUMN "description_es" TEXT;
