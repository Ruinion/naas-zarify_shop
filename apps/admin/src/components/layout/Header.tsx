'use client';

import { useEffect, useState } from 'react';
import {
  Avatar, Badge, Button, Dropdown, Empty, Layout, List, Popover,
  Space, Typography, message,
} from 'antd';
import {
  BellOutlined, CheckOutlined, LogoutOutlined, UserOutlined,
} from '@ant-design/icons';
import { useAuth } from '@/lib/auth';
import { colors } from '@/theme';
import { apiGet, apiPatch, apiPost } from '@/lib/api';

const { Header: AntHeader } = Layout;
const { Text } = Typography;

interface Notification {
  id: string;
  title: string;
  body: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

export default function Header() {
  const { user, logout } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [popoverOpen, setPopoverOpen] = useState(false);

  const fetchNotifications = async () => {
    try {
      const [items, countData] = await Promise.all([
        apiGet<Notification[]>('/notifications'),
        apiGet<{ unreadCount: number }>('/notifications/unread-count'),
      ]);
      setNotifications(items.slice(0, 20));
      setUnreadCount(countData.unreadCount);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 15000); // poll every 15s
    return () => clearInterval(interval);
  }, []);

  const markAsRead = async (id: string) => {
    try {
      await apiPatch(`/notifications/${id}/read`);
      setNotifications((prev) => prev.map((n) => n.id === id ? { ...n, isRead: true } : n));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {}
  };

  const markAllRead = async () => {
    try {
      await apiPost('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {}
  };

  const formatTime = (d: string) => {
    const date = new Date(d);
    const now = new Date();
    if (date.toDateString() === now.toDateString()) {
      return date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
  };

  const notificationContent = (
    <div style={{ width: 360 }}>
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '8px 0', marginBottom: 8, borderBottom: '1px solid #1F1B17',
      }}>
        <Text strong>Уведомления</Text>
        {unreadCount > 0 && (
          <Button type="link" size="small" icon={<CheckOutlined />} onClick={markAllRead}>
            Прочитать все
          </Button>
        )}
      </div>

      {notifications.length === 0 ? (
        <Empty description="Нет уведомлений" style={{ padding: 24 }} />
      ) : (
        <List
          dataSource={notifications}
          style={{ maxHeight: 400, overflowY: 'auto' }}
          renderItem={(item) => (
            <List.Item
              onClick={() => !item.isRead && markAsRead(item.id)}
              style={{
                padding: '8px 4px',
                cursor: item.isRead ? 'default' : 'pointer',
                background: item.isRead ? undefined : 'rgba(212, 175, 55, 0.08)',
                borderRadius: 4,
              }}
            >
              <List.Item.Meta
                title={<Text style={{ fontSize: 13 }}>{item.title}</Text>}
                description={
                  <div>
                    <Text style={{ fontSize: 12, color: '#A09880' }}>{item.body}</Text>
                    <br />
                    <Text style={{ fontSize: 11, color: '#6B6355' }}>{formatTime(item.createdAt)}</Text>
                  </div>
                }
              />
              {!item.isRead && <Badge status="processing" />}
            </List.Item>
          )}
        />
      )}
    </div>
  );

  const profileMenu = {
    items: [
      {
        key: 'role',
        label: (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {user?.role === 'OWNER' ? 'Владелец' : 'Менеджер'}
          </Text>
        ),
        disabled: true,
      },
      { type: 'divider' as const },
      {
        key: 'logout',
        icon: <LogoutOutlined />,
        label: 'Выйти',
        onClick: logout,
        danger: true,
      },
    ],
  };

  return (
    <AntHeader
      style={{
        background: '#0A0A0A',
        padding: '0 24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'flex-end',
        borderBottom: '1px solid #1F1B17',
        height: 64,
      }}
    >
      <Space size={16}>
        <Popover
          content={notificationContent}
          trigger="click"
          open={popoverOpen}
          onOpenChange={setPopoverOpen}
          placement="bottomRight"
        >
          <Badge count={unreadCount} size="small" offset={[-2, 2]}>
            <BellOutlined style={{ fontSize: 18, cursor: 'pointer' }} />
          </Badge>
        </Popover>

        <Dropdown menu={profileMenu} trigger={['click']}>
          <Space style={{ cursor: 'pointer' }}>
            <Avatar icon={<UserOutlined />} size="small" />
            <Text>{user?.fullName || user?.email}</Text>
          </Space>
        </Dropdown>
      </Space>
    </AntHeader>
  );
}
