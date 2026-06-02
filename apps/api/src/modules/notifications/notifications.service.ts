import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { NotificationItem } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { toNotificationItem } from './notifications.mapper';

interface CreateNotificationData {
  title: string;
  body: string;
  type: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, data: CreateNotificationData): Promise<NotificationItem> {
    const notification = await this.prisma.notification.create({
      data: {
        userId,
        title: data.title,
        body: data.body,
        type: data.type,
        metadata: (data.metadata ?? {}) as object,
      },
    });

    // Mock push notification (log to console; FCM on Cloud)
    this.logger.log(
      `📱 PUSH [${data.type}] → ${userId}: ${data.title} — ${data.body}`,
    );

    return toNotificationItem(notification);
  }

  async findAll(userId: string): Promise<NotificationItem[]> {
    const notifications = await this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return notifications.map(toNotificationItem);
  }

  async getUnreadCount(userId: string): Promise<{ unreadCount: number }> {
    const count = await this.prisma.notification.count({
      where: { userId, isRead: false },
    });
    return { unreadCount: count };
  }

  async markAsRead(userId: string, notificationId: string): Promise<NotificationItem> {
    const notification = await this.prisma.notification.findUnique({
      where: { id: notificationId },
    });
    if (!notification || notification.userId !== userId) {
      throw new NotFoundException('Notification not found');
    }

    const updated = await this.prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true },
    });
    return toNotificationItem(updated);
  }

  async markAllAsRead(userId: string): Promise<{ success: boolean }> {
    await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return { success: true };
  }
}
