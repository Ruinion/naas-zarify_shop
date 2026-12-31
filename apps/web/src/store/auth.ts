import { create } from 'zustand';
import { REGISTRATION_ERRORS, type RegisterDto, type RegisterPendingResponse } from '@zarify/shared-types';
import { apiErrorInfo, authApi, setTokens, clearTokens, type User, type AuthTokens } from '@/lib/api';
import { translate } from '@/lib/i18n';
import { interpolate } from '@/lib/format';
import { useCartStore } from './cart';
import { toast } from './toast';

export type { RegisterDto, RegisterPendingResponse };

interface AuthState {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  /** False until the saved token has been checked (or found missing) on this
   *  page load. Pages that bounce guests to /login must wait for it, or a
   *  signed-in reload gets redirected before loadUser() has finished. */
  isReady: boolean;
  login: (email: string, password: string) => Promise<void>;
  /** Creates PENDING account; does not sign the user in. */
  register: (dto: RegisterDto) => Promise<RegisterPendingResponse>;
  logout: () => void;
  loadUser: () => Promise<void>;
}

/** Empty the local mirror of the signed-in buyer's server cart, so it isn't
 *  left on screen (or merged into the next account) after they leave. */
function resetCart() {
  useCartStore.setState({ items: [], settlement: null, totalWeight: 0, totalVolume: 0, hasSynced: false });
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  isLoading: false,
  isAuthenticated: false,
  isReady: false,

  login: async (email, password) => {
    // Signing into another account without signing out first: the cart on
    // screen is the previous buyer's, not a guest cart to carry over.
    if (get().isAuthenticated) resetCart();
    set({ isLoading: true });
    try {
      const tokens = await authApi.login(email, password);
      setTokens(tokens);
      const user = await authApi.me();
      set({ user, isAuthenticated: true, isLoading: false, isReady: true });
      // Carry any guest cart into the now-authenticated server cart.
      await useCartStore.getState().mergeLocalCartToServer();
      toast.success(
        user.fullName
          ? interpolate(translate('shell.authWelcomeBack'), { name: user.fullName })
          : translate('shell.authWelcomeBackGuest'),
        translate('shell.authSignedIn'),
      );
    } catch (error) {
      set({ isLoading: false });
      // Registration gate codes are shown inline on the login form.
      const code = apiErrorInfo(error).code ?? '';
      if (!REGISTRATION_ERRORS[code] || REGISTRATION_ERRORS[code].field !== 'account') {
        toast.error(translate('auth.loginError'));
      }
      throw error;
    }
  },

  register: async (dto) => {
    set({ isLoading: true });
    try {
      // No tokens — buyer waits for manager/owner approval before login.
      const pending = await authApi.register(dto);
      set({ isLoading: false });
      return pending;
    } catch (error) {
      set({ isLoading: false });
      // The sign-up page shows the reason (by the API's error code) next to the form.
      throw error;
    }
  },

  logout: () => {
    clearTokens();
    set({ user: null, isAuthenticated: false });
    resetCart();
    toast.info(translate('shell.authSignedOut'));
  },

  loadUser: async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
      if (!token) return;
      set({ isLoading: true });
      try {
        const user = await authApi.me();
        set({ user, isAuthenticated: true });
      } catch {
        clearTokens();
        set({ user: null, isAuthenticated: false });
      }
    } finally {
      // Always settle: pages waiting on isReady must not hang, even if
      // storage access throws.
      set({ isLoading: false, isReady: true });
    }
  },
}));
