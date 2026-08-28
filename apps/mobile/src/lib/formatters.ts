import { CONFIG } from './config';

/**
 * Formats a price in the store currency (RUB), grouping thousands with spaces:
 * `12 500.00 ₽`. Non-finite input (undefined fields from an unexpected API
 * shape, NaN from arithmetic) renders as an em dash instead of "NaN".
 */
export function formatPrice(amount: number, symbol: string = CONFIG.CURRENCY_SYMBOL): string {
  if (!Number.isFinite(amount)) return '—';
  const [intPart, decPart = '00'] = amount.toFixed(2).split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${grouped}.${decPart} ${symbol}`;
}
