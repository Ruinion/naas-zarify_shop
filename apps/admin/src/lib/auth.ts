import { create } from 'zustand';
import type { Country } from '@zarify/shared-types';
import { api } from './api';

interface User {
  id: string;
  email: string;
  role: 'BUYER' | 'MANAGER' | 'OWNER';
  fullName: string | null;
  /** Public profile picture URL; null shows the default glyph. */
  avatarUrl: string | null;
  /** The countries this staff member works with (the owner: all). */
  managedCountries?: Country[];
}

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  fetchProfile: () => Promise<void>;
  isManager: () => boolean;
  isOwner: () => boolean;
}

export const useAuth = create<AuthState>((set, get) => ({
  user: null,
  loading: true,

  login: async (email: string, password: string) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('accessToken', data.accessToken);
    localStorage.setItem('refreshToken', data.refreshToken);
    // Sync cookie so Next.js middleware can verify auth server-side (15 min = access token TTL)
    document.cookie = `accessToken=${data.accessToken}; path=/; max-age=900; SameSite=Strict`;
    await get().fetchProfile();
  },

  logout: () => {
    const refreshToken = localStorage.getItem('refreshToken');
    if (refreshToken) {
      api.post('/auth/logout', { refreshToken }).catch(() => {});
    }
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    // Clear middleware cookie
    document.cookie = 'accessToken=; path=/; max-age=0; SameSite=Strict';
    set({ user: null });
    window.location.href = '/login';
  },

  fetchProfile: async () => {
    try {
      const { data } = await api.get('/profile');
      if (data.role !== 'MANAGER' && data.role !== 'OWNER') {
        throw new Error('Access denied: admin panel is for managers and owners only');
      }
      set({ user: data, loading: false });
    } catch {
      set({ user: null, loading: false });
    }
  },

  isManager: () => {
    const { user } = get();
    return user?.role === 'MANAGER' || user?.role === 'OWNER';
  },

  isOwner: () => {
    const { user } = get();
    return user?.role === 'OWNER';
  },
}));
