import '../helpers/disable-expo-lazy-fetch';
import { formatInCurrency } from '@/lib/usePrice';
import type { CurrencyRate } from '@/store/currency';

// usePrice() is a thin zustand subscription around formatInCurrency(); the
// pure function carries all the behaviour worth pinning down. (Rendering the
// hook is not possible here: apps/mobile ships its own React copy, so the
// root react-test-renderer and the hook would run on two React instances.)

const rub: CurrencyRate = { code: 'RUB', name: 'Российский рубль', rateToRub: 1, payable: true };
const usd: CurrencyRate = { code: 'USD', name: 'US Dollar', rateToRub: 80, payable: true };
const cny: CurrencyRate = { code: 'CNY', name: 'Yuan', rateToRub: 11, payable: true };

describe('formatInCurrency', () => {
  it('formats RUB amounts with the rouble symbol and thousands grouping', () => {
    expect(formatInCurrency(1234.5, [rub], 'RUB')).toBe('1 234.50 ₽');
  });

  it('converts into the selected display currency', () => {
    expect(formatInCurrency(800, [rub, usd], 'USD')).toBe('10.00 $');
    expect(formatInCurrency(1100, [rub, cny], 'CNY')).toBe('100.00 ¥');
  });

  it('rounds the converted amount to two decimals', () => {
    expect(formatInCurrency(100, [rub, usd], 'USD')).toBe('1.25 $');
    expect(formatInCurrency(1, [rub, cny], 'CNY')).toBe('0.09 ¥');
  });

  it('falls back to RUB amount and symbol when the selected currency has no rate', () => {
    expect(formatInCurrency(800, [rub, usd], 'TRY')).toBe('800.00 ₽');
  });

  it('renders an em dash for a non-finite amount', () => {
    expect(formatInCurrency(Number.NaN, [rub, usd], 'USD')).toBe('—');
  });
});
