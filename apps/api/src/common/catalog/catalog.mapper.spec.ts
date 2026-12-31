import { toCategoryItem, toSubcategoryItem, toSubSubcategoryItem } from './catalog.mapper';

/**
 * The three levels of the catalog tree resolve through one file, so these
 * pin the rule once: the requested language when it exists, the Russian
 * source otherwise, and a marker saying which of the two came back.
 */
describe('catalog.mapper', () => {
  const names = {
    name: 'Инструменты',
    nameEn: 'Tools',
    nameTr: null,
    nameFa: 'ابزار',
    nameEs: 'Herramientas' as string | null,
  };

  const subSub = (over = {}) => ({
    id: 'ss1',
    ...names,
    iconUrl: null,
    sortOrder: 0,
    subcategoryId: 's1',
    _count: { products: 3 },
    ...over,
  });

  const sub = (over = {}) => ({
    id: 's1',
    ...names,
    iconUrl: null,
    sortOrder: 0,
    categoryId: 'c1',
    ...over,
  });

  const category = (over = {}) => ({
    id: 'c1',
    ...names,
    iconUrl: null,
    sortOrder: 0,
    ...over,
  });

  test('returns the requested language and says so', () => {
    expect(toCategoryItem(category(), 'fa')).toMatchObject({
      name: 'ابزار',
      nameLang: 'fa',
    });
    expect(toSubcategoryItem(sub(), 'en')).toMatchObject({ name: 'Tools', nameLang: 'en' });
    expect(toSubSubcategoryItem(subSub(), 'en')).toMatchObject({
      name: 'Tools',
      nameLang: 'en',
    });
  });

  test('serves Spanish from its own column', () => {
    expect(toCategoryItem(category(), 'es')).toMatchObject({ name: 'Herramientas', nameLang: 'es' });
    expect(toSubSubcategoryItem(subSub({ nameEs: null }), 'es')).toMatchObject({
      name: 'Инструменты',
      nameLang: 'ru',
    });
  });

  test('falls back to the Russian source and marks it', () => {
    // Turkish is null here. The marker is what lets a client isolate this
    // Cyrillic string inside an RTL page instead of mangling its punctuation.
    expect(toCategoryItem(category(), 'tr')).toMatchObject({
      name: 'Инструменты',
      nameLang: 'ru',
    });
  });

  test('serves the source unchanged for a Russian request', () => {
    expect(toCategoryItem(category(), 'ru')).toMatchObject({
      name: 'Инструменты',
      nameLang: 'ru',
    });
  });

  test('resolves every level of a nested tree in one pass', () => {
    const tree = toCategoryItem(
      category({ subcategories: [sub({ subSubcategories: [subSub()] })] }),
      'fa',
    );

    expect(tree.name).toBe('ابزار');
    expect(tree.subcategories?.[0].name).toBe('ابزار');
    expect(tree.subcategories?.[0].subSubcategories?.[0].name).toBe('ابزار');
  });

  test('leaves the nested arrays absent when the query did not include them', () => {
    // The wire shape distinguishes "no children loaded" from "no children",
    // and translating must not turn one into the other.
    const flat = toCategoryItem(category(), 'fa');

    expect(flat).not.toHaveProperty('subcategories');
    expect(toSubcategoryItem(sub(), 'fa')).not.toHaveProperty('subSubcategories');
  });

  test('keeps the product counts language-independent', () => {
    const tree = toCategoryItem(
      category({ subcategories: [sub({ subSubcategories: [subSub(), subSub({ id: 'ss2' })] })] }),
      'fa',
    );

    expect(tree.productCount).toBe(6);
    expect(tree.subcategories?.[0].productCount).toBe(6);
  });

  test('treats a blank translation as missing rather than blanking the name', () => {
    expect(toCategoryItem(category({ nameFa: '   ' }), 'fa')).toMatchObject({
      name: 'Инструменты',
      nameLang: 'ru',
    });
  });
});
