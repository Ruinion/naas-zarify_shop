import { BadRequestException, ForbiddenException, HttpException, NotFoundException } from '@nestjs/common';
import { ChatService, MAX_MESSAGE_LENGTH, SHOP_NAME } from './chat.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { NotificationsService } from '../notifications/notifications.service';
import type { StaffScope, StaffScopeService } from '../access/staff-scope.service';
import type { RedisService } from '../redis/redis.service';

type Row = Record<string, unknown>;

const BUYER = { sub: 'buyer-ru', role: 'BUYER' };
const MANAGER_RU = { sub: 'manager-ru', role: 'MANAGER' };
const MANAGER_BY = { sub: 'manager-by', role: 'MANAGER' };
const OWNER = { sub: 'owner', role: 'OWNER' };

const users: Record<string, Row> = {
  'buyer-ru': { role: 'BUYER', country: 'RU', addresses: [], fullName: 'Пётр', companyName: null, email: 'p@x' },
  'buyer-none': { role: 'BUYER', country: null, addresses: [], fullName: null, companyName: null, email: 'n@x' },
  'buyer-blocked': { role: 'BUYER', country: 'RU', addresses: [], isBlocked: true, fullName: null, companyName: null, email: 'b@x' },
  'manager-ru': { role: 'MANAGER', country: null, addresses: [], fullName: 'Анна', companyName: null, email: 'a@x' },
};

const scopes: Record<string, StaffScope> = {
  'manager-ru': { kind: 'countries', countries: ['RU'] },
  'manager-by': { kind: 'countries', countries: ['BY'] },
  owner: { kind: 'all' },
};

