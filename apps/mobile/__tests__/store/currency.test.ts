import '../helpers/disable-expo-lazy-fetch';
import {
  useCurrencyStore,
  convertFromRub,
  resolveRate,
  currencySymbol,
  PRIMARY_CURRENCY_ORDER,
  type CurrencyRate,
} from '@/store/currency';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const rub: CurrencyRate = { code: 'RUB', name: 'Российский рубль', rateToRub: 1, payable: true };
const usd: CurrencyRate = { code: 'USD', name: 'US Dollar', rateToRub: 80, payable: true };
const cny: CurrencyRate = { code: 'CNY', name: 'Yuan', rateToRub: 11, payable: true };
const brokenEur: CurrencyRate = { code: 'EUR', name: 'Euro', rateToRub: 0, payable: false };

beforeEach(() => {
  useCurrencyStore.setState({ code: 'RUB', rates: [rub], updatedAt: null });
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('convertFromRub', () => {
  it('divides a RUB amount by the RUB-per-unit rate', () => {
    expect(convertFromRub(800, 80)).toBe(10);
  });

  it('returns the amount unchanged for a zero or negative rate', () => {
    expect(convertFromRub(800, 0)).toBe(800);
    expect(convertFromRub(800, -5)).toBe(800);
  });
});

describe('resolveRate', () => {
  it('returns the record for a loaded currency', () => {
    expect(resolveRate([rub, usd, cny], 'CNY')).toEqual(cny);
  });

  it('falls back to RUB for a currency that is not loaded', () => {
    const fallback = resolveRate([usd], 'TRY');

    expect(fallback.code).toBe('RUB');
    expect(fallback.rateToRub).toBe(1);
  });

  it('gives the RUB fallback no server name, so nothing Russian can leak', () => {
    // The sheet labels rows from the code via currencyName(); a bundled
    // Russian literal here would surface in en/tr/fa before rates load.
    expect(resolveRate([], 'RUB').name).toBeUndefined();
  });
});

describe('currency store', () => {
  describe('setRates', () => {
    it('prepends the RUB rate when the API list omits it', () => {
      useCurrencyStore.getState().setRates([usd, cny], '2026-09-08T00:00:00Z');

      const { rates, updatedAt } = useCurrencyStore.getState();
      expect(rates.map((r) => r.code)).toEqual(['RUB', 'USD', 'CNY']);
      expect(updatedAt).toBe('2026-09-08T00:00:00Z');
    });

    it('keeps the API list as-is when it already includes RUB', () => {
      useCurrencyStore.getState().setRates([usd, rub], null);

      expect(useCurrencyStore.getState().rates.map((r) => r.code)).toEqual(['USD', 'RUB']);
    });
  });

  describe('current', () => {
    it('returns the rate for the selected code', () => {
      useCurrencyStore.getState().setRates([usd, cny], null);
      useCurrencyStore.getState().setCode('CNY');

      expect(useCurrencyStore.getState().current()).toEqual(cny);
    });

    it('falls back to RUB when the selected code has no rate', () => {
      useCurrencyStore.getState().setCode('GBP');

      expect(useCurrencyStore.getState().current().code).toBe('RUB');
    });
  });

  describe('convert', () => {
    it('converts RUB into the selected display currency', () => {
      useCurrencyStore.getState().setRates([usd], null);
      useCurrencyStore.getState().setCode('USD');

      expect(useCurrencyStore.getState().convert(800)).toBe(10);
    });

    it('leaves amounts unchanged while RUB is selected', () => {
      expect(useCurrencyStore.getState().convert(1234.5)).toBe(1234.5);
    });

    it('leaves amounts unchanged when the selected currency has no rate', () => {
      useCurrencyStore.getState().setCode('GBP');

      expect(useCurrencyStore.getState().convert(500)).toBe(500);
    });

    it('leaves amounts unchanged when the selected rate is not positive', () => {
      useCurrencyStore.getState().setRates([brokenEur], null);
      useCurrencyStore.getState().setCode('EUR');

      expect(useCurrencyStore.getState().convert(500)).toBe(500);
    });
  });
});

describe('currencySymbol', () => {
  it('returns the glyph for a known code', () => {
    expect(currencySymbol('RUB')).toBe('₽');
    expect(currencySymbol('USD')).toBe('$');
    expect(currencySymbol('TRY')).toBe('₺');
  });

  it('falls back to the code itself for an unknown currency', () => {
    expect(currencySymbol('XYZ')).toBe('XYZ');
  });
});

describe('PRIMARY_CURRENCY_ORDER', () => {
  it('lists the store currency first', () => {
    expect(PRIMARY_CURRENCY_ORDER[0]).toBe('RUB');
  });

  it('contains no duplicates', () => {
    expect(new Set(PRIMARY_CURRENCY_ORDER).size).toBe(PRIMARY_CURRENCY_ORDER.length);
  });
});
