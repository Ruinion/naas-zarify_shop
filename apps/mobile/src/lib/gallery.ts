import type { Product, ProductMedia } from '@/types';

/**
 * What the product page's gallery shows: the detail's photos and videos when
 * it has them, otherwise the photos alone — a list row or a cart/favorites
 * snapshot cached before videos existed has `images` only.
 */
export function galleryMedia(product: Pick<Product, 'images' | 'media'>): ProductMedia[] {
  if (product.media && product.media.length > 0) return product.media;
  return product.images.map((url) => ({ url, type: 'photo' }));
}
