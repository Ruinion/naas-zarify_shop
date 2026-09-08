import '../helpers/disable-expo-lazy-fetch';
import i18n, { SUPPORTED_LANGUAGES } from '@/lib/i18n';
import { DELIVERY_META, DELIVERY_ORDER } from '@/lib/delivery';
import type { DeliveryType } from '@/types';

const ALL_TYPES: DeliveryType[] = ['TRUCK', 'RAILWAY', 'AIR'];

describe('DELIVERY_ORDER', () => {
  it('lists every delivery type exactly once', () => {
    expect([...DELIVERY_ORDER].sort()).toEqual([...ALL_TYPES].sort());
  });

  it('shows the fastest option first', () => {
    expect(DELIVERY_ORDER[0]).toBe('AIR');
  });
});

describe('DELIVERY_META', () => {
  it('has presentation metadata for every delivery type', () => {
    for (const type of ALL_TYPES) {
      expect(DELIVERY_META[type].icon).toEqual(expect.any(String));
      expect(DELIVERY_META[type].days).toMatch(/^\d+–\d+$/);
    }
  });

  it.each(SUPPORTED_LANGUAGES)('resolves every label key in %s', (lng) => {
    for (const type of ALL_TYPES) {
      const key = DELIVERY_META[type].labelKey;
      expect(i18n.exists(key, { lng })).toBe(true);
      expect(i18n.t(key, { lng })).not.toBe(key);
    }
  });
});
