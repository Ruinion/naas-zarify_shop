import { UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import type { ConfigService } from '@nestjs/config';
import * as jwt from 'jsonwebtoken';
import { JwtAuthGuard } from './jwt-auth.guard';
import type { RedisService } from '../../redis/redis.service';

const SECRET = 'guard-spec-secret';

describe('JwtAuthGuard — stateless tokens, ended at once when an account is blocked or deleted', () => {
  let redis: { accessTokensRevokedAt: jest.Mock };
  let isPublic: boolean;
  let guard: JwtAuthGuard;

  const context = (authorization?: string) => {
    const request: { headers: Record<string, string>; user?: unknown } = {
      headers: authorization ? { authorization } : {},
    };
    const ctx = {
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return { ctx, request };
  };

  const tokenIssuedAt = (iat: number) =>
    jwt.sign({ sub: 'u1', email: 'u1@x', role: 'BUYER', iat }, SECRET, { expiresIn: '15m' });

  const now = () => Math.floor(Date.now() / 1000);

  let ssrKey: string | undefined;

  beforeEach(() => {
    isPublic = false;
    ssrKey = undefined;
    redis = { accessTokensRevokedAt: jest.fn().mockResolvedValue(null) };
    guard = new JwtAuthGuard(
      { getAllAndOverride: () => isPublic } as unknown as Reflector,
      {
        get: (key: string) => (key === 'JWT_ACCESS_SECRET' ? SECRET : key === 'CATALOG_SSR_KEY' ? ssrKey : undefined),
      } as unknown as ConfigService,
      redis as unknown as RedisService,
    );
  });

  test('a valid token passes and names the caller', async () => {
    const { ctx, request } = context(`Bearer ${tokenIssuedAt(now())}`);

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(request.user).toEqual({ sub: 'u1', email: 'u1@x', role: 'BUYER' });
  });

  test('a token issued before the account was blocked or deleted is refused', async () => {
    redis.accessTokensRevokedAt.mockResolvedValue(now());
    const { ctx } = context(`Bearer ${tokenIssuedAt(now() - 60)}`);

    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  test('a token issued after the revocation (e.g. after an unblock) still works', async () => {
    redis.accessTokensRevokedAt.mockResolvedValue(now() - 120);
    const { ctx } = context(`Bearer ${tokenIssuedAt(now() - 60)}`);

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  test('without Redis the check is skipped rather than locking everyone out', async () => {
    redis.accessTokensRevokedAt.mockRejectedValue(new Error('ECONNREFUSED'));
    const { ctx } = context(`Bearer ${tokenIssuedAt(now())}`);

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  test('a Redis that never answers does not stall the request', async () => {
    jest.useFakeTimers({ doNotFake: ['Date'] });
    try {
      redis.accessTokensRevokedAt.mockReturnValue(new Promise(() => undefined));
      const { ctx } = context(`Bearer ${tokenIssuedAt(now() - 60)}`);

      const outcome = guard.canActivate(ctx);
      await jest.advanceTimersByTimeAsync(300);

      await expect(outcome).resolves.toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  test('a missing or forged token is refused without asking Redis', async () => {
    await expect(guard.canActivate(context().ctx)).rejects.toBeInstanceOf(UnauthorizedException);
    const forged = jwt.sign({ sub: 'u1', role: 'OWNER' }, 'another-secret');
    await expect(guard.canActivate(context(`Bearer ${forged}`).ctx)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(redis.accessTokensRevokedAt).not.toHaveBeenCalled();
  });

  test('public routes need no token', async () => {
    isPublic = true;

    await expect(guard.canActivate(context().ctx)).resolves.toBe(true);
  });

  test('the catalog SSR key opens a protected route without a buyer token', async () => {
    ssrKey = 'ssr-key-at-least-16';
    const { ctx, request } = context();
    request.headers['x-catalog-ssr-key'] = ssrKey;

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(request.user).toBeUndefined();
  });

  test('a wrong catalog SSR key is refused', async () => {
    ssrKey = 'ssr-key-at-least-16';
    const { ctx, request } = context();
    request.headers['x-catalog-ssr-key'] = 'wrong-key-at-least-16';

    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
