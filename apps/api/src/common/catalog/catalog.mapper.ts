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
  };
}

export function toSubcategoryItem(s: SubcategoryRow): SubcategoryItem {
  return {
    id: s.id,
    name: s.name,
    iconUrl: s.iconUrl,
    sortOrder: s.sortOrder,
    categoryId: s.categoryId,
    ...(s.subSubcategories && {
      subSubcategories: s.subSubcategories.map(toSubSubcategoryItem),
    }),
  };
}

export function toCategoryItem(c: CategoryRow): CategoryItem {
  return {
    id: c.id,
    name: c.name,
    iconUrl: c.iconUrl,
    sortOrder: c.sortOrder,
    ...(c.subcategories && {
      subcategories: c.subcategories.map(toSubcategoryItem),
    }),
  };
}
