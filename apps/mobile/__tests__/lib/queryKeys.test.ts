import '../helpers/disable-expo-lazy-fetch';
import { queryKeys, type ProductListQuery } from '@/lib/queryKeys';
import { SUPPORTED_LANGUAGES, type AppLanguage } from '@/lib/language';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Every catalog builder takes the language first; the rest is padding so each
 * one can be called generically. Iterating the namespace (rather than a hand
 * written list) is what makes "no catalog key without a language" hold for
 * builders added later, too.
 */
type CatalogBuilder = (lang: AppLanguage, ...rest: never[]) => readonly unknown[];

const CATALOG_BUILDERS = Object.entries(queryKeys.catalog) as Array<[string, CatalogBuilder]>;

function buildCatalogKey(build: CatalogBuilder, lang: AppLanguage): readonly unknown[] {
  return (build as (...args: unknown[]) => readonly unknown[])(lang, 'arg');
}

const BASE_QUERY: ProductListQuery = { sort: 'newest', limit: 20 };

// ---------------------------------------------------------------------------
// Catalog keys
// ---------------------------------------------------------------------------

describe('catalog query keys', () => {
  it.each(CATALOG_BUILDERS)('%s carries the requested language', (_name, build) => {
    for (const lang of SUPPORTED_LANGUAGES) {
      expect(buildCatalogKey(build, lang)).toContain(lang);
    }
  });

  it.each(CATALOG_BUILDERS)('%s keys two languages apart', (_name, build) => {
    expect(buildCatalogKey(build, 'ru')).not.toEqual(buildCatalogKey(build, 'fa'));
  });

  it('gives every supported language its own cache entry', () => {
    const keys = SUPPORTED_LANGUAGES.map((lang) =>
      JSON.stringify(queryKeys.catalog.categories(lang))
    );

    expect(new Set(keys).size).toBe(SUPPORTED_LANGUAGES.length);
  });

  it('separates the two product feeds by page size', () => {
    const home = queryKeys.catalog.products('en', { ...BASE_QUERY, limit: 20 });
    const list = queryKeys.catalog.products('en', { ...BASE_QUERY, limit: 40 });

    expect(home).not.toEqual(list);
  });

  it('separates product lists by filter and by sort', () => {
    const base = queryKeys.catalog.products('en', BASE_QUERY);

    expect(base).not.toEqual(
      queryKeys.catalog.products('en', { ...BASE_QUERY, categoryId: 'cat-1' })
    );
    expect(base).not.toEqual(queryKeys.catalog.products('en', { ...BASE_QUERY, sort: 'price_asc' }));
  });

  it('reuses one entry when two screens ask for the same page', () => {
    expect(queryKeys.catalog.products('tr', { ...BASE_QUERY })).toEqual(
      queryKeys.catalog.products('tr', { ...BASE_QUERY })
    );
  });

  it('keys a product detail by id inside the language segment', () => {
    expect(queryKeys.catalog.product('en', 'p-1')).not.toEqual(
      queryKeys.catalog.product('en', 'p-2')
    );
    expect(queryKeys.catalog.product('en', 'p-1')).not.toEqual(
      queryKeys.catalog.product('ru', 'p-1')
    );
  });
});

// ---------------------------------------------------------------------------
// Language-independent keys
// ---------------------------------------------------------------------------

describe('non-catalog query keys', () => {
  it('leaves language out of payloads the API does not translate', () => {
    const keys = [
      queryKeys.me(),
      queryKeys.addresses(),
      queryKeys.orders(),
      queryKeys.order('o-1'),
      queryKeys.currencyRates(),
      queryKeys.chatThreads(),
      queryKeys.chatMessages('u-1'),
      queryKeys.cartSync(),
      queryKeys.deliveryTariffs(),
    ];

    for (const key of keys) {
      for (const lang of SUPPORTED_LANGUAGES) {
        expect(key as readonly unknown[]).not.toContain(lang);
      }
    }
  });

  it('matches the reader and the invalidator on the same key', () => {
    expect(queryKeys.orders()).toEqual(queryKeys.orders());
    expect(queryKeys.addresses()).toEqual(queryKeys.addresses());
    expect(queryKeys.me()).toEqual(queryKeys.me());
  });

  it('re-keys a delivery quote when the cart weight or volume changes', () => {
    const quote = {
      country: 'RU' as const,
      deliveryType: 'TRUCK' as const,
      totalWeightKg: 10,
      totalVolumeM3: 0.5,
    };

    expect(queryKeys.deliveryCalc(quote)).not.toEqual(
      queryKeys.deliveryCalc({ ...quote, totalWeightKg: 11 })
    );
    expect(queryKeys.deliveryCalc(quote)).not.toEqual(
      queryKeys.deliveryCalc({ ...quote, totalVolumeM3: 0.6 })
    );
  });

  it('keeps the checkout steps on one cart-sync entry', () => {
    expect(queryKeys.cartSync()).toEqual(['checkout', 'cart-sync']);
  });
});
