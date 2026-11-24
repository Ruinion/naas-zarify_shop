import { SHOP_PHOTOS_PENDING_PREFIX } from './shop-photos-pending';

export interface PendingObjectMeta {
  key: string;
  lastModified: Date | undefined;
}

/**
 * Keys under shop-photos/pending/ that are older than `cutoff` and not
 * referenced by any ShopPhoto row. Missing LastModified is never deleted —
 * age is unknown, so we leave the object alone.
 */
export function selectOrphanPendingKeys(
  objects: PendingObjectMeta[],
  referencedKeys: ReadonlySet<string>,
  cutoff: Date,
  prefix: string = SHOP_PHOTOS_PENDING_PREFIX,
): string[] {
  const orphans: string[] = [];
  for (const obj of objects) {
    if (!obj.key.startsWith(prefix)) continue;
    if (obj.key.endsWith('/')) continue; // folder placeholder
    if (!obj.lastModified) continue;
    if (obj.lastModified >= cutoff) continue;
    if (referencedKeys.has(obj.key)) continue;
    orphans.push(obj.key);
  }
  return orphans;
}
