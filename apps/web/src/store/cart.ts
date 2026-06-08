'use client';

import { create } from 'zustand';
import { cartApi, type CartItem, type Product } from '@/lib/api';
import { toast } from './toast';

interface LocalCartItem {
  id: string;
  productId: string;
  /** Set when this cart line refers to a specific variant. Optional so legacy
   *  simple-product callers don't need to change. */
  variantId?: string | null;
  /** Display label like "Red / S" — populated on sync from server. */
  variantLabel?: string | null;
  /** Effective per-unit price (variant override if present, else inherited). */
  unitPrice?: number;
  quantity: number;
  product: Product;
}

interface CartState {
  items: LocalCartItem[];
  isLoading: boolean;
  totalWeight: number;
  totalVolume: number;
  /** For simple products: addItem(product, quantity). For variants:
   *  addItem(product, quantity, { id, label, price }). */
  addItem: (
    product: Product,
    quantity?: number,
    variant?: { id: string; label: string; price: number } | null,
  ) => void;
  removeItem: (productId: string, variantId?: string | null) => void;
  updateQuantity: (productId: string, quantity: number, variantId?: string | null) => void;
  clearCart: () => void;
  itemCount: () => number;
  total: () => number;
  syncWithServer: () => Promise<void>;
}

export const useCartStore = create<CartState>((set, get) => ({
  items: [],
  isLoading: false,
  totalWeight: 0,
  totalVolume: 0,

  addItem: (product, quantity = 1, variant = null) => {
    // Two variants of the same product are two separate cart lines.
    // Same-variant adds sum quantities; null-variant matches the simple-product case.
    const variantId = variant?.id ?? null;
    set((state) => {
      const existing = state.items.find(
        (i) => i.productId === product.id && (i.variantId ?? null) === variantId,
      );
      if (existing) {
        return {
          items: state.items.map((i) =>
            i.id === existing.id ? { ...i, quantity: i.quantity + quantity } : i,
          ),
        };
      }
      return {
        items: [
          ...state.items,
          {
            id: crypto.randomUUID(),
            productId: product.id,
            variantId,
            variantLabel: variant?.label ?? null,
            unitPrice: variant?.price,
            quantity,
            product,
          },
        ],
      };
    });
    toast.success(`${product.name} добавлен в корзину`, 'В корзине');
  },

  removeItem: (productId, variantId = null) => {
    set((state) => ({
      items: state.items.filter(
        (i) => !(i.productId === productId && (i.variantId ?? null) === variantId),
      ),
    }));
    toast.info('Товар удалён из корзины');
  },

  updateQuantity: (productId, quantity, variantId = null) => {
    if (quantity <= 0) {
      get().removeItem(productId, variantId);
      return;
    }
    set((state) => ({
      items: state.items.map((i) =>
        i.productId === productId && (i.variantId ?? null) === variantId
          ? { ...i, quantity }
          : i,
      ),
    }));
  },

  clearCart: () => {
    set({ items: [] });
    toast.info('Корзина очищена');
  },

  itemCount: () => get().items.length,

  total: () =>
    get().items.reduce((sum, i) => sum + (i.unitPrice ?? i.product.basePrice) * i.quantity, 0),

  syncWithServer: async () => {
    set({ isLoading: true });
    try {
      const cart = await cartApi.get();
      if (cart.items.length > 0) {
        // API now nests the full ProductListItem on each cart item, so no more
        // `({} as Product)` placeholders — cart UI gets real thumbnails/names
        // even after a cold reload that never went through addItem().
        set({
          totalWeight: cart.totalWeight ?? 0,
          totalVolume: cart.totalVolume ?? 0,
          items: cart.items.map((ci) => ({
            id: ci.id,
            productId: ci.product.id,
            variantId: ci.variant?.id ?? null,
            variantLabel: ci.variantLabel ?? null,
            unitPrice: ci.unitPrice,
            quantity: ci.quantity,
            product: ci.product,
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
