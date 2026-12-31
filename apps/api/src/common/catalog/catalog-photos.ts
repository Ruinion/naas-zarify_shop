import { ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3';
import { forcePathStyle, publicBaseUrl } from '../storage/public-url';
import type { CatalogPhotos } from './catalog-import';

/** Folder of the bucket the owner's category photos go into, named as in the sheet. */
export const CATALOG_PHOTO_PREFIX = 'catalog/';

export interface CatalogBucket {
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** S3_PUBLIC_URL; unset = path-style `${endpoint}/${bucket}`. */
  publicUrl?: string;
  /** S3_FORCE_PATH_STYLE ('false' for virtual-hosted buckets). */
  pathStyle?: string;
}

/**
 * Photos are matched by file name against what is actually in the bucket, so
 * a node never points at a picture that is not there yet. The public URL has
 * the same shape StorageService.getPublicUrl gives uploaded icons.
 */
export function catalogPhotosFromKeys(keys: Iterable<string>, publicBase: string): CatalogPhotos {
  const base = `${publicBase.replace(/\/+$/, '')}/${CATALOG_PHOTO_PREFIX}`;
  const files = new Set<string>();
  for (const key of keys) {
    if (key.startsWith(CATALOG_PHOTO_PREFIX)) files.add(key.slice(CATALOG_PHOTO_PREFIX.length));
  }
  return {
    urlFor: (file) => (files.has(file) ? base + file : null),
    isCatalogUrl: (url) => url.startsWith(base),
  };
}

/** Every key under catalog/ (paged), read with the API's own bucket credentials. */
export async function loadCatalogPhotos(config: CatalogBucket): Promise<CatalogPhotos> {
  const s3 = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    forcePathStyle: forcePathStyle(config.pathStyle),
  });
  const keys: string[] = [];
  let token: string | undefined;
  do {
    const page = await s3.send(
      new ListObjectsV2Command({ Bucket: config.bucket, Prefix: CATALOG_PHOTO_PREFIX, ContinuationToken: token }),
    );
    for (const object of page.Contents ?? []) if (object.Key) keys.push(object.Key);
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return catalogPhotosFromKeys(keys, publicBaseUrl(config.endpoint, config.bucket, config.publicUrl));
}
