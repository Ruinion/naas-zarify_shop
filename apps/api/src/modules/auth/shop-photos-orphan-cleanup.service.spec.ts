import { ConfigService } from '@nestjs/config';
import { ShopPhotosOrphanCleanupService } from './shop-photos-orphan-cleanup.service';
import { SHOP_PHOTOS_PENDING_PREFIX } from './shop-photos-pending';

describe('ShopPhotosOrphanCleanupService', () => {
  const now = new Date('2026-11-24T12:00:00.000Z');
  const old = new Date('2026-11-21T12:00:00.000Z'); // 72h earlier
  const fresh = new Date('2026-11-24T06:00:00.000Z'); // 6h earlier

  function build(opts?: {
    objects?: Array<{ key: string; lastModified: Date | undefined }>;
    shopPhotoUrls?: string[];
    ttlHours?: string;
    deleteFails?: boolean;
  }) {
    const objects = opts?.objects ?? [
      { key: `${SHOP_PHOTOS_PENDING_PREFIX}orphan.webp`, lastModified: old },
      { key: `${SHOP_PHOTOS_PENDING_PREFIX}linked.webp`, lastModified: old },
      { key: `${SHOP_PHOTOS_PENDING_PREFIX}fresh.webp`, lastModified: fresh },
    ];
    const publicBase = 'https://cdn.example';
    const shopPhotoUrls = opts?.shopPhotoUrls ?? [
      `${publicBase}/${SHOP_PHOTOS_PENDING_PREFIX}linked.webp`,
    ];

    const prisma = {
      shopPhoto: {
        findMany: jest.fn(async () => shopPhotoUrls.map((url) => ({ url }))),
      },
    };
    const redis = { acquireLock: jest.fn(async () => true) };
    const storage = {
      listObjectsByPrefix: jest.fn(async () => objects),
      deleteFile: jest.fn(async () => {
        if (opts?.deleteFails) throw new Error('S3 down');
      }),
      keyFromUrl: jest.fn((url: string) => {
        const prefix = `${publicBase}/`;
        return url.startsWith(prefix) ? url.slice(prefix.length) : null;
      }),
    };
    const config = new ConfigService(
      opts?.ttlHours != null ? { SHOP_PHOTOS_PENDING_TTL_HOURS: opts.ttlHours } : {},
    );

    const service = new ShopPhotosOrphanCleanupService(
      prisma as never,
      redis as never,
      storage as never,
      config,
    );
    return { service, storage, prisma };
  }

  it('deletes only old unreferenced pending objects', async () => {
    const { service, storage } = build();
    const result = await service.cleanupOrphans(now);
    expect(result.deleted).toBe(1);
    expect(result.failed).toBe(0);
    expect(result.ttlHours).toBe(48);
    expect(storage.deleteFile).toHaveBeenCalledTimes(1);
    expect(storage.deleteFile).toHaveBeenCalledWith(`${SHOP_PHOTOS_PENDING_PREFIX}orphan.webp`);
  });

  it('keeps linked photos and objects still inside the TTL window', async () => {
    const { service, storage } = build({
      objects: [
        { key: `${SHOP_PHOTOS_PENDING_PREFIX}linked.webp`, lastModified: old },
        { key: `${SHOP_PHOTOS_PENDING_PREFIX}fresh.webp`, lastModified: fresh },
      ],
    });
    const result = await service.cleanupOrphans(now);
    expect(result.deleted).toBe(0);
    expect(storage.deleteFile).not.toHaveBeenCalled();
  });

  it('counts S3 delete failures without aborting the batch', async () => {
    const { service } = build({ deleteFails: true });
    const result = await service.cleanupOrphans(now);
    expect(result.deleted).toBe(0);
    expect(result.failed).toBe(1);
  });

  it('respects SHOP_PHOTOS_PENDING_TTL_HOURS when set', async () => {
    const { service, storage } = build({
      ttlHours: '1',
      objects: [{ key: `${SHOP_PHOTOS_PENDING_PREFIX}recent.webp`, lastModified: fresh }],
      shopPhotoUrls: [],
    });
    // fresh is 6h old; with TTL=1h it is eligible
    const result = await service.cleanupOrphans(now);
    expect(result.ttlHours).toBe(1);
    expect(result.deleted).toBe(1);
    expect(storage.deleteFile).toHaveBeenCalledWith(`${SHOP_PHOTOS_PENDING_PREFIX}recent.webp`);
  });
});
