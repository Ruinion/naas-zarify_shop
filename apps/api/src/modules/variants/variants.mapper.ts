import { Prisma } from '@prisma/client';
import type {
  ProductStatus,
  ProductVariantAxisItem,
  ProductVariantItem,
  ProductVariantValueItem,
} from '@zarify/shared-types';

// Variant + nested chars/values + parent product (for inheritance defaults)
export type VariantRow = Prisma.ProductVariantGetPayload<{
  include: {
    values: {
      include: {
        characteristic: true;
        characteristicValue: true;
      };
    };
    product: true;
  };
}>;

// Variant axis with the characteristic + its full value list (for the buyer UI matrix)
export type VariantAxisRow = Prisma.ProductVariantAxisGetPayload<{
  include: {
    characteristic: {
      include: { values: true };
    };
  };
}>;

function toValueItem(v: VariantRow['values'][number]): ProductVariantValueItem {
  return {
    characteristicId: v.characteristicId,
    characteristicName: v.characteristic.name,
    characteristicNameRu: v.characteristic.nameRu,
    valueId: v.characteristicValueId,
    value: v.characteristicValue.value,
    valueRu: v.characteristicValue.valueRu,
  };
}

export function toVariantItem(row: VariantRow): ProductVariantItem {
  const inheritedPrice = Number(row.product.basePrice);
  const inheritedWeight = row.product.weightKg !== null ? Number(row.product.weightKg) : null;
  const inheritedVolume = row.product.volumeM3 !== null ? Number(row.product.volumeM3) : null;

  return {
    id: row.id,
    sku: row.sku,
    price: row.priceOverride !== null ? Number(row.priceOverride) : inheritedPrice,
    hasPriceOverride: row.priceOverride !== null,
    weightKg: row.weightKgOverride !== null ? Number(row.weightKgOverride) : inheritedWeight,
    volumeM3: row.volumeM3Override !== null ? Number(row.volumeM3Override) : inheritedVolume,
    minOrderQty: row.minOrderQtyOverride !== null ? row.minOrderQtyOverride : row.product.minOrderQty,
    hasMinOrderQtyOverride: row.minOrderQtyOverride !== null,
    thumbnailUrl: row.thumbnailUrl,
    status: row.status as ProductStatus,
    sortOrder: row.sortOrder,
    values: row.values.map(toValueItem),
  };
}

export function toVariantAxisItem(row: VariantAxisRow): ProductVariantAxisItem {
  const c = row.characteristic;
  const values = [...c.values].sort((a, b) => a.sortOrder - b.sortOrder);
  return {
    characteristicId: c.id,
    characteristicName: c.name,
    characteristicNameRu: c.nameRu,
    unit: c.unit,
    sortOrder: row.sortOrder,
    values: values.map((v) => ({
      id: v.id,
      value: v.value,
      valueRu: v.valueRu,
      valueTr: v.valueTr,
      sortOrder: v.sortOrder,
    })),
  };
}

/** Pretty label for cart/order display, e.g. "Color: Red, Size: S" */
export function variantLabel(values: ProductVariantValueItem[]): string {
  return values
    .map((v) => `${v.characteristicNameRu ?? v.characteristicName}: ${v.valueRu ?? v.value}`)
    .join(', ');
}
