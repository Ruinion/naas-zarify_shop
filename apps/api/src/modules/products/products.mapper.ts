import { Prisma } from '@prisma/client';
import { firstPhotoUrl, productRating } from '@zarify/shared-types';
import type {
  ContentLang,
  PriceTierItem,
  ProductCharacteristicItem,
  ProductDetail,
  ProductListItem,
  ProductMediaItem,
  ProductStatus,
  ProductVariantAxisItem,
  ProductVariantItem,
} from '@zarify/shared-types';
import { pickList, pickText } from '../../common/i18n/pick';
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
  /** Absent on rows loaded without the assignment include. */
  warehouses?: { warehouseId: string }[];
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

// Every language goes out, like on variant values: the storefront picks one
// (characteristicText). The tr/fa/es fields came later; old apps ignore them.
function toProductCharacteristicItem(
  c: ProductRow['characteristics'][number],
): ProductCharacteristicItem {
  return {
    id: c.id,
    characteristicId: c.characteristicId,
    characteristicName: c.characteristic.name,
    characteristicNameRu: c.characteristic.nameRu,
    characteristicNameTr: c.characteristic.nameTr,
    characteristicNameFa: c.characteristic.nameFa,
    characteristicNameEs: c.characteristic.nameEs,
    unit: c.characteristic.unit,
    valueId: c.characteristicValueId,
    value: c.characteristicValue.value,
    valueRu: c.characteristicValue.valueRu,
    valueTr: c.characteristicValue.valueTr,
    valueFa: c.characteristicValue.valueFa,
    valueEs: c.characteristicValue.valueEs,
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
 *
 * `lang` is required rather than defaulted: a call site that forgets it would
 * otherwise serve Russian to a Persian screen silently, which is the bug this
 * whole change exists to fix. Callers that genuinely want the source — the
 * admin's user-cart view, the order snapshot — pass `'ru'` and say why.
 */
export function toProductListItem(p: ProductListRow, lang: ContentLang): ProductListItem {
  const sortedTiers = [...p.priceTiers].sort((a, b) => a.minQty - b.minQty);
  const name = pickText(p, 'name', lang);
  return {
    id: p.id,
    name: name.value,
    nameLang: name.lang,
    sku: p.sku,
    basePrice: Number(p.basePrice),
    minOrderQty: p.minOrderQty,
    // The first photo of whatever media the caller loaded: list queries load
    // only that one, the detail query the whole gallery (videos included).
    thumbnailUrl: firstPhotoUrl(p.media),
    stock: p.stock,
    // Prisma's `$Enums.ProductStatus` is structurally identical to the
    // shared-types enum but nominally distinct — cast to bridge.
    status: p.status as ProductStatus,
    isActive: p.isActive,
    // The admin product list joins these three into one breadcrumb string, so
    // they cannot be localized client-side — this is why resolution is here.
    categoryName: breadcrumb(p.subSubcategory?.subcategory?.category, lang),
    subcategoryName: breadcrumb(p.subSubcategory?.subcategory, lang),
    subSubcategoryName: breadcrumb(p.subSubcategory, lang),
    priceTiers: sortedTiers.map(toPriceTier),
    variantsCount: p._count.variants,
    rating: productRating(Number(p.ratingBase), p.ratingSum, p.ratingCount),
    ratingCount: p.ratingCount,
  };
}

/** Resolves one breadcrumb level, preserving the `null` the wire already used. */
function breadcrumb(
  row:
    | {
        name: string;
        nameEn: string | null;
        nameTr: string | null;
        nameFa: string | null;
        nameEs: string | null;
      }
    | null
    | undefined,
  lang: ContentLang,
): string | null {
  return row ? pickText(row, 'name', lang).value : null;
}

/** Full product detail with description, media gallery, dimensions, characteristics,
 *  and (if present) variant axes + variants. */
export function toProductDetail(p: ProductRow, lang: ContentLang): ProductDetail {
  const sortedMedia = [...p.media].sort((a, b) => a.sortOrder - b.sortOrder);
  const sortedChars = [...p.characteristics].sort((a, b) => a.sortOrder - b.sortOrder);
  const sortedAxes = [...p.variantAxes].sort((a, b) => a.sortOrder - b.sortOrder);
  const sortedVariants = [...p.variants].sort((a, b) => a.sortOrder - b.sortOrder);
  // A null description has no language, so it gets no marker.
  const description =
    p.description === null
      ? null
      : pickText(
          {
            description: p.description,
            descriptionEn: p.descriptionEn,
            descriptionTr: p.descriptionTr,
            descriptionFa: p.descriptionFa,
            descriptionEs: p.descriptionEs,
          },
          'description',
          lang,
        );
  return {
    ...toProductListItem(p, lang),
    description: description?.value ?? null,
    ...(description && { descriptionLang: description.lang }),
    keywords: pickList(p, 'keywords', lang),
    weightKg: p.weightKg !== null ? Number(p.weightKg) : null,
    volumeM3: p.volumeM3 !== null ? Number(p.volumeM3) : null,
    categoryId: p.subSubcategory?.subcategory?.categoryId ?? '',
    subcategoryId: p.subSubcategory?.subcategoryId ?? '',
    subSubcategoryId: p.subSubcategoryId,
    media: sortedMedia.map(toMediaItem),
    characteristics: sortedChars.map(toProductCharacteristicItem),
    variantAxes: sortedAxes.map(toVariantAxisItem),
    variants: sortedVariants.map(toVariantItem),
    warehouseIds: (p.warehouses ?? []).map((w) => w.warehouseId),
  };
}
