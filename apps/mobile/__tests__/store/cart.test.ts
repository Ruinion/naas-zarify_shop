import { useCartStore } from '@/store/cart';
import type { Product } from '@/types';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const p1: Product = {
  id: 'p1',
  name: 'Widget A',
  description: 'A test widget',
  price: 9.99,
  images: [],
  category: 'widgets',
  stock: 10,
  rating: 4.5,
  reviewCount: 12,
};

const p2: Product = {
  id: 'p2',
  name: 'Widget B',
  description: 'Another widget',
  price: 19.99,
  images: [],
  category: 'widgets',
  stock: 5,
  rating: 4.0,
  reviewCount: 7,
};

// Reset store state before every test so tests are fully isolated.
beforeEach(() => {
  useCartStore.setState({ items: [] });
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('cart store', () => {
  describe('addItem', () => {
    it('adds a new product with default quantity of 1', () => {
      useCartStore.getState().addItem(p1);

      const { items } = useCartStore.getState();
      expect(items).toHaveLength(1);
      expect(items[0].product).toEqual(p1);
      expect(items[0].quantity).toBe(1);
    });

    it('adds a new product with a custom quantity', () => {
      useCartStore.getState().addItem(p1, 3);

      expect(useCartStore.getState().items[0].quantity).toBe(3);
    });

    it('merges quantity when the same product is added again', () => {
      useCartStore.getState().addItem(p1, 2);
      useCartStore.getState().addItem(p1, 3);

      const { items } = useCartStore.getState();
      expect(items).toHaveLength(1);
      expect(items[0].quantity).toBe(5);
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
