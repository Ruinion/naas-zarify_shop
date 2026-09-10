import { CONFIG } from './config';
import { isolateLTR } from './rtl';

/**
 * Formats a price in the store currency (RUB), grouping thousands with spaces:
 * `12 500.00 ₽`. Non-finite input (undefined fields from an unexpected API
 * shape, NaN from arithmetic) renders as an em dash instead of "NaN".
 *
 * In a right-to-left session the result is wrapped in a bidi isolate so the
 * digits, decimal point and currency symbol keep their order inside Persian
 * sentences ("−12%" and "+fee" prefixes are isolated by their callers).
 */
export function formatPrice(amount: number, symbol: string = CONFIG.CURRENCY_SYMBOL): string {
  if (!Number.isFinite(amount)) return '—';
  const [intPart, decPart = '00'] = amount.toFixed(2).split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return isolateLTR(`${grouped}.${decPart} ${symbol}`);
}

const ARABIC_INDIC_ZERO = 0x0660; // ٠
const EXTENDED_ARABIC_INDIC_ZERO = 0x06f0; // ۰ (Persian keyboards)

/**
 * Maps Arabic-Indic (٠–٩) and Persian (۰–۹) digits to ASCII so quantities and
 * phone numbers typed on a Persian keyboard parse instead of being stripped.
 */
export function toAsciiDigits(text: string): string {
  return text.replace(/[٠-٩۰-۹]/g, (digit) => {
    const code = digit.charCodeAt(0);
    const zero = code >= EXTENDED_ARABIC_INDIC_ZERO ? EXTENDED_ARABIC_INDIC_ZERO : ARABIC_INDIC_ZERO;
    return String(code - zero);
  });
}
