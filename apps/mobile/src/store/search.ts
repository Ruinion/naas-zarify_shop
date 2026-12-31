import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

const MAX_RECENT = 8;

interface SearchState {
  recent: string[];
  addRecent: (term: string) => void;
  removeRecent: (term: string) => void;
  clearAll: () => void;
  /** Full reset on logout so search history never leaks to the next account. */
  reset: () => void;
}

export const useSearchStore = create<SearchState>()(
  persist(
    (set) => ({
      recent: [],

      addRecent: (term) => {
        const trimmed = term.trim();
        if (!trimmed) return;
        set((s) => ({
          recent: [trimmed, ...s.recent.filter((r) => r !== trimmed)].slice(0, MAX_RECENT),
        }));
      },

      removeRecent: (term) =>
        set((s) => ({ recent: s.recent.filter((r) => r !== term) })),

      clearAll: () => set({ recent: [] }),

      reset: () => set({ recent: [] }),
    }),
    {
      name: 'zarify-search',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
