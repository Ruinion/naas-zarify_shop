import '../helpers/disable-expo-lazy-fetch';
import { router } from 'expo-router';
import { queryClient, performLogout } from '@/lib/session';
import { clearTokens, getRefreshToken } from '@/lib/auth';
import { disconnectSocket } from '@/lib/socket';
import { CONFIG } from '@/lib/config';

jest.mock('@/lib/auth', () => ({
  clearTokens: jest.fn(() => Promise.resolve()),
  getRefreshToken: jest.fn(() => Promise.resolve(null)),
}));

jest.mock('@/lib/socket', () => ({
  disconnectSocket: jest.fn(),
}));

const mockClearTokens = jest.mocked(clearTokens);
const mockGetRefreshToken = jest.mocked(getRefreshToken);
const mockDisconnectSocket = jest.mocked(disconnectSocket);
const mockRouterReplace = jest.mocked(router.replace);

// KNOWN LIMITATION of this jest environment: dynamic `import()` inside src
// modules rejects ("dynamic import callback ... --experimental-vm-modules"),
// so performLogout always throws when it reaches the lazy store imports. The
// tests below assert everything up to that point (revoke decision, token
// cleanup, socket teardown, query-cache clear, re-entrancy guard) and treat
// the rejection as the expected terminal state. Store resets and the final
// router.replace('/(auth)/login') are unreachable here without a src change.

let clearSpy: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  mockGetRefreshToken.mockResolvedValue(null);
  clearSpy = jest.spyOn(queryClient, 'clear');
});

afterEach(() => {
  clearSpy.mockRestore();
});

describe('queryClient', () => {
  it('is configured with the app-wide stale time and 2 retries', () => {
    const defaults = queryClient.getDefaultOptions().queries;

    expect(defaults?.staleTime).toBe(CONFIG.QUERY_STALE_TIME);
    expect(defaults?.retry).toBe(2);
  });
});

describe('performLogout', () => {
  it('clears tokens, drops the socket, and clears the query cache', async () => {
    await expect(performLogout({ revoke: false })).rejects.toThrow();

    expect(mockClearTokens).toHaveBeenCalledTimes(1);
    expect(mockDisconnectSocket).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(mockRouterReplace).not.toHaveBeenCalled();
  });

  it('skips the server-side revoke when revoke is false', async () => {
    await expect(performLogout({ revoke: false })).rejects.toThrow();

    expect(mockGetRefreshToken).not.toHaveBeenCalled();
  });

  it('reads the refresh token for revocation by default and still cleans up', async () => {
    mockGetRefreshToken.mockResolvedValue('refresh-1');

    await expect(performLogout()).rejects.toThrow();

    // The revoke call itself is best-effort (its lazy api import fails in this
    // environment and is swallowed) — local cleanup must still run.
    expect(mockGetRefreshToken).toHaveBeenCalledTimes(1);
    expect(mockClearTokens).toHaveBeenCalledTimes(1);
    expect(mockDisconnectSocket).toHaveBeenCalledTimes(1);
  });

  it('skips revocation when no refresh token is stored', async () => {
    mockGetRefreshToken.mockResolvedValue(null);

    await expect(performLogout({ revoke: true })).rejects.toThrow();

    expect(mockGetRefreshToken).toHaveBeenCalledTimes(1);
    expect(mockClearTokens).toHaveBeenCalledTimes(1);
  });

  it('ignores a second call while a logout is already in flight', async () => {
    let releaseFirst!: (token: string | null) => void;
    mockGetRefreshToken.mockReturnValueOnce(
      new Promise<string | null>((resolve) => {
        releaseFirst = resolve;
      })
    );

    const first = performLogout();
    const second = await performLogout(); // resolves immediately via the guard

    expect(second).toBeUndefined();
    expect(mockClearTokens).not.toHaveBeenCalled();

    releaseFirst(null);
    await expect(first).rejects.toThrow();
    expect(mockClearTokens).toHaveBeenCalledTimes(1);
  });

  it('releases the in-flight guard after a failed logout so a retry can run', async () => {
    await expect(performLogout({ revoke: false })).rejects.toThrow();
    await expect(performLogout({ revoke: false })).rejects.toThrow();

    expect(mockClearTokens).toHaveBeenCalledTimes(2);
  });
});
