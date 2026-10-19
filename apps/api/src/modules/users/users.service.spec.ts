import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { UsersService } from './users.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { RedisService } from '../redis/redis.service';
import type { StaffScopeService } from '../access/staff-scope.service';
import type { ChatSessions } from '../chat/chat-sessions';
import type { JwtUser } from '../auth/decorators/current-user.decorator';

type Role = 'BUYER' | 'MANAGER' | 'OWNER';

describe('UsersService', () => {
  const users: Record<string, { id: string; role: Role; isBlocked: boolean }> = {
    buyer: { id: 'buyer', role: 'BUYER', isBlocked: false },
    // A buyer of a country the managers below do not work with.
    foreignBuyer: { id: 'foreignBuyer', role: 'BUYER', isBlocked: false },
    // A buyer of another country with an order delivered to the managers' country.
    orderBuyer: { id: 'orderBuyer', role: 'BUYER', isBlocked: false },
    manager: { id: 'manager', role: 'MANAGER', isBlocked: false },
    manager2: { id: 'manager2', role: 'MANAGER', isBlocked: false },
    owner: { id: 'owner', role: 'OWNER', isBlocked: false },
  };
  let prisma: {
    user: { findUnique: jest.Mock; update: jest.Mock };
    address: { findUnique: jest.Mock; update: jest.Mock };
    cartItem: { findMany: jest.Mock };
    order: { findMany: jest.Mock };
  };
  let redis: { deleteAllRefreshTokens: jest.Mock; revokeAccessTokens: jest.Mock };
  let scope: { scopeOf: jest.Mock; canSeeBuyer: jest.Mock; coversBuyerRegion: jest.Mock; orderWhere: jest.Mock };
  let sessions: { endSessions: jest.Mock; applyCountries: jest.Mock };
  let service: UsersService;

  const actor = (id: string): JwtUser => ({ sub: id, email: `${id}@test`, role: users[id].role });

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(({ where }) => Promise.resolve(users[where.id] ?? null)),
        update: jest.fn(({ where, data }) => Promise.resolve({ id: where.id, isBlocked: data.isBlocked ?? false })),
      },
      address: {
        findUnique: jest.fn(({ where }) =>
          Promise.resolve(
            where.id === 'foreignAddress' ? { user: users.foreignBuyer }
              : where.id === 'orderBuyerAddress' ? { user: users.orderBuyer }
                : null,
          ),
        ),
        update: jest.fn().mockResolvedValue(undefined),
      },
      cartItem: { findMany: jest.fn().mockResolvedValue([]) },
      order: { findMany: jest.fn().mockResolvedValue([]) },
    };
    redis = {
      deleteAllRefreshTokens: jest.fn().mockResolvedValue(undefined),
      revokeAccessTokens: jest.fn().mockResolvedValue(undefined),
    };
    // Managers work with Russia; foreignBuyer lives elsewhere.
    scope = {
      scopeOf: jest.fn(async (a: JwtUser) =>
        a.role === 'OWNER' ? { kind: 'all' } : { kind: 'countries', countries: ['RU'] },
      ),
      canSeeBuyer: jest.fn(async (s: { kind: string }, id: string) => s.kind === 'all' || id !== 'foreignBuyer'),
      // Region only: orderBuyer is visible through an order, not of the region.
      coversBuyerRegion: jest.fn(
        async (s: { kind: string }, id: string) => s.kind === 'all' || !['foreignBuyer', 'orderBuyer'].includes(id),
      ),
      orderWhere: jest.fn((s: { kind: string }) => (s.kind === 'all' ? {} : { country: { in: ['RU'] } })),
    };
    sessions = { endSessions: jest.fn(), applyCountries: jest.fn() };
    service = new UsersService(
      prisma as unknown as PrismaService,
      redis as unknown as RedisService,
      scope as unknown as StaffScopeService,
      sessions as unknown as ChatSessions,
    );
  });

  describe('who may block or reset whom', () => {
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

    test('blocking ends every session of the blocked user, chat sockets included', async () => {
      await service.setBlocked(actor('manager'), 'buyer', { isBlocked: true });

      expect(redis.deleteAllRefreshTokens).toHaveBeenCalledWith('buyer');
      expect(redis.revokeAccessTokens).toHaveBeenCalledWith('buyer');
      expect(sessions.endSessions).toHaveBeenCalledWith('buyer');
    });

    test('unblocking leaves sessions alone', async () => {
      await service.setBlocked(actor('manager'), 'buyer', { isBlocked: false });

      expect(redis.deleteAllRefreshTokens).not.toHaveBeenCalled();
      expect(sessions.endSessions).not.toHaveBeenCalled();
    });

    test('a password reset ends every session and hands the temporary password back once', async () => {
      const res = await service.resetPassword(actor('owner'), 'manager');

      expect(redis.deleteAllRefreshTokens).toHaveBeenCalledWith('manager');
      expect(sessions.endSessions).toHaveBeenCalledWith('manager');
      expect(res.message).toMatch(/Temporary password set: [0-9a-f]{12}$/);
    });

    test('an unknown user is a 404, not a 403', async () => {
      await expect(service.setBlocked(actor('owner'), 'ghost', { isBlocked: true })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('regional managers', () => {
    test('a manager cannot block or reset a buyer of another country', async () => {
      await expect(
        service.setBlocked(actor('manager'), 'foreignBuyer', { isBlocked: true }),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.resetPassword(actor('manager'), 'foreignBuyer')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    test('the owner acts on buyers of every country', async () => {
      await expect(
        service.setBlocked(actor('owner'), 'foreignBuyer', { isBlocked: true }),
      ).resolves.toEqual(expect.objectContaining({ isBlocked: true }));
    });

    test.each(['getUserCart', 'getUserOrders', 'getUserDetail'] as const)(
      '%s of a buyer of another country is not found',
      async (method) => {
        await expect(service[method](actor('manager'), 'foreignBuyer')).rejects.toBeInstanceOf(
          NotFoundException,
        );
      },
    );

    test('a manager cannot open another staff account', async () => {
      await expect(service.getUserCart(actor('manager'), 'manager2')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    test("a manager sees only the orders of their countries in a buyer's history", async () => {
      await service.getUserOrders(actor('manager'), 'buyer');

      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'buyer', country: { in: ['RU'] } } }),
      );
    });

    test('a buyer seen only through an order can be opened but not changed', async () => {
      await expect(service.getUserCart(actor('manager'), 'orderBuyer')).resolves.toEqual([]);
      await expect(
        service.setBlocked(actor('manager'), 'orderBuyer', { isBlocked: true }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.resetPassword(actor('manager'), 'orderBuyer')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(
        service.setAddressCoordinates(actor('manager'), 'orderBuyerAddress', 1, 2),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(prisma.address.update).not.toHaveBeenCalled();
    });

    test("a manager cannot move the pin of a foreign buyer's address", async () => {
      await expect(
        service.setAddressCoordinates(actor('manager'), 'foreignAddress', 1, 2),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.address.update).not.toHaveBeenCalled();
    });
  });
});
