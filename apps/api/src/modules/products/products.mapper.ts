import { Prisma } from '@prisma/client';
import type {
  PriceTierItem,
  ProductDetail,
  ProductListItem,
  ProductMediaItem,
  ProductStatus,
} from '@zarify/shared-types';

// Full row shape returned by Products endpoints — Prisma's generated payload
// type for our standard include set.
type ProductRow = Prisma.ProductGetPayload<{
  include: {
    media: true;
    priceTiers: true;
    subSubcategory: {
      include: { subcategory: { include: { category: true } } };
    };
  };
}>;

function toPriceTier(t: ProductRow['priceTiers'][number]): PriceTierItem {
  return { minQty: t.minQty, price: Number(t.price) };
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
export function toProductListItem(p: ProductRow): ProductListItem {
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
    categoryName: p.subSubcategory?.subcategory?.name ?? null,
    priceTiers: sortedTiers.map(toPriceTier),
  };
}

/** Full product detail with description, media gallery, and dimensions. */
export function toProductDetail(p: ProductRow): ProductDetail {
  const sortedMedia = [...p.media].sort((a, b) => a.sortOrder - b.sortOrder);
  return {
    ...toProductListItem(p),
    description: p.description ?? null,
    keywords: p.keywords,
    weightKg: p.weightKg !== null ? Number(p.weightKg) : null,
    volumeM3: p.volumeM3 !== null ? Number(p.volumeM3) : null,
    subcategoryId: p.subSubcategory?.subcategoryId ?? '',
    media: sortedMedia.map(toMediaItem),
  };
}
