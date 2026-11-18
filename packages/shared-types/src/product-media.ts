// ─── Product media: one gallery of photos and videos ───
//
// A product shows up to PRODUCT_MEDIA_MAX items — photos and videos in any
// mix — in their sortOrder. Catalog cards, the cart and orders show the first
// PHOTO: a video URL cannot stand in for an image, so a product with videos
// only has no thumbnail. The API enforces these rules; the admin checks them
// before uploading, so a manager learns why a file is refused without waiting
// for a 100 MB upload to fail.

export type ProductMediaKind = 'photo' | 'video';

/** Photos and videos together, per product. */
export const PRODUCT_MEDIA_MAX = 10;

/** Photos are re-encoded to JPEG by the API. */
export const PRODUCT_PHOTO_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];
/** Videos: gallery accepts MP4/WebM; MOV (quicktime) is allowed on upload and is edited to MP4 in admin. */
export const PRODUCT_VIDEO_TYPES: readonly string[] = ['video/mp4', 'video/webm', 'video/quicktime'];

export const PRODUCT_PHOTO_MAX_MB = 10;
export const PRODUCT_VIDEO_MAX_MB = 100;

/** Which gallery item a file becomes, by its MIME type; null when the gallery takes no such file. */
export function productMediaKind(mimeType: string): ProductMediaKind | null {
  if (PRODUCT_PHOTO_TYPES.includes(mimeType)) return 'photo';
  if (PRODUCT_VIDEO_TYPES.includes(mimeType)) return 'video';
  return null;
}

/** The size limit for one file of this kind, in bytes. */
export function productMediaMaxBytes(kind: ProductMediaKind): number {
  return (kind === 'photo' ? PRODUCT_PHOTO_MAX_MB : PRODUCT_VIDEO_MAX_MB) * 1024 * 1024;
}

/** The thumbnail of a gallery: its first photo by sortOrder, whatever the array order. */
export function firstPhotoUrl(
  media: ReadonlyArray<{ url: string; type: string; sortOrder: number }>,
): string | null {
  let first: { url: string; sortOrder: number } | null = null;
  for (const m of media) {
    if (m.type === 'photo' && (first === null || m.sortOrder < first.sortOrder)) first = m;
  }
  return first?.url ?? null;
}
