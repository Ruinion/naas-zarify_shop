import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Role, type Country } from '@prisma/client';
import { SUPPORT_THREAD_ID, type ChatMessageView, type ChatThread } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { NotificationsService } from '../notifications/notifications.service';
import { StaffScopeService, regionOf, type ScopeActor } from '../access/staff-scope.service';
import { toChatMessageView, toChatThread } from './chat.mapper';

// Hard ceiling on a single message-history fetch — guards against an
// unbounded `?limit=` from the client. Normal clients request far fewer.
const MAX_MESSAGE_LIMIT = 200;
const DEFAULT_MESSAGE_LIMIT = 50;
export const MAX_MESSAGE_LENGTH = 4000;
// Staff thread list: the most recently active conversations.
const MAX_THREADS = 200;
/** What a buyer's one conversation is called. */
export const SHOP_NAME = 'Naas Zarify';
// Sending: 30 messages a minute per account is far above any real typing pace.
const MESSAGES_PER_WINDOW = 30;
const MESSAGE_WINDOW_SECONDS = 60;

const SENDER_SELECT = { select: { fullName: true, companyName: true } } as const;

/** A buyer's conversation as a request resolved it. */
export interface Conversation {
  buyerId: string;
  /** The buyer's region; null = unassigned (the owner's alone). */
  region: Country | null;
}

export interface SentMessage extends Conversation {
  message: ChatMessageView;
}

function isStaff(actor: ScopeActor): boolean {
  return actor.role === Role.MANAGER || actor.role === Role.OWNER;
}

function displayName(u: { fullName: string | null; companyName: string | null; email: string }): string {
  return u.fullName || u.companyName || u.email;
}

/**
 * Regional chats. Each buyer has one conversation with the shop (`buyerId` on
 * every message). The buyer writes to the shop, not to a person; every
 * manager of the buyer's region and the owner see the conversation and any
 * of them may answer. A manager outside the region gets "not found".
 *
 * A buyer's messages have no receiver; staff messages are addressed to the
 * buyer. So "unread by staff" = buyer messages not read, and "unread by the
 * buyer" = messages addressed to them not read.
 */
