import { create } from 'zustand';

export type AuthStatus = 'unknown' | 'authenticated' | 'anonymous';

interface AuthState {
  status: AuthStatus;
  setStatus: (status: AuthStatus) => void;
}

/** Reactive session state for navigation and guest-safe data loading. */
export const useAuthStore = create<AuthState>((set) => ({
  status: 'unknown',
  setStatus: (status) => set({ status }),
}));
