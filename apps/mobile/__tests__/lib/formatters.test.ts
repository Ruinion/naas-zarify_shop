import '../helpers/disable-expo-lazy-fetch';
import { formatPrice } from '@/lib/formatters';

describe('formatPrice', () => {
  it('groups thousands with spaces and pads to two decimals', () => {
    expect(formatPrice(1234.5)).toBe('1 234.50 ₽');
  });

  it('groups millions correctly', () => {
    expect(formatPrice(1000000)).toBe('1 000 000.00 ₽');
  });

  it('does not group numbers under one thousand', () => {
    expect(formatPrice(999.99)).toBe('999.99 ₽');
  });

  it('formats zero', () => {
    expect(formatPrice(0)).toBe('0.00 ₽');
  });

  it('rounds to two decimal places', () => {
    expect(formatPrice(12.345)).toBe('12.35 ₽');
  });

  it('formats negative amounts with grouping intact', () => {
    expect(formatPrice(-1234.5)).toBe('-1 234.50 ₽');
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
