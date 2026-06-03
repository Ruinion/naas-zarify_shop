import {
  BadRequestException, Injectable, NotFoundException,
} from '@nestjs/common';
import type {
  ProductVariantAxisItem,
  ProductVariantItem,
} from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { GenerateVariantsDto, UpdateVariantDto } from './dto/variant.dto';
import { toVariantAxisItem, toVariantItem } from './variants.mapper';

const VARIANT_INCLUDE = {
  values: {
    include: { characteristic: true, characteristicValue: true },
  },
  product: true,
};

const AXIS_INCLUDE = {
  characteristic: {
    include: {
      values: { orderBy: { sortOrder: 'asc' as const } },
    },
  },
};

@Injectable()
export class VariantsService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Read ───

  async listForProduct(productId: string): Promise<{
    axes: ProductVariantAxisItem[];
    variants: ProductVariantItem[];
  }> {
    await this.assertProductExists(productId);

    const [axisRows, variantRows] = await Promise.all([
      this.prisma.productVariantAxis.findMany({
        where: { productId },
        include: AXIS_INCLUDE,
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.productVariant.findMany({
        where: { productId },
        include: VARIANT_INCLUDE,
        orderBy: { sortOrder: 'asc' },
      }),
    ]);

    return {
      axes: axisRows.map(toVariantAxisItem),
      variants: variantRows.map(toVariantItem),
    };
  }

  // ─── Generate (cartesian product of axis values) ───

  /**
   * Set the axes for a product and reconcile its variants:
   *  - Variants whose value-combo still matches the new axes are KEPT (so admin
   *    edits to SKU/price/stock survive a re-generate).
   *  - New combos get a placeholder variant with a synthetic SKU.
   *  - Orphan variants (combo no longer valid) are DELETED.
   *
   * Why this matters: the admin may add a third axis later (e.g. add "Material"),
   * and we don't want to lose pricing edits on existing combos.
   */
  async generate(
    productId: string,
    dto: GenerateVariantsDto,
  ): Promise<{ axes: ProductVariantAxisItem[]; variants: ProductVariantItem[] }> {
    const product = await this.assertProductExists(productId);

    const charIds = [...new Set(dto.axes.map((a) => a.characteristicId))];

    if (charIds.length === 0) {
      // Clearing axes → remove all variants and axes for this product.
      await this.prisma.productVariant.deleteMany({ where: { productId } });
      await this.prisma.productVariantAxis.deleteMany({ where: { productId } });
      return this.listForProduct(productId);
    }

    // Load axis characteristics with their values.
    const chars = await this.prisma.characteristic.findMany({
      where: { id: { in: charIds } },
      include: { values: { orderBy: { sortOrder: 'asc' } } },
    });
    if (chars.length !== charIds.length) {
      throw new BadRequestException('One or more characteristics not found');
    }

    // For each axis apply optional value filter, then validate.
    const sortedChars = charIds.map((id) => {
      const char = chars.find((c) => c.id === id)!;
      if (char.type !== 'VARIANT') {
        throw new BadRequestException(
          `Characteristic "${char.name}" is a STATIC attribute — only VARIANT characteristics can be used as variant axes`,
        );
      }
      const axisFilter = dto.axes.find((a) => a.characteristicId === id);
      const activeValues =
        axisFilter?.valueIds?.length
          ? char.values.filter((v) => axisFilter.valueIds!.includes(v.id))
          : char.values;
      if (activeValues.length === 0) {
        throw new BadRequestException(
          `Characteristic "${char.name}" has no values selected — select at least one value`,
        );
      }
      return { ...char, values: activeValues };
    });
    const combos = cartesian(
      sortedChars.map((c) => c.values.map((v) => ({ characteristicId: c.id, value: v }))),
    );

    // Existing variants — key them by their value-combo to match against new combos.
    const existing = await this.prisma.productVariant.findMany({
      where: { productId },
      include: { values: true },
    });
    const keyForVariant = (
      vs: { characteristicId: string; characteristicValueId: string }[],
    ): string =>
      [...vs]
        .sort((a, b) => a.characteristicId.localeCompare(b.characteristicId))
        .map((v) => `${v.characteristicId}:${v.characteristicValueId}`)
        .join('|');
    const existingByKey = new Map(existing.map((v) => [keyForVariant(v.values), v]));

    const keptIds: string[] = [];

    // Reconcile in a transaction so a partial failure rolls back cleanly.
    await this.prisma.$transaction(async (tx) => {
      // Reset axes (cheap, no FK from variants).
      await tx.productVariantAxis.deleteMany({ where: { productId } });
      await tx.productVariantAxis.createMany({
        data: charIds.map((id, i) => ({ productId, characteristicId: id, sortOrder: i })),
      });

      // Walk new combos. Keep matched existing variants; create the rest.
      for (let i = 0; i < combos.length; i++) {
        const combo = combos[i];
        const key = keyForVariant(
          combo.map((c) => ({
            characteristicId: c.characteristicId,
            characteristicValueId: c.value.id,
          })),
        );
        const match = existingByKey.get(key);
        if (match) {
          if (match.sortOrder !== i) {
            await tx.productVariant.update({ where: { id: match.id }, data: { sortOrder: i } });
          }
          keptIds.push(match.id);
          continue;
        }
        // New combo — placeholder SKU. Admin can rename. Collision-resistant suffix.
        const skuSuffix = combo.map((c) => slug(c.value.value)).join('-');
        const sku = `${product.sku}-${skuSuffix || `VAR-${i + 1}`}`.toUpperCase().slice(0, 64);
        const created = await tx.productVariant.create({
          data: {
            productId,
            sku: await uniqueSku(tx, sku),
            sortOrder: i,
            values: {
              create: combo.map((c) => ({
                characteristicId: c.characteristicId,
                characteristicValueId: c.value.id,
              })),
            },
          },
        });
        keptIds.push(created.id);
      }

      // Drop orphans.
      const orphanIds = existing.filter((v) => !keptIds.includes(v.id)).map((v) => v.id);
      if (orphanIds.length) {
        await tx.productVariant.deleteMany({ where: { id: { in: orphanIds } } });
      }
    });

    return this.listForProduct(productId);
  }

  // ─── Update single variant ───

  async update(
    productId: string,
    variantId: string,
    dto: UpdateVariantDto,
  ): Promise<ProductVariantItem> {
    await this.assertProductExists(productId);
    const existing = await this.prisma.productVariant.findFirst({
      where: { id: variantId, productId },
    });
    if (!existing) throw new NotFoundException('Variant not found');

    if (dto.sku !== undefined && dto.sku !== existing.sku) {
      const dup = await this.prisma.productVariant.findUnique({ where: { sku: dto.sku } });
      if (dup) throw new BadRequestException(`SKU "${dto.sku}" already in use`);
    }

    const updated = await this.prisma.productVariant.update({
      where: { id: variantId },
      data: {
        ...(dto.sku !== undefined && { sku: dto.sku }),
        ...(dto.priceOverride !== undefined && { priceOverride: dto.priceOverride }),
        ...(dto.weightKgOverride !== undefined && { weightKgOverride: dto.weightKgOverride }),
        ...(dto.volumeM3Override !== undefined && { volumeM3Override: dto.volumeM3Override }),
        ...(dto.minOrderQtyOverride !== undefined && { minOrderQtyOverride: dto.minOrderQtyOverride }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
      },
      include: VARIANT_INCLUDE,
    });
    return toVariantItem(updated);
  }

  // ─── Delete single variant ───

  async remove(productId: string, variantId: string): Promise<{ deleted: boolean }> {
    await this.assertProductExists(productId);
    const existing = await this.prisma.productVariant.findFirst({
      where: { id: variantId, productId },
    });
    if (!existing) throw new NotFoundException('Variant not found');
    await this.prisma.productVariant.delete({ where: { id: variantId } });
    return { deleted: true };
  }

  // ─── Helpers ───

  private async assertProductExists(productId: string) {
    const product = await this.prisma.product.findUnique({ where: { id: productId } });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }
}

// Cartesian product of N arrays. Empty input → [[]] so the loop still runs once.
function cartesian<T>(arrays: T[][]): T[][] {
  return arrays.reduce<T[][]>(
    (acc, arr) => acc.flatMap((row) => arr.map((item) => [...row, item])),
    [[]],
  );
}

function slug(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Append a numeric suffix to keep SKU unique across the variants table. */
async function uniqueSku(
  tx: { productVariant: { findUnique: (args: { where: { sku: string } }) => Promise<{ id: string } | null> } },
  candidate: string,
): Promise<string> {
  let attempt = candidate;
  let n = 1;
  while (await tx.productVariant.findUnique({ where: { sku: attempt } })) {
    attempt = `${candidate}-${n++}`.slice(0, 64);
    if (n > 8) throw new BadRequestException('Could not allocate a unique variant SKU');
  }
  return attempt;
}
