import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { roundToLot } from '@zarify/shared-types';
import type { CartItem, Product } from '@/types';
import { lineTotal, roundMoney } from '@/lib/pricing';

/**
 * A line is a whole number of lots of the product's minimum order quantity
 * (12 → 12, 24, 36…), at least one lot, at most the 9999 ceiling — the API
 * refuses anything else. A quantity in between rounds to the nearest lot.
 */
function toLots(product: Product, quantity: number): number {
  return roundToLot(quantity, product.minOrderQty);
}

interface CartState {
  /** Lines priced in yuan (catalog prices) until an order converts them. */
  items: CartItem[];
  addItem: (product: Product, quantity?: number) => void;
  removeItem: (itemId: string) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  clearCart: () => void;
  total: () => number;
  itemCount: () => number;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],

      // New lines start at one lot (the product's B2B minimum order quantity);
      // an existing line grows by whole lots.
      addItem: (product, quantity) => {
        set((state) => {
          const existing = state.items.find((i) => i.product.id === product.id);
          if (existing) {
            const next = toLots(product, existing.quantity + (quantity ?? product.minOrderQty ?? 1));
            return {
              items: state.items.map((i) =>
                i.product.id === product.id ? { ...i, quantity: next } : i
              ),
            };
          }
          const newItem: CartItem = {
            id: `local_${product.id}_${Date.now()}`,
            product,
            quantity: toLots(product, quantity ?? product.minOrderQty ?? 1),
          };
          return { items: [...state.items, newItem] };
        });
      },

      removeItem: (itemId) => {
        set((state) => ({
          items: state.items.filter((i) => i.id !== itemId),
        }));
      },

      updateQuantity: (itemId, quantity) => {
        const item = get().items.find((i) => i.id === itemId);
        if (!item) return;
        // Dropping below one lot (the B2B minimum) removes the line entirely.
        if (!Number.isFinite(quantity) || quantity < Math.max(1, item.product.minOrderQty ?? 1)) {
          get().removeItem(itemId);
          return;
        }
        set((state) => ({
          items: state.items.map((i) =>
            i.id === itemId ? { ...i, quantity: toLots(i.product, quantity) } : i
          ),
        }));
      },

      clearCart: () => set({ items: [] }),

      // Each line is priced at its volume tier, exactly as the API prices the
      // server cart, so the local subtotal matches the one shown at checkout.
      total: () =>
        roundMoney(get().items.reduce((sum, item) => sum + lineTotal(item.product, item.quantity), 0)),

      itemCount: () =>
        get().items.reduce((sum, item) => sum + item.quantity, 0),
    }),
    {
      name: 'zarify-cart',
      storage: createJSONStorage(() => AsyncStorage),
      // Only persist items array; computed fns are recreated on hydration
      partialize: (state) => ({ items: state.items }),
      // Bump when the persisted CartItem/Product shape changes incompatibly —
      // v1 dropped rating/stock fields in favor of status/inStock; v2 rounds
      // lines saved before whole lots were enforced (13 of a lot of 12 → 12),
      // which the API would now refuse at checkout.
      version: 2,
      migrate: (persisted, version) => {
        if (version < 1) return { items: [] };
        const { items = [] } = (persisted ?? {}) as { items?: CartItem[] };
        return { items: items.map((item) => ({ ...item, quantity: toLots(item.product, item.quantity) })) };
      },
    }
  )
);
