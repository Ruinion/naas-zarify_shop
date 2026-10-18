import { availableAxisValues, orderableVariants } from '@zarify/shared-types';

/**
 * A variant axis lists every value of its characteristic (shoe sizes 15–48),
 * but a product comes in only some of them. The buyer's matrix shows the
 * values at least one orderable variant uses — the rule both storefronts share.
 */
describe('variant options a buyer can order', () => {
  const size = (n: number) => ({ id: `s${n}`, value: String(n) });
  const sizeAxis = { characteristicId: 'size', values: [15, 16, 37, 38, 39, 44].map(size) };
  const colourAxis = { characteristicId: 'colour', values: [{ id: 'red', value: 'Red' }, { id: 'blue', value: 'Blue' }] };

  const variant = (status: string, ...values: Array<[string, string]>) => ({
    status,
    values: values.map(([characteristicId, valueId]) => ({ characteristicId, valueId })),
  });

  test('only active variants can be ordered', () => {
    const active = variant('ACTIVE', ['size', 's37']);
    const hidden = variant('HIDDEN', ['size', 's38']);
    const gone = variant('OUT_OF_STOCK', ['size', 's39']);

    expect(orderableVariants([active, hidden, gone])).toEqual([active]);
  });

  test('an axis keeps only the values an orderable variant uses, in the axis order', () => {
    const variants = [
      variant('ACTIVE', ['size', 's39']),
      variant('ACTIVE', ['size', 's37']),
      variant('HIDDEN', ['size', 's38']),
    ];

    expect(availableAxisValues(sizeAxis, variants).map((v) => v.value)).toEqual(['37', '39']);
  });

  test('with two axes each keeps the values used together with any value of the other', () => {
    const variants = [
      variant('ACTIVE', ['size', 's37'], ['colour', 'red']),
      variant('ACTIVE', ['size', 's44'], ['colour', 'red']),
      variant('HIDDEN', ['size', 's38'], ['colour', 'blue']),
    ];

    expect(availableAxisValues(sizeAxis, variants).map((v) => v.value)).toEqual(['37', '44']);
    expect(availableAxisValues(colourAxis, variants).map((v) => v.value)).toEqual(['Red']);
  });

  test('a product with no orderable variant has nothing to show', () => {
    expect(availableAxisValues(sizeAxis, [variant('HIDDEN', ['size', 's37'])])).toEqual([]);
    expect(availableAxisValues(sizeAxis, [])).toEqual([]);
  });
});
