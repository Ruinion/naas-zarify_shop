import { HttpException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AccountDeletionService } from './account-deletion.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { RedisService } from '../redis/redis.service';
import type { StorageService } from '../storage/storage.service';
import type { ChatSessions } from '../chat/chat-sessions';

type Row = Record<string, unknown>;

interface OrderRow {
  userId: string;
  orderNumber: string;
  status: string;
  depositAmount: string;
  finalTotal: string | null;
  paidAmount: string;
  payments: Array<{ id: string }>;
}

describe('AccountDeletionService — a buyer deletes their own account', () => {
  const PASSWORD = 'Secret123';
  let passwordHash: string;
  let users: Record<string, Row>;
  let orders: OrderRow[];
  let prisma: {
    $transaction: jest.Mock;
    $queryRaw: jest.Mock;
    user: { findUnique: jest.Mock; update: jest.Mock; delete: jest.Mock };
    order: { findMany: jest.Mock };
    chatMessage: { deleteMany: jest.Mock };
    notification: { deleteMany: jest.Mock };
    cartItem: { deleteMany: jest.Mock };
    refreshToken: { deleteMany: jest.Mock };
    address: { deleteMany: jest.Mock };
  };
  let redis: { checkRateLimit: jest.Mock; deleteAllRefreshTokens: jest.Mock; revokeAccessTokens: jest.Mock };
  let storage: { deleteFile: jest.Mock; keyFromUrl: jest.Mock };
  let sessions: { endSessions: jest.Mock; applyCountries: jest.Mock };
  let service: AccountDeletionService;

  beforeAll(async () => {
    passwordHash = await bcrypt.hash(PASSWORD, 4);
  });

  const buyer = (id: string, extra: Row = {}): Row => ({
    id, role: 'BUYER', password: passwordHash, accountType: 'INDIVIDUAL', deletedAt: null, ...extra,
  });

  /** A settled order by default: delivered and paid in full. */
  const order = (userId: string, orderNumber: string, extra: Partial<OrderRow> = {}): OrderRow => ({
    userId, orderNumber, status: 'DELIVERED',
    depositAmount: '500', finalTotal: '10000', paidAmount: '10000', payments: [],
    ...extra,
  });

  /** Expects the refusal's HTTP status and API `code` (the body the clients read). */
  const refusedWith = async (promise: Promise<unknown>, status: number, code?: string) => {
    const err = await promise.then(() => null, (e: unknown) => e);
    expect(err).toBeInstanceOf(HttpException);
    expect((err as HttpException).getStatus()).toBe(status);
    if (code) expect((err as HttpException).getResponse()).toEqual(expect.objectContaining({ code }));
    return (err as HttpException).getResponse() as Row;
  };

  const nothingErased = () => {
    expect(prisma.chatMessage.deleteMany).not.toHaveBeenCalled();
    expect(prisma.address.deleteMany).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.user.delete).not.toHaveBeenCalled();
  };

  beforeEach(() => {
    users = {};
    orders = [];
    const deleteMany = () => jest.fn().mockResolvedValue({ count: 0 });
    prisma = {
      $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma)),
      // SELECT deleted_at FROM users WHERE id = $1 FOR UPDATE
      $queryRaw: jest.fn(async (_sql: TemplateStringsArray, id: string) =>
        users[id] ? [{ deleted_at: users[id].deletedAt ?? null }] : [],
      ),
      user: {
        findUnique: jest.fn(async ({ where }) => users[where.id] ?? null),
        update: jest.fn(async ({ where, data }) => ({ ...users[where.id], ...data })),
        delete: jest.fn(async ({ where }) => users[where.id]),
      },
      order: {
        findMany: jest.fn(async ({ where }) => orders.filter((o) => o.userId === where.userId)),
      },
      chatMessage: { deleteMany: deleteMany() },
      notification: { deleteMany: deleteMany() },
      cartItem: { deleteMany: deleteMany() },
      refreshToken: { deleteMany: deleteMany() },
      address: { deleteMany: deleteMany() },
    };
    redis = {
      checkRateLimit: jest.fn().mockResolvedValue({ allowed: true, remaining: 4, retryAfter: 0 }),
      deleteAllRefreshTokens: jest.fn().mockResolvedValue(undefined),
      revokeAccessTokens: jest.fn().mockResolvedValue(undefined),
    };
    sessions = { endSessions: jest.fn(), applyCountries: jest.fn() };
    storage = {
      deleteFile: jest.fn(async () => undefined),
      keyFromUrl: jest.fn((url: string) => (url?.includes('cdn.example') ? url.replace('https://cdn.example/', '') : null)),
    };
    service = new AccountDeletionService(
      prisma as unknown as PrismaService,
      redis as unknown as RedisService,
      storage as unknown as StorageService,
      sessions as unknown as ChatSessions,
    );
  });

  test('an account without orders is removed outright, with everything personal', async () => {
    users.b1 = buyer('b1');

    await expect(service.deleteOwnAccount('b1', PASSWORD)).resolves.toEqual({ deleted: true, ordersKept: 0 });

    expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: 'b1' } });
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.chatMessage.deleteMany).toHaveBeenCalledWith({
      where: { OR: [{ buyerId: 'b1' }, { senderId: 'b1' }] },
    });
    for (const table of [prisma.notification, prisma.cartItem, prisma.refreshToken, prisma.address]) {
      expect(table.deleteMany).toHaveBeenCalledWith({ where: { userId: 'b1' } });
    }
  });

  test('deletes the profile picture from storage after the account is erased', async () => {
    users.b1 = buyer('b1', { avatarUrl: 'https://cdn.example/avatars/me.webp' });

    await service.deleteOwnAccount('b1', PASSWORD);

    expect(storage.keyFromUrl).toHaveBeenCalledWith('https://cdn.example/avatars/me.webp');
    expect(storage.deleteFile).toHaveBeenCalledWith('avatars/me.webp');
  });

  test("the managers' notifications quoting the buyer go too", async () => {
    users.b1 = buyer('b1');

    await service.deleteOwnAccount('b1', PASSWORD);

    expect(prisma.notification.deleteMany).toHaveBeenCalledWith({
      where: {
        type: 'new_message',
        OR: [
          { metadata: { path: ['buyerId'], equals: 'b1' } },
          { metadata: { path: ['senderId'], equals: 'b1' } },
        ],
      },
    });
  });

  test('every session ends at once: access and refresh tokens, live chat sockets', async () => {
    users.b1 = buyer('b1');

    await service.deleteOwnAccount('b1', PASSWORD);

    expect(redis.revokeAccessTokens).toHaveBeenCalledWith('b1');
    expect(redis.deleteAllRefreshTokens).toHaveBeenCalledWith('b1');
    expect(sessions.endSessions).toHaveBeenCalledWith('b1');
  });

  test('with past orders the record stays for accounting, its personal data erased', async () => {
    users.b1 = buyer('b1');
    orders = [order('b1', 'ZS-1'), order('b1', 'ZS-2', { status: 'CANCELLED', paidAmount: '0' })];

    await expect(service.deleteOwnAccount('b1', PASSWORD)).resolves.toEqual({ deleted: true, ordersKept: 2 });

    expect(prisma.user.delete).not.toHaveBeenCalled();
    const { data } = prisma.user.update.mock.calls[0][0];
    expect(data).toEqual(
      expect.objectContaining({
        email: 'deleted-b1@deleted.invalid',
        fullName: null,
        firstName: null,
        lastName: null,
        phone: null,
        country: null,
        companyName: null,
        inn: null,
        isBlocked: true,
        deletedAt: expect.any(Date),
      }),
    );
    // The old password no longer signs in.
    await expect(bcrypt.compare(PASSWORD, data.password)).resolves.toBe(false);
    expect(prisma.address.deleteMany).toHaveBeenCalledWith({ where: { userId: 'b1' } });
  });

  test('a business keeps its requisites and their register check with its orders', async () => {
    users.c1 = buyer('c1', { accountType: 'LEGAL' });
    orders = [order('c1', 'ZS-3')];

    await service.deleteOwnAccount('c1', PASSWORD);

    const { data } = prisma.user.update.mock.calls[0][0];
    for (const kept of ['companyName', 'legalName', 'inn', 'kpp', 'ogrn', 'legalAddress', 'companyVerifiedAt']) {
      expect(data).not.toHaveProperty(kept);
    }
    expect(data).toEqual(expect.objectContaining({ fullName: null, phone: null, email: 'deleted-c1@deleted.invalid' }));
  });

  test('orders in progress refuse the deletion and are listed', async () => {
    users.b1 = buyer('b1');
    orders = [
      order('b1', 'ZS-1'),
      order('b1', 'ZS-4', { status: 'SHIPPED' }),
      order('b1', 'ZS-5', { status: 'NEW', finalTotal: null, paidAmount: '0' }),
    ];

    const body = await refusedWith(service.deleteOwnAccount('b1', PASSWORD), 409, 'ACTIVE_ORDERS');

    expect(body.orders).toEqual(['ZS-4', 'ZS-5']);
    nothingErased();
    expect(sessions.endSessions).not.toHaveBeenCalled();
  });

  test('a delivered order with a balance still owed refuses the deletion', async () => {
    users.b1 = buyer('b1');
    orders = [order('b1', 'ZS-6', { paidAmount: '500' })];

    const body = await refusedWith(service.deleteOwnAccount('b1', PASSWORD), 409, 'ACTIVE_ORDERS');

    expect(body.orders).toEqual(['ZS-6']);
    nothingErased();
  });

  test('a payment that may still succeed refuses the deletion', async () => {
    users.b1 = buyer('b1');
    orders = [order('b1', 'ZS-7', { status: 'CANCELLED', paidAmount: '0', payments: [{ id: 'p1' }] })];

    await refusedWith(service.deleteOwnAccount('b1', PASSWORD), 409, 'ACTIVE_ORDERS');
    nothingErased();
  });

  test('money the shop owes the buyer does not hold the account hostage', async () => {
    users.b1 = buyer('b1');
    // Cancelled after the deposit (refund review) and delivered with an overpayment.
    orders = [
      order('b1', 'ZS-8', { status: 'CANCELLED', paidAmount: '500' }),
      order('b1', 'ZS-9', { paidAmount: '10500' }),
    ];

    await expect(service.deleteOwnAccount('b1', PASSWORD)).resolves.toEqual({ deleted: true, ordersKept: 2 });
  });

  test('a wrong password changes nothing, and is a 400 (a 401 would trigger a session refresh)', async () => {
    users.b1 = buyer('b1');

    await refusedWith(service.deleteOwnAccount('b1', 'nope'), 400, 'WRONG_PASSWORD');
    nothingErased();
  });

  test.each(['MANAGER', 'OWNER'])('a %s account is not deleted this way', async (role) => {
    users.s1 = buyer('s1', { role });

    await refusedWith(service.deleteOwnAccount('s1', PASSWORD), 403, 'STAFF_ACCOUNT');
    nothingErased();
  });

  test('too many attempts are cut off before the password is checked', async () => {
    users.b1 = buyer('b1');
    redis.checkRateLimit.mockResolvedValue({ allowed: false, remaining: 0, retryAfter: 600 });

    await refusedWith(service.deleteOwnAccount('b1', PASSWORD), 429);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    nothingErased();
  });

  test('without its rate limit the deletion is refused (fails closed)', async () => {
    users.b1 = buyer('b1');
    redis.checkRateLimit.mockRejectedValue(new Error('ECONNREFUSED'));

    await expect(service.deleteOwnAccount('b1', PASSWORD)).rejects.toBeInstanceOf(ServiceUnavailableException);
    nothingErased();
  });

  test('an account already deleted is not found', async () => {
    users.b1 = buyer('b1', { deletedAt: new Date() });

    await expect(service.deleteOwnAccount('b1', PASSWORD)).rejects.toBeInstanceOf(NotFoundException);
    nothingErased();
  });

  test('an account deleted while this request waited for the lock is not found', async () => {
    users.b1 = buyer('b1');
    prisma.$queryRaw.mockResolvedValueOnce([]);

    await expect(service.deleteOwnAccount('b1', PASSWORD)).rejects.toBeInstanceOf(NotFoundException);
    nothingErased();
  });

  test('a Redis failure after the deletion does not undo it', async () => {
    users.b1 = buyer('b1');
    redis.revokeAccessTokens.mockRejectedValue(new Error('ECONNREFUSED'));

    await expect(service.deleteOwnAccount('b1', PASSWORD)).resolves.toEqual({ deleted: true, ordersKept: 0 });
    expect(sessions.endSessions).toHaveBeenCalledWith('b1');
  });
});
