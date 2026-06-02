import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../modules/prisma/prisma.service';

/**
 * Centralizes the "delete products and their dangling references" logic that was
 * previously copy-pasted across CategoriesService, SubcategoriesService and
 * SubSubcategoriesService. Product has no DB-level cascade onto CartItem/OrderItem,
 * so those rows must be removed first — and now atomically.
 */
@Injectable()
export class ProductCascadeService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Atomically delete every product matching `where`, along with the cart and
   * order line items that reference them.
   */
  async deleteProductsWhere(where: Prisma.ProductWhereInput): Promise<void> {
    const productIds = (
      await this.prisma.product.findMany({ where, select: { id: true } })
    ).map((p) => p.id);

    if (productIds.length === 0) return;

    await this.prisma.$transaction([
      this.prisma.cartItem.deleteMany({ where: { productId: { in: productIds } } }),
      this.prisma.orderItem.deleteMany({ where: { productId: { in: productIds } } }),
      this.prisma.product.deleteMany({ where: { id: { in: productIds } } }),
    ]);
  }
}
