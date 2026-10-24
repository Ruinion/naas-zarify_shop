'use client';

import { create } from 'zustand';
import type { CartSettlement } from '@zarify/shared-types';
import { trackAddToCart, trackRemoveFromCart } from '@/lib/analytics';
import { cartApi, type CartView, type Product } from '@/lib/api';
import { translate } from '@/lib/i18n';
import { useAuthStore } from './auth';
import { toast } from './toast';

interface LocalCartItem {
  id: string;
  productId: string;
  /** Set when this cart line refers to a specific variant. Optional so legacy
   *  simple-product callers don't need to change. */
  variantId?: string | null;
  /** Display label like "Red / S" — populated on sync from server. */
  variantLabel?: string | null;
  /** Effective per-unit price (variant override if present, else inherited), in yuan. */
  unitPrice?: number;
  /** The lot this line sells in: the variant's own minimum, else the product's. */
  lot?: number;
  quantity: number;
  product: Product;
}

interface CartState {
  /** Lines priced in yuan (catalog prices). */
  items: LocalCartItem[];
  /**
   * The signed-in cart in roubles, as the server would charge it as an order
   * now (CartView.settlement). Null for guests and while the shop has no rate.
   */
  settlement: CartSettlement | null;
  isLoading: boolean;
  /** True once a signed-in buyer's server cart has been fetched on this page
   *  load. Until then an empty `items` means "not loaded yet", not "empty". */
  hasSynced: boolean;
  totalWeight: number;
  totalVolume: number;
  /** For simple products: addItem(product, quantity). For variants:
   *  addItem(product, quantity, { id, label, price }). */
  addItem: (
    product: Product,
    quantity?: number,
    variant?: { id: string; label: string; price: number } | null,
  ) => Promise<void>;
  removeItem: (productId: string, variantId?: string | null) => Promise<void>;
  updateQuantity: (productId: string, quantity: number, variantId?: string | null) => Promise<void>;
  clearCart: () => Promise<void>;
  itemCount: () => number;
  total: () => number;
  syncWithServer: () => Promise<void>;
  /** Push the local (guest) cart to the server on sign-in, then reconcile.
   *  Call exactly once on the login/register transition. */
  mergeLocalCartToServer: () => Promise<void>;
}

function isAuthenticated(): boolean {
  return useAuthStore.getState().isAuthenticated;
}

/** Map the authoritative server CartView into the local store shape. */
function fromCartView(cart: CartView): Pick<CartState, 'items' | 'settlement' | 'totalWeight' | 'totalVolume'> {
  return {
    settlement: cart.settlement ?? null,
    totalWeight: cart.totalWeight ?? 0,
    totalVolume: cart.totalVolume ?? 0,
    items: cart.items.map((ci) => ({
      id: ci.id,
      productId: ci.product.id,
      variantId: ci.variant?.id ?? null,
      variantLabel: ci.variantLabel ?? null,
      unitPrice: ci.unitPrice,
      lot: ci.variant?.minOrderQty ?? ci.product.minOrderQty,
      quantity: ci.quantity,
      product: ci.product,
    })),
  };
}

// Server cart reads and writes can overlap (a removal's follow-up read racing a
// quantity change): responses are applied in the order their requests were
// sent, so an older view never overwrites a newer one.
let cartRequestSeq = 0;
let lastAppliedSeq = 0;

