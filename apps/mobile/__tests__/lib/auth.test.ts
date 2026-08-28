import '../helpers/disable-expo-lazy-fetch';
import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import {
  isAuthenticated,
  setTokens,
  clearTokens,
  getAccessToken,
  getRefreshToken,
  canUseBiometrics,
  authenticateWithBiometrics,
} from '@/lib/auth';
import { CONFIG } from '@/lib/config';
import type { AuthTokens } from '@/types';

// SecureStore and LocalAuthentication are mocked globally in jest.setup.ts.
const mockStore = jest.mocked(SecureStore);
const mockLocalAuth = jest.mocked(LocalAuthentication);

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

  describe('getRefreshToken', () => {
    it('reads the refresh token under its own storage key', async () => {
      mockStore.getItemAsync.mockResolvedValueOnce('ref_789');

      const result = await getRefreshToken();

      expect(result).toBe('ref_789');
      expect(mockStore.getItemAsync).toHaveBeenCalledWith(CONFIG.REFRESH_TOKEN_KEY);
    });
  });

  describe('canUseBiometrics', () => {
    it('returns false when the device has no biometric hardware', async () => {
      mockLocalAuth.hasHardwareAsync.mockResolvedValueOnce(false);

      expect(await canUseBiometrics()).toBe(false);
      expect(mockLocalAuth.isEnrolledAsync).not.toHaveBeenCalled();
    });

    it('returns false when hardware exists but no biometrics are enrolled', async () => {
      mockLocalAuth.hasHardwareAsync.mockResolvedValueOnce(true);
      mockLocalAuth.isEnrolledAsync.mockResolvedValueOnce(false);

      expect(await canUseBiometrics()).toBe(false);
    });

    it('returns true when hardware exists and biometrics are enrolled', async () => {
      mockLocalAuth.hasHardwareAsync.mockResolvedValueOnce(true);
      mockLocalAuth.isEnrolledAsync.mockResolvedValueOnce(true);

      expect(await canUseBiometrics()).toBe(true);
    });
  });

  describe('authenticateWithBiometrics', () => {
    it('returns true when the biometric prompt succeeds', async () => {
      mockLocalAuth.authenticateAsync.mockResolvedValueOnce({ success: true });

      expect(await authenticateWithBiometrics()).toBe(true);
      expect(mockLocalAuth.authenticateAsync).toHaveBeenCalledWith(
        expect.objectContaining({ promptMessage: 'Confirm your identity' })
      );
    });

    it('returns false when the biometric prompt fails', async () => {
      mockLocalAuth.authenticateAsync.mockResolvedValueOnce({
        success: false,
        error: 'user_cancel',
      });

      expect(await authenticateWithBiometrics()).toBe(false);
    });
  });
});
