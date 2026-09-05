import { Test, TestingModule } from '@nestjs/testing';
import { Decimal } from '@prisma/client/runtime/library';
import { CartService } from './cart.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Volume-discount contract: the deepest tier whose minQty <= quantity wins,
 * otherwise the base price. The mobile client mirrors this rule in
 * apps/mobile/src/lib/pricing.ts — keep both test suites in step.
 */
describe('CartService — volume-discount unit price', () => {
  let service: CartService;

  const tiers = [
    { minQty: 40, price: new Decimal('50.40') },
    { minQty: 100, price: new Decimal('44.80') },
    { minQty: 200, price: new Decimal('39.20') },
  ];
  const base = new Decimal('56.00');

  const unitPrice = (quantity: number, tierList = tiers): string =>
    // Private by design; reached through the index signature so the contract
    // is pinned without widening the public surface.
    (service as unknown as {
      calculateUnitPrice: (b: Decimal, t: typeof tiers, q: number) => Decimal;
    })
      .calculateUnitPrice(base, tierList, quantity)
      .toFixed(2);

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [CartService, { provide: PrismaService, useValue: {} }],
    }).compile();
    service = module.get(CartService);
  });

  test('base price below the first tier', () => {
    expect(unitPrice(1)).toBe('56.00');
    expect(unitPrice(39)).toBe('56.00');
  });

  test('tier applies exactly at its minQty', () => {
    expect(unitPrice(40)).toBe('50.40');
    expect(unitPrice(100)).toBe('44.80');
    expect(unitPrice(200)).toBe('39.20');
  });

  test('between tiers the lower tier still applies', () => {
    expect(unitPrice(99)).toBe('50.40');
    expect(unitPrice(199)).toBe('44.80');
  });

  test('above the last tier the deepest tier applies', () => {
    expect(unitPrice(9999)).toBe('39.20');
  });

  test('no tiers means base price for any quantity', () => {
    expect(unitPrice(500, [])).toBe('56.00');
  });
});
