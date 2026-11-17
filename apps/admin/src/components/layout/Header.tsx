'use client';

import { useEffect, useState } from 'react';
import {
  App, Avatar, Badge, Button, Dropdown, Empty, Layout, List, Popover,
  Space, Typography,
} from 'antd';
import {
  BellOutlined, CameraOutlined, CheckOutlined, KeyOutlined, LogoutOutlined, UserOutlined,
} from '@ant-design/icons';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import ChangeAvatarModal from './ChangeAvatarModal';
import ChangePasswordModal from './ChangePasswordModal';
import { apiGet, apiPatch, apiPost } from '@/lib/api';
import type { NotificationItem } from '@zarify/shared-types';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { useAdminI18n, LOCALES, flowArrow, intlLocale } from '@/lib/i18n';

const { Header: AntHeader } = Layout;
const { Text } = Typography;

type Notification = NotificationItem;

const ADMIN_ORDER_STATUS_MAP: Record<string, string> = {
  NEW: 'orders.statusLabels.NEW',
  CONFIRMED: 'orders.statusLabels.CONFIRMED',
  PROCESSING: 'orders.statusLabels.PROCESSING',
  SHIPPED: 'orders.statusLabels.SHIPPED',
  DELIVERED: 'orders.statusLabels.DELIVERED',
  CANCELLED: 'orders.statusLabels.CANCELLED',
  PAID: 'orders.statusLabels.PAID',
};

const ADMIN_PAYMENT_STATUS_MAP: Record<string, string> = {
  UNPAID: 'orders.paymentStatus.UNPAID',
  PARTIAL: 'orders.paymentStatus.PARTIAL',
  PAID: 'orders.paymentStatus.PAID',
};

function getNotifTitle(item: Notification, t: (k: string) => string): string {
  if (item.type === 'order_status') {
    const isPayment = (item.metadata as Record<string, unknown> | null)?.isPaymentUpdate === true;
    return isPayment ? t('notifications.paymentStatusTitle') : t('notifications.orderStatusTitle');
  }
  if (item.type === 'new_order') return t('notifications.newOrderTitle');
  if (item.type === 'new_message') return t('notifications.newMessageTitle');
  return item.title;
}

/** A buyer's chat message opens that buyer's conversation. */
function chatLink(item: Notification): string | null {
  const buyerId = (item.metadata as Record<string, unknown> | null)?.buyerId;
  return item.type === 'new_message' && typeof buyerId === 'string'
    ? `/chat?buyer=${encodeURIComponent(buyerId)}`
    : null;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  RUB: '₽', USD: '$', EUR: '€', CNY: '¥', TRY: '₺',
};

function formatTotal(n: number, currencyCode?: string): string {
  const [int, dec] = n.toFixed(2).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const symbol = currencyCode ? (CURRENCY_SYMBOLS[currencyCode] ?? currencyCode) : '';
  return symbol ? `${grouped}.${dec} ${symbol}` : `${grouped}.${dec}`;
}

function buildAdminBody(item: Notification, t: (k: string) => string, arrow: string): string | null {
  const meta = (item.metadata as Record<string, unknown> | null) ?? {};
  const orderNum = meta.orderNumber as string | undefined;
  const isPayment = meta.isPaymentUpdate === true;

  if (orderNum && item.type === 'order_status') {
    const toStatus = meta.status as string | undefined;

    if (isPayment && toStatus) {
      const label = t(ADMIN_PAYMENT_STATUS_MAP[toStatus] ?? `orders.paymentStatus.${toStatus}`);
      return `${t('notifications.order')} ${orderNum}: ${t('notifications.paymentStatusLabel')} ${arrow} ${label}`;
    }

    const fromStatus = meta.fromStatus as string | undefined;
    if (fromStatus && toStatus) {
      const from = t(ADMIN_ORDER_STATUS_MAP[fromStatus] ?? `orders.statusLabels.${fromStatus}`);
      const to = t(ADMIN_ORDER_STATUS_MAP[toStatus] ?? `orders.statusLabels.${toStatus}`);
      return `${t('notifications.order')} ${orderNum}: ${from} ${arrow} ${to}`;
    }

    const total = meta.total as number | undefined;
    const currency = meta.currency as string | undefined;
    if (total !== undefined && currency) {
      return `${t('notifications.order')} ${orderNum}: ${formatTotal(total, currency)} — ${t('notifications.createdAwaitingPayment')}`;
    }
  }

  if (orderNum && item.type === 'new_order') {
    const total = meta.total as number | undefined;
    const currency = meta.currency as string | undefined;
    if (total !== undefined && currency) {
      return `${t('notifications.newOrderReceived')} ${orderNum}: ${formatTotal(total, currency)}`;
    }
  }

  // Fallback: translate status tokens in stored body
  if (!item.body) return null;
  return item.body.replace(/\b(NEW|CONFIRMED|PROCESSING|SHIPPED|DELIVERED|CANCELLED|PAID|UNPAID|PARTIAL)\b/g, (token) => {
    const key = isPayment
      ? (ADMIN_PAYMENT_STATUS_MAP[token] ?? ADMIN_ORDER_STATUS_MAP[token])
      : (ADMIN_ORDER_STATUS_MAP[token] ?? ADMIN_PAYMENT_STATUS_MAP[token]);
    return key ? t(key) : token;
  });
}

