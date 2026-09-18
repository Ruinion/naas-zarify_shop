-- Catalog translations: sibling nullable columns on the existing tables, plus a
-- provenance sidecar. Pure ADD COLUMN — no backfill and no dual-write, because
-- `name` already holds the Russian source and keeps that meaning.
--
-- A missing translation is SQL NULL. Each scalar column carries a CHECK so a
-- blank string can never masquerade as a translation and coverage counts stay
-- exact. The write path coerces '' to NULL, so the constraints only ever fire
-- on a bug or a hand-written UPDATE.

-- ─── categories / subcategories / sub_subcategories ───

ALTER TABLE "categories"
  ADD COLUMN "name_en" TEXT,
  ADD COLUMN "name_tr" TEXT,
  ADD COLUMN "name_fa" TEXT;

ALTER TABLE "categories"
  ADD CONSTRAINT "categories_name_en_not_blank" CHECK ("name_en" IS NULL OR btrim("name_en") <> ''),
  ADD CONSTRAINT "categories_name_tr_not_blank" CHECK ("name_tr" IS NULL OR btrim("name_tr") <> ''),
  ADD CONSTRAINT "categories_name_fa_not_blank" CHECK ("name_fa" IS NULL OR btrim("name_fa") <> '');

ALTER TABLE "subcategories"
  ADD COLUMN "name_en" TEXT,
  ADD COLUMN "name_tr" TEXT,
  ADD COLUMN "name_fa" TEXT;

ALTER TABLE "subcategories"
  ADD CONSTRAINT "subcategories_name_en_not_blank" CHECK ("name_en" IS NULL OR btrim("name_en") <> ''),
  ADD CONSTRAINT "subcategories_name_tr_not_blank" CHECK ("name_tr" IS NULL OR btrim("name_tr") <> ''),
  ADD CONSTRAINT "subcategories_name_fa_not_blank" CHECK ("name_fa" IS NULL OR btrim("name_fa") <> '');

ALTER TABLE "sub_subcategories"
  ADD COLUMN "name_en" TEXT,
  ADD COLUMN "name_tr" TEXT,
  ADD COLUMN "name_fa" TEXT;

ALTER TABLE "sub_subcategories"
  ADD CONSTRAINT "sub_subcategories_name_en_not_blank" CHECK ("name_en" IS NULL OR btrim("name_en") <> ''),
  ADD CONSTRAINT "sub_subcategories_name_tr_not_blank" CHECK ("name_tr" IS NULL OR btrim("name_tr") <> ''),
  ADD CONSTRAINT "sub_subcategories_name_fa_not_blank" CHECK ("name_fa" IS NULL OR btrim("name_fa") <> '');

-- ─── products ───

ALTER TABLE "products"
  ADD COLUMN "name_en" TEXT,
  ADD COLUMN "name_tr" TEXT,
  ADD COLUMN "name_fa" TEXT,
  ADD COLUMN "description_en" TEXT,
  ADD COLUMN "description_tr" TEXT,
  ADD COLUMN "description_fa" TEXT,
  -- No NOT NULL: Prisma models String[] as a non-nullable list but never emits
  -- the constraint for array columns, and the existing "keywords" column was
  -- created the same way. Adding it here would show up as schema drift.
  ADD COLUMN "keywords_en" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "keywords_tr" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "keywords_fa" TEXT[] DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "products"
  ADD CONSTRAINT "products_name_en_not_blank" CHECK ("name_en" IS NULL OR btrim("name_en") <> ''),
  ADD CONSTRAINT "products_name_tr_not_blank" CHECK ("name_tr" IS NULL OR btrim("name_tr") <> ''),
  ADD CONSTRAINT "products_name_fa_not_blank" CHECK ("name_fa" IS NULL OR btrim("name_fa") <> ''),
  ADD CONSTRAINT "products_description_en_not_blank" CHECK ("description_en" IS NULL OR btrim("description_en") <> ''),
  ADD CONSTRAINT "products_description_tr_not_blank" CHECK ("description_tr" IS NULL OR btrim("description_tr") <> ''),
  ADD CONSTRAINT "products_description_fa_not_blank" CHECK ("description_fa" IS NULL OR btrim("description_fa") <> '');

-- ─── characteristics / characteristic_values ───
-- These two use the opposite convention: `name`/`value` hold English and the
-- Russian lives in name_ru/value_ru. Only Persian is missing.

ALTER TABLE "characteristics" ADD COLUMN "name_fa" TEXT;

ALTER TABLE "characteristics"
  ADD CONSTRAINT "characteristics_name_fa_not_blank" CHECK ("name_fa" IS NULL OR btrim("name_fa") <> '');

ALTER TABLE "characteristic_values" ADD COLUMN "value_fa" TEXT;

ALTER TABLE "characteristic_values"
  ADD CONSTRAINT "characteristic_values_value_fa_not_blank" CHECK ("value_fa" IS NULL OR btrim("value_fa") <> '');

-- ─── translation_audit ───

CREATE TABLE "translation_audit" (
  "id"          TEXT         NOT NULL,
  "entity"      TEXT         NOT NULL,
  "entity_id"   TEXT         NOT NULL,
  "lang"        TEXT         NOT NULL,
  "origin"      TEXT         NOT NULL,
  "source_hash" TEXT         NOT NULL,
  "reviewed_at" TIMESTAMP(3),
  "reviewed_by" TEXT,
  "updated_at"  TIMESTAMP(3) NOT NULL,
  CONSTRAINT "translation_audit_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "translation_audit_entity_entity_id_lang_key"
  ON "translation_audit"("entity", "entity_id", "lang");

CREATE INDEX "translation_audit_lang_origin_reviewed_at_idx"
  ON "translation_audit"("lang", "origin", "reviewed_at");
