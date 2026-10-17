import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Display currency. Catalog prices are yuan and orders are charged in RUB;
 * the app converts either for display only (usePrice / useCatalogPrice), with
 * CBR rates fetched from the API (`/currency/cbr`).
 * Mirrors the web storefront's CurrencySelector: the buyer can pay in
 * RUB / USD / CNY / TRY; every other currency is reference-only.
 */
export interface CurrencyRate {
  code: string;
  /**
   * Raw name from the CBR feed — ALWAYS Russian, whatever the UI language is.
   * Never render it: display names come from `currencyName(code, lang)` in
   * src/lib/currencyNames.ts, which takes this only as a last-resort fallback
   * in the Russian UI, for a code that table does not know. Every other
   * language gets the ISO code instead. Absent on locally-built rows.
   */
  name?: string;
  /** RUB per one unit of this currency (RUB itself = 1). */
  rateToRub: number;
  payable: boolean;
}

export const CURRENCY_SYMBOLS: Record<string, string> = {
  RUB: '₽', USD: '$', EUR: '€', GBP: '£', JPY: '¥', CNY: '¥', TRY: '₺',
  CHF: '₣', INR: '₹', KRW: '₩', UAH: '₴', KZT: '₸', AZN: '₼', GEL: '₾',
  AMD: '֏', THB: '฿', VND: '₫', PLN: 'zł', BYN: 'Br', BRL: 'R$', AED: 'د.إ',
};

/** Payable currencies first, in the storefront's order. */
export const PRIMARY_CURRENCY_ORDER = ['RUB', 'USD', 'CNY', 'TRY'] as const;

export const CURRENCY_FLAGS: Record<string, string> = {
  RUB: '🇷🇺', USD: '🇺🇸', CNY: '🇨🇳', TRY: '🇹🇷', EUR: '🇪🇺', GBP: '🇬🇧', AED: '🇦🇪',
  KZT: '🇰🇿', BYN: '🇧🇾', UAH: '🇺🇦', JPY: '🇯🇵', CHF: '🇨🇭', INR: '🇮🇳', KRW: '🇰🇷',
  PLN: '🇵🇱', BRL: '🇧🇷', AMD: '🇦🇲', AZN: '🇦🇿', GEL: '🇬🇪', THB: '🇹🇭', VND: '🇻🇳',
};

export function currencySymbol(code: string): string {
  return CURRENCY_SYMBOLS[code] ?? code;
}

// No `name`: the sheet localizes RUB from its code like every other row, so
// a hard-coded Russian literal here would leak into an en/tr/fa session
// whenever rates have not loaded yet.
const RUB_RATE: CurrencyRate = { code: 'RUB', rateToRub: 1, payable: true };

/**
 * Pure conversion: a RUB amount → the display currency, given RUB per one
 * unit of that currency. A non-positive rate is bad data, so the amount is
 * left unchanged rather than producing Infinity/NaN.
 */
export function convertFromRub(rub: number, rateToRub: number): number {
  return rateToRub > 0 ? rub / rateToRub : rub;
}

/**
 * The rate record for `code`, or RUB when that currency is not loaded — so a
 * stale selection (e.g. a rates refresh that dropped it) never pairs a foreign
 * symbol with an unconverted RUB figure.
 */
export function resolveRate(rates: CurrencyRate[], code: string): CurrencyRate {
  return rates.find((r) => r.code === code) ?? RUB_RATE;
}

interface CurrencyState {
  code: string;
  rates: CurrencyRate[];
  updatedAt: string | null;
  setCode: (code: string) => void;
  setRates: (rates: CurrencyRate[], updatedAt: string | null) => void;
  /** Current rate, falling back to RUB when the selected code has no rate. */
  current: () => CurrencyRate;
  /** Convert a RUB amount to the selected display currency. */
  convert: (rub: number) => number;
}

export const useCurrencyStore = create<CurrencyState>()(
  persist(
    (set, get) => ({
      code: 'RUB',
      rates: [RUB_RATE],
      updatedAt: null,

      setCode: (code) => set({ code }),

      setRates: (rates, updatedAt) =>
        set({
          rates: rates.some((r) => r.code === 'RUB') ? rates : [RUB_RATE, ...rates],
          updatedAt,
        }),

      current: () => resolveRate(get().rates, get().code),

      convert: (rub) => convertFromRub(rub, get().current().rateToRub),
    }),
    {
      name: 'zarify-currency',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ code: state.code, rates: state.rates, updatedAt: state.updatedAt }),
      version: 1,
    }
  )
);
