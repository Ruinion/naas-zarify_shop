import type {
  CategoryItem,
  SubcategoryItem,
  SubSubcategoryItem,
} from '@zarify/shared-types';

// Minimal row shapes — typed loosely so each level can be mapped whether or
// not its nested children were included in the Prisma query.
type SubSubRow = {
  id: string;
  name: string;
  iconUrl: string | null;
  sortOrder: number;
  subcategoryId: string;
  _count?: { products: number };
};

type SubcategoryRow = {
  id: string;
  name: string;
  iconUrl: string | null;
  sortOrder: number;
  categoryId: string;
  subSubcategories?: SubSubRow[];
};

type CategoryRow = {
  id: string;
  name: string;
  iconUrl: string | null;
  sortOrder: number;
  subcategories?: SubcategoryRow[];
};

export function toSubSubcategoryItem(s: SubSubRow): SubSubcategoryItem {
  return {
    id: s.id,
    name: s.name,
    iconUrl: s.iconUrl,
    sortOrder: s.sortOrder,
    subcategoryId: s.subcategoryId,
    productCount: s._count?.products ?? 0,
  };
}

export function toSubcategoryItem(s: SubcategoryRow): SubcategoryItem {
  const ssubs = s.subSubcategories?.map(toSubSubcategoryItem);
  return {
    id: s.id,
    name: s.name,
    iconUrl: s.iconUrl,
    sortOrder: s.sortOrder,
    categoryId: s.categoryId,
    productCount: ssubs?.reduce((sum, ss) => sum + (ss.productCount ?? 0), 0) ?? 0,
    ...(ssubs && { subSubcategories: ssubs }),
  };
}

export function toCategoryItem(c: CategoryRow): CategoryItem {
  const subs = c.subcategories?.map(toSubcategoryItem);
  return {
    id: c.id,
    name: c.name,
    iconUrl: c.iconUrl,
    sortOrder: c.sortOrder,
    productCount: subs?.reduce((sum, sub) => sum + (sub.productCount ?? 0), 0) ?? 0,
    ...(subs && { subcategories: subs }),
  };
}
