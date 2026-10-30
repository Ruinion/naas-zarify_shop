'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  App, Avatar, Badge, Button, Card, Empty, Input, List, Modal, Select, Spin, Typography,
} from 'antd';
import { PlusOutlined, SendOutlined, UserOutlined } from '@ant-design/icons';
import { io, Socket } from 'socket.io-client';
import type { AdminUserListItem, ChatMessageView, ChatThread } from '@zarify/shared-types';
import { apiGet, labelledApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAdminI18n, intlLocale, type Locale } from '@/lib/i18n';
import { CountryTag, ScopeNotice, scopeCovers, useMyScope } from '@/lib/regions';

const { Text } = Typography;

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
const MAX_MESSAGE_LENGTH = 4000;

type SendAck = ChatMessageView | { error: string } | undefined;

function buyerName(u: AdminUserListItem): string {
  return (u.accountType === 'COMPANY' ? u.companyName || u.fullName : u.fullName || u.companyName) || u.email;
}

function formatTime(dateStr: string, locale: Locale): string {
  const d = new Date(dateStr);
  const tag =
    locale === 'en' ? 'en-GB'
      : locale === 'tr' ? 'tr-TR'
      : locale === 'es' ? 'es-ES'
      : locale === 'fa' ? intlLocale(locale)
      : 'ru-RU';
  const time = d.toLocaleTimeString(tag, { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === new Date().toDateString()) return time;
  return `${d.toLocaleDateString(tag, { day: 'numeric', month: 'short' })} ${time}`;
}

/** Appends a message unless it is already shown (the ack and the broadcast can both arrive). */
function withMessage(list: ChatMessageView[], msg: ChatMessageView): ChatMessageView[] {
  return list.some((m) => m.id === msg.id) ? list : [...list, msg];
}

/**
 * Conversations with the buyers of the staff member's countries. Each buyer
 * has one conversation with the shop: every manager of the buyer's region and
 * the owner see it, and any of them may answer.
 */
export default function ChatPage() {
  const { message } = App.useApp();
  const { t, locale } = useAdminI18n();
  const user = useAuth((s) => s.user);
  const scope = useMyScope();

  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [messages, setMessages] = useState<ChatMessageView[]>([]);
  const [selected, setSelected] = useState<ChatThread | null>(null);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [typing, setTyping] = useState(false);
  const [picking, setPicking] = useState(false);
  const [buyers, setBuyers] = useState<AdminUserListItem[]>([]);
  const socketRef = useRef<Socket | null>(null);
  const selectedRef = useRef<ChatThread | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => { selectedRef.current = selected; }, [selected]);

  const fetchThreads = useCallback(async (): Promise<ChatThread[]> => {
    try {
      const data = await apiGet<ChatThread[]>('/chat/threads');
      setThreads(data);
      return data;
    } catch {
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  // ─── Socket.IO ───
  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    if (!token) return;
    const socket = io(`${API_URL}/chat`, { auth: { token }, transports: ['websocket'] });

    socket.on('new_message', (msg: ChatMessageView) => {
      if (msg.buyerId && msg.buyerId === selectedRef.current?.partnerId) {
        setMessages((prev) => withMessage(prev, msg));
        if (!msg.fromStaff) socket.emit('mark_read', { partnerId: msg.buyerId });
      }
      fetchThreads();
    });
    socket.on('typing', (data: { buyerId?: string; isTyping: boolean }) => {
      if (data.buyerId && data.buyerId === selectedRef.current?.partnerId) setTyping(data.isTyping);
    });
    socket.on('messages_read', (data: { buyerId?: string }) => {
      if (data.buyerId !== selectedRef.current?.partnerId) return;
      setMessages((prev) => prev.map((m) => (m.fromStaff ? { ...m, isRead: true } : m)));
    });

    socketRef.current = socket;
    return () => { socket.disconnect(); };
  }, [fetchThreads]);

  // ─── Open a conversation ───
  const openThread = useCallback(async (thread: ChatThread) => {
    setSelected(thread);
    setTyping(false);
    setMessages([]);
    try {
      const data = await apiGet<ChatMessageView[]>(`/chat/messages/${encodeURIComponent(thread.partnerId)}`);
      setMessages(data);
      setThreads((prev) => prev.map((x) => (x.partnerId === thread.partnerId ? { ...x, unreadCount: 0 } : x)));
    } catch (err) {
      message.error(labelledApiError(err, t('chat.loadError')));
    }
  }, [message, t]);

  /** A buyer without messages yet: a conversation that starts with the first message. */
  const draftThread = (buyer: AdminUserListItem): ChatThread => ({
    partnerId: buyer.id,
    partnerName: buyerName(buyer),
    lastMessage: '',
    lastMessageAt: new Date().toISOString(),
    unreadCount: 0,
    country: buyer.region ?? null,
  });

  const loadBuyers = useCallback(async (): Promise<AdminUserListItem[]> => {
    const all = await apiGet<AdminUserListItem[]>('/users/buyers');
    // Only buyers whose conversation the staff member may join (their region).
    const reachable = all.filter((b) => scopeCovers(scope, b.region));
    setBuyers(reachable);
    return reachable;
  }, [scope.isOwner, scope.countries.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  // First load, then `?buyer=<id>` (the "Write" button on a buyer's page).
  useEffect(() => {
    (async () => {
      const list = await fetchThreads();
      const buyerId = new URLSearchParams(window.location.search).get('buyer');
      if (!buyerId) return;
      const existing = list.find((x) => x.partnerId === buyerId);
      if (existing) {
        openThread(existing);
        return;
      }
      try {
        const buyer = (await loadBuyers()).find((b) => b.id === buyerId);
        if (buyer) openThread(draftThread(buyer));
        else message.warning(t('chat.buyerUnavailable'));
      } catch (err) {
        message.error(labelledApiError(err, t('chat.loadError')));
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const startNewChat = async () => {
    setPicking(true);
    if (buyers.length === 0) {
      try { await loadBuyers(); } catch (err) { message.error(labelledApiError(err, t('users.loadError'))); }
    }
  };

  const pickBuyer = (buyerId: string) => {
    setPicking(false);
    const existing = threads.find((x) => x.partnerId === buyerId);
    const buyer = buyers.find((b) => b.id === buyerId);
    if (existing) openThread(existing);
    else if (buyer) openThread(draftThread(buyer));
  };

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  // ─── Send ───
  const sendMessage = () => {
    const text = inputText.trim();
    const thread = selected;
    if (!text || !thread || !socketRef.current) return;
    socketRef.current.emit('send_message', { partnerId: thread.partnerId, text }, (ack: SendAck) => {
      if (!ack || 'error' in ack) {
        message.error(ack && 'error' in ack ? ack.error : t('chat.sendError'));
        setInputText(text);
        return;
      }
      setMessages((prev) => withMessage(prev, ack));
      fetchThreads();
    });
    setInputText('');
    socketRef.current.emit('typing', { partnerId: thread.partnerId, isTyping: false });
  };

  const handleInputChange = (value: string) => {
    setInputText(value);
    if (selected) socketRef.current?.emit('typing', { partnerId: selected.partnerId, isTyping: value.length > 0 });
  };

  const buyerOptions = useMemo(
    () => buyers.map((b) => ({ value: b.id, label: `${buyerName(b)} · ${b.email}` })),
    [buyers],
  );

  const senderLabel = (msg: ChatMessageView): string => {
    if (!msg.fromStaff) return selected?.partnerName ?? '';
    if (msg.senderId === user?.id) return t('chat.you');
    return msg.senderName || t('chat.colleague');
  };

  return (
    <>
      <div className="page-header" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <h1 style={{ flex: 1 }}>{t('chat.title')}</h1>
        <Button icon={<PlusOutlined />} onClick={startNewChat}>{t('chat.newChat')}</Button>
      </div>

      <ScopeNotice />

      <Card styles={{ body: { padding: 0, display: 'flex', height: 'calc(100vh - 240px)', minHeight: 420 } }}>
        {/* Conversations */}
        <div style={{ width: 320, borderInlineEnd: '1px solid var(--border-light)', overflowY: 'auto', flexShrink: 0 }}>
          {loading ? (
            <div style={{ padding: 40, textAlign: 'center' }}><Spin /></div>
          ) : threads.length === 0 ? (
            <Empty description={t('chat.noThreads')} style={{ marginTop: 60 }} />
          ) : (
            <List
              dataSource={threads}
              renderItem={(thread) => (
                <List.Item
                  onClick={() => openThread(thread)}
                  style={{
                    padding: '12px 16px',
                    cursor: 'pointer',
                    background: selected?.partnerId === thread.partnerId ? 'rgba(212,175,55,0.14)' : undefined,
                  }}
                >
                  <List.Item.Meta
                    avatar={(
                      <Badge count={thread.unreadCount} size="small">
                        <Avatar icon={<UserOutlined />} />
                      </Badge>
                    )}
                    title={(
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'space-between' }}>
                        <Text ellipsis style={{ maxWidth: 150 }}>{thread.partnerName}</Text>
                        <CountryTag country={thread.country} />
                      </span>
                    )}
                    description={(
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <Text ellipsis style={{ maxWidth: 160, fontSize: 12, color: 'var(--text-secondary)' }}>
                          {thread.lastMessage}
                        </Text>
                        <Text style={{ fontSize: 11, color: 'var(--text-tertiary)', flexShrink: 0 }}>
                          {formatTime(thread.lastMessageAt, locale)}
                        </Text>
                      </div>
                    )}
                  />
                </List.Item>
              )}
            />
          )}
        </div>

        {/* Messages */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          {!selected ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Empty description={t('chat.pickThread')} />
            </div>
          ) : (
            <>
              <div style={{
                padding: '12px 16px', borderBottom: '1px solid var(--border-light)',
                display: 'flex', alignItems: 'center', gap: 8, fontWeight: 500,
              }}>
                <span>{selected.partnerName}</span>
                <CountryTag country={selected.country} />
                {typing && <Text type="secondary" style={{ fontSize: 12 }}>{t('chat.typing')}</Text>}
                <a
                  href={`/users/${selected.partnerId}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ marginInlineStart: 'auto', fontSize: 12, fontWeight: 400 }}
                >
                  {t('chat.openProfile')}
                </a>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
                {messages.length === 0 && (
                  <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('chat.emptyConversation')} />
                )}
                {messages.map((msg) => {
                  const ours = msg.fromStaff === true;
                  return (
                    <div key={msg.id} style={{ display: 'flex', justifyContent: ours ? 'flex-end' : 'flex-start', marginBottom: 8 }}>
                      <div style={{
                        maxWidth: '70%', padding: '8px 12px', borderRadius: 12,
                        background: ours ? 'linear-gradient(135deg, #D4AF37 0%, #E5C766 100%)' : 'var(--bg-elevated)',
                        color: ours ? '#0A0A0A' : 'var(--text-primary)',
                      }}>
                        <div style={{ fontSize: 11, fontWeight: 600, opacity: 0.75, marginBottom: 2 }}>
                          {senderLabel(msg)}
                        </div>
                        <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{msg.text}</div>
                        <div style={{ fontSize: 10, textAlign: 'end', marginTop: 2, opacity: 0.7 }}>
                          {formatTime(msg.createdAt, locale)}
                          {ours && (msg.isRead ? ' · ✓✓' : ' · ✓')}
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border-light)', display: 'flex', gap: 8 }}>
                <Input.TextArea
                  placeholder={t('chat.placeholder')}
                  value={inputText}
                  onChange={(e) => handleInputChange(e.target.value)}
                  onPressEnter={(e) => { if (!e.shiftKey) { e.preventDefault(); sendMessage(); } }}
                  autoSize={{ minRows: 1, maxRows: 5 }}
                  maxLength={MAX_MESSAGE_LENGTH}
                  aria-label={t('chat.placeholder')}
                />
                <Button
                  type="primary"
                  shape="circle"
                  icon={<SendOutlined />}
                  onClick={sendMessage}
                  disabled={!inputText.trim()}
                  aria-label={t('chat.send')}
                />
              </div>
            </>
          )}
        </div>
      </Card>

      <Modal
        title={t('chat.newChat')}
        open={picking}
        onCancel={() => setPicking(false)}
        footer={null}
        destroyOnHidden
      >
        <Select
          showSearch
          autoFocus
          style={{ width: '100%' }}
          placeholder={t('chat.pickBuyer')}
          options={buyerOptions}
          optionFilterProp="label"
          onChange={pickBuyer}
          notFoundContent={t('chat.noBuyers')}
        />
      </Modal>
    </>
  );
}
