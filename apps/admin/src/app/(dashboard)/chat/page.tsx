'use client';

import { useEffect, useRef, useState } from 'react';
import {
  App, Avatar, Badge, Button, Card, Empty, Input, List, Space, Spin, Typography,
} from 'antd';
import { SendOutlined, UserOutlined } from '@ant-design/icons';
import { apiGet } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { io, Socket } from 'socket.io-client';

const { Text } = Typography;

interface ChatThread {
  partnerId: string;
  partnerName: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
}

interface ChatMessage {
  id: string;
  senderId: string;
  receiverId: string;
  text: string;
  isRead: boolean;
  createdAt: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export default function ChatPage() {
  const { message } = App.useApp();
  const user = useAuth((s) => s.user);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selectedThread, setSelectedThread] = useState<ChatThread | null>(null);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [typing, setTyping] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // ─── Socket.IO connection ───
  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    if (!token) return;

    const socket = io(`${API_URL}/chat`, {
      auth: { token },
      transports: ['websocket'],
    });

    socket.on('connect', () => {
      console.log('Chat socket connected');
    });

    socket.on('new_message', (msg: ChatMessage) => {
      setMessages((prev) => [...prev, msg]);
      fetchThreads(); // refresh unread counts
    });

    socket.on('typing', (data: { userId: string; isTyping: boolean }) => {
      if (data.userId === selectedThread?.partnerId) {
        setTyping(data.isTyping);
      }
    });

    socket.on('messages_read', () => {
      setMessages((prev) => prev.map((m) => ({ ...m, isRead: true })));
    });

    socketRef.current = socket;

    return () => {
      socket.disconnect();
    };
  }, []);

  // ─── Load threads ───
  const fetchThreads = async () => {
    try {
      const data = await apiGet<ChatThread[]>('/chat/threads');
      setThreads(data);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchThreads(); }, []);

  // ─── Load messages for selected thread ───
  const selectThread = async (thread: ChatThread) => {
    setSelectedThread(thread);
    try {
      const data = await apiGet<ChatMessage[]>(`/chat/messages/${thread.partnerId}`);
      setMessages(data);

      // Mark as read via socket
      socketRef.current?.emit('mark_read', { partnerId: thread.partnerId });

      // Update unread in thread list
      setThreads((prev) =>
        prev.map((t) => t.partnerId === thread.partnerId ? { ...t, unreadCount: 0 } : t)
      );
    } catch {
      message.error('Ошибка загрузки сообщений');
    }
  };

  // ─── Scroll to bottom on new messages ───
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // ─── Send message ───
  const sendMessage = () => {
    if (!inputText.trim() || !selectedThread) return;

    socketRef.current?.emit('send_message', {
      receiverId: selectedThread.partnerId,
      text: inputText.trim(),
    }, (response: ChatMessage) => {
      if (response) {
        setMessages((prev) => [...prev, response]);
      }
    });

    setInputText('');

    // Stop typing indicator
    socketRef.current?.emit('typing', {
      receiverId: selectedThread.partnerId,
      isTyping: false,
    });
  };

  // ─── Typing indicator ───
  const handleInputChange = (value: string) => {
    setInputText(value);
    if (selectedThread) {
      socketRef.current?.emit('typing', {
        receiverId: selectedThread.partnerId,
        isTyping: value.length > 0,
      });
    }
  };

  const formatTime = (dateStr: string) => {
    const d = new Date(dateStr);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) {
      return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    }
    return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) +
      ' ' + d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <>
      <div className="page-header">
        <h1>Чат с покупателями</h1>
      </div>

      <Card bodyStyle={{ padding: 0, display: 'flex', height: 'calc(100vh - 200px)' }}>
        {/* Thread list */}
        <div style={{
          width: 320,
          borderRight: '1px solid #f0f0f0',
          overflowY: 'auto',
        }}>
          {loading ? (
            <div style={{ padding: 40, textAlign: 'center' }}><Spin /></div>
          ) : threads.length === 0 ? (
            <Empty description="Нет диалогов" style={{ marginTop: 60 }} />
          ) : (
            <List
              dataSource={threads}
              renderItem={(thread) => (
                <List.Item
                  onClick={() => selectThread(thread)}
                  style={{
                    padding: '12px 16px',
                    cursor: 'pointer',
                    background: selectedThread?.partnerId === thread.partnerId ? '#e6f4ff' : undefined,
                  }}
                >
                  <List.Item.Meta
                    avatar={
                      <Badge count={thread.unreadCount} size="small">
                        <Avatar icon={<UserOutlined />} />
                      </Badge>
                    }
                    title={thread.partnerName}
                    description={
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <Text ellipsis style={{ maxWidth: 160, fontSize: 12, color: '#999' }}>
                          {thread.lastMessage}
                        </Text>
                        <Text style={{ fontSize: 11, color: '#bbb', flexShrink: 0 }}>
                          {formatTime(thread.lastMessageAt)}
                        </Text>
                      </div>
                    }
                  />
                </List.Item>
              )}
            />
          )}
        </div>

        {/* Messages */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          {!selectedThread ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Empty description="Выберите диалог" />
            </div>
          ) : (
            <>
              {/* Header */}
              <div style={{
                padding: '12px 16px',
                borderBottom: '1px solid #f0f0f0',
                fontWeight: 500,
              }}>
                {selectedThread.partnerName}
                {typing && <Text type="secondary" style={{ marginLeft: 8, fontSize: 12 }}>печатает...</Text>}
              </div>

              {/* Message list */}
              <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
                {messages.map((msg) => {
                  const isMe = msg.senderId === user?.id;
                  return (
                    <div
                      key={msg.id}
                      style={{
                        display: 'flex',
                        justifyContent: isMe ? 'flex-end' : 'flex-start',
                        marginBottom: 8,
                      }}
                    >
                      <div
                        style={{
                          maxWidth: '70%',
                          padding: '8px 12px',
                          borderRadius: 12,
                          background: isMe ? '#1677ff' : '#f0f0f0',
                          color: isMe ? '#fff' : '#000',
                        }}
                      >
                        <div>{msg.text}</div>
                        <div style={{
                          fontSize: 10,
                          textAlign: 'right',
                          marginTop: 2,
                          opacity: 0.7,
                        }}>
                          {formatTime(msg.createdAt)}
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Input */}
              <div style={{
                padding: '12px 16px',
                borderTop: '1px solid #f0f0f0',
                display: 'flex',
                gap: 8,
              }}>
                <Input
                  placeholder="Введите сообщение..."
                  value={inputText}
                  onChange={(e) => handleInputChange(e.target.value)}
                  onPressEnter={sendMessage}
                  style={{ borderRadius: 20 }}
                />
                <Button
                  type="primary"
                  shape="circle"
                  icon={<SendOutlined />}
                  onClick={sendMessage}
                  disabled={!inputText.trim()}
                />
              </div>
            </>
          )}
        </div>
      </Card>
    </>
  );
}
