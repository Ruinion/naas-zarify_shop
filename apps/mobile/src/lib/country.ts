import AsyncStorage from '@react-native-async-storage/async-storage';

export const STORE_COUNTRY_KEY = 'zarify_store_country';
export const STORE_COUNTRY_CODES = ['RU', 'BY', 'CN', 'AF', 'TR'] as const;
export type StoreCountry = (typeof STORE_COUNTRY_CODES)[number];

export function isStoreCountry(value: unknown): value is StoreCountry {
  return typeof value === 'string' && (STORE_COUNTRY_CODES as readonly string[]).includes(value);
}

export async function getSelectedCountry(): Promise<StoreCountry | null> {
  const value = await AsyncStorage.getItem(STORE_COUNTRY_KEY);
  return isStoreCountry(value) ? value : null;
}

export async function setSelectedCountry(country: StoreCountry): Promise<void> {
  await AsyncStorage.setItem(STORE_COUNTRY_KEY, country);
}
