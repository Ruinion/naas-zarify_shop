import { Prisma } from '@prisma/client';
import type {
  ContentLang,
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
    characteristicNameTr: v.characteristic.nameTr,
    characteristicNameFa: v.characteristic.nameFa,
    valueId: v.characteristicValueId,
    value: v.characteristicValue.value,
    valueRu: v.characteristicValue.valueRu,
    valueTr: v.characteristicValue.valueTr,
    valueFa: v.characteristicValue.valueFa,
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
    // The axis picker used to ship only the Russian name, so a Turkish shopper
    // saw the English characteristic label next to a Turkish value.
    characteristicNameRu: c.nameRu,
    characteristicNameTr: c.nameTr,
    characteristicNameFa: c.nameFa,
    unit: c.unit,
    sortOrder: row.sortOrder,
    values: values.map((v) => ({
      id: v.id,
      value: v.value,
      valueRu: v.valueRu,
      valueTr: v.valueTr,
      valueFa: v.valueFa,
      sortOrder: v.sortOrder,
    })),
  };
}

/**
 * Pretty label for cart/order display, e.g. "Color: Red, Size: S".
 *
 * These two tables carry English in `name`/`value` and Russian in the `*Ru`
 * siblings — the opposite of the catalog tables — so English is what a missing
 * translation falls back to here.
 */
export function variantLabel(values: ProductVariantValueItem[], lang: ContentLang = 'ru'): string {
  const name = (v: ProductVariantValueItem) =>
    pickVariantText(v.characteristicName, v.characteristicNameRu, v.characteristicNameTr, v.characteristicNameFa, lang);
  const value = (v: ProductVariantValueItem) =>
    pickVariantText(v.value, v.valueRu, v.valueTr, v.valueFa, lang);

  return values.map((v) => `${name(v)}: ${value(v)}`).join(', ');
}

function pickVariantText(
  en: string,
  ru: string | null,
  tr: string | null,
  fa: string | null,
  lang: ContentLang,
): string {
  const translated = lang === 'ru' ? ru : lang === 'tr' ? tr : lang === 'fa' ? fa : en;
  return translated?.trim() ? translated : en;
}
