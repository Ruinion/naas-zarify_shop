import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Decimal } from '@prisma/client/runtime/library';
import {
  CATALOG_CURRENCY,
  NOT_WHOLE_LOTS,
  SETTLEMENT_CURRENCY,
  isWholeLots,
  lotSize,
  roundToLot,
  type CartSettlement,
  type CartView,
  type ContentLang,
} from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { CurrencyService } from '../currency/currency.service';
import { toProductListItem } from '../products/products.mapper';
import { toVariantItem, variantLabel } from '../variants/variants.mapper';
import { AddToCartDto, UpdateCartItemDto } from './dto/cart.dto';
import { settleCart } from './settlement';

/**
 * A line is a whole number of lots: «Мин. партия» 12 sells as 12, 24, 36…
 * The message lists the first few so the buyer sees what to type.
 */
export function assertWholeLots(quantity: number, minOrderQty: number, what = 'Quantity'): void {
  if (isWholeLots(quantity, minOrderQty)) return;
  const lot = lotSize(minOrderQty);
  throw new BadRequestException({
    statusCode: 400,
    error: 'Bad Request',
    message: `${what} must be a multiple of ${lot}, the minimum order quantity: ${lot}, ${lot * 2}, ${lot * 3}…`,
    // Clients show their own wording for this code.
    code: NOT_WHOLE_LOTS,
    lot,
  });
}

/** The lot of a cart line: the variant's own minimum when it has one, else the product's. */
function lineLot(product: { minOrderQty: number }, variant?: { minOrderQtyOverride: number | null } | null): number {
  return variant?.minOrderQtyOverride ?? product.minOrderQty;
}

@Injectable()
export class CartService {
  private readonly logger = new Logger(CartService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly currency: CurrencyService,
  ) {}

