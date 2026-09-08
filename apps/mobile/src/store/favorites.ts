import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Product } from '@/types';

/**
 * Favorites live on the device (the API has no wishlist yet). Product
 * snapshots are stored, not just ids, so the Favorites tab renders without a
 * round-trip; snapshots refresh whenever the product is opened again.
 */
interface FavoritesState {
  items: Product[];
  isFavorite: (productId: string) => boolean;
  toggle: (product: Product) => void;
  remove: (productId: string) => void;
  count: () => number;
}

export const useFavoritesStore = create<FavoritesState>()(
  persist(
    (set, get) => ({
      items: [],

      isFavorite: (productId) => get().items.some((p) => p.id === productId),

      toggle: (product) =>
        set((state) =>
          state.items.some((p) => p.id === product.id)
            ? { items: state.items.filter((p) => p.id !== product.id) }
            : { items: [product, ...state.items] }
        ),

      remove: (productId) =>
        set((state) => ({ items: state.items.filter((p) => p.id !== productId) })),

      count: () => get().items.length,
    }),
    {
      name: 'zarify-favorites',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ items: state.items }),
      version: 1,
    }
  )
);
