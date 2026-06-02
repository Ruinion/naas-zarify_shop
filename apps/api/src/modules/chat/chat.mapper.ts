import type { ChatMessageView, ChatThread } from '@zarify/shared-types';

type ChatMessageRow = {
  id: string;
  senderId: string;
  receiverId: string;
  text: string;
  isRead: boolean;
  createdAt: Date;
};

export function toChatMessageView(m: ChatMessageRow): ChatMessageView {
  return {
    id: m.id,
    senderId: m.senderId,
    receiverId: m.receiverId,
    text: m.text,
    isRead: m.isRead,
    createdAt: m.createdAt.toISOString(),
  };
}

// Internal shape used while building threads — `lastMessageAt` is still a Date
// until the very end so consumers of the in-memory map can compare timestamps.
export type ThreadAccumulator = {
  partnerId: string;
  partnerName: string;
  lastMessage: string;
  lastMessageAt: Date;
  unreadCount: number;
};

export function toChatThread(t: ThreadAccumulator): ChatThread {
  return {
    partnerId: t.partnerId,
    partnerName: t.partnerName,
    lastMessage: t.lastMessage,
    lastMessageAt: t.lastMessageAt.toISOString(),
    unreadCount: t.unreadCount,
  };
}
