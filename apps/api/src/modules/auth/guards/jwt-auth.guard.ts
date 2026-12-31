import { CanActivate, ExecutionContext, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';
import * as jwt from 'jsonwebtoken';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { RedisService } from '../../redis/redis.service';

// A slow or absent Redis must not stall every request: past this the
// revocation check is skipped (fail-open; tokens still expire on their own).
const REVOCATION_CHECK_TIMEOUT_MS = 250;

/** Header the Next.js server sends for sitemap / metadata catalog reads. */
export const CATALOG_SSR_HEADER = 'x-catalog-ssr-key';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  private readonly logger = new Logger(JwtAuthGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Check if route is marked @Public()
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    if (this.acceptsCatalogSsrKey(request)) return true;

    const token = this.extractToken(request);

    if (!token) {
      throw new UnauthorizedException('Access token is required');
    }

    let payload: jwt.JwtPayload;
    try {
      const secret = this.config.get<string>('JWT_ACCESS_SECRET')!;
      payload = jwt.verify(token, secret) as jwt.JwtPayload;
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    // A blocked or deleted account's tokens stop at once, not when they expire.
    const revokedAt = await this.revokedAt(String(payload.sub));
    if (revokedAt !== null && (payload.iat ?? 0) <= revokedAt) {
      throw new UnauthorizedException('This session has ended');
    }

    request.user = {
      sub: payload.sub,
      email: payload.email,
      role: payload.role,
    };
    return true;
  }

  private async revokedAt(userId: string): Promise<number | null> {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        this.redis.accessTokensRevokedAt(userId),
        new Promise<null>((resolve) => {
          timer = setTimeout(() => resolve(null), REVOCATION_CHECK_TIMEOUT_MS);
        }),
      ]);
    } catch (err) {
      this.logger.warn(`Token revocation check unavailable: ${err instanceof Error ? err.message : err}`);
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private extractToken(request: any): string | null {
    const authHeader = request.headers?.authorization;
    if (!authHeader) return null;
    const [type, token] = authHeader.split(' ');
    return type === 'Bearer' ? token : null;
  }

  /**
   * Next.js SSR (sitemap, product metadata) calls the catalog without a buyer
   * session. Same shared secret as web's CATALOG_SSR_KEY; unset = no bypass.
   */
  private acceptsCatalogSsrKey(request: { headers?: Record<string, string | string[] | undefined> }): boolean {
    const expected = (this.config.get<string>('CATALOG_SSR_KEY') ?? '').trim();
    if (!expected) return false;
    const raw = request.headers?.[CATALOG_SSR_HEADER];
    const provided = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? '';
    if (!provided || provided.length !== expected.length) return false;
    try {
      return timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
    } catch {
      return false;
    }
  }
}
