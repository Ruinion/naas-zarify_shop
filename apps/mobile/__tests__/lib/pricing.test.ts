import '../helpers/disable-expo-lazy-fetch';
import {
  activeTierIndex,
  isDiscounted,
  lineTotal,
  minUnitPrice,
  resolveUnitPrice,
  roundMoney,
} from '@/lib/pricing';

// Same shape as the seeded "Товар 50 — Кроссовки": base 56, tiers at 40/100/200.
const product = {
  price: 56,
  priceTiers: [
    { minQty: 40, price: 50.4 },
    { minQty: 100, price: 44.8 },
    { minQty: 200, price: 39.2 },
  ],
};

describe('resolveUnitPrice', () => {
  test('base price below the first tier', () => {
    expect(resolveUnitPrice(product, 20)).toBe(56);
    expect(resolveUnitPrice(product, 39)).toBe(56);
  });

  test('tier applies exactly at its minQty', () => {
    expect(resolveUnitPrice(product, 40)).toBe(50.4);
    expect(resolveUnitPrice(product, 100)).toBe(44.8);
    expect(resolveUnitPrice(product, 200)).toBe(39.2);
  });

  test('between tiers the lower tier still applies', () => {
    expect(resolveUnitPrice(product, 99)).toBe(50.4);
    expect(resolveUnitPrice(product, 150)).toBe(44.8);
  });

  test('above the last tier the deepest tier applies', () => {
    expect(resolveUnitPrice(product, 9999)).toBe(39.2);
  });

  test('tiers are honoured regardless of the order the API sent them in', () => {
    const shuffled = { price: 56, priceTiers: [...product.priceTiers].reverse() };
    expect(resolveUnitPrice(shuffled, 45)).toBe(50.4);
    expect(resolveUnitPrice(shuffled, 250)).toBe(39.2);
  });

  test('products without tiers always use the base price', () => {
    expect(resolveUnitPrice({ price: 12.5 }, 1)).toBe(12.5);
    expect(resolveUnitPrice({ price: 12.5, priceTiers: [] }, 500)).toBe(12.5);
    expect(resolveUnitPrice({ price: 12.5, priceTiers: null }, 500)).toBe(12.5);
  });

  test('non-numeric quantity falls back to the base price', () => {
    expect(resolveUnitPrice(product, Number.NaN)).toBe(56);
  });

  test('mirrors the server rule: the deepest matching tier wins even if it is not the cheapest', () => {
    const odd = { price: 10, priceTiers: [{ minQty: 10, price: 8 }, { minQty: 50, price: 9 }] };
    expect(resolveUnitPrice(odd, 60)).toBe(9);
  });
});

describe('activeTierIndex', () => {
  test('-1 below the first tier, then the index into the sorted tiers', () => {
    expect(activeTierIndex(product, 1)).toBe(-1);
    expect(activeTierIndex(product, 40)).toBe(0);
    expect(activeTierIndex(product, 120)).toBe(1);
    expect(activeTierIndex(product, 200)).toBe(2);
  });
});

describe('lineTotal', () => {
  test('multiplies by the resolved unit price', () => {
    expect(lineTotal(product, 20)).toBe(1120);
    expect(lineTotal(product, 40)).toBe(2016);
    expect(lineTotal(product, 200)).toBe(7840);
  });

  test('is rounded to cents', () => {
    expect(lineTotal({ price: 39.2 }, 3)).toBe(117.6);
    expect(lineTotal({ price: 0.1 }, 3)).toBe(0.3);
  });

  test('zero or invalid quantity yields 0', () => {
    expect(lineTotal(product, 0)).toBe(0);
    expect(lineTotal(product, -5)).toBe(0);
    expect(lineTotal(product, Number.NaN)).toBe(0);
  });
});

describe('isDiscounted / minUnitPrice', () => {
  test('discount flag flips at the first tier', () => {
    expect(isDiscounted(product, 39)).toBe(false);
    expect(isDiscounted(product, 40)).toBe(true);
  });

  test('minUnitPrice is the cheapest of base and tiers', () => {
    expect(minUnitPrice(product)).toBe(39.2);
    expect(minUnitPrice({ price: 5, priceTiers: [{ minQty: 10, price: 7 }] })).toBe(5);
    expect(minUnitPrice({ price: 5 })).toBe(5);
  });

  test('roundMoney fixes binary float drift', () => {
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
    expect(roundMoney(1120)).toBe(1120);
  });
});
