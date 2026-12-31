import type { ChatMessageView, ChatThread, Country } from '@zarify/shared-types';

type ChatMessageRow = {
  id: string;
  senderId: string;
  receiverId: string | null;
  buyerId: string;
  text: string;
  isRead: boolean;
  createdAt: Date;
  sender?: { fullName: string | null; companyName: string | null } | null;
};

/**
 * One message on the wire. Staff messages carry `receiverId` = the buyer, so
 * app builds from before regional chats (which keep messages addressed to
 * them) still show them. Sender names never include an email address: the
 * buyer sees the manager's name only.
 */
export function toChatMessageView(m: ChatMessageRow): ChatMessageView {
  return {
    id: m.id,
    senderId: m.senderId,
    receiverId: m.receiverId,
    buyerId: m.buyerId,
    fromStaff: m.senderId !== m.buyerId,
    senderName: m.sender ? m.sender.fullName || m.sender.companyName || null : null,
    text: m.text,
    isRead: m.isRead,
    createdAt: m.createdAt.toISOString(),
  };
}

export type ThreadAccumulator = {
  partnerId: string;
  partnerName: string;
  lastMessage: string;
  lastMessageAt: Date;
  unreadCount: number;
  country?: Country | null;
};

export function toChatThread(t: ThreadAccumulator): ChatThread {
  return {
    partnerId: t.partnerId,
    partnerName: t.partnerName,
    lastMessage: t.lastMessage,
    lastMessageAt: t.lastMessageAt.toISOString(),
    unreadCount: t.unreadCount,
    ...(t.country !== undefined ? { country: t.country } : {}),
  };
}
