import * as SecureStore from 'expo-secure-store';
import { isAuthenticated, setTokens, clearTokens, getAccessToken } from '@/lib/auth';
import { CONFIG } from '@/lib/config';
import type { AuthTokens } from '@/types';

// SecureStore is mocked globally in jest.setup.ts.
const mockStore = jest.mocked(SecureStore);

beforeEach(() => {
  jest.clearAllMocks();
});

describe('auth lib', () => {
  describe('getAccessToken', () => {
    it('returns the stored access token', async () => {
      mockStore.getItemAsync.mockResolvedValueOnce('tok_abc');

      const result = await getAccessToken();

      expect(result).toBe('tok_abc');
      expect(mockStore.getItemAsync).toHaveBeenCalledWith(CONFIG.TOKEN_KEY);
    });

    it('returns null when no token is stored', async () => {
      mockStore.getItemAsync.mockResolvedValueOnce(null);

      expect(await getAccessToken()).toBeNull();
    });
  });

  describe('isAuthenticated', () => {
    it('returns true when an access token exists', async () => {
      mockStore.getItemAsync.mockResolvedValueOnce('valid-token');

      expect(await isAuthenticated()).toBe(true);
    });

    it('returns false when no access token is stored', async () => {
      mockStore.getItemAsync.mockResolvedValueOnce(null);

      expect(await isAuthenticated()).toBe(false);
    });
  });

  describe('setTokens', () => {
    it('writes both access and refresh tokens to SecureStore', async () => {
      const tokens: AuthTokens = { accessToken: 'acc_123', refreshToken: 'ref_456' };

      await setTokens(tokens);

      expect(mockStore.setItemAsync).toHaveBeenCalledTimes(2);
      expect(mockStore.setItemAsync).toHaveBeenCalledWith(CONFIG.TOKEN_KEY, 'acc_123');
      expect(mockStore.setItemAsync).toHaveBeenCalledWith(CONFIG.REFRESH_TOKEN_KEY, 'ref_456');
    });
  });

  describe('clearTokens', () => {
    it('deletes both access and refresh tokens from SecureStore', async () => {
      await clearTokens();

      expect(mockStore.deleteItemAsync).toHaveBeenCalledTimes(2);
      expect(mockStore.deleteItemAsync).toHaveBeenCalledWith(CONFIG.TOKEN_KEY);
      expect(mockStore.deleteItemAsync).toHaveBeenCalledWith(CONFIG.REFRESH_TOKEN_KEY);
    });
  });
});
