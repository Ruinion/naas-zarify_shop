import { Prisma } from '@prisma/client';
import type {
  PriceTierItem,
  ProductCharacteristicItem,
  ProductDetail,
  ProductListItem,
  ProductMediaItem,
  ProductStatus,
  ProductVariantAxisItem,
  ProductVariantItem,
} from '@zarify/shared-types';
import { toVariantAxisItem, toVariantItem } from '../variants/variants.mapper';

// Minimal row shape for list endpoints — no characteristics needed for cards.
type ProductListRow = Prisma.ProductGetPayload<{
  include: {
    media: true;
    priceTiers: true;
    subSubcategory: {
      include: { subcategory: { include: { category: true } } };
    };
    _count: { select: { variants: true } };
  };
}>;

// Full row shape for detail endpoints — includes characteristics + variant axes + variants.
type ProductRow = ProductListRow & {
  characteristics: Prisma.ProductCharacteristicGetPayload<{
    include: { characteristic: true; characteristicValue: true };
  }>[];
  variantAxes: Prisma.ProductVariantAxisGetPayload<{
    include: { characteristic: { include: { values: true } } };
  }>[];
  variants: Prisma.ProductVariantGetPayload<{
    include: {
      values: { include: { characteristic: true; characteristicValue: true } };
      product: true;
    };
  }>[];
};

function toPriceTier(t: ProductRow['priceTiers'][number]): PriceTierItem {
  return { minQty: t.minQty, price: Number(t.price) };
}

function toProductCharacteristicItem(
  c: ProductRow['characteristics'][number],
): ProductCharacteristicItem {
  return {
    id: c.id,
    characteristicId: c.characteristicId,
    characteristicName: c.characteristic.name,
    characteristicNameRu: c.characteristic.nameRu,
    unit: c.characteristic.unit,
    valueId: c.characteristicValueId,
    value: c.characteristicValue.value,
    valueRu: c.characteristicValue.valueRu,
    sortOrder: c.sortOrder,
  };
}

function toMediaItem(m: ProductRow['media'][number]): ProductMediaItem {
  // DB stores `type` as a free-form string; narrow to the union the contract uses.
  const type: 'photo' | 'video' = m.type === 'video' ? 'video' : 'photo';
  return { id: m.id, url: m.url, type, sortOrder: m.sortOrder };
}

/**
 * Build the wire shape consumed by buyer-facing catalog cards.
 * `categoryName` is the immediate subcategory's display name (the breadcrumb
 * the web adapter used to fabricate as `category`).
 */
export function toProductListItem(p: ProductListRow): ProductListItem {
  const sortedTiers = [...p.priceTiers].sort((a, b) => a.minQty - b.minQty);
  return {
    id: p.id,
    name: p.name,
    sku: p.sku,
    basePrice: Number(p.basePrice),
    minOrderQty: p.minOrderQty,
    thumbnailUrl: p.media[0]?.url ?? null,
    stock: p.stock,
    // Prisma's `$Enums.ProductStatus` is structurally identical to the
    // shared-types enum but nominally distinct — cast to bridge.
    status: p.status as ProductStatus,
    isActive: p.isActive,
    categoryName: p.subSubcategory?.subcategory?.category?.name ?? null,
    subcategoryName: p.subSubcategory?.subcategory?.name ?? null,
    subSubcategoryName: p.subSubcategory?.name ?? null,
    priceTiers: sortedTiers.map(toPriceTier),
    variantsCount: p._count.variants,
  };
}

/** Full product detail with description, media gallery, dimensions, characteristics,
 *  and (if present) variant axes + variants. */
export function toProductDetail(p: ProductRow): ProductDetail {
  const sortedMedia = [...p.media].sort((a, b) => a.sortOrder - b.sortOrder);
  const sortedChars = [...p.characteristics].sort((a, b) => a.sortOrder - b.sortOrder);
  const sortedAxes = [...p.variantAxes].sort((a, b) => a.sortOrder - b.sortOrder);
  const sortedVariants = [...p.variants].sort((a, b) => a.sortOrder - b.sortOrder);
  return {
    ...toProductListItem(p),
    description: p.description ?? null,
    keywords: p.keywords,
    weightKg: p.weightKg !== null ? Number(p.weightKg) : null,
    volumeM3: p.volumeM3 !== null ? Number(p.volumeM3) : null,
    categoryId: p.subSubcategory?.subcategory?.categoryId ?? '',
    subcategoryId: p.subSubcategory?.subcategoryId ?? '',
    subSubcategoryId: p.subSubcategoryId,
    media: sortedMedia.map(toMediaItem),
    characteristics: sortedChars.map(toProductCharacteristicItem),
    variantAxes: sortedAxes.map(toVariantAxisItem),
    variants: sortedVariants.map(toVariantItem),
  };
}