export default function Header() {
  const { user, logout } = useAuth();
  const { t, locale, dir, setLocale } = useAdminI18n();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const router = useRouter();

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
    const interval = setInterval(fetchNotifications, 15000);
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
      return date.toLocaleTimeString(intlLocale(locale), { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString(intlLocale(locale), { day: 'numeric', month: 'short' });
  };

  const notificationContent = (
    <div style={{ width: 360 }}>
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '8px 0', marginBottom: 8, borderBottom: '1px solid var(--border-light)',
      }}>
        <Text strong>{t('header.notifications')}</Text>
        {unreadCount > 0 && (
          <Button type="link" size="small" icon={<CheckOutlined />} onClick={markAllRead}>
            {t('header.markAllRead')}
          </Button>
        )}
      </div>

      {notifications.length === 0 ? (
        <Empty description={t('header.noNotifications')} style={{ padding: 24 }} />
      ) : (
        <List
          dataSource={notifications}
          style={{ maxHeight: 400, overflowY: 'auto' }}
          renderItem={(item) => (
            <List.Item
              onClick={() => {
                if (!item.isRead) markAsRead(item.id);
                const link = chatLink(item);
                if (link) {
                  setPopoverOpen(false);
                  router.push(link);
                }
              }}
              style={{
                padding: '8px 4px',
                cursor: item.isRead && !chatLink(item) ? 'default' : 'pointer',
                background: item.isRead ? undefined : 'rgba(212, 175, 55, 0.08)',
                borderRadius: 4,
              }}
            >
              <List.Item.Meta
                title={<Text style={{ fontSize: 13 }}>{getNotifTitle(item, t)}</Text>}
                description={
                  <div>
                    <Text style={{ fontSize: 12, color: '#A09880' }}>
                      {buildAdminBody(item, t, flowArrow(dir))}
                    </Text>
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

  const langMenuItems = LOCALES.map((loc) => ({
    key: loc.code,
    label: (
      <Space>
        <span>{loc.flag}</span>
        <span>{loc.label}</span>
      </Space>
    ),
    onClick: () => setLocale(loc.code),
  }));

  const profileMenu = {
    items: [
      {
        key: 'role',
        label: (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {user?.role === 'OWNER' ? t('header.owner') : t('header.manager')}
          </Text>
        ),
        disabled: true,
      },
      { type: 'divider' as const },
      {
        key: 'avatar',
        icon: <CameraOutlined />,
        label: t('header.changePhoto'),
        onClick: () => setAvatarOpen(true),
      },
      {
        key: 'password',
        icon: <KeyOutlined />,
        label: t('password.title'),
        onClick: () => setPasswordOpen(true),
      },
      {
        key: 'logout',
        icon: <LogoutOutlined />,
        label: t('header.logout'),
        onClick: logout,
        danger: true,
      },
    ],
  };

  const currentLocale = LOCALES.find((l) => l.code === locale) ?? LOCALES[1];

  return (
    <AntHeader
      style={{
        background: 'var(--bg-page)',
        padding: '0 24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'flex-end',
        borderBottom: '1px solid var(--border-light)',
        height: 64,
      }}
    >
      <Space size={16}>
        <ThemeToggle />

        <Dropdown menu={{ items: langMenuItems, selectedKeys: [locale] }} trigger={['click']}>
          <Button
            type="text"
            size="small"
            style={{ color: '#A09880', fontWeight: 500, minWidth: 44 }}
          >
            {currentLocale.flag} {currentLocale.label}
          </Button>
        </Dropdown>

        <Popover
          content={notificationContent}
          trigger="click"
          open={popoverOpen}
          onOpenChange={setPopoverOpen}
          placement={dir === 'rtl' ? 'bottomLeft' : 'bottomRight'}
        >
          <Badge count={unreadCount} size="small" offset={[-2, 2]}>
            <BellOutlined style={{ fontSize: 18, cursor: 'pointer' }} />
          </Badge>
        </Popover>

        <Dropdown menu={profileMenu} trigger={['click']}>
          <Space style={{ cursor: 'pointer' }}>
            <Avatar
              src={user?.avatarUrl || undefined}
              icon={!user?.avatarUrl ? <UserOutlined /> : undefined}
              size="small"
            />
            <Text>{user?.fullName || user?.email}</Text>
          </Space>
        </Dropdown>
      </Space>
      <ChangePasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />
      <ChangeAvatarModal open={avatarOpen} onClose={() => setAvatarOpen(false)} />
    </AntHeader>
  );
}
