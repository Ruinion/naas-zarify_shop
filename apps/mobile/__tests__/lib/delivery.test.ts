import '../helpers/disable-expo-lazy-fetch';
import i18n, { SUPPORTED_LANGUAGES } from '@/lib/i18n';
import { DELIVERY_META, DELIVERY_ORDER, availableOptions, transitDaysLabel } from '@/lib/delivery';
import { isolateLTR } from '@/lib/rtl';
import type { DeliveryOptionQuote, DeliveryType } from '@/types';

const option = (over: Partial<DeliveryOptionQuote>): DeliveryOptionQuote => ({
  deliveryType: 'TRUCK' as DeliveryOptionQuote['deliveryType'],
  available: true,
  cost: 1000,
  transitDaysMin: null,
  transitDaysMax: null,
  shipments: [],
  unavailableReason: null,
  ...over,
});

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

  it.each(SUPPORTED_LANGUAGES)('has the shipments-count string in %s', (lng) => {
    expect(i18n.t('checkout.shipmentsCount', { lng, count: 2 })).toContain('2');
  });

  it.each(SUPPORTED_LANGUAGES)('resolves every label key in %s', (lng) => {
    for (const type of ALL_TYPES) {
      const key = DELIVERY_META[type].labelKey;
      expect(i18n.exists(key, { lng })).toBe(true);
      expect(i18n.t(key, { lng })).not.toBe(key);
    }
  });
});

describe('transitDaysLabel', () => {
  it('uses the window the owner set on the rates', () => {
    expect(transitDaysLabel(option({ transitDaysMin: 5, transitDaysMax: 9 }), 'TRUCK')).toBe(isolateLTR('5–9'));
  });

  it('shows a single day when both ends match or only one is set', () => {
    expect(transitDaysLabel(option({ transitDaysMin: 3, transitDaysMax: 3 }), 'AIR')).toBe(isolateLTR('3'));
    expect(transitDaysLabel(option({ transitDaysMax: 12 }), 'AIR')).toBe(isolateLTR('12'));
  });

  it('falls back to the generic window of the type', () => {
    expect(transitDaysLabel(option({}), 'RAILWAY')).toBe(DELIVERY_META.RAILWAY.days);
    expect(transitDaysLabel(undefined, 'AIR')).toBe(DELIVERY_META.AIR.days);
  });
});

describe('availableOptions', () => {
  it('keeps only shippable options, fastest first', () => {
    const result = availableOptions([
      option({ deliveryType: 'RAILWAY' as never }),
      option({ deliveryType: 'TRUCK' as never, available: false, cost: null }),
      option({ deliveryType: 'AIR' as never }),
    ]);
    expect(result.map((o) => o.deliveryType)).toEqual(['AIR', 'RAILWAY']);
  });

  it('is empty without a quote', () => {
    expect(availableOptions(undefined)).toEqual([]);
  });
});
