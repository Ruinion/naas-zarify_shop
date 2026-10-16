'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { cn } from '@zarify/ui';
import type { Socket } from 'socket.io-client';
import { chatApi, type ChatMessageView, type ChatThread } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { disconnectSocket, getSocket } from '@/lib/socket';
import { useAuthStore } from '@/store/auth';
import { toast } from '@/store/toast';
import { EmptyState } from '@/components/shell/EmptyState';
import { IonIcon } from '@/components/shell/IonIcon';
import { ScreenTitle } from '@/components/shell/ScreenTitle';
import { StickyFooter } from '@/components/shell/StickyFooter';

// How long to wait for the gateway's send acknowledgement before treating the
// message as undelivered.
const SEND_TIMEOUT_MS = 5000;

function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * The app's Chat tab: the buyer's one conversation with the shop over the
 * `/chat` socket namespace. The API always lists it (even before the first
 * message), so the buyer can write first; every manager of the buyer's region
 * sees it and any of them answers. Sends are optimistic and reconciled with
 * the gateway's acknowledgement.
 */
export function ChatMobile() {
  const { t } = useI18n();
  const { user, isAuthenticated, isReady } = useAuthStore();
  const meId = user?.id ?? null;
  const [threads, setThreads] = useState<ChatThread[] | null>(null);
  const [threadsError, setThreadsError] = useState(false);
  const [threadsAttempt, setThreadsAttempt] = useState(0);
  const [messages, setMessages] = useState<ChatMessageView[]>([]);
  const [historyReady, setHistoryReady] = useState(false);
  const [text, setText] = useState('');
  const [connected, setConnected] = useState(false);
  const listEndRef = useRef<HTMLDivElement>(null);

  const partner = threads?.[0] ?? null;
  const partnerId = partner?.partnerId ?? null;
  const partnerIdRef = useRef<string | null>(null);
  useEffect(() => {
    partnerIdRef.current = partnerId;
  }, [partnerId]);

  // Threads, then history for the (only) thread.
  useEffect(() => {
    if (!isAuthenticated) {
      setThreads(null);
      setMessages([]);
      return;
    }
    let active = true;
    setThreadsError(false);
    chatApi
      .threads()
      .then((list) => {
        if (active) setThreads(list);
      })
      .catch(() => {
        if (active) setThreadsError(true);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, threadsAttempt]);

  useEffect(() => {
    if (!partnerId) return;
    let active = true;
    setHistoryReady(false);
    chatApi
      .messages(partnerId)
      .then((history) => {
        if (active) setMessages(history);
      })
      .catch(() => {
        if (active) toast.error(t('shell.error'));
      })
      .finally(() => {
        if (active) setHistoryReady(true);
      });
    return () => {
      active = false;
    };
  }, [partnerId, t]);

  // Socket lifecycle.
  useEffect(() => {
    if (!meId) {
      disconnectSocket();
      setConnected(false);
      return;
    }
    const socket: Socket = getSocket();
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onNewMessage = (msg: ChatMessageView) => {
      const current = partnerIdRef.current;
      if (!current) {
        // The thread list has not arrived yet: reload it with the history.
        setThreadsAttempt((n) => n + 1);
        return;
      }
      // Only this buyer's conversation reaches their socket; stay defensive.
      if (msg.buyerId ? msg.buyerId !== meId : msg.senderId !== meId && msg.receiverId !== meId) return;
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      if (msg.senderId !== meId) socket.emit('mark_read', { partnerId: current });
    };
    setConnected(socket.connected);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onDisconnect);
    socket.on('new_message', onNewMessage);
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onDisconnect);
      socket.off('new_message', onNewMessage);
    };
  }, [meId]);

  // Tell the partner their messages were read once history is on screen.
  useEffect(() => {
    if (!partnerId || !meId || messages.length === 0) return;
    getSocket().emit('mark_read', { partnerId });
    // Only on history arrival / partner change, not on every optimistic send.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partnerId, meId]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  const handleSend = useCallback(() => {
    const trimmed = text.trim();
    if (!trimmed || !partnerId || !meId) return;
    const tempId = `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const optimistic: ChatMessageView = {
      id: tempId,
      senderId: meId,
      receiverId: null,
      buyerId: meId,
      fromStaff: false,
      text: trimmed,
      isRead: false,
      createdAt: new Date().toISOString(),
    };
    setText('');
    setMessages((prev) => [...prev, optimistic]);

    const rollback = () => {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setText(trimmed);
      toast.error(t('shell.chatSendFailed'));
    };

    // The gateway returns the persisted message as the acknowledgement (or
    // `{ error }`); this socket gets no separate 'new_message' event.
    getSocket()
      .timeout(SEND_TIMEOUT_MS)
      .emit('send_message', { partnerId, text: trimmed }, (err: Error | null, response?: ChatMessageView) => {
        if (err || !response?.id) {
          rollback();
          return;
        }
        setMessages((prev) =>
          prev.some((m) => m.id === response.id)
            ? prev.filter((m) => m.id !== tempId)
            : prev.map((m) => (m.id === tempId ? response : m)),
        );
      });
  }, [text, partnerId, meId, t]);

  const hasThread = partnerId !== null;
  const canSend = hasThread && meId !== null && connected;
  const sendDisabled = !text.trim() || !canSend;

  const renderBody = () => {
    if (!isReady) return null;
    if (!isAuthenticated) {
      return (
        <EmptyState
          icon="chatbubble-ellipses-outline"
          title={t('shell.chatSignIn')}
          action={
            <Link href="/login" className="t-strong inline-flex h-11 items-center rounded-xl bg-primary px-6 text-[15px] text-ink">
              {t('nav.signIn')}
            </Link>
          }
        />
      );
    }
    if (threadsError) {
      return (
        <EmptyState
          icon="alert-circle-outline"
          title={t('shell.error')}
          action={
            <button type="button" onClick={() => setThreadsAttempt((n) => n + 1)} className="t-strong h-11 rounded-xl bg-primary px-6 text-[15px] text-ink">
              {t('shell.retry')}
            </button>
          }
        />
      );
    }
    if (threads === null) {
      return (
        <div className="flex flex-1 items-center justify-center py-20">
          <span className="h-7 w-7 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
        </div>
      );
    }
    if (hasThread && !historyReady) {
      return (
        <div className="flex flex-1 items-center justify-center py-20">
          <span className="h-7 w-7 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
        </div>
      );
    }
    if (messages.length === 0) {
      // Two overlapping speech bubbles over a soft disc, then a bold title and
      // a muted hint inviting the buyer to write first.
      return (
        <div className="flex flex-1 flex-col items-center justify-center px-8 py-10 text-center">
          <div aria-hidden className="relative h-[150px] w-[180px]">
            <span className="absolute left-[25px] top-[10px] h-[130px] w-[130px] rounded-full bg-surface-elevated" />
            <IonIcon name="chatbubble-ellipses" size={64} className="absolute left-[38px] top-[30px] text-primary" />
            <IonIcon name="chatbubble-ellipses-outline" size={44} className="absolute left-[98px] top-[78px] text-primary-dark" />
          </div>
          <h2 className="t-strong mt-2 text-lg text-cream">{t('shell.chatEmptyTitle')}</h2>
          <p className="t-body mt-1.5 max-w-xs text-[13px] leading-[19px] text-cream-dim">{t('shell.chatEmptyHint')}</p>
        </div>
      );
    }
    return (
      <ol className="flex flex-1 flex-col gap-1.5 px-4 pb-4 pt-2">
        {messages.map((m) => {
          const mine = m.senderId === meId;
          return (
            <li
              key={m.id}
              className={cn(
                'max-w-[82%] rounded-[18px] px-3.5 py-2',
                mine
                  ? 'self-end rounded-ee-md bg-primary text-ink'
                  : 'self-start rounded-ss-md bg-surface-elevated text-cream',
              )}
            >
              {!mine && m.senderName ? (
                <p className="t-strong mb-0.5 text-[11px] text-primary">{m.senderName}</p>
              ) : null}
              <p className="t-body whitespace-pre-wrap break-words text-[15px] leading-5">{m.text}</p>
              <p className={cn('mt-0.5 text-end text-[11px] tabular-nums', mine ? 'text-ink/60' : 'text-cream-dim')}>
                {formatTime(m.createdAt)}
              </p>
            </li>
          );
        })}
        <div ref={listEndRef} />
      </ol>
    );
  };

  return (
    <div className="flex flex-1 flex-col md:mx-auto md:w-full md:max-w-2xl md:px-6 md:py-8">
      <ScreenTitle>{t('shell.chatTitle')}</ScreenTitle>
      {hasThread ? (
        <div className="flex items-center gap-2 px-4 pb-2">
          <span className={cn('h-2 w-2 rounded-full', connected ? 'bg-success' : 'bg-muted')} />
          <span className="t-body truncate text-[13px] text-cream-dim">
            {connected ? partner?.partnerName ?? t('shell.chatOnline') : t('shell.chatConnecting')}
          </span>
        </div>
      ) : null}

      {renderBody()}

      {isAuthenticated ? (
        <StickyFooter className="md:px-4">
          <form
            className="flex items-end gap-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
          >
            <input
              type="text"
              enterKeyHint="send"
              autoComplete="off"
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={!canSend}
              placeholder={t('shell.chatInputPlaceholder')}
              aria-label={t('shell.chatInputPlaceholder')}
              className="t-body h-11 min-w-0 flex-1 rounded-full border border-border bg-surface-elevated px-4 text-base text-cream outline-none placeholder:text-muted focus:border-primary disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={sendDisabled}
              aria-label={t('shell.chatSend')}
              className={cn(
                'flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors',
                sendDisabled ? 'bg-surface-elevated text-muted' : 'bg-primary text-ink active:opacity-85',
              )}
            >
              <IonIcon name="arrow-up" size={22} />
            </button>
          </form>
        </StickyFooter>
      ) : null}
    </div>
  );
}
