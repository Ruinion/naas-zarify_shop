import '../helpers/disable-expo-lazy-fetch';
import { useFavoritesStore } from '@/store/favorites';
import type { Product } from '@/types';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    name: 'Widget A',
    sku: 'SKU-P1',
    description: 'A test widget',
    price: 9.99,
    images: [],
    category: 'widgets',
    status: 'ACTIVE',
    inStock: true,
    minOrderQty: 1,
    weightKg: null,
    volumeM3: null,
    priceTiers: [],
    ...overrides,
  };
}

const p1 = makeProduct();
const p2 = makeProduct({ id: 'p2', name: 'Widget B' });

beforeEach(() => {
  useFavoritesStore.setState({ items: [] });
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('favorites store', () => {
  describe('toggle', () => {
    it('adds a product that is not yet favorited to the front of the list', () => {
      useFavoritesStore.getState().toggle(p1);
      useFavoritesStore.getState().toggle(p2);

      expect(useFavoritesStore.getState().items.map((p) => p.id)).toEqual(['p2', 'p1']);
    });

    it('removes a product that is already favorited', () => {
      useFavoritesStore.getState().toggle(p1);
      useFavoritesStore.getState().toggle(p1);

      expect(useFavoritesStore.getState().items).toHaveLength(0);
    });

    it('returns a new items array instead of mutating the previous one', () => {
      useFavoritesStore.getState().toggle(p1);
      const before = useFavoritesStore.getState().items;

      useFavoritesStore.getState().toggle(p2);

      expect(useFavoritesStore.getState().items).not.toBe(before);
      expect(before).toHaveLength(1);
    });
  });

  describe('isFavorite', () => {
    it('reflects membership by product id', () => {
      useFavoritesStore.getState().toggle(p1);

      expect(useFavoritesStore.getState().isFavorite('p1')).toBe(true);
      expect(useFavoritesStore.getState().isFavorite('p2')).toBe(false);
    });
  });

  describe('remove', () => {
    it('drops only the matching product', () => {
      useFavoritesStore.getState().toggle(p1);
      useFavoritesStore.getState().toggle(p2);

      useFavoritesStore.getState().remove('p1');

      expect(useFavoritesStore.getState().items.map((p) => p.id)).toEqual(['p2']);
    });

    it('is a no-op for an unknown id', () => {
      useFavoritesStore.getState().toggle(p1);

      useFavoritesStore.getState().remove('missing');

      expect(useFavoritesStore.getState().items).toHaveLength(1);
    });
  });

  describe('count', () => {
    it('returns 0 for an empty list', () => {
      expect(useFavoritesStore.getState().count()).toBe(0);
    });

    it('returns the number of favorited products', () => {
      useFavoritesStore.getState().toggle(p1);
      useFavoritesStore.getState().toggle(p2);

      expect(useFavoritesStore.getState().count()).toBe(2);
    });
  });
});
