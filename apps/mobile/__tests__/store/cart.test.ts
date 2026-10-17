import '../helpers/disable-expo-lazy-fetch';
import { useCartStore } from '@/store/cart';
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
const p2 = makeProduct({ id: 'p2', name: 'Widget B', price: 19.99 });
const bulk = makeProduct({ id: 'p3', name: 'Bulk Widget', price: 4.5, minOrderQty: 10 });

// Reset store state before every test so tests are fully isolated.
beforeEach(() => {
  useCartStore.setState({ items: [] });
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('cart store', () => {
  describe('addItem', () => {
    it('adds a new product with default quantity of 1 when minOrderQty is 1', () => {
      useCartStore.getState().addItem(p1);

      const { items } = useCartStore.getState();
      expect(items).toHaveLength(1);
      expect(items[0].product).toEqual(p1);
      expect(items[0].quantity).toBe(1);
    });

    it('starts a new line at minOrderQty when no quantity is given', () => {
      useCartStore.getState().addItem(bulk);

      expect(useCartStore.getState().items[0].quantity).toBe(10);
    });

    it('adds a new product with a custom quantity', () => {
      useCartStore.getState().addItem(p1, 3);

      expect(useCartStore.getState().items[0].quantity).toBe(3);
    });

    it('clamps an explicit quantity below minOrderQty up to the minimum', () => {
      useCartStore.getState().addItem(bulk, 3);

      expect(useCartStore.getState().items[0].quantity).toBe(10);
    });

    it('merges quantity when the same product is added again', () => {
      useCartStore.getState().addItem(p1, 2);
      useCartStore.getState().addItem(p1, 3);

      const { items } = useCartStore.getState();
      expect(items).toHaveLength(1);
      expect(items[0].quantity).toBe(5);
    });

    it('clamps merged increments to the 9999 ceiling', () => {
      useCartStore.getState().addItem(p1, 6000);
      useCartStore.getState().addItem(p1, 6000);

      const { items } = useCartStore.getState();
      expect(items).toHaveLength(1);
      expect(items[0].quantity).toBe(9999);
    });

    it('falls back to minOrderQty when quantity is NaN', () => {
      useCartStore.getState().addItem(bulk, NaN);

      expect(useCartStore.getState().items[0].quantity).toBe(10);
    });

    it('rounds fractional quantities to the nearest whole unit', () => {
      useCartStore.getState().addItem(p1, 3.9);

      expect(useCartStore.getState().items[0].quantity).toBe(4);
    });

    it('creates a separate entry for a different product', () => {
      useCartStore.getState().addItem(p1);
      useCartStore.getState().addItem(p2);

      expect(useCartStore.getState().items).toHaveLength(2);
    });
  });

  describe('removeItem', () => {
    it('removes an item by its id', () => {
      useCartStore.getState().addItem(p1);
      const { id } = useCartStore.getState().items[0];

      useCartStore.getState().removeItem(id);

      expect(useCartStore.getState().items).toHaveLength(0);
    });

    it('leaves other items untouched', () => {
      useCartStore.getState().addItem(p1);
      useCartStore.getState().addItem(p2);
      const firstId = useCartStore.getState().items[0].id;

      useCartStore.getState().removeItem(firstId);

      const { items } = useCartStore.getState();
      expect(items).toHaveLength(1);
      expect(items[0].product.id).toBe('p2');
    });
  });

  describe('updateQuantity', () => {
    it('updates the quantity of an existing item', () => {
      useCartStore.getState().addItem(p1);
      const { id } = useCartStore.getState().items[0];

      useCartStore.getState().updateQuantity(id, 7);

      expect(useCartStore.getState().items[0].quantity).toBe(7);
    });

    it('removes the item when quantity is set to 0', () => {
      useCartStore.getState().addItem(p1);
      const { id } = useCartStore.getState().items[0];

      useCartStore.getState().updateQuantity(id, 0);

      expect(useCartStore.getState().items).toHaveLength(0);
    });

    it('removes the item when quantity is negative', () => {
      useCartStore.getState().addItem(p1);
      const { id } = useCartStore.getState().items[0];

      useCartStore.getState().updateQuantity(id, -2);

      expect(useCartStore.getState().items).toHaveLength(0);
    });

    it('removes the item when quantity drops below minOrderQty', () => {
      useCartStore.getState().addItem(bulk);
      const { id } = useCartStore.getState().items[0];

      useCartStore.getState().updateQuantity(id, 9);

      expect(useCartStore.getState().items).toHaveLength(0);
    });

    it('keeps the item when quantity equals minOrderQty exactly', () => {
      useCartStore.getState().addItem(bulk, 50);
      const { id } = useCartStore.getState().items[0];

      useCartStore.getState().updateQuantity(id, 10);

      expect(useCartStore.getState().items[0].quantity).toBe(10);
    });

    it('removes the item when quantity is NaN', () => {
      useCartStore.getState().addItem(p1);
      const { id } = useCartStore.getState().items[0];

      useCartStore.getState().updateQuantity(id, NaN);

      expect(useCartStore.getState().items).toHaveLength(0);
    });

    it('clamps quantities above the ceiling down to 9999', () => {
      useCartStore.getState().addItem(p1);
      const { id } = useCartStore.getState().items[0];

      useCartStore.getState().updateQuantity(id, 20000);

      expect(useCartStore.getState().items[0].quantity).toBe(9999);
    });

    it('is a no-op for an unknown item id', () => {
      useCartStore.getState().addItem(p1);

      useCartStore.getState().updateQuantity('missing', 5);

      expect(useCartStore.getState().items[0].quantity).toBe(1);
    });
  });

  // A line is a whole number of lots of the minimum order quantity: the API
  // refuses 13 of a lot of 12, so the store never holds such a line.
  describe('whole lots', () => {
    const dozen = makeProduct({ id: 'p12', name: 'Dozen pack', minOrderQty: 12 });

    it('rounds an added quantity to the nearest lot', () => {
      useCartStore.getState().addItem(dozen, 13);
      useCartStore.getState().addItem(bulk, 15);

      expect(useCartStore.getState().items.map((i) => i.quantity)).toEqual([12, 20]);
    });

    it('adding to a line keeps it in whole lots', () => {
      useCartStore.getState().addItem(dozen, 24);
      useCartStore.getState().addItem(dozen, 12);

      expect(useCartStore.getState().items[0].quantity).toBe(36);
    });

    it('a changed quantity rounds to the nearest lot', () => {
      useCartStore.getState().addItem(dozen);
      const { id } = useCartStore.getState().items[0];

      useCartStore.getState().updateQuantity(id, 30);
      expect(useCartStore.getState().items[0].quantity).toBe(36);

      useCartStore.getState().updateQuantity(id, 25);
      expect(useCartStore.getState().items[0].quantity).toBe(24);
    });

    it('the ceiling is the largest whole number of lots under it', () => {
      useCartStore.getState().addItem(dozen, 9999);

      expect(useCartStore.getState().items[0].quantity).toBe(9996);
    });

    it('a cart saved before lots were enforced is rounded to whole lots on load', () => {
      const migrate = useCartStore.persist.getOptions().migrate!;

      const migrated = migrate(
        { items: [{ id: 'old', product: dozen, quantity: 13 }, { id: 'ok', product: bulk, quantity: 40 }] },
        1,
      ) as { items: Array<{ quantity: number }> };

      expect(migrated.items.map((i) => i.quantity)).toEqual([12, 40]);
    });
  });

  describe('clearCart', () => {
    it('empties all items', () => {
      useCartStore.getState().addItem(p1);
      useCartStore.getState().addItem(p2);

      useCartStore.getState().clearCart();

      expect(useCartStore.getState().items).toHaveLength(0);
    });
  });

  describe('total()', () => {
    it('returns 0 for an empty cart', () => {
      expect(useCartStore.getState().total()).toBe(0);
    });

    it('sums price × quantity across all items', () => {
      useCartStore.getState().addItem(p1, 2); // 9.99 × 2 = 19.98
      useCartStore.getState().addItem(p2, 1); // 19.99 × 1 = 19.99

      expect(useCartStore.getState().total()).toBeCloseTo(39.97, 2);
    });
  });

  describe('itemCount()', () => {
    it('returns 0 for an empty cart', () => {
      expect(useCartStore.getState().itemCount()).toBe(0);
    });

    it('sums quantities across all items', () => {
      useCartStore.getState().addItem(p1, 3);
      useCartStore.getState().addItem(p2, 2);

      expect(useCartStore.getState().itemCount()).toBe(5);
    });
  });
});
