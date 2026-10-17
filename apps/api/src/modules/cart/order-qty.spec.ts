import {
  MAX_LINE_QUANTITY,
  ceilToLot,
  isWholeLots,
  lotSize,
  maxLotQuantity,
  roundToLot,
  stepLot,
} from '@zarify/shared-types';

/**
 * The lot rule shared by the API (cart + order creation) and both clients'
 * steppers: a line is a whole number of the minimum order quantity.
 */
describe('order quantities in whole lots', () => {
  test('the lot is the minimum order quantity, or 1 when it is not a positive whole number', () => {
    expect(lotSize(12)).toBe(12);
    expect(lotSize(1)).toBe(1);
    expect(lotSize(0)).toBe(1);
    expect(lotSize(-5)).toBe(1);
    expect(lotSize(2.5)).toBe(1);
    expect(lotSize(null)).toBe(1);
    expect(lotSize(undefined)).toBe(1);
  });

  test.each([
    [12, true],
    [24, true],
    [36, true],
    [13, false],
    [30, false],
    [6, false],
    [0, false],
    [-12, false],
    [12.5, false],
  ])('with lot 12, %p is a whole number of lots: %p', (quantity, expected) => {
    expect(isWholeLots(quantity, 12)).toBe(expected);
  });

  test('without a lot every positive whole number is valid', () => {
    expect(isWholeLots(1, 1)).toBe(true);
    expect(isWholeLots(7, null)).toBe(true);
    expect(isWholeLots(0, 1)).toBe(false);
  });

  test('a typed quantity rounds to the nearest lot, halves up, never below one lot', () => {
    expect(roundToLot(13, 12)).toBe(12);
    expect(roundToLot(17, 12)).toBe(12);
    expect(roundToLot(18, 12)).toBe(24);
    expect(roundToLot(30, 12)).toBe(36);
    expect(roundToLot(5, 12)).toBe(12);
    expect(roundToLot(0, 12)).toBe(12);
    expect(roundToLot(Number.NaN, 12)).toBe(12);
    expect(roundToLot(24, 12)).toBe(24);
  });

  test('rounding stays under the line ceiling', () => {
    expect(maxLotQuantity(12)).toBe(9996);
    expect(roundToLot(9999, 12)).toBe(9996);
    expect(roundToLot(50_000, 12)).toBe(9996);
    expect(maxLotQuantity(1)).toBe(MAX_LINE_QUANTITY);
  });

  test('reaching a tier rounds up to the first lot at or above it', () => {
    expect(ceilToLot(50, 12)).toBe(60);
    expect(ceilToLot(48, 12)).toBe(48);
    expect(ceilToLot(1, 12)).toBe(12);
  });

  test('a stepper press moves one lot, and from an odd quantity to the adjacent lot', () => {
    expect(stepLot(12, 12, 1)).toBe(24);
    expect(stepLot(24, 12, -1)).toBe(12);
    expect(stepLot(12, 12, -1)).toBe(12);
    expect(stepLot(13, 12, 1)).toBe(24);
    expect(stepLot(13, 12, -1)).toBe(12);
    expect(stepLot(9996, 12, 1)).toBe(9996);
    expect(stepLot(5, 1, 1)).toBe(6);
  });
});
