import type { Category, ContentLang, Subcategory } from '@/types';

/** The level a product list is filtered to; only the deepest id set matters. */
export interface CatalogLevel {
  categoryId?: string;
  subcategoryId?: string;
  subSubcategoryId?: string;
}

/** What a header needs from a level: the text, and the language it is in. */
export interface CatalogLevelName {
  name: string;
  nameLang?: ContentLang;
}

/**
 * The deepest level named by `level`, read out of the /categories tree.
 *
 * The results screen resolves its header this way instead of carrying the
 * name as a navigation param: a param is captured at push time and keeps the
 * old language on screen after a mid-session switch, while the tree is
 * re-fetched per language. Returns undefined when the tree has not arrived
 * yet or the id is stale, and the caller falls back to a generic title.
 *
 * The language marker comes back with the name because an untranslated level
 * arrives in Russian, and a header in a Persian stack has to isolate it.
 */
export function findCatalogLevelName(
  categories: Category[] | undefined,
  level: CatalogLevel
): CatalogLevelName | undefined {
  const tree = categories ?? [];
  const subcategories = tree.flatMap((category) => category.subcategories ?? []);

  if (level.subSubcategoryId) {
    return pick(
      subcategories
        .flatMap((sub) => sub.subSubcategories ?? [])
        .find((leaf) => leaf.id === level.subSubcategoryId)
    );
  }
  if (level.subcategoryId) {
    return pick(subcategories.find((sub) => sub.id === level.subcategoryId));
  }
  if (level.categoryId) {
    return pick(tree.find((category) => category.id === level.categoryId));
  }
  return undefined;
}

/**
 * Whether tapping a subcategory opens a screen of its types. With one type or
 * none it goes straight to the product list instead: that screen would offer
 * "all items" and the single type, two rows with the same products. The
 * catalog sheet relies on this — a subcategory it lists no types for gets one
 * type of its own name, which the buyer should never have to step through.
 */
export function opensTypeList(subcategory: Subcategory): boolean {
  return (subcategory.subSubcategories?.length ?? 0) > 1;
}

function pick(node: CatalogLevelName | undefined): CatalogLevelName | undefined {
  return node ? { name: node.name, nameLang: node.nameLang } : undefined;
}
