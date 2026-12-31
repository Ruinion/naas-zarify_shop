'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Product } from '@/lib/api';

interface FavoritesState {
  /** Product snapshots, newest first — the screen renders without a request. */
  items: Product[];
  isFavorite: (productId: string) => boolean;
  /** Adds or removes; returns true when the product is a favorite afterwards. */
  toggle: (product: Product) => boolean;
  remove: (productId: string) => void;
  clear: () => void;
}

/**
 * Device-local wishlist, exactly like the app's store/favorites.ts: snapshots
 * of catalog rows in localStorage. Replaced by server favorites when that
 * feature lands (docs/plans/2026-09-12-favorites-and-warehouses.md).
 *
 * Hydration is deferred (`skipHydration`) and triggered from AppShell after
 * mount, so a server-rendered "0 favorites" never mismatches the client.
 */
export const useFavoritesStore = create<FavoritesState>()(
  persist(
    (set, get) => ({
      items: [],

      isFavorite: (productId) => get().items.some((p) => p.id === productId),

      toggle: (product) => {
        const exists = get().items.some((p) => p.id === product.id);
        set((state) => ({
          items: exists
            ? state.items.filter((p) => p.id !== product.id)
            : [product, ...state.items],
        }));
        return !exists;
      },

      remove: (productId) =>
        set((state) => ({ items: state.items.filter((p) => p.id !== productId) })),

      clear: () => set({ items: [] }),
    }),
    {
      name: 'zarify-favorites',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ items: state.items }),
      skipHydration: true,
    },
  ),
);
