import type { ContentLang } from '@zarify/shared-types';
import type { Category, Subcategory } from '@/lib/api';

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

function pick(node: CatalogLevelName | undefined): CatalogLevelName | undefined {
  return node ? { name: node.name, nameLang: node.nameLang } : undefined;
}

/**
 * The deepest level named by `level`, read out of the /categories tree. The
 * results screen resolves its header this way instead of carrying the name in
 * the URL, so a language switch retitles it. Undefined while the tree has not
 * arrived or the id is stale; the caller falls back to a generic title.
 */
export function findCatalogLevelName(
  categories: Category[] | undefined,
  level: CatalogLevel,
): CatalogLevelName | undefined {
  const tree = categories ?? [];
  const subcategories = tree.flatMap((category) => category.subcategories ?? []);

  if (level.subSubcategoryId) {
    return pick(
      subcategories
        .flatMap((sub) => sub.subSubcategories ?? [])
        .find((leaf) => leaf.id === level.subSubcategoryId),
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
 * "all items" and the single type, two rows with the same products.
 */
export function opensTypeList(subcategory: Subcategory): boolean {
  return (subcategory.subSubcategories?.length ?? 0) > 1;
}

/** Query string for /catalog/list from a level, with only the set ids. */
export function listHref(level: CatalogLevel & { search?: string }): string {
  const params = new URLSearchParams();
  if (level.search) params.set('search', level.search);
  if (level.categoryId) params.set('categoryId', level.categoryId);
  if (level.subcategoryId) params.set('subcategoryId', level.subcategoryId);
  if (level.subSubcategoryId) params.set('subSubcategoryId', level.subSubcategoryId);
  const query = params.toString();
  return query ? `/catalog/list?${query}` : '/catalog/list';
}
