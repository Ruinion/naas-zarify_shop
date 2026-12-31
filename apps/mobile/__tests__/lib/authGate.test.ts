import { router } from 'expo-router';
import { isAuthenticated } from '@/lib/auth';
import {
  DEFAULT_POST_AUTH_ROUTE,
  normalizePostAuthRoute,
  openProtectedRoute,
  requireAuthentication,
} from '@/lib/authGate';

jest.mock('@/lib/auth', () => ({ isAuthenticated: jest.fn() }));

const mockIsAuthenticated = jest.mocked(isAuthenticated);

beforeEach(() => {
  jest.clearAllMocks();
});

describe('authentication gate', () => {
  it('lets an authenticated action continue without opening login', async () => {
    mockIsAuthenticated.mockResolvedValue(true);
    await expect(requireAuthentication('/orders')).resolves.toBe(true);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('opens login with a safe return destination for guests', async () => {
    mockIsAuthenticated.mockResolvedValue(false);
    await expect(requireAuthentication('/product/abc')).resolves.toBe(false);
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/(auth)/login',
      params: { returnTo: '/product/abc' },
    });
  });

  it('treats a session-storage failure as a guest action', async () => {
    mockIsAuthenticated.mockRejectedValue(new Error('storage unavailable'));
    await expect(requireAuthentication('/orders')).resolves.toBe(false);
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/(auth)/login',
      params: { returnTo: '/orders' },
    });
  });

  it('opens a protected route only after authentication', async () => {
    mockIsAuthenticated.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await openProtectedRoute('/orders');
    expect(router.push).toHaveBeenCalledTimes(1);

    await openProtectedRoute('/orders');
    expect(router.push).toHaveBeenLastCalledWith('/orders');
  });

  it.each(['https://example.com', '//example.com', '/(auth)/login', '/country', '\\server']) (
    'replaces an unsafe or looping return route: %s',
    (route) => expect(normalizePostAuthRoute(route)).toBe(DEFAULT_POST_AUTH_ROUTE),
  );
});
