import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { OrderStatus, Prisma } from '@prisma/client';
import { isRatingValue, productRating, type ProductRatingResult } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';

/** Machine-readable reason a buyer may not rate a product yet. */
export const RATING_NOT_ALLOWED = 'RATING_NOT_ALLOWED';

/**
 * Buyers' 1–5 ratings of products. A buyer may rate a product once an order of
 * theirs containing it has been delivered; they rate it once and may change
 * it. The product's running sum and count move inside the same transaction as
 * the rating row, so the score on cards never drifts from the rows behind it.
 */
@Injectable()
export class RatingsService {
  constructor(private readonly prisma: PrismaService) {}

  async rate(userId: string, productId: string, value: number): Promise<ProductRatingResult> {
    if (!isRatingValue(value)) throw new ForbiddenException('A rating is a whole number of stars from 1 to 5');
    try {
      return await this.rateOnce(userId, productId, value);
    } catch (err) {
      // Two first ratings of the same product by the same buyer raced: the
      // unique (product, user) index let one through. Retry: it is an update now.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return this.rateOnce(userId, productId, value);
      }
      throw err;
    }
  }

  /** The buyer's ratings of these products, by product id. */
  async myRatings(userId: string, productIds: readonly string[]): Promise<Map<string, number>> {
    if (productIds.length === 0) return new Map();
    const rows = await this.prisma.productRating.findMany({
      where: { userId, productId: { in: [...new Set(productIds)] } },
      select: { productId: true, value: true },
    });
    return new Map(rows.map((r) => [r.productId, r.value]));
  }

  private rateOnce(userId: string, productId: string, value: number): Promise<ProductRatingResult> {
    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({ where: { id: productId }, select: { id: true } });
      if (!product) throw new NotFoundException('Product not found');

      const delivered = await tx.order.findFirst({
        where: { userId, status: OrderStatus.DELIVERED, items: { some: { productId } } },
        orderBy: { updatedAt: 'desc' },
        select: { id: true },
      });
      if (!delivered) {
        throw new ForbiddenException({
          code: RATING_NOT_ALLOWED,
          message: 'A product can be rated once an order with it has been delivered',
        });
      }

      const existing = await tx.productRating.findUnique({
        where: { productId_userId: { productId, userId } },
        select: { id: true, value: true },
      });
      if (existing) {
        if (existing.value !== value) {
          await tx.productRating.update({ where: { id: existing.id }, data: { value, orderId: delivered.id } });
          await tx.product.update({
            where: { id: productId },
            data: { ratingSum: { increment: value - existing.value } },
          });
        }
      } else {
        await tx.productRating.create({ data: { productId, userId, orderId: delivered.id, value } });
        await tx.product.update({
          where: { id: productId },
          data: { ratingSum: { increment: value }, ratingCount: { increment: 1 } },
        });
      }

      const totals = await tx.product.findUniqueOrThrow({
        where: { id: productId },
        select: { ratingBase: true, ratingSum: true, ratingCount: true },
      });
      return {
        productId,
        rating: productRating(Number(totals.ratingBase), totals.ratingSum, totals.ratingCount),
        ratingCount: totals.ratingCount,
        myRating: value,
      };
    });
  }
}
