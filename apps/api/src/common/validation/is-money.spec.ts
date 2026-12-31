import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { IsMoney, isMoneyValue } from './is-money';

class Dto {
  @IsMoney()
  amount: number;
}

const errorsFor = (amount: unknown) =>
  validateSync(plainToInstance(Dto, { amount })).map((e) => Object.keys(e.constraints ?? {}));

describe('isMoneyValue', () => {
  // 270000000.03 and .1: float noise in `value * 100` grows with the amount.
  test.each([0, 1, 61.73, -2000, 270000000.03, 270000000.1, 9999999999.99])('accepts %p', (v) => {
    expect(isMoneyValue(v)).toBe(true);
  });

  test.each([
    0.001, 1e-7, 61.735, 270000000.001, 9999999999.991, Number.NaN, Infinity, '61.73', null,
  ])('rejects %p', (v) => {
    expect(isMoneyValue(v)).toBe(false);
  });
});

describe('@IsMoney', () => {
  test('reports a tiny exponent as invalid instead of throwing', () => {
    expect(() => errorsFor(1e-7)).not.toThrow();
    expect(errorsFor(1e-7)).toEqual([['isMoney']]);
  });

  test('passes a kopeck-precise amount', () => {
    expect(errorsFor(500.5)).toEqual([]);
  });
});
