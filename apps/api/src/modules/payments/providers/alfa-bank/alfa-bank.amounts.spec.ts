import { Currency } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { currencyNumeric, fromMinorUnits, toMinorUnits } from './alfa-bank.amounts';

describe('alfa-bank amounts', () => {
  test('toMinorUnits converts to kopecks', () => {
    expect(toMinorUnits(new Decimal('61.73'))).toBe(6173);
    expect(toMinorUnits(new Decimal('10.00'))).toBe(1000);
    expect(toMinorUnits(new Decimal('0.01'))).toBe(1);
  });

  test('fromMinorUnits restores two decimal places', () => {
    expect(fromMinorUnits(6173)).toBe('61.73');
    expect(fromMinorUnits(100)).toBe('1.00');
  });

  test('currencyNumeric maps every Currency', () => {
    expect(currencyNumeric(Currency.RUB)).toBe('643');
    expect(currencyNumeric(Currency.USD)).toBe('840');
    expect(currencyNumeric(Currency.CNY)).toBe('156');
    expect(currencyNumeric(Currency.TRY)).toBe('949');
  });
});
