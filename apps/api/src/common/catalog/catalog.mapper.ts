import type {
  CategoryItem,
  ContentLang,
  SubcategoryItem,
  SubSubcategoryItem,
} from '@zarify/shared-types';
import { pickText } from '../i18n/pick';

// The Russian source name plus its nullable translations, shared by all three
// levels of the tree.
type NameColumns = {
  name: string;
  nameEn: string | null;
  nameTr: string | null;
  nameFa: string | null;
  nameEs: string | null;
};

// Minimal row shapes — typed loosely so each level can be mapped whether or
// not its nested children were included in the Prisma query.
type SubSubRow = NameColumns & {
  id: string;
  iconUrl: string | null;
  sortOrder: number;
  subcategoryId: string;
  _count?: { products: number };
};

type SubcategoryRow = NameColumns & {
  id: string;
  iconUrl: string | null;
  sortOrder: number;
  categoryId: string;
  subSubcategories?: SubSubRow[];
};

type CategoryRow = NameColumns & {
  id: string;
  iconUrl: string | null;
  sortOrder: number;
  subcategories?: SubcategoryRow[];
};

export function toSubSubcategoryItem(s: SubSubRow, lang: ContentLang): SubSubcategoryItem {
  const name = pickText(s, 'name', lang);
  return {
    id: s.id,
    name: name.value,
    nameLang: name.lang,
    iconUrl: s.iconUrl,
    sortOrder: s.sortOrder,
    subcategoryId: s.subcategoryId,
    productCount: s._count?.products ?? 0,
  };
}

export function toSubcategoryItem(s: SubcategoryRow, lang: ContentLang): SubcategoryItem {
  const ssubs = s.subSubcategories?.map((ss) => toSubSubcategoryItem(ss, lang));
  const name = pickText(s, 'name', lang);
  return {
    id: s.id,
    name: name.value,
    nameLang: name.lang,
    iconUrl: s.iconUrl,
    sortOrder: s.sortOrder,
    categoryId: s.categoryId,
    productCount: ssubs?.reduce((sum, ss) => sum + (ss.productCount ?? 0), 0) ?? 0,
    ...(ssubs && { subSubcategories: ssubs }),
  };
}

export function toCategoryItem(c: CategoryRow, lang: ContentLang): CategoryItem {
  const subs = c.subcategories?.map((sub) => toSubcategoryItem(sub, lang));
  const name = pickText(c, 'name', lang);
  return {
    id: c.id,
    name: name.value,
    nameLang: name.lang,
    iconUrl: c.iconUrl,
    sortOrder: c.sortOrder,
    productCount: subs?.reduce((sum, sub) => sum + (sub.productCount ?? 0), 0) ?? 0,
    ...(subs && { subcategories: subs }),
  };
}
