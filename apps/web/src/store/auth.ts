import { create } from 'zustand';
import { authApi, setTokens, clearTokens, type User, type AuthTokens } from '@/lib/api';
import { useCartStore } from './cart';
import { toast } from './toast';

export interface RegisterDto {
  accountType: 'INDIVIDUAL' | 'LEGAL';
  email: string;
  password: string;
  phone?: string;
  // Individual
  lastName?: string;
  firstName?: string;
  middleName?: string;
  // Legal
  companyName?: string;
  inn?: string;
  // Consents
  consentPersonalData?: boolean;
  consentProcessing?: boolean;
  consentOffer: boolean;
}

interface AuthState {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (dto: RegisterDto) => Promise<void>;
  logout: () => void;
  loadUser: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isLoading: false,
  isAuthenticated: false,

  login: async (email, password) => {
    set({ isLoading: true });
    try {
      const tokens = await authApi.login(email, password);
      setTokens(tokens);
      const user = await authApi.me();
      set({ user, isAuthenticated: true, isLoading: false });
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
      set({ user, isAuthenticated: true, isLoading: false });
      // Carry any guest cart into the now-authenticated server cart.
      await useCartStore.getState().mergeLocalCartToServer();
      toast.success('Аккаунт успешно создан', 'Добро пожаловать в Naas-Zarify');
    } catch (error) {
      set({ isLoading: false });
      toast.error('Email или телефон уже используются', 'Ошибка регистрации');
      throw error;
    }
  },

  logout: () => {
    clearTokens();
    set({ user: null, isAuthenticated: false });
    toast.info('Вы вышли из аккаунта');
  },

  loadUser: async () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
    if (!token) return;
    set({ isLoading: true });
    try {
      const user = await authApi.me();
      set({ user, isAuthenticated: true, isLoading: false });
    } catch {
      clearTokens();
      set({ user: null, isAuthenticated: false, isLoading: false });
    }
  },
}));
