import { router } from 'expo-router';
import { isAuthenticated } from './auth';

export const DEFAULT_POST_AUTH_ROUTE = '/(tabs)';

/** Only internal application routes may be reopened after authentication. */
export function normalizePostAuthRoute(value: string | string[] | undefined): string {
  const route = Array.isArray(value) ? value[0] : value;
  if (
    !route ||
    !route.startsWith('/') ||
    route.startsWith('//') ||
    route.includes('\\') ||
    route.startsWith('/(auth)') ||
    route === '/country'
  ) {
    return DEFAULT_POST_AUTH_ROUTE;
  }
  return route;
}

/** Returns true when the caller may continue; otherwise opens login. */
export async function requireAuthentication(returnTo: string = DEFAULT_POST_AUTH_ROUTE): Promise<boolean> {
  const authenticated = await isAuthenticated().catch(() => false);
  if (authenticated) return true;
  router.push({
    pathname: '/(auth)/login',
    params: { returnTo: normalizePostAuthRoute(returnTo) },
  });
  return false;
}

export async function openProtectedRoute(route: string): Promise<void> {
  const destination = normalizePostAuthRoute(route);
  if (await requireAuthentication(destination)) router.push(destination as never);
}
