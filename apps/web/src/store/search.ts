'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

const MAX_RECENT = 8;

interface SearchState {
  recent: string[];
  addRecent: (term: string) => void;
  removeRecent: (term: string) => void;
  clearAll: () => void;
}

/** Recent searches shown under the Home search pill, like the app's store/search.ts. */
export const useSearchStore = create<SearchState>()(
  persist(
    (set) => ({
      recent: [],

      addRecent: (term) =>
        set((state) => ({
          recent: [term, ...state.recent.filter((t) => t !== term)].slice(0, MAX_RECENT),
        })),

      removeRecent: (term) =>
        set((state) => ({ recent: state.recent.filter((t) => t !== term) })),

      clearAll: () => set({ recent: [] }),
    }),
    {
      name: 'zarify-recent-searches',
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
    },
  ),
);
