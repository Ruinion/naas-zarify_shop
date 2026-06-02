import { Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import type { ChatMessageView, ChatThread } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { toChatMessageView, toChatThread, type ThreadAccumulator } from './chat.mapper';

// Hard ceiling on a single message-history fetch — guards against an
// unbounded `?limit=` from the client. Normal clients request far fewer.
const MAX_MESSAGE_LIMIT = 200;

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  // ─── Send message ───

  async sendMessage(senderId: string, receiverId: string, text: string): Promise<ChatMessageView> {
    const message = await this.prisma.chatMessage.create({
      data: { senderId, receiverId, text },
    });

    // Create notification for receiver
    const sender = await this.prisma.user.findUnique({
      where: { id: senderId },
      select: { fullName: true, companyName: true, email: true },
    });
    const senderName = sender?.fullName || sender?.companyName || sender?.email || 'Unknown';

    await this.notifications.create(receiverId, {
      title: 'Новое сообщение',
      body: `${senderName}: ${text.slice(0, 100)}`,
      type: 'new_message',
      metadata: { senderId, messageId: message.id },
    });

    return toChatMessageView(message);
  }

  // ─── Get conversation between two users ───

  async getMessages(userId1: string, userId2: string, limit = 50): Promise<ChatMessageView[]> {
    const take = Math.min(Number(limit) || 50, MAX_MESSAGE_LIMIT);
    const messages = await this.prisma.chatMessage.findMany({
      where: {
        OR: [
          { senderId: userId1, receiverId: userId2 },
          { senderId: userId2, receiverId: userId1 },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take,
    });

    // Mark messages as read
    await this.prisma.chatMessage.updateMany({
      where: {
        senderId: userId2,
        receiverId: userId1,
        isRead: false,
      },
      data: { isRead: true },
    });

    return messages.reverse().map(toChatMessageView);
  }

  // ─── Get chat threads (list of conversations) ───

  async getThreads(userId: string, userRole: string): Promise<ChatThread[]> {
    // For manager: show all buyer conversations
    // For buyer: show conversation with manager(s)
    // NOTE: this query is still unbounded — pagination is a follow-up (Phase 2).
    const messages = await this.prisma.chatMessage.findMany({
      where: {
        OR: [{ senderId: userId }, { receiverId: userId }],
      },
      orderBy: { createdAt: 'desc' },
      include: {
        sender: { select: { id: true, fullName: true, companyName: true, email: true, role: true } },
      },
    });

    // Resolve partner identities up front. Senders are already eager-loaded; any
    // partner that only appears as a *receiver* is fetched in a SINGLE batched
    // query instead of one findUnique per conversation (the previous N+1).
    type PartnerInfo = { fullName: string | null; companyName: string | null; email: string };
    const userInfo = new Map<string, PartnerInfo>();
    for (const msg of messages) {
      userInfo.set(msg.sender.id, msg.sender);
    }

    const missingPartnerIds = [
      ...new Set(
        messages
          .map((msg) => (msg.senderId === userId ? msg.receiverId : msg.senderId))
          .filter((id) => !userInfo.has(id)),
      ),
    ];
    if (missingPartnerIds.length > 0) {
      const partners = await this.prisma.user.findMany({
        where: { id: { in: missingPartnerIds } },
        select: { id: true, fullName: true, companyName: true, email: true },
      });
      for (const partner of partners) {
        userInfo.set(partner.id, partner);
      }
    }

    // Group by conversation partner
    const threads = new Map<string, ThreadAccumulator>();

    for (const msg of messages) {
      const partnerId = msg.senderId === userId ? msg.receiverId : msg.senderId;

      if (!threads.has(partnerId)) {
        const partner = userInfo.get(partnerId);

        threads.set(partnerId, {
          partnerId,
          partnerName: partner?.fullName || partner?.companyName || partner?.email || 'Unknown',
          lastMessage: msg.text,
          lastMessageAt: msg.createdAt,
          unreadCount: 0,
        });
      }

      // Count unread from this partner
      if (msg.receiverId === userId && !msg.isRead) {
        const thread = threads.get(partnerId)!;
        thread.unreadCount++;
      }
    }

    return Array.from(threads.values()).map(toChatThread);
  }
}
