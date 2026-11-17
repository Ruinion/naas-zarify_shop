import { QueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { CONFIG } from './config';
import { clearTokens, getRefreshToken } from './auth';
import { disconnectSocket } from './socket';

// App-wide query client. Lives here (not in _layout) so the logout routine can
// clear it without importing from a route file.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: CONFIG.QUERY_STALE_TIME,
      retry: 2,
    },
  },
});

let isLoggingOut = false;

/**
 * Single logout path shared by the profile screen and the API interceptor's
 * forced-logout: revoke the refresh token server-side (best effort), clear
 * local tokens, drop the socket, reset every store, clear the query cache,
 * and return to login (the catalog is members-only).
 */
export async function performLogout(options: { revoke?: boolean } = {}): Promise<void> {
  if (isLoggingOut) return;
  isLoggingOut = true;
  try {
    if (options.revoke !== false) {
      try {
        const refreshToken = await getRefreshToken();
        if (refreshToken) {
          // Lazy import: api.ts imports this module for its forced-logout path.
          const { default: api } = await import('./api');
          await api.post('/auth/logout', { refreshToken });
        }
      } catch {
        // Server-side revocation is best effort — local cleanup still proceeds.
      }
    }

    await clearTokens();
    disconnectSocket();
    queryClient.clear();

    // Lazy imports avoid store ↔ lib import cycles at module-init time.
    const [{ useCartStore }, { useNotificationsStore }, { useSearchStore }] = await Promise.all([
      import('@/store/cart'),
      import('@/store/notifications'),
      import('@/store/search'),
    ]);
    useCartStore.getState().clearCart();
    useNotificationsStore.getState().reset();
    useSearchStore.getState().reset();

    router.replace('/(auth)/login');
  } finally {
    isLoggingOut = false;
  }
}
