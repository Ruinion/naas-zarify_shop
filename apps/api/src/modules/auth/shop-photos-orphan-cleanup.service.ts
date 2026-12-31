import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { StorageService } from '../storage/storage.service';
import { selectOrphanPendingKeys } from './shop-photos-orphan-select';
import {
  SHOP_PHOTOS_PENDING_PREFIX,
  SHOP_PHOTOS_PENDING_TTL_HOURS_DEFAULT,
} from './shop-photos-pending';

const CLEANUP_LOCK_KEY = 'lock:shop-photos-pending-cleanup';
const CLEANUP_LOCK_TTL_S = 600; // 10 min — covers multi-instance clock skew

export interface OrphanCleanupResult {
  listed: number;
  referenced: number;
  deleted: number;
  failed: number;
  ttlHours: number;
}

@Injectable()
export class ShopPhotosOrphanCleanupService {
  private readonly logger = new Logger(ShopPhotosOrphanCleanupService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly storage: StorageService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Hourly sweep of abandoned pre-auth shop photos.
   * Only deletes objects under shop-photos/pending/ that are older than TTL
   * and not referenced by any ShopPhoto row (completed / pending registration).
   */
  @Cron('0 20 * * * *', { name: 'shop-photos-pending-cleanup' })
  async scheduledCleanup(): Promise<void> {
    let locked = true;
    try {
      locked = await this.redis.acquireLock(CLEANUP_LOCK_KEY, CLEANUP_LOCK_TTL_S);
    } catch (err) {
      this.logger.warn(
        `Shop-photo orphan cleanup lock unavailable, proceeding: ${(err as Error).message}`,
      );
    }
    if (!locked) {
      this.logger.log('Shop-photo orphan cleanup already handled by another instance — skipping');
      return;
    }

    try {
      const result = await this.cleanupOrphans();
      this.logger.log(
        `Shop-photo orphan cleanup: listed=${result.listed} referenced=${result.referenced} ` +
          `deleted=${result.deleted} failed=${result.failed} ttlHours=${result.ttlHours}`,
      );
    } catch (err) {
      this.logger.error(`Shop-photo orphan cleanup failed: ${(err as Error).message}`);
    }
  }

  /** Runnable from tests / ops; same selection rules as the cron. */
  async cleanupOrphans(now: Date = new Date()): Promise<OrphanCleanupResult> {
    const ttlHours = this.ttlHours();
    const cutoff = new Date(now.getTime() - ttlHours * 60 * 60 * 1000);

    const objects = await this.storage.listObjectsByPrefix(SHOP_PHOTOS_PENDING_PREFIX);
    const referencedKeys = await this.loadReferencedPendingKeys();
    const orphans = selectOrphanPendingKeys(objects, referencedKeys, cutoff);

    let deleted = 0;
    let failed = 0;
    for (const key of orphans) {
      try {
        await this.storage.deleteFile(key);
        deleted += 1;
      } catch (err) {
        failed += 1;
        this.logger.warn(`Failed to delete orphan shop photo ${key}: ${(err as Error).message}`);
      }
    }

    return {
      listed: objects.length,
      referenced: referencedKeys.size,
      deleted,
      failed,
      ttlHours,
    };
  }

  private ttlHours(): number {
    const raw = this.config.get<string>('SHOP_PHOTOS_PENDING_TTL_HOURS');
    if (raw == null || raw === '') return SHOP_PHOTOS_PENDING_TTL_HOURS_DEFAULT;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 1) return SHOP_PHOTOS_PENDING_TTL_HOURS_DEFAULT;
    return Math.min(Math.floor(n), 24 * 14); // cap at 14 days
  }

  /**
   * ShopPhoto URLs that still point at the pending folder (register keeps
   * objects in place). Anything in this set must never be deleted.
   */
  private async loadReferencedPendingKeys(): Promise<Set<string>> {
    const rows = await this.prisma.shopPhoto.findMany({
      where: { url: { contains: SHOP_PHOTOS_PENDING_PREFIX } },
      select: { url: true },
    });
    const keys = new Set<string>();
    for (const row of rows) {
      const key = this.storage.keyFromUrl(row.url);
      if (key?.startsWith(SHOP_PHOTOS_PENDING_PREFIX)) keys.add(key);
    }
    return keys;
  }
}
