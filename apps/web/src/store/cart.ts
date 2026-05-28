'use client';

import { create } from 'zustand';
import { cartApi, type CartItem, type Product } from '@/lib/api';

interface LocalCartItem {
  id: string;
  productId: string;
  quantity: number;
  product: Product;
}

interface CartState {
  items: LocalCartItem[];
  isLoading: boolean;
  addItem: (product: Product, quantity?: number) => void;
  removeItem: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  clearCart: () => void;
  itemCount: () => number;
  total: () => number;
  syncWithServer: () => Promise<void>;
}

export const useCartStore = create<CartState>((set, get) => ({
  items: [],
  isLoading: false,

  addItem: (product, quantity = 1) => {
    set((state) => {
      const existing = state.items.find((i) => i.productId === product.id);
      if (existing) {
        return {
          items: state.items.map((i) =>
            i.productId === product.id
              ? { ...i, quantity: i.quantity + quantity }
              : i,
          ),
        };
      }
      return {
        items: [
          ...state.items,
          { id: crypto.randomUUID(), productId: product.id, quantity, product },
        ],
      };
    });
  },

  removeItem: (productId) => {
    set((state) => ({
      items: state.items.filter((i) => i.productId !== productId),
    }));
  },

  updateQuantity: (productId, quantity) => {
    if (quantity <= 0) {
      get().removeItem(productId);
      return;
    }
    set((state) => ({
      items: state.items.map((i) =>
        i.productId === productId ? { ...i, quantity } : i,
      ),
    }));
  },

  clearCart: () => set({ items: [] }),

  itemCount: () => get().items.reduce((sum, i) => sum + i.quantity, 0),

  total: () =>
    get().items.reduce((sum, i) => sum + i.product.price * i.quantity, 0),

  syncWithServer: async () => {
    set({ isLoading: true });
    try {
      const serverItems = await cartApi.get();
      if (serverItems.length > 0) {
        set({
          items: serverItems.map((ci) => ({
            id: ci.id,
            productId: ci.productId,
            quantity: ci.quantity,
            product: ci.product ?? ({} as Product),
          })),
        });
      }
    } catch {
      // keep local cart on error
    } finally {
      set({ isLoading: false });
    }
  },
}));
