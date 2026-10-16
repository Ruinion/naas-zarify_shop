import { StaffScopeService, regionOf } from './staff-scope.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('StaffScopeService — which countries a staff account works with', () => {
  let prisma: { user: { findUnique: jest.Mock; findMany: jest.Mock }; order: { findFirst: jest.Mock } };
  let scope: StaffScopeService;

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
      order: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    scope = new StaffScopeService(prisma as unknown as PrismaService);
  });

  describe('scopeOf', () => {
    test('the owner sees every country without a lookup', async () => {
      await expect(scope.scopeOf({ sub: 'o', role: 'OWNER' })).resolves.toEqual({ kind: 'all' });
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    test('a manager gets the countries the owner gave them, read fresh from the database', async () => {
      prisma.user.findUnique.mockResolvedValue({ managedCountries: ['BY'], isBlocked: false });

      await expect(scope.scopeOf({ sub: 'm', role: 'MANAGER' })).resolves.toEqual({
        kind: 'countries',
        countries: ['BY'],
      });
    });

    test.each([
      ['a blocked manager', { sub: 'm', role: 'MANAGER' }, { managedCountries: ['RU'], isBlocked: true }],
      ['a deleted manager', { sub: 'm', role: 'MANAGER' }, null],
      ['a buyer', { sub: 'b', role: 'BUYER' }, null],
    ])('%s sees nothing', async (_label, actor, row) => {
      prisma.user.findUnique.mockResolvedValue(row);

      await expect(scope.scopeOf(actor)).resolves.toEqual({ kind: 'countries', countries: [] });
    });
  });

  describe('covers', () => {
    test('an unassigned country belongs to the owner alone', () => {
      expect(scope.covers({ kind: 'all' }, null)).toBe(true);
      expect(scope.covers({ kind: 'countries', countries: ['RU'] }, null)).toBe(false);
    });

    test('a manager covers exactly their countries', () => {
      const ru = { kind: 'countries' as const, countries: ['RU' as const] };
      expect(scope.covers(ru, 'RU')).toBe(true);
      expect(scope.covers(ru, 'BY')).toBe(false);
    });
  });

  test('orders are filtered by delivery country for managers only', () => {
    expect(scope.orderWhere({ kind: 'all' })).toEqual({});
    expect(scope.orderWhere({ kind: 'countries', countries: ['TR'] })).toEqual({ country: { in: ['TR'] } });
  });

  test('a manager with no countries matches no buyers', () => {
    const where = scope.regionWhere({ kind: 'countries', countries: [] });
    expect(where).toEqual(
      expect.objectContaining({ role: 'BUYER', OR: expect.arrayContaining([{ country: { in: [] } }]) }),
    );
  });

  describe('canSeeBuyer', () => {
    const by = { kind: 'countries' as const, countries: ['BY' as const] };

    test('a buyer of the region is visible without looking at orders', async () => {
      prisma.user.findUnique.mockResolvedValue({ country: 'BY', addresses: [] });

      await expect(scope.canSeeBuyer(by, 'b')).resolves.toBe(true);
      expect(prisma.order.findFirst).not.toHaveBeenCalled();
    });

    test('a buyer of another region is visible through an order delivered to the region', async () => {
      prisma.user.findUnique.mockResolvedValue({ country: 'RU', addresses: [] });
      prisma.order.findFirst.mockResolvedValue({ id: 'o1' });

      await expect(scope.canSeeBuyer(by, 'b')).resolves.toBe(true);
      expect(prisma.order.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'b', country: { in: ['BY'] } } }),
      );
    });

    test('a buyer of another region without such orders is hidden', async () => {
      prisma.user.findUnique.mockResolvedValue({ country: 'RU', addresses: [] });

      await expect(scope.canSeeBuyer(by, 'b')).resolves.toBe(false);
    });
  });

  describe('staffIdsFor', () => {
    test("a country's managers and every owner hear about it, blocked staff do not", async () => {
      prisma.user.findMany.mockResolvedValue([{ id: 'o' }, { id: 'm' }]);

      await expect(scope.staffIdsFor('RU')).resolves.toEqual(['o', 'm']);
      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            isBlocked: false,
            OR: [{ role: 'OWNER' }, { role: 'MANAGER', managedCountries: { has: 'RU' } }],
          },
        }),
      );
    });

    test('an unassigned buyer reaches the owners only', async () => {
      await scope.staffIdsFor(null);

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { isBlocked: false, OR: [{ role: 'OWNER' }] } }),
      );
    });
  });

  describe('regionOf', () => {
    test('the sign-up country wins over the primary address', () => {
      expect(regionOf({ country: 'BY', addresses: [{ country: 'RU' }] })).toBe('BY');
    });

    test('older accounts fall back to the primary address', () => {
      expect(regionOf({ country: null, addresses: [{ country: 'TR' }] })).toBe('TR');
    });

    test('neither = unassigned', () => {
      expect(regionOf({ country: null, addresses: [] })).toBeNull();
      expect(regionOf(null)).toBeNull();
    });
  });
});
