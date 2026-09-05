import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CartItem, Product } from '@/types';
import { lineTotal, roundMoney } from '@/lib/pricing';

// Hard ceiling so a typo in the quantity field can't produce a 10^9-unit order.
const MAX_QUANTITY = 9999;

function clampQuantity(product: Product, quantity: number): number {
  const min = Math.max(1, product.minOrderQty ?? 1);
  if (!Number.isFinite(quantity)) return min;
  return Math.min(MAX_QUANTITY, Math.max(min, Math.floor(quantity)));
}

interface CartState {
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

      // New lines start at the product's B2B minimum order quantity; increments
      // on an existing line are clamped to [minOrderQty, MAX_QUANTITY].
      addItem: (product, quantity) => {
        set((state) => {
          const existing = state.items.find((i) => i.product.id === product.id);
          if (existing) {
            const next = clampQuantity(product, existing.quantity + (quantity ?? 1));
            return {
              items: state.items.map((i) =>
                i.product.id === product.id ? { ...i, quantity: next } : i
              ),
            };
          }
          const newItem: CartItem = {
            id: `local_${product.id}_${Date.now()}`,
            product,
            quantity: clampQuantity(product, quantity ?? product.minOrderQty ?? 1),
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
        // Dropping below the B2B minimum removes the line entirely.
        if (!Number.isFinite(quantity) || quantity < Math.max(1, item.product.minOrderQty ?? 1)) {
          get().removeItem(itemId);
          return;
        }
        set((state) => ({
          items: state.items.map((i) =>
            i.id === itemId ? { ...i, quantity: clampQuantity(i.product, quantity) } : i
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
      // v1 dropped rating/stock fields in favor of status/inStock.
      version: 1,
      migrate: (persisted, version) => {
        if (version < 1) return { items: [] };
        return persisted as { items: CartItem[] };
      },
    }
  )
);
