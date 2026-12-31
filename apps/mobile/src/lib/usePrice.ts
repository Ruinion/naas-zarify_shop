import { useCallback } from 'react';
import { CATALOG_CURRENCY, SETTLEMENT_CURRENCY } from '@zarify/shared-types';
import {
  useCurrencyStore,
  currencySymbol,
  type CurrencyRate,
} from '@/store/currency';
import { formatPrice } from '@/lib/formatters';

/**
 * Pure formatter behind usePrice() / useCatalogPrice(): `amount` in currency
 * `from` rendered in display currency `code`. Without a rate for either side
 * the amount stays in `from` — amount AND symbol — never a foreign symbol on
 * an unconverted figure (a rouble total stays roubles, a yuan price yuan).
 */
export function formatMoney(amount: number, from: string, rates: CurrencyRate[], code: string): string {
  const source = from === 'RUB' ? { rateToRub: 1 } : rates.find((r) => r.code === from);
  const target = code === 'RUB' ? { rateToRub: 1 } : rates.find((r) => r.code === code);
  const convertible = from !== code && source && target && source.rateToRub > 0 && target.rateToRub > 0;
  const shown = convertible ? code : from;
  const value = convertible ? (amount * source.rateToRub) / target.rateToRub : amount;
  // Roubles whole, other currencies with two decimals (see formatPrice).
  return formatPrice(value, currencySymbol(shown), shown === 'RUB' ? 0 : 2);
}

/** A rouble amount (an order, delivery, a payment) in display currency `code`. */
export function formatInCurrency(rub: number, rates: CurrencyRate[], code: string): string {
  return formatMoney(rub, SETTLEMENT_CURRENCY, rates, code);
}

function useMoneyFormatter(from: string): (amount: number) => string {
  const code = useCurrencyStore((s) => s.code);
  const rates = useCurrencyStore((s) => s.rates);

  return useCallback((amount: number) => formatMoney(amount, from, rates, code), [from, code, rates]);
}

/**
 * Reactive formatter for ORDER money — roubles: order totals, delivery,
 * deposits, payments. Converts into the selected display currency and
 * re-renders subscribers when it changes. Screens use this instead of calling
 * formatPrice() directly.
 *
 *   const price = usePrice();
 *   <Text>{price(order.total)}</Text>
 */
export function usePrice(): (rub: number) => string {
  return useMoneyFormatter(SETTLEMENT_CURRENCY);
}

/**
 * Reactive formatter for CATALOG prices — yuan: a product's price, its volume
 * tiers and cart lines, until an order converts them to roubles.
 *
 *   const catalogPrice = useCatalogPrice();
 *   <Text>{catalogPrice(product.price)}</Text>
 */
export function useCatalogPrice(): (cny: number) => string {
  return useMoneyFormatter(CATALOG_CURRENCY);
}
