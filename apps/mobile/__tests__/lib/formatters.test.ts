import '../helpers/disable-expo-lazy-fetch';
import { formatDate, formatExactRub, formatPrice, formatTime, toAsciiDigits } from '@/lib/formatters';

const NOON_UTC = '2026-09-10T12:34:00.000Z';
const PERSIAN_DIGITS = /[۰-۹٠-٩]/;

describe('toAsciiDigits', () => {
  it('maps Persian and Arabic-Indic digits to ASCII', () => {
    expect(toAsciiDigits('۰۱۲۳۴۵۶۷۸۹')).toBe('0123456789');
    expect(toAsciiDigits('٠١٢٣٤٥٦٧٨٩')).toBe('0123456789');
  });

  it('leaves ASCII digits and other text untouched', () => {
    expect(toAsciiDigits('+7 912 345-67-89')).toBe('+7 912 345-67-89');
    expect(toAsciiDigits('سبد ۳ عدد')).toBe('سبد 3 عدد');
  });
});

describe('formatDate', () => {
  it('matches the platform date shape for a Latin-script language', () => {
    const expected = new Intl.DateTimeFormat('ru').format(new Date(NOON_UTC));

    expect(formatDate(NOON_UTC, 'ru')).toBe(expected);
  });

  it('uses Latin digits and the Gregorian calendar for Farsi', () => {
    const result = formatDate(NOON_UTC, 'fa');

    expect(result).not.toMatch(PERSIAN_DIGITS);
    expect(result).toContain('2026');
  });

  it('renders an em dash for an unparseable timestamp', () => {
    expect(formatDate('not-a-date', 'en')).toBe('—');
  });
});

describe('formatTime', () => {
  it('matches toLocaleTimeString for a Latin-script language', () => {
    const expected = new Date(NOON_UTC).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });

    expect(formatTime(NOON_UTC, 'ru')).toBe(expected);
  });

  it('uses Latin digits for Farsi', () => {
    const result = formatTime(NOON_UTC, 'fa');

    expect(result).not.toMatch(PERSIAN_DIGITS);
    expect(result).toMatch(/\d{1,2}:\d{2}/);
  });

  it('renders an em dash for an unparseable timestamp', () => {
    expect(formatTime('nope', 'en')).toBe('—');
  });
});

describe('formatPrice', () => {
  it('shows roubles whole, rounded, with thousands grouped by spaces', () => {
    expect(formatPrice(1234.5)).toBe('1 235 ₽');
    expect(formatPrice(1234.4)).toBe('1 234 ₽');
  });

  it('groups millions correctly', () => {
    expect(formatPrice(1000000)).toBe('1 000 000 ₽');
  });

  it('does not group numbers under one thousand', () => {
    expect(formatPrice(999.49)).toBe('999 ₽');
  });

  it('formats zero', () => {
    expect(formatPrice(0)).toBe('0 ₽');
  });

  it('keeps two decimals when asked for them', () => {
    expect(formatPrice(12.345, '₽', 2)).toBe('12.35 ₽');
  });

  it('formats negative amounts with grouping intact', () => {
    expect(formatPrice(-1234.5)).toBe('-1 235 ₽');
  });

  it('keeps kopecks only on exact amounts that have them', () => {
    expect(formatExactRub(1234.5)).toBe('1 234.50 ₽');
    expect(formatExactRub(1234)).toBe('1 234 ₽');
    expect(formatExactRub(NaN)).toBe('—');
  });

  it('renders an em dash for NaN', () => {
    expect(formatPrice(NaN)).toBe('—');
  });

  it('renders an em dash for Infinity', () => {
    expect(formatPrice(Infinity)).toBe('—');
    expect(formatPrice(-Infinity)).toBe('—');
  });

  it('renders an em dash for a non-numeric value from an unexpected API shape', () => {
    expect(formatPrice(undefined as unknown as number)).toBe('—');
  });

  it('uses a custom currency symbol when provided', () => {
    expect(formatPrice(10, '$')).toBe('10.00 $');
  });
});
