import '../helpers/disable-expo-lazy-fetch';
import { findCatalogLevelName, opensTypeList } from '@/lib/catalogTree';
import type { Category, Subcategory } from '@/types';

const TREE: Category[] = [
  {
    id: 'cat-1',
    name: 'Kadın',
    iconUrl: null,
    sortOrder: 0,
    subcategories: [
      {
        id: 'sub-1',
        name: 'Elbise',
        iconUrl: null,
        sortOrder: 0,
        categoryId: 'cat-1',
        subSubcategories: [
          { id: 'leaf-1', name: 'Abiye', iconUrl: null, sortOrder: 0, subcategoryId: 'sub-1' },
        ],
      },
    ],
  },
  { id: 'cat-2', name: 'Erkek', iconUrl: null, sortOrder: 1, subcategories: [] },
];

describe('findCatalogLevelName', () => {
  it('names a top-level category', () => {
    expect(findCatalogLevelName(TREE, { categoryId: 'cat-2' })?.name).toBe('Erkek');
  });

  it('names a subcategory nested under any category', () => {
    expect(findCatalogLevelName(TREE, { subcategoryId: 'sub-1' })?.name).toBe('Elbise');
  });

  it('names a leaf nested two levels down', () => {
    expect(findCatalogLevelName(TREE, { subSubcategoryId: 'leaf-1' })?.name).toBe('Abiye');
  });

  it('prefers the deepest level when several ids are present', () => {
    const level = findCatalogLevelName(TREE, {
      categoryId: 'cat-1',
      subcategoryId: 'sub-1',
      subSubcategoryId: 'leaf-1',
    });

    expect(level?.name).toBe('Abiye');
  });

  it('carries the language marker so the header can isolate a fallback', () => {
    // A level nobody has translated comes back Russian; the header needs to
    // know that to keep it readable inside a Persian stack.
    const tree: Category[] = [
      { id: 'c', name: 'Инструменты', nameLang: 'ru', iconUrl: null, sortOrder: 0 },
    ];

    expect(findCatalogLevelName(tree, { categoryId: 'c' })).toEqual({
      name: 'Инструменты',
      nameLang: 'ru',
    });
  });

  it('reports no marker when the API did not send one', () => {
    expect(findCatalogLevelName(TREE, { categoryId: 'cat-2' })?.nameLang).toBeUndefined();
  });

  it('returns undefined before the tree has loaded', () => {
    expect(findCatalogLevelName(undefined, { categoryId: 'cat-1' })).toBeUndefined();
  });

  it('returns undefined for an id the tree no longer has', () => {
    expect(findCatalogLevelName(TREE, { categoryId: 'gone' })).toBeUndefined();
    expect(findCatalogLevelName(TREE, { subSubcategoryId: 'gone' })).toBeUndefined();
  });

  it('returns undefined for a search-only list, which has no level', () => {
    expect(findCatalogLevelName(TREE, {})).toBeUndefined();
  });

  it('tolerates a category served without its children', () => {
    const flat: Category[] = [{ id: 'cat-3', name: 'Ayakkabı', iconUrl: null, sortOrder: 0 }];

    expect(findCatalogLevelName(flat, { categoryId: 'cat-3' })?.name).toBe('Ayakkabı');
    expect(findCatalogLevelName(flat, { subcategoryId: 'sub-9' })).toBeUndefined();
  });
});

describe('opensTypeList', () => {
  const sub = (leafNames: string[]): Subcategory => ({
    id: 'sub',
    name: 'Туники',
    iconUrl: null,
    sortOrder: 0,
    categoryId: 'cat',
    subSubcategories: leafNames.map((name, i) => ({
      id: `leaf-${i}`,
      name,
      iconUrl: null,
      sortOrder: i,
      subcategoryId: 'sub',
    })),
  });

  it('opens a list of types when there are several to choose from', () => {
    expect(opensTypeList(sub(['Куртки', 'Пуховики']))).toBe(true);
  });

  it('goes straight to the products when the only type is the subcategory itself', () => {
    // The catalog import gives a subcategory with no types one of its own name.
    expect(opensTypeList(sub(['Туники']))).toBe(false);
  });

  it('goes straight to the products when there are no types at all', () => {
    expect(opensTypeList(sub([]))).toBe(false);
    expect(opensTypeList({ ...sub([]), subSubcategories: undefined })).toBe(false);
  });
});