export const useCartStore = create<CartState>((set, get) => {
  /** Mirrors a server CartView unless a later request's view is already shown. */
  const applyView = (seq: number, cart: CartView) => {
    if (seq <= lastAppliedSeq) return;
    lastAppliedSeq = seq;
    set(fromCartView(cart));
  };

  /** Optimistic, local-only add used for guests (no server cart exists yet). */
  const addLocal = (
    product: Product,
    quantity: number,
    variant: { id: string; label: string; price: number } | null,
  ) => {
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
  };

  /** Resolve the server cart-line id for a (product, variant) pair from current state. */
  const findItemId = (productId: string, variantId: string | null): string | undefined =>
    get().items.find((i) => i.productId === productId && (i.variantId ?? null) === variantId)?.id;

  return {
    items: [],
    settlement: null,
    isLoading: false,
    hasSynced: false,
    totalWeight: 0,
    totalVolume: 0,

    addItem: async (product, quantity = 1, variant = null) => {
      // Guests have no server cart — keep the optimistic local behaviour.
      if (!isAuthenticated()) {
        addLocal(product, quantity, variant);
        trackAddToCart(product, quantity, variant);
        toast.success(translate('shell.productAddedToCart'), product.name);
        return;
      }
      // Authenticated: the server is the source of truth. Persist, then mirror
      // the returned CartView so totals (and the order built at checkout) match.
      try {
        const seq = ++cartRequestSeq;
        const cart = await cartApi.addItem(product.id, quantity, variant?.id ?? undefined);
        applyView(seq, cart);
        trackAddToCart(product, quantity, variant);
        toast.success(translate('shell.productAddedToCart'), product.name);
      } catch {
        toast.error(translate('product.addToCartError'));
      }
    },

    removeItem: async (productId, variantId = null) => {
      const vid = variantId ?? null;
      const line = get().items.find((i) => i.productId === productId && (i.variantId ?? null) === vid);
      const trackRemoval = () => {
        if (line) trackRemoveFromCart(line.product, line.quantity, { label: line.variantLabel, price: line.unitPrice });
      };
      if (!isAuthenticated()) {
        set((state) => ({
          items: state.items.filter(
            (i) => !(i.productId === productId && (i.variantId ?? null) === vid),
          ),
        }));
        trackRemoval();
        toast.info(translate('shell.cartItemRemoved'));
        return;
      }
      const itemId = findItemId(productId, vid);
      if (!itemId) return;
      try {
        await cartApi.removeItem(itemId);
        trackRemoval();
        // DELETE returns no body — drop the line locally to match the server,
        // then re-read the cart for its new rouble settlement. Until that
        // arrives there is no rouble total to show (checkout shows "…").
        set((state) => ({ items: state.items.filter((i) => i.id !== itemId), settlement: null }));
        toast.info(translate('shell.cartItemRemoved'));
        void get().syncWithServer();
      } catch {
        toast.error(translate('shell.cartRemoveFailed'));
      }
    },

    updateQuantity: async (productId, quantity, variantId = null) => {
      const vid = variantId ?? null;
      if (quantity <= 0) {
        await get().removeItem(productId, vid);
        return;
      }
      if (!isAuthenticated()) {
        set((state) => ({
          items: state.items.map((i) =>
            i.productId === productId && (i.variantId ?? null) === vid ? { ...i, quantity } : i,
          ),
        }));
        return;
      }
      const itemId = findItemId(productId, vid);
      if (!itemId) return;
      try {
        const seq = ++cartRequestSeq;
        const cart = await cartApi.updateItem(itemId, quantity);
        applyView(seq, cart);
      } catch {
        toast.error(translate('shell.cartUpdateFailed'));
      }
    },

    clearCart: async () => {
      if (isAuthenticated()) {
        try {
          await cartApi.clear();
        } catch {
          // best-effort; still clear the local view below
        }
      }
      set({ items: [], settlement: null, totalWeight: 0, totalVolume: 0 });
      toast.info(translate('shell.cartCleared'));
    },

    itemCount: () => get().items.length,

    total: () =>
      get().items.reduce((sum, i) => sum + (i.unitPrice ?? i.product.basePrice) * i.quantity, 0),

    syncWithServer: async () => {
      // Only authenticated users have a server cart; guests keep their local one.
      if (!isAuthenticated()) return;
      set({ isLoading: true });
      try {
        const seq = ++cartRequestSeq;
        const cart = await cartApi.get();
        // Signed out while the request was in flight: don't bring the
        // previous buyer's cart back.
        if (!isAuthenticated()) return;
        // Reconcile to the server view — including the empty case, so a
        // server-side removal/clear is reflected after a cold reload.
        applyView(seq, cart);
      } catch {
        // keep local cart on error
      } finally {
        set({ isLoading: false, hasSynced: isAuthenticated() });
      }
    },

    mergeLocalCartToServer: async () => {
      // One-time guest → signed-in transition: push the local cart to the
      // server (server sums same-variant quantities) so it survives login and
      // reaches checkout, then reconcile to the authoritative view.
      const local = get().items;
      try {
        for (const item of local) {
          await cartApi.addItem(item.productId, item.quantity, item.variantId ?? undefined);
        }
      } catch {
        // ignore individual merge failures; sync still reconciles below
      }
      await get().syncWithServer();
    },
  };
});
