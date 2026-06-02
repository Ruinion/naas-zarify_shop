import type { Prisma } from '@prisma/client';
import type { NotificationItem } from '@zarify/shared-types';

type NotificationRow = {
  id: string;
  title: string;
  body: string;
  type: string;
  isRead: boolean;
  metadata: Prisma.JsonValue;
  createdAt: Date;
};

const KNOWN_TYPES = ['order_status', 'new_order', 'new_message'] as const;
type KnownType = (typeof KNOWN_TYPES)[number];

function narrowType(t: string): KnownType {
  return (KNOWN_TYPES as readonly string[]).includes(t)
    ? (t as KnownType)
    : 'order_status';
}

export function toNotificationItem(n: NotificationRow): NotificationItem {
  // Prisma's JsonValue can be primitive, array, or object — but every callsite
  // in NotificationsService stores `Record<string, unknown>` or `{}`. Narrow to
  // null when it isn't an object so the contract stays honest.
  const metadata =
    n.metadata !== null && typeof n.metadata === 'object' && !Array.isArray(n.metadata)
      ? (n.metadata as Record<string, unknown>)
      : null;

  return {
    id: n.id,
    title: n.title,
    body: n.body,
    type: narrowType(n.type),
    isRead: n.isRead,
    metadata,
    createdAt: n.createdAt.toISOString(),
  };
}
