import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AddToCartDto, UpdateCartItemDto } from './dto/cart.dto';
import { Decimal } from '@prisma/client/runtime/library';

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  async getCart(userId: string) {
    const items = await this.prisma.cartItem.findMany({
      where: { userId },
      include: {
        product: {
          include: {
            priceTiers: { orderBy: { minQty: 'asc' } },
            media: { orderBy: { sortOrder: 'asc' }, take: 1 },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const enriched = items.map((item) => {
      const unitPrice = this.calculateUnitPrice(
        item.product.basePrice,
        item.product.priceTiers,
        item.quantity,
      );
      const total = unitPrice * item.quantity;

      return {
        id: item.id,
        productId: item.productId,
        name: item.product.name,
        sku: item.product.sku,
        thumbnailUrl: item.product.media[0]?.url ?? null,
        quantity: item.quantity,
        minOrderQty: item.product.minOrderQty,
        unitPrice,
        total,
        weightKg: item.product.weightKg ? Number(item.product.weightKg) : null,
        volumeM3: item.product.volumeM3 ? Number(item.product.volumeM3) : null,
      };
    });

    const subtotal = enriched.reduce((sum, i) => sum + i.total, 0);
    const totalWeight = enriched.reduce((sum, i) => sum + (i.weightKg ?? 0) * i.quantity, 0);
    const totalVolume = enriched.reduce((sum, i) => sum + (i.volumeM3 ?? 0) * i.quantity, 0);

    return {
      items: enriched,
      subtotal: +subtotal.toFixed(2),
      totalWeight: +totalWeight.toFixed(3),
      totalVolume: +totalVolume.toFixed(4),
      itemCount: enriched.length,
    };
  }

  async addItem(userId: string, dto: AddToCartDto) {
    const product = await this.prisma.product.findUnique({
      where: { id: dto.productId },
    });
    if (!product) throw new NotFoundException('Product not found');
    if (!product.isActive) throw new BadRequestException('Product is not available');

    if (dto.quantity < product.minOrderQty) {
      throw new BadRequestException(
        `Minimum order quantity is ${product.minOrderQty}`,
      );
    }
    if (dto.quantity % product.minOrderQty !== 0) {
      throw new BadRequestException(
        `Quantity must be a multiple of ${product.minOrderQty}`,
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

  async updateItem(userId: string, itemId: string, dto: UpdateCartItemDto) {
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
    if (dto.quantity % item.product.minOrderQty !== 0) {
      throw new BadRequestException(
        `Quantity must be a multiple of ${item.product.minOrderQty}`,
      );
    }

    await this.prisma.cartItem.update({
      where: { id: itemId },
      data: { quantity: dto.quantity },
    });

    return this.getCart(userId);
  }

  async removeItem(userId: string, itemId: string) {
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
  ): number {
    let price = Number(basePrice);
    for (const tier of tiers) {
      if (quantity >= tier.minQty) {
        price = Number(tier.price);
      }
    }
    return price;
  }
}