  async getCart(userId: string, lang: ContentLang): Promise<CartView> {
    // Each line carries the product (for catalog display + price tiers) and,
    // when set, the variant (for its own price/weight/volume overrides).
    const items = await this.prisma.cartItem.findMany({
      where: { userId },
      include: {
        product: {
          include: {
            priceTiers: { orderBy: { minQty: 'asc' } },
            media: { where: { type: 'photo' }, orderBy: { sortOrder: 'asc' }, take: 1 },
            subSubcategory: {
              include: { subcategory: { include: { category: true } } },
            },
            _count: { select: { variants: true } },
          },
        },
        variant: {
          include: {
            values: { include: { characteristic: true, characteristicValue: true } },
            product: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    // Money in Decimal until the response boundary to avoid float drift.
    const enriched = items.map((item) => {
      // Variant pricing rules:
      //   - If variant has its own priceOverride → tiers DO NOT apply (variants
      //     are SKU-distinct; price tiers stay at the parent product level for
      //     the simple/no-variant case).
      //   - Otherwise → inherit basePrice and apply tiers as before.
      const variantPriceOverride =
        item.variant?.priceOverride !== null && item.variant?.priceOverride !== undefined
          ? new Decimal(item.variant.priceOverride)
          : null;
      const unitPrice = variantPriceOverride
        ? variantPriceOverride
        : this.calculateUnitPrice(
            item.product.basePrice,
            item.product.priceTiers,
            item.quantity,
          );
      const total = unitPrice.mul(item.quantity);

      // Use variant weight/volume overrides when set, otherwise inherit product.
      const variantWeight =
        item.variant?.weightKgOverride !== null && item.variant?.weightKgOverride !== undefined
          ? Number(item.variant.weightKgOverride)
          : null;
      const variantVolume =
        item.variant?.volumeM3Override !== null && item.variant?.volumeM3Override !== undefined
          ? Number(item.variant.volumeM3Override)
          : null;
      const weightKg = variantWeight ?? (item.product.weightKg ? Number(item.product.weightKg) : 0);
      const volumeM3 = variantVolume ?? (item.product.volumeM3 ? Number(item.product.volumeM3) : 0);

      const variantView = item.variant ? toVariantItem(item.variant) : null;
      const label = variantView ? variantLabel(variantView.values, lang) : null;

      return {
        id: item.id,
        product: toProductListItem(item.product, lang),
        variant: variantView,
        variantLabel: label,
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
    const settlement = await this.settle(enriched);

    return {
      items: enriched.map((i) => ({
        id: i.id,
        product: i.product,
        variant: i.variant,
        variantLabel: i.variantLabel,
        quantity: i.quantity,
        unitPrice: i.unitPrice.toNumber(),
        total: +i.total.toFixed(2),
      })),
      subtotal: +subtotal.toFixed(2),
      settlement,
      totalWeight: +totalWeight.toFixed(3),
      totalVolume: +totalVolume.toFixed(4),
      itemCount: enriched.length,
    };
  }

  /**
   * The cart in roubles, converted as order creation will convert it. A
   * missing yuan rate leaves the cart usable (null settlement); placing the
   * order is what refuses then.
   */
  private async settle(
    lines: ReadonlyArray<{ unitPrice: Decimal; quantity: number }>,
  ): Promise<CartSettlement | null> {
    let rate: number;
    try {
      rate = await this.currency.rateToRub(CATALOG_CURRENCY);
    } catch (err) {
      this.logger.warn(`Cart shown without a rouble total: ${err instanceof Error ? err.message : err}`);
      return null;
    }
    return {
      currency: SETTLEMENT_CURRENCY,
      rate,
      subtotal: +settleCart(lines, rate).subtotal.toFixed(2),
    };
  }

  async addItem(userId: string, dto: AddToCartDto, lang: ContentLang): Promise<CartView> {
    const product = await this.prisma.product.findUnique({
      where: { id: dto.productId },
      include: { _count: { select: { variantAxes: true } } },
    });
    if (!product) throw new NotFoundException('Product not found');

    const hasVariants = product._count.variantAxes > 0;

    if (hasVariants && !dto.variantId) {
      throw new BadRequestException('This product has variants — variantId is required');
    }
    if (!hasVariants && dto.variantId) {
      throw new BadRequestException('This product has no variants — variantId must be omitted');
    }

    // For simple products, the parent status gate applies.
    if (!hasVariants && product.status !== 'ACTIVE') {
      throw new BadRequestException('Product is not available');
    }

    let variantId: string | null = null;
    let lot = product.minOrderQty;
    if (dto.variantId) {
      const variant = await this.prisma.productVariant.findUnique({
        where: { id: dto.variantId },
      });
      if (!variant || variant.productId !== product.id) {
        throw new NotFoundException('Variant not found for this product');
      }
      if (variant.status !== 'ACTIVE') {
        throw new BadRequestException('Variant is not available');
      }
      variantId = variant.id;
      lot = lineLot(product, variant);
    }

    assertWholeLots(dto.quantity, lot);

    // Upsert per (user, product, variant). Two variants of the same product are
    // two separate cart lines (matches the buyer-UX decision).
    // NOTE: findUnique on a composite key rejects a null member (Prisma throws
    // "Argument variantId must not be null"), which 500'd every simple-product
    // add. findFirst accepts a null filter and still returns the single row,
    // since (userId, productId, variantId) is unique.
    const existing = await this.prisma.cartItem.findFirst({
      where: {
        userId,
        productId: dto.productId,
        variantId: variantId ?? null,
      },
    });

    if (existing) {
      // A line saved before lots were enforced may sit between lots (13 of
      // 12): it joins the nearest lot first, so the result is whole lots too.
      const current = isWholeLots(existing.quantity, lot) ? existing.quantity : roundToLot(existing.quantity, lot);
      await this.prisma.cartItem.update({
        where: { id: existing.id },
        data: { quantity: current + dto.quantity },
      });
    } else {
      await this.prisma.cartItem.create({
        data: { userId, productId: dto.productId, variantId, quantity: dto.quantity },
      });
    }

    return this.getCart(userId, lang);
  }

  async updateItem(
    userId: string,
    itemId: string,
    dto: UpdateCartItemDto,
    lang: ContentLang,
  ): Promise<CartView> {
    const item = await this.prisma.cartItem.findUnique({
      where: { id: itemId },
      include: { product: true, variant: true },
    });
    if (!item || item.userId !== userId) throw new NotFoundException('Cart item not found');

    assertWholeLots(dto.quantity, lineLot(item.product, item.variant));

    await this.prisma.cartItem.update({
      where: { id: itemId },
      data: { quantity: dto.quantity },
    });

    return this.getCart(userId, lang);
  }

  async removeItem(userId: string, itemId: string, lang: ContentLang): Promise<CartView> {
    const item = await this.prisma.cartItem.findUnique({ where: { id: itemId } });
    if (!item || item.userId !== userId) throw new NotFoundException('Cart item not found');

    await this.prisma.cartItem.delete({ where: { id: itemId } });
    return this.getCart(userId, lang);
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
