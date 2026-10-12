import { CONFIG } from './config';
import { isolateLTR, isRTLLanguage } from './rtl';

/**
 * Formats a price in the store currency (RUB), grouping thousands with spaces.
 * Roubles are shown whole, rounded to the nearest rouble (`12 500 ₽`);
 * converted currencies keep two decimals (`156.25 $`) since the rate makes
 * most amounts fractional. Non-finite input (undefined fields from an
 * unexpected API shape, NaN from arithmetic) renders as an em dash instead of
 * "NaN".
 *
 * In a right-to-left session the result is wrapped in a bidi isolate so the
 * digits, decimal point and currency symbol keep their order inside Persian
 * sentences ("−12%" and "+fee" prefixes are isolated by their callers).
 */
export function formatPrice(
  amount: number,
  symbol: string = CONFIG.CURRENCY_SYMBOL,
  fractionDigits: number = symbol === CONFIG.CURRENCY_SYMBOL ? 0 : 2,
): string {
  if (!Number.isFinite(amount)) return '—';
  const [intPart, decPart] = amount.toFixed(fractionDigits).split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return isolateLTR(`${grouped}${decPart ? `.${decPart}` : ''} ${symbol}`);
}

/**
 * A rouble amount that has to be paid exactly (bank transfer, amount due):
 * whole when it is whole, with kopecks when there are any. Never rounded.
 */
export function formatExactRub(amount: number): string {
  if (!Number.isFinite(amount)) return '—';
  const hasKopecks = Math.round(amount * 100) % 100 !== 0;
  return formatPrice(amount, CONFIG.CURRENCY_SYMBOL, hasKopecks ? 2 : 0);
}

// Unicode locale extension pinning right-to-left languages to the Gregorian
// calendar and Latin digits. ICU's defaults for `fa` are the Solar Hijri
// calendar with Persian digits; order dates must match the backend / invoice
// dates and the Latin-digit prices (formatPrice) on the same card, so both are
// overridden. Hermes resolves `-u-ca-` / `-u-nu-` on Android (android.icu) and
// iOS (Foundation) alike.
const RTL_DATE_LOCALE_EXTENSION = 'u-ca-gregory-nu-latn';

/**
 * Formats an ISO timestamp as a numeric date in the UI language — the same
 * year/month/day shape `Date#toLocaleDateString(lang)` produces, so Latin-
 * script output is unchanged — never in the device locale. Right-to-left
 * languages get Latin digits on the Gregorian calendar (see above). An
 * unparseable timestamp renders as an em dash, like formatPrice.
 */
export function formatDate(iso: string, lang: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const locale = isRTLLanguage(lang) ? `${lang}-${RTL_DATE_LOCALE_EXTENSION}` : lang;
  try {
    // toAsciiDigits is the safety net for an engine that ignores `-u-nu-latn`.
    return toAsciiDigits(new Intl.DateTimeFormat(locale).format(date));
  } catch {
    // A tag the runtime rejects (RangeError) must not take the screen down;
    // the runtime default locale is the last resort.
    return toAsciiDigits(date.toLocaleDateString());
  }
}

/**
 * Formats an ISO timestamp as a clock (hh:mm) in the UI language, for chat
 * bubbles. Right-to-left languages get Latin digits like formatDate; any
 * Persian digits an engine still emits are normalised, and the result is
 * bidi-isolated so "14:05" keeps its order beside Persian text. LTR output
 * equals `Date#toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })`.
 */
export function formatTime(iso: string, lang: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const locale = isRTLLanguage(lang) ? `${lang}-${RTL_DATE_LOCALE_EXTENSION}` : lang;
  const options: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };
  let clock: string;
  try {
    clock = new Intl.DateTimeFormat(locale, options).format(date);
  } catch {
    clock = date.toLocaleTimeString(undefined, options);
  }
  return isolateLTR(toAsciiDigits(clock));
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
