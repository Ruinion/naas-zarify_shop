import { create } from 'zustand';

interface NotificationsState {
  orderBadge: number;
  incrementOrderBadge: () => void;
  clearOrderBadge: () => void;
}

export const useNotificationsStore = create<NotificationsState>((set) => ({
  orderBadge: 0,
  incrementOrderBadge: () => set((s) => ({ orderBadge: s.orderBadge + 1 })),
  clearOrderBadge: () => set({ orderBadge: 0 }),
}));
