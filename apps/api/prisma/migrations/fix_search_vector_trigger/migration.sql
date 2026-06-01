-- Fix: replace BEFORE trigger with AFTER trigger to avoid Prisma v6 CTE conflict.
--
-- Prisma v6 wraps every UPDATE in `WITH "new" AS (UPDATE … RETURNING *)`.
-- The previous BEFORE trigger assigned `NEW.search_vector := …`, which caused
-- PostgreSQL to report `column "new" does not exist` when the CTE name "new"
-- collided with the trigger's NEW row variable.
--
-- The AFTER trigger below runs a separate UPDATE instead of modifying NEW,
-- so there is no CTE / trigger-variable collision. The inner UPDATE only
-- sets search_vector (not name/sku/keywords/description), so there is no
-- recursive trigger firing.

-- Drop the conflicting BEFORE trigger and its function
DROP TRIGGER IF EXISTS products_search_vector_trigger ON products;
DROP FUNCTION IF EXISTS products_search_vector_update();

-- New function: runs as AFTER trigger, updates search_vector via separate UPDATE
CREATE OR REPLACE FUNCTION products_search_vector_update() RETURNS trigger AS $$
BEGIN
  UPDATE products
  SET search_vector =
    setweight(to_tsvector('simple', COALESCE(NEW.name, '')), 'A') ||
    setweight(to_tsvector('simple', COALESCE(NEW.sku, '')), 'A') ||
    setweight(to_tsvector('simple', COALESCE(array_to_string(NEW.keywords, ' '), '')), 'B') ||
    setweight(to_tsvector('simple', COALESCE(NEW.description, '')), 'C')
  WHERE id = NEW.id;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- AFTER trigger: fires after the row is committed, never touches NEW
CREATE TRIGGER products_search_vector_trigger
  AFTER INSERT OR UPDATE OF name, sku, keywords, description
  ON products
  FOR EACH ROW
  EXECUTE FUNCTION products_search_vector_update();
