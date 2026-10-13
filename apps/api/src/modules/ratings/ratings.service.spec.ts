import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import {
  formatRating,
  isRatingValue,
  productRating,
  rateableProducts,
  ratingCountForm,
} from '@zarify/shared-types';
import type { PrismaService } from '../prisma/prisma.service';
import { RATING_NOT_ALLOWED, RatingsService } from './ratings.service';

describe('productRating (shared formula)', () => {
  it('shows the baseline alone until buyers rate', () => {
    expect(productRating(4.83, 0, 0)).toBe(4.8);
    expect(productRating(4.7, 0, 0)).toBe(4.7);
    expect(productRating(4.9, 0, 0)).toBe(4.9);
  });

  it('weighs the baseline like ten buyer ratings', () => {
    // (4.8 × 10 + 1) / 11 = 4.4545…
    expect(productRating(4.8, 1, 1)).toBe(4.5);
    // (4.8 × 10 + 5 × 5) / 15 = 4.8667
    expect(productRating(4.8, 25, 5)).toBe(4.9);
    // Many low ratings dominate: (4.8 × 10 + 2 × 90) / 100 = 2.28
    expect(productRating(4.8, 180, 90)).toBe(2.3);
  });

  it('stays between 1 and 5', () => {
    expect(productRating(4.9, 5000, 1000)).toBeLessThanOrEqual(5);
    expect(productRating(4.7, 1000, 1000)).toBeGreaterThanOrEqual(1);
  });

  it('accepts whole stars from 1 to 5 only', () => {
    expect([1, 2, 3, 4, 5].every(isRatingValue)).toBe(true);
    expect([0, 6, 4.5, Number.NaN, '5', null].some(isRatingValue)).toBe(false);
  });

  it('formats the score per language and picks the right noun form', () => {
    expect(formatRating(4.8, 'ru')).toBe('4,8');
    expect(formatRating(4.8, 'tr')).toBe('4,8');
    expect(formatRating(5, 'en')).toBe('5.0');
    expect(formatRating(4.7, 'fa')).toBe('4.7');
    expect([1, 2, 5, 11, 21, 22, 25, 112].map((n) => ratingCountForm('ru', n))).toEqual([
      'one', 'few', 'many', 'many', 'one', 'few', 'many', 'many',
    ]);
    expect(ratingCountForm('en', 1)).toBe('one');
    expect(ratingCountForm('en', 3)).toBe('many');
    expect(ratingCountForm('tr', 1)).toBe('many');
  });

  it('lists each product of an order once, without the variant suffix', () => {
    const products = rateableProducts([
      { productId: 'p1', name: 'Платье — Красный / S', variantLabel: 'Красный / S', thumbnailUrl: 'a.jpg', myRating: 4 },
      { productId: 'p1', name: 'Платье — Синий / M', variantLabel: 'Синий / M', thumbnailUrl: 'b.jpg', myRating: 4 },
      { productId: 'p2', name: 'Сумка', variantLabel: null, thumbnailUrl: null },
    ]);
    expect(products).toEqual([
      { productId: 'p1', name: 'Платье', thumbnailUrl: 'a.jpg', myRating: 4 },
      { productId: 'p2', name: 'Сумка', thumbnailUrl: null, myRating: null },
    ]);
  });
});

