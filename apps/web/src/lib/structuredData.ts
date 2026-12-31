import { ProductStatus, type ProductDetail } from '@zarify/shared-types';
import { listHref } from '@/lib/catalogTree';
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL, absoluteUrl } from '@/lib/site';

// schema.org markup (JSON-LD) that Yandex and Google read for rich snippets.
// It describes only what the page itself shows. On purpose there is no
// aggregateRating: the shown score blends in a shop baseline (rating.ts), and
// search engines treat a rating that is not purely buyers' as fake reviews.

type JsonLdObject = Record<string, unknown>;

const ORGANIZATION_ID = `${SITE_URL}/#organization`;

export function organizationJsonLd(): JsonLdObject {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': ORGANIZATION_ID,
    name: SITE_NAME,
    url: SITE_URL,
    logo: absoluteUrl('/logo.png'),
    description: SITE_DESCRIPTION,
  };
}

export function websiteJsonLd(): JsonLdObject {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: SITE_URL,
    inLanguage: 'ru',
    publisher: { '@id': ORGANIZATION_ID },
  };
}

/** The product's photos in gallery order, else its card thumbnail. */
export function productImages(product: ProductDetail): string[] {
  const photos = [...(product.media ?? [])]
    .filter((m) => m.type === 'photo')
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((m) => m.url);
  if (photos.length > 0) return photos;
  return product.thumbnailUrl ? [product.thumbnailUrl] : [];
}

/** "Женская > Платья > Вечерние": the catalog levels the product sits in. */
export function productCategoryPath(product: ProductDetail): string {
  return [product.categoryName, product.subcategoryName, product.subSubcategoryName]
    .filter((name): name is string => Boolean(name))
    .join(' > ');
}

/**
 * The product with one offer: the unit price at the minimum lot, in roubles
 * like the storefront shows it by default. Without a yuan rate there is no
 * honest rouble price, so the offer is left out rather than guessed.
 */
export function productJsonLd(product: ProductDetail, rubPerCny: number | null): JsonLdObject {
  const url = absoluteUrl(`/product/${product.id}`);
  const data: JsonLdObject = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    sku: product.sku,
    url,
    image: productImages(product),
  };
  if (product.description) data.description = product.description;
  const category = productCategoryPath(product);
  if (category) data.category = category;
  if (rubPerCny) {
    data.offers = {
      '@type': 'Offer',
      url,
      priceCurrency: 'RUB',
      // Whole roubles, as the storefront rounds them.
      price: Math.round(product.basePrice * rubPerCny),
      availability:
        product.status === ProductStatus.ACTIVE ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      // Wholesale: sold in lots of the minimum order quantity, by the piece.
      eligibleQuantity: { '@type': 'QuantitativeValue', minValue: product.minOrderQty, unitCode: 'H87' },
      seller: { '@id': ORGANIZATION_ID },
    };
  }
  return data;
}

/** Home › Catalog › the product's catalog levels › the product. */
export function productBreadcrumbJsonLd(product: ProductDetail): JsonLdObject {
  const trail: { name: string; path: string }[] = [
    { name: 'Главная', path: '/' },
    { name: 'Каталог', path: '/catalog' },
  ];
  if (product.categoryName && product.categoryId) {
    trail.push({ name: product.categoryName, path: `/catalog/${product.categoryId}` });
  }
  if (product.subcategoryName && product.subcategoryId) {
    trail.push({ name: product.subcategoryName, path: listHref({ subcategoryId: product.subcategoryId }) });
  }
  if (product.subSubcategoryName && product.subSubcategoryId) {
    trail.push({ name: product.subSubcategoryName, path: listHref({ subSubcategoryId: product.subSubcategoryId }) });
  }
  trail.push({ name: product.name, path: `/product/${product.id}` });
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((step, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: step.name,
      item: absoluteUrl(step.path),
    })),
  };
}

/**
 * JSON for a `<script type="application/ld+json">`. Catalog text comes from
 * managers, so `<` is escaped: a name containing `</script>` must not end the
 * script element and turn the rest into markup.
 */
export function serializeJsonLd(data: JsonLdObject | JsonLdObject[]): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
