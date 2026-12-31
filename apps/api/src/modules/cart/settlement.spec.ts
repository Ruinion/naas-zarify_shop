import { Decimal } from '@prisma/client/runtime/library';
import { settleCart, settleLine } from './settlement';

/**
 * Catalog prices are yuan; an order is charged in roubles. A line converts
 * per unit to the kopeck, then multiplies by the quantity — so an invoice's
 * unit price × quantity is exactly its line total.
 */
describe('converting cart lines to roubles', () => {
  test('a line converts its unit price to the kopeck, then multiplies', () => {
    const line = settleLine(100, 12, '11.0763');

    expect(line.unitPrice.toFixed(2)).toBe('1107.63');
    expect(line.total.toFixed(2)).toBe('13291.56');
  });

  test('half a kopeck rounds up', () => {
    // 2.5 × 10.001 = 25.0025 → 25.00; 0.05 × 10.1 = 0.505 → 0.51
    expect(settleLine('2.5', 1, '10.001').unitPrice.toFixed(2)).toBe('25.00');
    expect(settleLine('0.05', 1, '10.1').unitPrice.toFixed(2)).toBe('0.51');
  });

  test('the arithmetic is decimal, not floating point', () => {
    // 0.1 × 3 in floats is 0.30000000000000004.
    expect(settleLine('0.1', 3, 1).total.toString()).toBe('0.3');
  });

  test('the cart subtotal is the sum of the converted lines', () => {
    const settled = settleCart(
      [
        { unitPrice: 100, quantity: 12 },
        { unitPrice: new Decimal('39.20'), quantity: 200 },
      ],
      '11.0763',
    );

    // 1107.63 × 12 + 434.19 × 200
    expect(settled.lines.map((l) => l.unitPrice.toFixed(2))).toEqual(['1107.63', '434.19']);
    expect(settled.subtotal.toFixed(2)).toBe('100129.56');
  });

  test('an empty cart settles to zero', () => {
    expect(settleCart([], 11).subtotal.toFixed(2)).toBe('0.00');
  });
});