describe('ChatService — regional conversations', () => {
  let created: Row[];
  let prisma: {
    user: { findUnique: jest.Mock; findMany: jest.Mock };
    chatMessage: Record<string, jest.Mock>;
  };
  let notifications: { create: jest.Mock };
  let scope: Record<string, jest.Mock>;
  let redis: { checkRateLimit: jest.Mock };
  let service: ChatService;

  beforeEach(() => {
    created = [];
    prisma = {
      user: {
        findUnique: jest.fn(async ({ where }) => users[where.id] ?? null),
        findMany: jest.fn(async ({ where }) =>
          (where.id.in as string[]).filter((id) => users[id]).map((id) => ({ id, ...users[id] })),
        ),
      },
      chatMessage: {
        create: jest.fn(async ({ data }) => {
          const row = { id: `msg-${created.length + 1}`, isRead: false, createdAt: new Date(), sender: users[data.senderId], ...data };
          created = [...created, row];
          return row;
        }),
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        groupBy: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    notifications = { create: jest.fn().mockResolvedValue(undefined) };
    scope = {
      scopeOf: jest.fn(async (a: { sub: string }) => scopes[a.sub] ?? { kind: 'countries', countries: [] }),
      covers: jest.fn((s: StaffScope, c: string | null) =>
        s.kind === 'all' ? true : c != null && (s.countries as string[]).includes(c),
      ),
      buyerRegion: jest.fn(async (id: string) => (users[id]?.country as string | null) ?? null),
      regionWhere: jest.fn(() => ({ role: 'BUYER' })),
      staffIdsFor: jest.fn(async (c: string | null) => (c === 'RU' ? ['owner', 'manager-ru'] : ['owner'])),
    };
    redis = { checkRateLimit: jest.fn().mockResolvedValue({ allowed: true, remaining: 29, retryAfter: 0 }) };
    service = new ChatService(
      prisma as unknown as PrismaService,
      notifications as unknown as NotificationsService,
      scope as unknown as StaffScopeService,
      redis as unknown as RedisService,
    );
  });

  describe('a buyer writes to the shop', () => {
    test('the message joins their own conversation, whatever partner an older app names', async () => {
      const sent = await service.send(BUYER, 'some-old-manager-id', '  Здравствуйте  ');

      expect(prisma.chatMessage.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { senderId: 'buyer-ru', buyerId: 'buyer-ru', receiverId: null, text: 'Здравствуйте' },
        }),
      );
      expect(sent).toEqual(expect.objectContaining({ buyerId: 'buyer-ru', region: 'RU' }));
      expect(sent.message).toEqual(expect.objectContaining({ fromStaff: false, receiverId: null }));
    });

    test("every manager of the buyer's region and the owner are notified", async () => {
      await service.send(BUYER, 'support', 'Вопрос по заказу');

      expect(scope.staffIdsFor).toHaveBeenCalledWith('RU');
      expect(notifications.create.mock.calls.map(([id]) => id)).toEqual(['owner', 'manager-ru']);
      expect(notifications.create).toHaveBeenCalledWith(
        'manager-ru',
        expect.objectContaining({ type: 'new_message', body: 'Пётр: Вопрос по заказу' }),
      );
    });

    test('a failed notification does not lose the message', async () => {
      notifications.create.mockRejectedValue(new Error('push down'));

      await expect(service.send(BUYER, 'support', 'Привет')).resolves.toEqual(
        expect.objectContaining({ buyerId: 'buyer-ru' }),
      );
    });

    test('a blocked buyer can neither write nor read', async () => {
      const blocked = { sub: 'buyer-blocked', role: 'BUYER' };

      await expect(service.send(blocked, 'support', 'hi')).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.history(blocked, 'support')).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.isActive('buyer-blocked')).resolves.toBe(false);
      await expect(service.isActive('buyer-ru')).resolves.toBe(true);
      expect(prisma.chatMessage.create).not.toHaveBeenCalled();
    });

    test('a flood of messages is cut off before it reaches the managers', async () => {
      redis.checkRateLimit.mockResolvedValue({ allowed: false, remaining: 0, retryAfter: 40 });

      const refused = service.send(BUYER, 'support', 'spam');

      await expect(refused).rejects.toBeInstanceOf(HttpException);
      await expect(refused).rejects.toMatchObject({ status: 429 });
      expect(prisma.chatMessage.create).not.toHaveBeenCalled();
      expect(notifications.create).not.toHaveBeenCalled();
    });

    test('a Redis outage does not stop the chat', async () => {
      redis.checkRateLimit.mockRejectedValue(new Error('ECONNREFUSED'));

      await expect(service.send(BUYER, 'support', 'Привет')).resolves.toEqual(
        expect.objectContaining({ buyerId: 'buyer-ru' }),
      );
    });

    test.each([
      ['empty', '   '],
      ['too long', 'я'.repeat(MAX_MESSAGE_LENGTH + 1)],
      ['not text', 42],
    ])('a %s message is refused', async (_label, text) => {
      await expect(service.send(BUYER, 'support', text)).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.chatMessage.create).not.toHaveBeenCalled();
    });
  });

  describe('staff answer buyers of their countries', () => {
    test('a manager of the region answers; the message is addressed to the buyer', async () => {
      const sent = await service.send(MANAGER_RU, 'buyer-ru', 'Добрый день');

      expect(prisma.chatMessage.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { senderId: 'manager-ru', buyerId: 'buyer-ru', receiverId: 'buyer-ru', text: 'Добрый день' },
        }),
      );
      expect(sent.message).toEqual(expect.objectContaining({ fromStaff: true, senderName: 'Анна' }));
      expect(notifications.create).toHaveBeenCalledWith(
        'buyer-ru',
        expect.objectContaining({ body: 'Анна: Добрый день' }),
      );
    });

    test('a manager of another country cannot open or write to the conversation', async () => {
      await expect(service.send(MANAGER_BY, 'buyer-ru', 'x')).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.history(MANAGER_BY, 'buyer-ru')).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.chatMessage.create).not.toHaveBeenCalled();
    });

    test('a buyer without a region is the owner’s alone', async () => {
      await expect(service.send(MANAGER_RU, 'buyer-none', 'x')).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.send(OWNER, 'buyer-none', 'x')).resolves.toEqual(
        expect.objectContaining({ buyerId: 'buyer-none', region: null }),
      );
    });

    test('staff cannot open a conversation with another staff account', async () => {
      await expect(service.send(OWNER, 'manager-ru', 'x')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('reading', () => {
    test('a buyer reading marks the shop’s messages to them as read', async () => {
      await service.history(BUYER, 'support');

      expect(prisma.chatMessage.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { buyerId: 'buyer-ru' }, take: 50 }),
      );
      expect(prisma.chatMessage.updateMany).toHaveBeenCalledWith({
        where: { buyerId: 'buyer-ru', receiverId: 'buyer-ru', isRead: false },
        data: { isRead: true },
      });
    });

    test('staff reading marks the buyer’s messages as read for every manager', async () => {
      await service.history(MANAGER_RU, 'buyer-ru', 1000);

      expect(prisma.chatMessage.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 200 }));
      expect(prisma.chatMessage.updateMany).toHaveBeenCalledWith({
        where: { buyerId: 'buyer-ru', receiverId: null, isRead: false },
        data: { isRead: true },
      });
    });
  });

  describe('threads', () => {
    test('a buyer always has one conversation with the shop, even before the first message', async () => {
      prisma.chatMessage.count.mockResolvedValue(2);

      const threads = await service.threads(BUYER);

      expect(threads).toEqual([
        expect.objectContaining({ partnerId: 'support', partnerName: SHOP_NAME, lastMessage: '', unreadCount: 2 }),
      ]);
    });

    test("staff see their region's conversations with the buyer's country and unread count", async () => {
      const at = new Date('2026-10-13T10:00:00Z');
      prisma.chatMessage.groupBy
        .mockResolvedValueOnce([{ buyerId: 'buyer-ru', _max: { createdAt: at } }])
        .mockResolvedValueOnce([{ buyerId: 'buyer-ru', _count: { _all: 3 } }]);
      prisma.chatMessage.findMany.mockResolvedValue([{ buyerId: 'buyer-ru', text: 'Последнее', createdAt: at }]);

      const threads = await service.threads(MANAGER_RU);

      expect(threads).toEqual([
        {
          partnerId: 'buyer-ru',
          partnerName: 'Пётр',
          lastMessage: 'Последнее',
          lastMessageAt: at.toISOString(),
          unreadCount: 3,
          country: 'RU',
        },
      ]);
    });

    test('staff with no conversations get an empty list', async () => {
      await expect(service.threads(MANAGER_BY)).resolves.toEqual([]);
    });
  });
});
