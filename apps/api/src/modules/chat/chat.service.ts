import { Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  // ─── Send message ───

  async sendMessage(senderId: string, receiverId: string, text: string) {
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

    return message;
  }

  // ─── Get conversation between two users ───

  async getMessages(userId1: string, userId2: string, limit = 50) {
    const messages = await this.prisma.chatMessage.findMany({
      where: {
        OR: [
          { senderId: userId1, receiverId: userId2 },
          { senderId: userId2, receiverId: userId1 },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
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

    return messages.reverse();
  }

  // ─── Get chat threads (list of conversations) ───

  async getThreads(userId: string, userRole: string) {
    // For manager: show all buyer conversations
    // For buyer: show conversation with manager(s)
    const messages = await this.prisma.chatMessage.findMany({
      where: {
        OR: [{ senderId: userId }, { receiverId: userId }],
      },
      orderBy: { createdAt: 'desc' },
      include: {
        sender: { select: { id: true, fullName: true, companyName: true, email: true, role: true } },
      },
    });

    // Group by conversation partner
    const threads = new Map<string, {
      partnerId: string;
      partnerName: string;
      lastMessage: string;
      lastMessageAt: Date;
      unreadCount: number;
    }>();

    for (const msg of messages) {
      const partnerId = msg.senderId === userId ? msg.receiverId : msg.senderId;

      if (!threads.has(partnerId)) {
        const partner = msg.senderId === partnerId
          ? msg.sender
          : await this.prisma.user.findUnique({
              where: { id: partnerId },
              select: { fullName: true, companyName: true, email: true },
            });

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

    return Array.from(threads.values());
  }
}
