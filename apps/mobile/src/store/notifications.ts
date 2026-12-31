import { create } from 'zustand';

interface NotificationsState {
  orderBadge: number;
  incrementOrderBadge: () => void;
  clearOrderBadge: () => void;
  /** Full reset on logout so the badge never leaks to the next account. */
  reset: () => void;
}

export const useNotificationsStore = create<NotificationsState>((set) => ({
  orderBadge: 0,
  incrementOrderBadge: () => set((s) => ({ orderBadge: s.orderBadge + 1 })),
  clearOrderBadge: () => set({ orderBadge: 0 }),
  reset: () => set({ orderBadge: 0 }),
}));
