import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import { CONFIG } from './config';
import type { AuthTokens } from '@/types';
import { useAuthStore } from '@/store/auth';

const isWeb = Platform.OS === 'web';

async function storageGet(key: string): Promise<string | null> {
  if (isWeb) {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(key);
  }
  return SecureStore.getItemAsync(key);
}

async function storageSet(key: string, value: string): Promise<void> {
  if (isWeb) {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function storageDelete(key: string): Promise<void> {
  if (isWeb) {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export async function getAccessToken(): Promise<string | null> {
  return storageGet(CONFIG.TOKEN_KEY);
}

export async function getRefreshToken(): Promise<string | null> {
  return storageGet(CONFIG.REFRESH_TOKEN_KEY);
}

export async function setTokens(tokens: AuthTokens): Promise<void> {
  await Promise.all([
    storageSet(CONFIG.TOKEN_KEY, tokens.accessToken),
    storageSet(CONFIG.REFRESH_TOKEN_KEY, tokens.refreshToken),
  ]);
  useAuthStore.getState().setStatus('authenticated');
}

export async function clearTokens(): Promise<void> {
  await Promise.all([
    storageDelete(CONFIG.TOKEN_KEY),
    storageDelete(CONFIG.REFRESH_TOKEN_KEY),
  ]);
  useAuthStore.getState().setStatus('anonymous');
}

export async function isAuthenticated(): Promise<boolean> {
  const token = await getAccessToken();
  const authenticated = token !== null;
  useAuthStore.getState().setStatus(authenticated ? 'authenticated' : 'anonymous');
  return authenticated;
}

export async function canUseBiometrics(): Promise<boolean> {
  if (isWeb) return false;
  const hasHardware = await LocalAuthentication.hasHardwareAsync();
  if (!hasHardware) return false;
  return LocalAuthentication.isEnrolledAsync();
}

export async function authenticateWithBiometrics(): Promise<boolean> {
  if (isWeb) return false;
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: 'Confirm your identity',
    cancelLabel: 'Use password',
    disableDeviceFallback: false,
  });
  return result.success;
}
