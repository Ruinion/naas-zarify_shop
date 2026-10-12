import { useCallback } from 'react';
import {
  useCurrencyStore,
  currencySymbol,
  convertFromRub,
  resolveRate,
  type CurrencyRate,
} from '@/store/currency';
import { formatPrice } from '@/lib/formatters';

/**
 * Pure formatter behind usePrice(): a RUB amount rendered in display currency
 * `code`. Same fallback as the store's current(): a currency that is not in
 * `rates` renders in RUB — amount AND symbol — never a foreign symbol on an
 * unconverted RUB figure.
 */
export function formatInCurrency(rub: number, rates: CurrencyRate[], code: string): string {
  const rate = resolveRate(rates, code);
  // Roubles whole, converted currencies with two decimals (see formatPrice).
  return formatPrice(convertFromRub(rub, rate.rateToRub), currencySymbol(rate.code), rate.code === 'RUB' ? 0 : 2);
}

/**
 * Reactive price formatter: converts RUB amounts into the selected display
 * currency and re-renders subscribers when the currency changes. Screens use
 * this instead of calling formatPrice() directly.
 *
 *   const price = usePrice();
 *   <Text>{price(product.price)}</Text>
 */
export function usePrice(): (rub: number) => string {
  const code = useCurrencyStore((s) => s.code);
  const rates = useCurrencyStore((s) => s.rates);

  return useCallback((rub: number) => formatInCurrency(rub, rates, code), [code, rates]);
}
