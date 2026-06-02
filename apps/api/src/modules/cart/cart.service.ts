import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Decimal } from '@prisma/client/runtime/library';
import type { CartView } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { toProductListItem } from '../products/products.mapper';
import { AddToCartDto, UpdateCartItemDto } from './dto/cart.dto';

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  async getCart(userId: string): Promise<CartView> {
    // Product include matches the shape consumed by toProductListItem (media,
    // priceTiers, full subSubcategory chain) so the nested view-model field
    // mirrors the catalog endpoints exactly. `media: take 1` keeps the cart
    // payload light — toProductListItem only reads media[0] for the thumbnail.
    const items = await this.prisma.cartItem.findMany({
      where: { userId },
      include: {
        product: {
          include: {
            priceTiers: { orderBy: { minQty: 'asc' } },
            media: { orderBy: { sortOrder: 'asc' }, take: 1 },
            subSubcategory: {
              include: { subcategory: { include: { category: true } } },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    // Money is computed with Decimal (no float drift across many line items),
    // then converted to a 2-decimal number only at the response boundary.
    const enriched = items.map((item) => {
      const unitPrice = this.calculateUnitPrice(
        item.product.basePrice,
        item.product.priceTiers,
        item.quantity,
      );
      const total = unitPrice.mul(item.quantity);
      const weightKg = item.product.weightKg ? Number(item.product.weightKg) : 0;
      const volumeM3 = item.product.volumeM3 ? Number(item.product.volumeM3) : 0;

      return {
        id: item.id,
        product: toProductListItem(item.product),
        quantity: item.quantity,
        unitPrice,
        total,
        weightKg,
        volumeM3,
      };
    });

    const subtotal = enriched.reduce((sum, i) => sum.add(i.total), new Decimal(0));
    const totalWeight = enriched.reduce((sum, i) => sum + i.weightKg * i.quantity, 0);
    const totalVolume = enriched.reduce((sum, i) => sum + i.volumeM3 * i.quantity, 0);

    return {
      items: enriched.map((i) => ({
        id: i.id,
        product: i.product,
        quantity: i.quantity,
        unitPrice: i.unitPrice.toNumber(),
        total: +i.total.toFixed(2),
      })),
      subtotal: +subtotal.toFixed(2),
      totalWeight: +totalWeight.toFixed(3),
      totalVolume: +totalVolume.toFixed(4),
      itemCount: enriched.length,
    };
  }

  async addItem(userId: string, dto: AddToCartDto): Promise<CartView> {
    const product = await this.prisma.product.findUnique({
      where: { id: dto.productId },
    });
    if (!product) throw new NotFoundException('Product not found');
    if (product.status !== 'ACTIVE') throw new BadRequestException('Product is not available');

    if (dto.quantity < product.minOrderQty) {
      throw new BadRequestException(
        `Minimum order quantity is ${product.minOrderQty}`,
      );
    }

    // Upsert: if product already in cart, sum quantities
    const existing = await this.prisma.cartItem.findUnique({
      where: { userId_productId: { userId, productId: dto.productId } },
    });

    if (existing) {
      const newQty = existing.quantity + dto.quantity;
      await this.prisma.cartItem.update({
        where: { id: existing.id },
        data: { quantity: newQty },
      });
    } else {
      await this.prisma.cartItem.create({
        data: { userId, productId: dto.productId, quantity: dto.quantity },
      });
    }

    return this.getCart(userId);
  }

  async updateItem(userId: string, itemId: string, dto: UpdateCartItemDto): Promise<CartView> {
    const item = await this.prisma.cartItem.findUnique({
      where: { id: itemId },
      include: { product: true },
    });
    if (!item || item.userId !== userId) throw new NotFoundException('Cart item not found');

    if (dto.quantity < item.product.minOrderQty) {
      throw new BadRequestException(
        `Minimum order quantity is ${item.product.minOrderQty}`,
      );
    }

    await this.prisma.cartItem.update({
      where: { id: itemId },
      data: { quantity: dto.quantity },
    });

    return this.getCart(userId);
  }

  async removeItem(userId: string, itemId: string): Promise<CartView> {
    const item = await this.prisma.cartItem.findUnique({ where: { id: itemId } });
    if (!item || item.userId !== userId) throw new NotFoundException('Cart item not found');

    await this.prisma.cartItem.delete({ where: { id: itemId } });
    return this.getCart(userId);
  }

  async clearCart(userId: string) {
    await this.prisma.cartItem.deleteMany({ where: { userId } });
    return { cleared: true };
  }

  // ─── Price calculation with tiers ───

  private calculateUnitPrice(
    basePrice: Decimal,
    tiers: { minQty: number; price: Decimal }[],
    quantity: number,
  ): Decimal {
    // Tiers are ordered by minQty asc; the last matching tier wins.
    let price = basePrice;
    for (const tier of tiers) {
      if (quantity >= tier.minQty) {
        price = tier.price;
      }
    }
    return price;
  }
}
