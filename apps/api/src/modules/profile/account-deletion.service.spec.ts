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

/** A shop photo from sign-up: its address, and whose account shows it. */
interface PhotoRow {
  userId: string;
  url: string;
}

describe('AccountDeletionService — a buyer deletes their own account', () => {
  const PASSWORD = 'Secret123';
  let passwordHash: string;
  let users: Record<string, Row>;
  let orders: OrderRow[];
  let photos: PhotoRow[];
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
    shopPhoto: { deleteMany: jest.Mock; findMany: jest.Mock; count: jest.Mock };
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
    photos = [];
    const deleteMany = () => jest.fn().mockResolvedValue({ count: 0 });
    prisma = {
      $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma)),
      // SELECT deleted_at FROM users WHERE id = $1 FOR UPDATE
      $queryRaw: jest.fn(async (_sql: TemplateStringsArray, id: string) =>
        users[id] ? [{ deleted_at: users[id].deletedAt ?? null }] : [],
      ),
      user: {
        findUnique: jest.fn(async ({ where }) =>
          where.id ? (users[where.id] ?? null) : (Object.values(users).find((u) => u.email === where.email) ?? null),
        ),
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
      shopPhoto: {
        findMany: jest.fn(async ({ where }) => photos.filter((p) => p.userId === where.userId)),
        deleteMany: jest.fn(async ({ where }) => {
          photos = photos.filter((p) => p.userId !== where.userId);
        }),
        count: jest.fn(async ({ where }) => photos.filter((p) => p.url.includes(where.url.contains)).length),
      },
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
        registrationNote: null,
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

  describe('shop photos from sign-up', () => {
    const PHOTO = 'https://cdn.example/shop-photos/pending/1f0c-a.webp';
    const deletedFiles = () => storage.deleteFile.mock.calls.map(([key]) => key);

    test('go with the account, rows and files', async () => {
      users.b1 = buyer('b1');
      photos = [
        { userId: 'b1', url: PHOTO },
        { userId: 'b1', url: 'https://cdn.example/shop-photos/pending/1f0c-b.webp' },
      ];

      await service.deleteOwnAccount('b1', PASSWORD);

      expect(prisma.shopPhoto.deleteMany).toHaveBeenCalledWith({ where: { userId: 'b1' } });
      expect(deletedFiles()).toEqual(['shop-photos/pending/1f0c-a.webp', 'shop-photos/pending/1f0c-b.webp']);
    });

    test('go too when past orders keep the record', async () => {
      users.b1 = buyer('b1');
      orders = [order('b1', 'ZS-1')];
      photos = [{ userId: 'b1', url: PHOTO }];

      await service.deleteOwnAccount('b1', PASSWORD);

      expect(prisma.user.delete).not.toHaveBeenCalled();
      expect(photos).toEqual([]);
      expect(deletedFiles()).toEqual(['shop-photos/pending/1f0c-a.webp']);
    });

    // Sign-up stores whatever addresses the client sends: they must not become
    // a way to delete somebody else's files.
    test.each([
      ['a product picture', 'https://cdn.example/products/p1.jpg'],
      ['a path out of the sign-up folder', 'https://cdn.example/shop-photos/pending/../../products/p1.webp'],
      ['a deeper path', 'https://cdn.example/shop-photos/pending/x/p1.webp'],
      ['the folder itself', 'https://cdn.example/shop-photos/pending/'],
      ['another site', 'https://evil.example/shop-photos/pending/1f0c-a.webp'],
    ])('an address of %s deletes nothing', async (_what, url) => {
      users.b1 = buyer('b1');
      photos = [{ userId: 'b1', url }];

      await service.deleteOwnAccount('b1', PASSWORD);

      expect(prisma.user.delete).toHaveBeenCalled();
      expect(storage.deleteFile).not.toHaveBeenCalled();
    });

    test("another buyer's photo stays, however its address is written", async () => {
      users.b1 = buyer('b1');
      photos = [
        { userId: 'b2', url: PHOTO },
        { userId: 'b1', url: `${PHOTO}?x=1` },
      ];
      storage.keyFromUrl.mockImplementation((url: string) => url.replace('https://cdn.example/', '').split('?')[0]);

      await service.deleteOwnAccount('b1', PASSWORD);

      expect(storage.deleteFile).not.toHaveBeenCalled();
      expect(photos).toEqual([{ userId: 'b2', url: PHOTO }]);
    });

    test('a file that cannot be deleted does not undo the deletion', async () => {
      users.b1 = buyer('b1');
      photos = [{ userId: 'b1', url: PHOTO }];
      storage.deleteFile.mockRejectedValue(new Error('S3 is down'));

      await expect(service.deleteOwnAccount('b1', PASSWORD)).resolves.toEqual({ deleted: true, ordersKept: 0 });
      expect(sessions.endSessions).toHaveBeenCalledWith('b1');
    });
  });

  describe('cancelRegistration — an applicant who is not approved', () => {
    const EMAIL = 'shop@example.com';
    const applicant = (registrationStatus: string, extra: Row = {}): Row =>
      buyer('a1', { email: EMAIL, isBlocked: false, registrationStatus, ...extra });

    test.each(['PENDING', 'RESUBMIT_REQUIRED', 'REJECTED'])('%s: the account and its photos are deleted', async (status) => {
      users.a1 = applicant(status);
      photos = [{ userId: 'a1', url: 'https://cdn.example/shop-photos/pending/1f0c-a.webp' }];

      await expect(service.cancelRegistration(' Shop@Example.com ', PASSWORD)).resolves.toEqual({ status: 'CANCELLED' });

      expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: 'a1' } });
      expect(storage.deleteFile).toHaveBeenCalledWith('shop-photos/pending/1f0c-a.webp');
    });

    test('an approved account is not deleted without signing in', async () => {
      users.a1 = applicant('APPROVED');

      await refusedWith(service.cancelRegistration(EMAIL, PASSWORD), 400, 'CANCEL_NOT_ALLOWED');
      nothingErased();
    });

    test('a blocked account is refused', async () => {
      users.a1 = applicant('PENDING', { isBlocked: true });

      await refusedWith(service.cancelRegistration(EMAIL, PASSWORD), 403);
      nothingErased();
    });

    test('a wrong password, an unknown email, staff and a deleted account get the same answer', async () => {
      users.a1 = applicant('PENDING');
      const wrongPassword = await refusedWith(service.cancelRegistration(EMAIL, 'nope'), 401);
      const unknownEmail = await refusedWith(service.cancelRegistration('nobody@example.com', PASSWORD), 401);
      users.a1 = applicant('PENDING', { role: 'MANAGER' });
      const staff = await refusedWith(service.cancelRegistration(EMAIL, PASSWORD), 401);
      users.a1 = applicant('PENDING', { deletedAt: new Date() });
      const deleted = await refusedWith(service.cancelRegistration(EMAIL, PASSWORD), 401);

      expect(unknownEmail).toEqual(wrongPassword);
      expect(staff).toEqual(wrongPassword);
      expect(deleted).toEqual(wrongPassword);
      nothingErased();
    });

    test('shares the login limit, so it gives no extra guesses at a password', async () => {
      users.a1 = applicant('PENDING');
      redis.checkRateLimit.mockResolvedValue({ allowed: false, remaining: 0, retryAfter: 60 });

      await refusedWith(service.cancelRegistration('Shop@Example.com', PASSWORD), 429);

      expect(redis.checkRateLimit).toHaveBeenCalledWith('rate:login:shop@example.com', 5, 300);
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
      nothingErased();
    });

    test('is refused while the limit cannot be checked', async () => {
      users.a1 = applicant('PENDING');
      redis.checkRateLimit.mockRejectedValue(new Error('ECONNREFUSED'));

      await expect(service.cancelRegistration(EMAIL, PASSWORD)).rejects.toBeInstanceOf(ServiceUnavailableException);
      nothingErased();
    });

    // Staff can send an approved buyer back to review, orders and all.
    test('orders in progress refuse it here as well', async () => {
      users.a1 = applicant('REJECTED');
      orders = [order('a1', 'ZS-4', { status: 'SHIPPED' })];

      const body = await refusedWith(service.cancelRegistration(EMAIL, PASSWORD), 409, 'ACTIVE_ORDERS');

      expect(body.orders).toEqual(['ZS-4']);
      nothingErased();
    });
  });
});
