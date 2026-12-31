'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { notificationsApi } from '@/lib/api';
import type { NotificationItem } from '@zarify/shared-types';

const POLL_INTERVAL = 30_000; // 30 s

export function useNotifications(enabled: boolean) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Latest value for responses that land after a sign-out.
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const fetchCount = useCallback(async () => {
    if (!enabled) return;
    try {
      const count = await notificationsApi.unreadCount();
      if (enabledRef.current) setUnread(count);
    } catch { /* stay on stale count */ }
  }, [enabled]);

  const fetchList = useCallback(async () => {
    if (!enabled) return;
    try {
      const list = await notificationsApi.list();
      if (!enabledRef.current) return;
      setItems(list);
      setUnread(list.filter((n) => !n.isRead).length);
    } catch { /* ignore */ }
  }, [enabled]);

  // Poll unread count in background. Signing out drops the previous user's
  // list and badge.
  useEffect(() => {
    if (!enabled) {
      setItems([]);
      setUnread(0);
      setOpen(false);
      return;
    }
    fetchCount();
    timerRef.current = setInterval(fetchCount, POLL_INTERVAL);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [enabled, fetchCount]);

  // Load full list when panel opens
  useEffect(() => {
    if (open) fetchList();
  }, [open, fetchList]);

  const markRead = useCallback(async (id: string) => {
    setItems((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
    );
    setUnread((c) => Math.max(0, c - 1));
    try { await notificationsApi.markRead(id); } catch { /* optimistic */ }
  }, []);

  const markAllRead = useCallback(async () => {
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnread(0);
    try { await notificationsApi.markAllRead(); } catch { /* optimistic */ }
  }, []);

  return { items, unread, open, setOpen, markRead, markAllRead };
}
