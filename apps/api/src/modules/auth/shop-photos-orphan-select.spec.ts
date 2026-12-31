import { selectOrphanPendingKeys } from './shop-photos-orphan-select';
import { SHOP_PHOTOS_PENDING_PREFIX } from './shop-photos-pending';

describe('selectOrphanPendingKeys', () => {
  const cutoff = new Date('2026-11-24T12:00:00.000Z');
  const old = new Date('2026-11-22T11:00:00.000Z'); // older than cutoff → eligible
  const fresh = new Date('2026-11-24T12:30:00.000Z'); // at/after cutoff → keep

  it('deletes only unreferenced pending keys older than the cutoff', () => {
    const orphans = selectOrphanPendingKeys(
      [
        { key: `${SHOP_PHOTOS_PENDING_PREFIX}a.webp`, lastModified: old },
        { key: `${SHOP_PHOTOS_PENDING_PREFIX}b.webp`, lastModified: old },
        { key: `${SHOP_PHOTOS_PENDING_PREFIX}c.webp`, lastModified: fresh },
      ],
      new Set([`${SHOP_PHOTOS_PENDING_PREFIX}b.webp`]),
      cutoff,
    );
    expect(orphans).toEqual([`${SHOP_PHOTOS_PENDING_PREFIX}a.webp`]);
  });

  it('skips objects without LastModified (unknown age)', () => {
    const orphans = selectOrphanPendingKeys(
      [{ key: `${SHOP_PHOTOS_PENDING_PREFIX}mystery.webp`, lastModified: undefined }],
      new Set(),
      cutoff,
    );
    expect(orphans).toEqual([]);
  });

  it('ignores keys outside the pending prefix and folder placeholders', () => {
    const orphans = selectOrphanPendingKeys(
      [
        { key: 'shop-photos/user-1/x.webp', lastModified: old },
        { key: SHOP_PHOTOS_PENDING_PREFIX, lastModified: old },
        { key: `${SHOP_PHOTOS_PENDING_PREFIX}keep-me.webp`, lastModified: old },
      ],
      new Set(),
      cutoff,
    );
    expect(orphans).toEqual([`${SHOP_PHOTOS_PENDING_PREFIX}keep-me.webp`]);
  });

  it('never deletes a referenced key even if ancient', () => {
    const key = `${SHOP_PHOTOS_PENDING_PREFIX}linked.webp`;
    const orphans = selectOrphanPendingKeys(
      [{ key, lastModified: new Date('2020-01-01T00:00:00.000Z') }],
      new Set([key]),
      cutoff,
    );
    expect(orphans).toEqual([]);
  });
});
