import '../helpers/disable-expo-lazy-fetch';
import { formatInCurrency, formatMoney } from '@/lib/usePrice';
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
    expect(formatInCurrency(1234.5, [rub], 'RUB')).toBe('1 235 ₽');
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
    expect(formatInCurrency(800, [rub, usd], 'TRY')).toBe('800 ₽');
  });

  it('renders an em dash for a non-finite amount', () => {
    expect(formatInCurrency(Number.NaN, [rub, usd], 'USD')).toBe('—');
  });
});

// Catalog prices are yuan: a product entered at 100 is 100 ¥, not 100 ₽.
describe('formatMoney from yuan', () => {
  it('shows a yuan price as itself when the buyer browses in yuan', () => {
    expect(formatMoney(100, 'CNY', [rub, cny], 'CNY')).toBe('100.00 ¥');
  });

  it('converts a yuan price into roubles at the yuan rate', () => {
    expect(formatMoney(100, 'CNY', [rub, cny], 'RUB')).toBe('1 100 ₽');
  });

  it('converts a yuan price into any other display currency through the rouble', () => {
    // 100 ¥ × 11 = 1100 ₽ = 13.75 $
    expect(formatMoney(100, 'CNY', [rub, usd, cny], 'USD')).toBe('13.75 $');
  });

  it('stays in yuan while the yuan rate is not loaded', () => {
    expect(formatMoney(100, 'CNY', [rub], 'RUB')).toBe('100.00 ¥');
  });

  it('stays in yuan when the display currency has no rate', () => {
    expect(formatMoney(100, 'CNY', [rub, cny], 'TRY')).toBe('100.00 ¥');
  });

  it('formats rouble amounts exactly as formatInCurrency does', () => {
    expect(formatMoney(1100, 'RUB', [rub, cny], 'CNY')).toBe(formatInCurrency(1100, [rub, cny], 'CNY'));
  });
});
