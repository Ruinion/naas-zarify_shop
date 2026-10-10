import { create } from 'zustand';
import type { RegisterDto } from '@zarify/shared-types';
import { authApi, setTokens, clearTokens, type User, type AuthTokens } from '@/lib/api';
import { useCartStore } from './cart';
import { toast } from './toast';

export type { RegisterDto };

interface AuthState {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  /** False until the saved token has been checked (or found missing) on this
   *  page load. Pages that bounce guests to /login must wait for it, or a
   *  signed-in reload gets redirected before loadUser() has finished. */
  isReady: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (dto: RegisterDto) => Promise<void>;
  logout: () => void;
  loadUser: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isLoading: false,
  isAuthenticated: false,
  isReady: false,

  login: async (email, password) => {
    set({ isLoading: true });
    try {
      const tokens = await authApi.login(email, password);
      setTokens(tokens);
      const user = await authApi.me();
      set({ user, isAuthenticated: true, isLoading: false, isReady: true });
      // Carry any guest cart into the now-authenticated server cart.
      await useCartStore.getState().mergeLocalCartToServer();
      toast.success(`С возвращением${user.fullName ? ', ' + user.fullName : ''}!`, 'Вход выполнен');
    } catch (error) {
      set({ isLoading: false });
      toast.error('Неверный email или пароль', 'Ошибка входа');
      throw error;
    }
  },

  register: async (dto) => {
    set({ isLoading: true });
    try {
      const tokens = await authApi.register(dto);
      setTokens(tokens);
      const user = await authApi.me();
      set({ user, isAuthenticated: true, isLoading: false, isReady: true });
      // Carry any guest cart into the now-authenticated server cart.
      await useCartStore.getState().mergeLocalCartToServer();
      toast.success('Аккаунт успешно создан', 'Добро пожаловать в Naas-Zarify');
    } catch (error) {
      set({ isLoading: false });
      // The sign-up page shows the reason (by the API's error code) next to the form.
      throw error;
    }
  },

  logout: () => {
    clearTokens();
    set({ user: null, isAuthenticated: false });
    // The local cart mirrors this buyer's server cart; don't leave it on
    // screen for whoever uses the device next.
    useCartStore.setState({ items: [], totalWeight: 0, totalVolume: 0, hasSynced: false });
    toast.info('Вы вышли из аккаунта');
  },

  loadUser: async () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
    if (!token) {
      set({ isReady: true });
      return;
    }
    set({ isLoading: true });
    try {
      const user = await authApi.me();
      set({ user, isAuthenticated: true, isLoading: false, isReady: true });
    } catch {
      clearTokens();
      set({ user: null, isAuthenticated: false, isLoading: false, isReady: true });
    }
  },
}));
