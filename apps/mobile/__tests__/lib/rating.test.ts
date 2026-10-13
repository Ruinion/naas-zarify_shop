import { formatRating, rateableProducts, ratingCountLabel, starFill } from '@/lib/rating';
import { mapListItem } from '@/lib/api';
import type { ProductListItemWire } from '@/types';

const t = (key: string, options?: Record<string, unknown>) => `${key}:${String(options?.n)}`;

describe('product rating helpers', () => {
  it('fills stars by the score, the last one partly', () => {
    expect([0, 1, 2, 3, 4].map((i) => Number(starFill(4.8, i).toFixed(2)))).toEqual([1, 1, 1, 1, 0.8]);
    expect(starFill(1, 1)).toBe(0);
  });

  it('formats the score for the UI language', () => {
    expect(formatRating(4.8, 'ru')).toBe('4,8');
    expect(formatRating(4.8, 'en')).toBe('4.8');
  });

  it('picks the noun form for the count without i18next plurals', () => {
    expect(ratingCountLabel(t, 'ru', 1)).toBe('rating.countOne:1');
    expect(ratingCountLabel(t, 'ru', 3)).toBe('rating.countFew:3');
    expect(ratingCountLabel(t, 'ru', 12)).toBe('rating.countMany:12');
    expect(ratingCountLabel(t, 'en', 2)).toBe('rating.countMany:2');
  });

  it('lists each product of an order once', () => {
    const products = rateableProducts([
      { productId: 'p1', name: 'Платье — Красный', variantLabel: 'Красный', thumbnailUrl: null, myRating: 5 },
      { productId: 'p1', name: 'Платье — Синий', variantLabel: 'Синий', thumbnailUrl: null, myRating: 5 },
    ]);
    expect(products).toEqual([{ productId: 'p1', name: 'Платье', thumbnailUrl: null, myRating: 5 }]);
  });
});

describe('mapListItem rating', () => {
  const wire: ProductListItemWire = {
    id: 'p1',
    name: 'Платье',
    sku: 'SKU-1',
    basePrice: 990,
    minOrderQty: 10,
    thumbnailUrl: null,
    stock: 0,
    status: 'ACTIVE',
    isActive: true,
    categoryName: null,
    subcategoryName: null,
    subSubcategoryName: null,
    priceTiers: [],
    variantsCount: 0,
  };

  it('carries the score and the buyer-rating count', () => {
    expect(mapListItem({ ...wire, rating: 4.7, ratingCount: 3 })).toMatchObject({ rating: 4.7, ratingCount: 3 });
  });

  it('leaves the score empty when an older API sends none', () => {
    expect(mapListItem(wire)).toMatchObject({ rating: null, ratingCount: 0 });
  });
});
