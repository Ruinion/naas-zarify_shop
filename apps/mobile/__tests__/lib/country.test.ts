import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getSelectedCountry,
  isStoreCountry,
  setSelectedCountry,
  STORE_COUNTRY_KEY,
} from '@/lib/country';

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

describe('store country selection', () => {
  it('accepts exactly the five storefront countries', () => {
    expect(['RU', 'BY', 'CN', 'AF', 'TR'].every(isStoreCountry)).toBe(true);
    expect(isStoreCountry('VN')).toBe(false);
    expect(isStoreCountry(null)).toBe(false);
  });

  it('persists and restores a selected country', async () => {
    await setSelectedCountry('CN');
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(STORE_COUNTRY_KEY, 'CN');
    await expect(getSelectedCountry()).resolves.toBe('CN');
  });

  it('ignores missing or obsolete stored values', async () => {
    await expect(getSelectedCountry()).resolves.toBeNull();
    await AsyncStorage.setItem(STORE_COUNTRY_KEY, 'VN');
    await expect(getSelectedCountry()).resolves.toBeNull();
  });
});
