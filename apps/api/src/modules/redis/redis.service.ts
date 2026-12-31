import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

const ACCESS_REVOCATION_TTL_S = 24 * 60 * 60;
const accessRevocationKey = (userId: string) => `revoked:access:${userId}`;

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client: Redis;
  private readonly logger = new Logger(RedisService.name);

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    this.client = new Redis(this.config.get<string>('REDIS_URL', 'redis://localhost:6379'), {
      maxRetriesPerRequest: 3,
      retryStrategy: (times) => Math.min(times * 200, 2000),
    });

    this.client.on('connect', () => this.logger.log('Redis connected'));
    this.client.on('error', (err) => this.logger.error('Redis error', err.message));
  }

  async onModuleDestroy() {
    await this.client?.quit();
  }

  getClient(): Redis {
    return this.client;
  }

  // ─── Key-value operations ───

  async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds) {
      await this.client.set(key, value, 'EX', ttlSeconds);
    } else {
      await this.client.set(key, value);
    }
  }

  async del(key: string): Promise<void> {
    await this.client.del(key);
  }

  // ─── Access-token revocation ───
  // Access tokens are stateless JWTs; this marks the moment before which a
  // user's tokens stop working (blocked, deleted, password reset by staff).
  // Tokens issued later, e.g. after an unblock, are unaffected. Kept a day:
  // longer than any access token lives.

  async revokeAccessTokens(userId: string): Promise<void> {
    await this.set(accessRevocationKey(userId), String(Math.floor(Date.now() / 1000)), ACCESS_REVOCATION_TTL_S);
  }

  /** Epoch seconds before which (inclusive) the user's access tokens are void; null = none. */
  async accessTokensRevokedAt(userId: string): Promise<number | null> {
    const raw = await this.get(accessRevocationKey(userId));
    const at = raw === null ? NaN : Number(raw);
    return Number.isFinite(at) ? at : null;
  }

  async delByPattern(pattern: string): Promise<void> {
    const keys = await this.client.keys(pattern);
    if (keys.length > 0) {
      await this.client.del(...keys);
    }
  }

  // ─── Distributed lock ───

  /**
   * Atomically acquires a lock that auto-expires after `ttlSeconds`.
   * Returns true if this caller won the lock, false if another holder has it.
   * The lock is intentionally NOT released by the caller for scheduled jobs —
   * letting it expire dedupes all instances firing within the same window.
   */
  async acquireLock(key: string, ttlSeconds: number): Promise<boolean> {
    const result = await this.client.set(key, '1', 'EX', ttlSeconds, 'NX');
    return result === 'OK';
  }

  // ─── Rate limiting ───

  async checkRateLimit(key: string, maxAttempts: number, windowSeconds: number): Promise<{ allowed: boolean; remaining: number; retryAfter: number }> {
    const current = await this.client.incr(key);

    if (current === 1) {
      await this.client.expire(key, windowSeconds);
    }

    const ttl = await this.client.ttl(key);

    return {
      allowed: current <= maxAttempts,
      remaining: Math.max(0, maxAttempts - current),
      retryAfter: current > maxAttempts ? ttl : 0,
    };
  }

  // ─── Refresh token storage ───

  async setRefreshToken(userId: string, tokenHash: string, ttlSeconds: number): Promise<void> {
    const key = `refresh:${userId}:${tokenHash.slice(0, 16)}`;
    await this.set(key, tokenHash, ttlSeconds);
  }

  async getRefreshToken(userId: string, tokenHashPrefix: string): Promise<string | null> {
    const key = `refresh:${userId}:${tokenHashPrefix}`;
    return this.get(key);
  }

  async deleteRefreshToken(userId: string, tokenHashPrefix: string): Promise<void> {
    const key = `refresh:${userId}:${tokenHashPrefix}`;
    await this.del(key);
  }

  async deleteAllRefreshTokens(userId: string): Promise<void> {
    await this.delByPattern(`refresh:${userId}:*`);
  }
}
