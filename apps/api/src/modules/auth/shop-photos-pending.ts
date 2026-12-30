/** Pre-account camera uploads live here until register/resubmit links them via ShopPhoto. */
export const SHOP_PHOTOS_PENDING_FOLDER = 'shop-photos/pending';

/** Prefix for ListObjects / key checks (trailing slash). */
export const SHOP_PHOTOS_PENDING_PREFIX = `${SHOP_PHOTOS_PENDING_FOLDER}/`;

/** A file directly in the sign-up folder: never a path that leads elsewhere. */
export function isPendingShopPhotoKey(key: string): boolean {
  return (
    key.startsWith(SHOP_PHOTOS_PENDING_PREFIX) &&
    /^[\w-]+\.webp$/.test(key.slice(SHOP_PHOTOS_PENDING_PREFIX.length))
  );
}

/**
 * How long an unreferenced pending object may stay before the cleanup cron may
 * delete it. Covers slow / abandoned mobile sign-ups without racing a mid-flow
 * upload → register handoff.
 */
export const SHOP_PHOTOS_PENDING_TTL_HOURS_DEFAULT = 48;
