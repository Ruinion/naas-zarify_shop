import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { UsersService } from './users.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { RedisService } from '../redis/redis.service';
import type { JwtUser } from '../auth/decorators/current-user.decorator';

type Role = 'BUYER' | 'MANAGER' | 'OWNER';

describe('UsersService — who may block or reset whom', () => {
  const users: Record<string, { id: string; role: Role; isBlocked: boolean }> = {
    buyer: { id: 'buyer', role: 'BUYER', isBlocked: false },
    manager: { id: 'manager', role: 'MANAGER', isBlocked: false },
    manager2: { id: 'manager2', role: 'MANAGER', isBlocked: false },
    owner: { id: 'owner', role: 'OWNER', isBlocked: false },
  };
  let prisma: { user: { findUnique: jest.Mock; update: jest.Mock } };
  let redis: { deleteAllRefreshTokens: jest.Mock };
  let service: UsersService;

  const actor = (id: string): JwtUser => ({ sub: id, email: `${id}@test`, role: users[id].role });

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(({ where }) => Promise.resolve(users[where.id] ?? null)),
        update: jest.fn(({ where, data }) => Promise.resolve({ id: where.id, isBlocked: data.isBlocked ?? false })),
      },
    };
    redis = { deleteAllRefreshTokens: jest.fn().mockResolvedValue(undefined) };
    service = new UsersService(prisma as unknown as PrismaService, redis as unknown as RedisService);
  });

  test.each([
    ['manager', 'buyer'],
    ['owner', 'buyer'],
    ['owner', 'manager'],
  ])('%s may block %s', async (who, target) => {
    await expect(service.setBlocked(actor(who), target, { isBlocked: true })).resolves.toEqual(
      expect.objectContaining({ id: target, isBlocked: true }),
    );
  });

  test.each([
    ['manager', 'owner'],
    ['manager', 'manager2'],
    ['manager', 'manager'],
    ['owner', 'owner'],
  ])('%s may not block %s', async (who, target) => {
    await expect(service.setBlocked(actor(who), target, { isBlocked: true })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  test.each([
    ['manager', 'owner'],
    ['manager', 'manager2'],
    ['owner', 'owner'],
  ])('%s may not reset the password of %s', async (who, target) => {
    await expect(service.resetPassword(actor(who), target)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  test('blocking ends every session of the blocked user', async () => {
    await service.setBlocked(actor('manager'), 'buyer', { isBlocked: true });

    expect(redis.deleteAllRefreshTokens).toHaveBeenCalledWith('buyer');
  });

  test('unblocking leaves sessions alone', async () => {
    await service.setBlocked(actor('manager'), 'buyer', { isBlocked: false });

    expect(redis.deleteAllRefreshTokens).not.toHaveBeenCalled();
  });

  test('a password reset ends every session and hands the temporary password back once', async () => {
    const res = await service.resetPassword(actor('owner'), 'manager');

    expect(redis.deleteAllRefreshTokens).toHaveBeenCalledWith('manager');
    expect(res.message).toMatch(/Temporary password set: [0-9a-f]{12}$/);
  });

  test('an unknown user is a 404, not a 403', async () => {
    await expect(service.setBlocked(actor('owner'), 'ghost', { isBlocked: true })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