describe('RatingsService', () => {
  type Totals = { ratingBase: Decimal; ratingSum: number; ratingCount: number };

  function setup(opts: {
    product?: boolean;
    deliveredOrderId?: string | null;
    existing?: { id: string; value: number } | null;
    totals?: Totals;
  }) {
    const totals: Totals = opts.totals ?? { ratingBase: new Decimal('4.80'), ratingSum: 0, ratingCount: 0 };
    const tx = {
      product: {
        findUnique: jest.fn().mockResolvedValue(opts.product === false ? null : { id: 'p1' }),
        update: jest.fn().mockImplementation(({ data }) => {
          if (data.ratingSum?.increment) totals.ratingSum += data.ratingSum.increment;
          if (data.ratingCount?.increment) totals.ratingCount += data.ratingCount.increment;
          return Promise.resolve({});
        }),
        findUniqueOrThrow: jest.fn().mockImplementation(() => Promise.resolve({ ...totals })),
      },
      order: {
        findFirst: jest.fn().mockResolvedValue(
          opts.deliveredOrderId === null ? null : { id: opts.deliveredOrderId ?? 'o1' },
        ),
      },
      productRating: {
        findUnique: jest.fn().mockResolvedValue(opts.existing ?? null),
        create: jest.fn().mockResolvedValue({}),
        update: jest.fn().mockResolvedValue({}),
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    const prisma = {
      $transaction: jest.fn().mockImplementation((fn: (t: typeof tx) => unknown) => fn(tx)),
      productRating: tx.productRating,
    };
    return { tx, totals, prisma, service: new RatingsService(prisma as unknown as PrismaService) };
  }

  it('records a first rating and moves the score', async () => {
    const { tx, service } = setup({});
    const result = await service.rate('u1', 'p1', 1);

    expect(tx.order.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'u1', status: 'DELIVERED', items: { some: { productId: 'p1' } } },
      }),
    );
    expect(tx.productRating.create).toHaveBeenCalledWith({
      data: { productId: 'p1', userId: 'u1', orderId: 'o1', value: 1 },
    });
    expect(tx.product.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { ratingSum: { increment: 1 }, ratingCount: { increment: 1 } },
    });
    expect(result).toEqual({ productId: 'p1', rating: 4.5, ratingCount: 1, myRating: 1 });
  });

  it('changing a rating moves the sum by the difference and keeps the count', async () => {
    const { tx, service } = setup({
      existing: { id: 'r1', value: 2 },
      totals: { ratingBase: new Decimal('4.80'), ratingSum: 2, ratingCount: 1 },
    });
    const result = await service.rate('u1', 'p1', 5);

    expect(tx.productRating.update).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { value: 5, orderId: 'o1' } });
    expect(tx.product.update).toHaveBeenCalledWith({ where: { id: 'p1' }, data: { ratingSum: { increment: 3 } } });
    expect(tx.productRating.create).not.toHaveBeenCalled();
    expect(result.ratingCount).toBe(1);
    expect(result.myRating).toBe(5);
  });

  it('repeating the same rating writes nothing', async () => {
    const { tx, service } = setup({
      existing: { id: 'r1', value: 4 },
      totals: { ratingBase: new Decimal('4.80'), ratingSum: 4, ratingCount: 1 },
    });
    await service.rate('u1', 'p1', 4);
    expect(tx.productRating.update).not.toHaveBeenCalled();
    expect(tx.product.update).not.toHaveBeenCalled();
  });

  it('refuses a buyer without a delivered order of the product', async () => {
    const { tx, service } = setup({ deliveredOrderId: null });
    await expect(service.rate('u1', 'p1', 5)).rejects.toThrow(ForbiddenException);
    await service.rate('u1', 'p1', 5).catch((err: ForbiddenException) => {
      expect(err.getResponse()).toMatchObject({ code: RATING_NOT_ALLOWED });
    });
    expect(tx.productRating.create).not.toHaveBeenCalled();
  });

  it('answers 404 for an unknown product and refuses values outside 1–5', async () => {
    await expect(setup({ product: false }).service.rate('u1', 'nope', 5)).rejects.toThrow(NotFoundException);
    await expect(setup({}).service.rate('u1', 'p1', 6)).rejects.toThrow(ForbiddenException);
    await expect(setup({}).service.rate('u1', 'p1', 2.5)).rejects.toThrow(ForbiddenException);
  });

  it('retries once when two first ratings by the same buyer race', async () => {
    const { tx, service } = setup({});
    const race = new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'test' });
    tx.productRating.create.mockRejectedValueOnce(race);
    tx.productRating.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'r1', value: 3 });

    const result = await service.rate('u1', 'p1', 5);
    expect(result.myRating).toBe(5);
    expect(tx.productRating.update).toHaveBeenCalledWith({ where: { id: 'r1' }, data: { value: 5, orderId: 'o1' } });
  });

  it("reads the buyer's ratings by product id", async () => {
    const { prisma, service } = setup({});
    prisma.productRating.findMany.mockResolvedValue([{ productId: 'p1', value: 5 }]);

    const map = await service.myRatings('u1', ['p1', 'p1', 'p2']);
    expect(prisma.productRating.findMany).toHaveBeenCalledWith({
      where: { userId: 'u1', productId: { in: ['p1', 'p2'] } },
      select: { productId: true, value: true },
    });
    expect(map.get('p1')).toBe(5);
    expect(map.has('p2')).toBe(false);
    expect((await service.myRatings('u1', [])).size).toBe(0);
  });
});