@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly scope: StaffScopeService,
    private readonly redis: RedisService,
  ) {}

  /**
   * The conversation a request is about. A buyer always gets their own
   * (whatever partner id an older app sends); staff name the buyer and must
   * work with the buyer's region.
   */
  async conversationFor(actor: ScopeActor, partnerId: string | undefined): Promise<Conversation> {
    if (!isStaff(actor)) {
      const me = await this.prisma.user.findUnique({
        where: { id: actor.sub },
        select: {
          isBlocked: true,
          country: true,
          addresses: { where: { isPrimary: true }, select: { country: true }, take: 1 },
        },
      });
      // A blocked buyer's access token lives on for a few minutes.
      if (!me || me.isBlocked) throw new ForbiddenException('This account is blocked');
      return { buyerId: actor.sub, region: regionOf(me) };
    }
    const buyer = partnerId
      ? await this.prisma.user.findUnique({
          where: { id: partnerId },
          select: {
            role: true,
            country: true,
            deletedAt: true,
            addresses: { where: { isPrimary: true }, select: { country: true }, take: 1 },
          },
        })
      : null;
    const region = regionOf(buyer);
    const scope = await this.scope.scopeOf(actor);
    // An erased account has no conversation left to open or write to.
    if (!buyer || buyer.role !== Role.BUYER || buyer.deletedAt || !this.scope.covers(scope, region)) {
      throw new NotFoundException('Conversation not found');
    }
    return { buyerId: partnerId as string, region };
  }

  /** May this account hold a chat connection? (exists and is not blocked) */
  async isActive(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { isBlocked: true } });
    return user !== null && !user.isBlocked;
  }

  // ─── Threads ───

  async threads(actor: ScopeActor): Promise<ChatThread[]> {
    return isStaff(actor) ? this.staffThreads(actor) : [await this.buyerThread(actor.sub)];
  }

  /** The buyer's one conversation, listed even before the first message. */
  private async buyerThread(buyerId: string): Promise<ChatThread> {
    const [last, unreadCount] = await Promise.all([
      this.prisma.chatMessage.findFirst({ where: { buyerId }, orderBy: { createdAt: 'desc' } }),
      this.prisma.chatMessage.count({ where: { buyerId, receiverId: buyerId, isRead: false } }),
    ]);
    return toChatThread({
      partnerId: SUPPORT_THREAD_ID,
      partnerName: SHOP_NAME,
      lastMessage: last?.text ?? '',
      lastMessageAt: last?.createdAt ?? new Date(),
      unreadCount,
    });
  }

  /** Conversations of the buyers in the actor's countries, most recent first. */
  private async staffThreads(actor: ScopeActor): Promise<ChatThread[]> {
    const scope = await this.scope.scopeOf(actor);
    const groups = await this.prisma.chatMessage.groupBy({
      by: ['buyerId'],
      where: { buyer: this.scope.regionWhere(scope) },
      _max: { createdAt: true },
      orderBy: { _max: { createdAt: 'desc' } },
      take: MAX_THREADS,
    });
    if (groups.length === 0) return [];
    const buyerIds = groups.map((g) => g.buyerId);

    const [lastMessages, unread, buyers] = await Promise.all([
      this.prisma.chatMessage.findMany({
        where: {
          OR: groups.map((g) => ({ buyerId: g.buyerId, createdAt: g._max.createdAt ?? undefined })),
        },
        select: { buyerId: true, text: true, createdAt: true },
      }),
      this.prisma.chatMessage.groupBy({
        by: ['buyerId'],
        where: { buyerId: { in: buyerIds }, receiverId: null, isRead: false },
        _count: { _all: true },
      }),
      this.prisma.user.findMany({
        where: { id: { in: buyerIds } },
        select: {
          id: true,
          fullName: true,
          companyName: true,
          email: true,
          country: true,
          addresses: { where: { isPrimary: true }, select: { country: true }, take: 1 },
        },
      }),
    ]);

    const lastBy = new Map(lastMessages.map((m) => [m.buyerId, m]));
    const unreadBy = new Map(unread.map((u) => [u.buyerId, u._count._all]));
    const buyerBy = new Map(buyers.map((b) => [b.id, b]));

    return groups.map((g) => {
      const buyer = buyerBy.get(g.buyerId);
      const last = lastBy.get(g.buyerId);
      return toChatThread({
        partnerId: g.buyerId,
        partnerName: buyer ? displayName(buyer) : 'Unknown',
        lastMessage: last?.text ?? '',
        lastMessageAt: last?.createdAt ?? g._max.createdAt ?? new Date(0),
        unreadCount: unreadBy.get(g.buyerId) ?? 0,
        country: regionOf(buyer) as ChatThread['country'],
      });
    });
  }

  // ─── History ───

  /** A conversation's latest messages (oldest first); marks the other side's as read. */
  async history(actor: ScopeActor, partnerId: string, limit?: number): Promise<ChatMessageView[]> {
    const { buyerId } = await this.conversationFor(actor, partnerId);
    const take = Math.min(Math.max(Number(limit) || DEFAULT_MESSAGE_LIMIT, 1), MAX_MESSAGE_LIMIT);
    const messages = await this.prisma.chatMessage.findMany({
      where: { buyerId },
      orderBy: { createdAt: 'desc' },
      take,
      include: { sender: SENDER_SELECT },
    });
    await this.markConversationRead(actor, buyerId);
    return messages.reverse().map(toChatMessageView);
  }

  /** Marks what the other side wrote as read. */
  async markRead(actor: ScopeActor, partnerId: string): Promise<Conversation> {
    const conversation = await this.conversationFor(actor, partnerId);
    await this.markConversationRead(actor, conversation.buyerId);
    return conversation;
  }

  private async markConversationRead(actor: ScopeActor, buyerId: string): Promise<void> {
    await this.prisma.chatMessage.updateMany({
      where: isStaff(actor)
        ? { buyerId, receiverId: null, isRead: false }
        : { buyerId, receiverId: buyerId, isRead: false },
      data: { isRead: true },
    });
  }

  // ─── Send ───

  async send(actor: ScopeActor, partnerId: string | undefined, text: unknown): Promise<SentMessage> {
    const body = typeof text === 'string' ? text.trim() : '';
    if (!body) throw new BadRequestException('Message text is required');
    if (body.length > MAX_MESSAGE_LENGTH) {
      throw new BadRequestException(`A message is at most ${MAX_MESSAGE_LENGTH} characters`);
    }

    const conversation = await this.conversationFor(actor, partnerId);
    await this.limitSendRate(actor.sub);
    const fromStaff = isStaff(actor);
    const row = await this.prisma.chatMessage.create({
      data: {
        senderId: actor.sub,
        buyerId: conversation.buyerId,
        receiverId: fromStaff ? conversation.buyerId : null,
        text: body,
      },
      include: { sender: SENDER_SELECT },
    });
    const message = toChatMessageView(row);

    await this.notify(message, conversation, fromStaff);
    return { ...conversation, message };
  }

  /**
   * Every buyer message notifies each manager of the region and every owner,
   * so a looping client must not flood them. Redis down = allowed (logged).
   */
  private async limitSendRate(userId: string): Promise<void> {
    let allowed = true;
    try {
      ({ allowed } = await this.redis.checkRateLimit(
        `ratelimit:chat:send:${userId}`,
        MESSAGES_PER_WINDOW,
        MESSAGE_WINDOW_SECONDS,
      ));
    } catch (err) {
      this.logger.warn(`Chat rate limit unavailable: ${err instanceof Error ? err.message : err}`);
    }
    if (!allowed) {
      throw new HttpException('Too many messages. Please wait a minute.', HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  /** Post-commit side effect: a failed notification never fails the message. */
  private async notify(message: ChatMessageView, conversation: Conversation, fromStaff: boolean): Promise<void> {
    const preview = message.text.slice(0, 100);
    const metadata = { senderId: message.senderId, buyerId: conversation.buyerId, messageId: message.id };
    try {
      if (fromStaff) {
        await this.notifications.create(conversation.buyerId, {
          title: 'Новое сообщение',
          body: `${message.senderName || SHOP_NAME}: ${preview}`,
          type: 'new_message',
          metadata,
        });
        return;
      }
      const [buyer, staffIds] = await Promise.all([
        this.prisma.user.findUnique({
          where: { id: conversation.buyerId },
          select: { fullName: true, companyName: true, email: true },
        }),
        this.scope.staffIdsFor(conversation.region),
      ]);
      const name = buyer ? displayName(buyer) : 'Покупатель';
      await Promise.all(
        staffIds.map((id) =>
          this.notifications.create(id, {
            title: 'Новое сообщение',
            body: `${name}: ${preview}`,
            type: 'new_message',
            metadata,
          }),
        ),
      );
    } catch (err) {
      this.logger.warn(
        `Message ${message.id} saved but notifying failed: ${err instanceof Error ? err.message : err}`,
      );
    }
  }
}
