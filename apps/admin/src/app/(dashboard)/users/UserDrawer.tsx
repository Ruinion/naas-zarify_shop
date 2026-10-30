'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Button, Descriptions, Drawer, Empty, Spin, Table, Tabs, Tag, Tooltip,
} from 'antd';
import { EnvironmentOutlined, StarFilled, ArrowRightOutlined } from '@ant-design/icons';
import type { AdminUserDetail, AdminUserCartItem, OrderListItem } from '@zarify/shared-types';
import { apiGet } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';
import { formatPhone } from '@/lib/formatPhone';

interface Props {
  userId: string | null;
  onClose: () => void;
}

const STATUS_COLOR: Record<string, string> = {
  NEW: 'blue', CONFIRMED: 'geekblue', PAID: 'green', PROCESSING: 'orange',
  SHIPPED: 'cyan', DELIVERED: 'green', CANCELLED: 'red',
};
const PAYMENT_COLOR: Record<string, string> = {
  UNPAID: 'default', PARTIAL: 'orange', PAID: 'green',
};

export function UserDrawer({ userId, onClose }: Props) {
  const router = useRouter();
  const { t } = useAdminI18n();

  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [cart, setCart] = useState<AdminUserCartItem[]>([]);
  const [orders, setOrders] = useState<OrderListItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!userId) { setDetail(null); setCart([]); setOrders([]); return; }
    setLoading(true);
    Promise.all([
      apiGet<AdminUserDetail>(`/users/${userId}/detail`),
      apiGet<AdminUserCartItem[]>(`/users/${userId}/cart`),
      apiGet<OrderListItem[]>(`/users/${userId}/orders`),
    ]).then(([d, c, o]) => {
      setDetail(d);
      setCart(c);
      setOrders(o);
    }).finally(() => setLoading(false));
  }, [userId]);

  const displayName = detail
    ? (detail.accountType === 'COMPANY'
        ? (detail.companyName || detail.fullName || detail.email)
        : (detail.fullName || detail.email))
    : '';

  // ── Profile tab ──────────────────────────────────────────────────────────────
  const profileTab = !detail ? null : (
    <Descriptions
      bordered
      size="small"
      column={1}
      labelStyle={{ width: 160, fontSize: 12, color: 'var(--text-tertiary)', whiteSpace: 'nowrap' }}
      contentStyle={{ fontSize: 13 }}
    >
      <Descriptions.Item label={t('users.colType')}>
        <Tag color={detail.accountType === 'COMPANY' ? 'blue' : 'gold'}>
          {detail.accountType === 'COMPANY' ? t('users.company') : t('users.individual')}
        </Tag>
      </Descriptions.Item>
      {detail.fullName && (
        <Descriptions.Item label={t('users.colName')}>{detail.fullName}</Descriptions.Item>
      )}
      {detail.companyName && (
        <Descriptions.Item label={t('users.company')}>{detail.companyName}</Descriptions.Item>
      )}
      {detail.legalName && (
        <Descriptions.Item label={t('users.drawer.legalName')}>{detail.legalName}</Descriptions.Item>
      )}
      {detail.inn && (
        <Descriptions.Item label={t('users.colInn')}>
          <span style={{ fontFamily: 'monospace' }}>{detail.inn}</span>
        </Descriptions.Item>
      )}
      {detail.kpp && (
        <Descriptions.Item label={t('users.drawer.kpp')}>
          <span style={{ fontFamily: 'monospace' }}>{detail.kpp}</span>
        </Descriptions.Item>
      )}
      <Descriptions.Item label={t('users.colEmail')}>{detail.email}</Descriptions.Item>
      {detail.phone && (
        <Descriptions.Item label={t('users.colPhone')}>{formatPhone(detail.phone)}</Descriptions.Item>
      )}
      <Descriptions.Item label={t('users.drawer.registered')}>
        {new Date(detail.createdAt).toLocaleDateString('ru-RU', {
          day: '2-digit', month: '2-digit', year: 'numeric',
        })}
      </Descriptions.Item>
      <Descriptions.Item label={t('users.drawer.language')}>{detail.language}</Descriptions.Item>
      <Descriptions.Item label={t('users.drawer.currency')}>{detail.currency}</Descriptions.Item>
      <Descriptions.Item label={t('users.colStatus')}>
        {detail.isBlocked
          ? <Tag color="red">{t('users.statusBlocked')}</Tag>
          : <Tag color="green">{t('users.statusActive')}</Tag>}
      </Descriptions.Item>
    </Descriptions>
  );

  // ── Addresses tab ─────────────────────────────────────────────────────────────
  const addressesTab = !detail ? null : detail.addresses.length === 0
    ? <Empty description={t('users.drawer.noAddresses')} style={{ padding: '32px 0' }} />
    : (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 4 }}>
        {detail.addresses.map((a) => {
          const lines = [
            a.street
              ? `${a.street}${a.building ? `, ${a.building}` : ''}${a.apartment ? `, кв. ${a.apartment}` : ''}`
              : null,
            `${a.zipCode ? `${a.zipCode}, ` : ''}${a.city}`,
            a.country,
          ].filter(Boolean) as string[];

          return (
            <div
              key={a.id}
              style={{
                border: '1px solid var(--border-light)',
                borderRadius: 8,
                padding: '10px 14px',
                background: a.isPrimary ? 'var(--bg-subtle, #fafafa)' : '#fff',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <EnvironmentOutlined style={{ color: 'var(--text-tertiary)', fontSize: 13 }} />
                <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>
                  {a.label || a.city}
                </span>
                {a.isPrimary && (
                  <Tag
                    icon={<StarFilled style={{ fontSize: 10 }} />}
                    color="gold"
                    style={{ fontSize: 11, lineHeight: '18px', padding: '0 6px', marginInlineEnd: 0 }}
                  >
                    {t('users.drawer.primaryBadge')}
                  </Tag>
                )}
              </div>
              {lines.map((line, i) => (
                <div key={i} style={{ fontSize: 12, color: 'var(--text-secondary)', paddingInlineStart: 21 }}>
                  {line}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    );

  // ── Cart tab ──────────────────────────────────────────────────────────────────
  const cartTotal = cart.reduce((s, i) => s + i.total, 0);

  const cartColumns = [
    {
      title: t('users.drawer.colProduct'),
      key: 'product',
      render: (_: unknown, item: AdminUserCartItem) => (
        <div>
          <div style={{ fontSize: 13, color: 'var(--text-primary)', fontWeight: 500 }}>
            {item.productName}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-tertiary)', fontFamily: 'monospace' }}>
            {item.productSku}
          </div>
        </div>
      ),
    },
    {
      title: t('users.drawer.colQty'),
      dataIndex: 'quantity',
      key: 'quantity',
      width: 55,
      align: 'end' as const,
      render: (q: number) => <span style={{ fontSize: 13 }}>{q}</span>,
    },
    {
      title: t('users.drawer.colPrice'),
      dataIndex: 'unitPrice',
      key: 'unitPrice',
      width: 110,
      align: 'end' as const,
      // Cart lines are catalog prices: yuan until an order converts them.
      render: (p: number) => (
        <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
          {p.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ¥
        </span>
      ),
    },
    {
      title: t('users.drawer.colSubtotal'),
      dataIndex: 'total',
      key: 'total',
      width: 110,
      align: 'end' as const,
      render: (v: number) => (
        <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)' }}>
          {v.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ¥
        </span>
      ),
    },
  ];

  const cartTab = cart.length === 0
    ? <Empty description={t('users.drawer.emptyCart')} style={{ padding: '32px 0' }} />
    : (
      <>
        <Table
          dataSource={cart}
          columns={cartColumns}
          rowKey="id"
          size="small"
          pagination={false}
          style={{ marginTop: 4 }}
        />
        <div style={{
          display: 'flex', justifyContent: 'flex-end', alignItems: 'center',
          gap: 8, marginTop: 10, paddingTop: 10,
          borderTop: '1px solid var(--border-light)',
        }}>
          <span style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>
            {t('users.drawer.cartTotal')}:
          </span>
          <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>
            {cartTotal.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ¥
          </span>
        </div>
      </>
    );

  // ── Orders tab ────────────────────────────────────────────────────────────────
  const orderColumns = [
    {
      title: '№',
      dataIndex: 'orderNumber',
      key: 'orderNumber',
      render: (n: string) => (
        <span style={{ fontSize: 12, fontFamily: 'monospace', color: 'var(--text-secondary)' }}>{n}</span>
      ),
    },
    {
      title: t('orders.colDate'),
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 90,
      render: (d: string) => (
        <span style={{ fontSize: 12, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
          {new Date(d).toLocaleDateString('ru-RU')}
        </span>
      ),
    },
    {
      title: t('orders.colStatus'),
      dataIndex: 'status',
      key: 'status',
      width: 110,
      render: (s: string) => <Tag color={STATUS_COLOR[s] ?? 'default'} style={{ fontSize: 11 }}>{s}</Tag>,
    },
    {
      title: t('orders.colPayment'),
      dataIndex: 'paymentStatus',
      key: 'paymentStatus',
      width: 80,
      render: (s: string) => <Tag color={PAYMENT_COLOR[s] ?? 'default'} style={{ fontSize: 11 }}>{s}</Tag>,
    },
    {
      title: t('orders.colTotal'),
      dataIndex: 'total',
      key: 'total',
      width: 110,
      align: 'end' as const,
      render: (v: number) => (
        <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)' }}>
          {v.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₽
        </span>
      ),
    },
    {
      key: 'open',
      width: 40,
      render: (_: unknown, o: OrderListItem) => (
        <Tooltip title={t('users.drawer.openOrder')}>
          <Button
            type="text"
            size="small"
            icon={<ArrowRightOutlined className="rtl-mirror" />}
            onClick={(e) => { e.stopPropagation(); router.push(`/orders/${o.id}`); }}
          />
        </Tooltip>
      ),
    },
  ];

  const ordersTab = orders.length === 0
    ? <Empty description={t('users.drawer.noOrders')} style={{ padding: '32px 0' }} />
    : (
      <Table
        dataSource={orders}
        columns={orderColumns}
        rowKey="id"
        size="small"
        pagination={false}
        onRow={(o) => ({ onClick: () => router.push(`/orders/${o.id}`) })}
        style={{ marginTop: 4, cursor: 'pointer' }}
      />
    );

  // ── Tab items ─────────────────────────────────────────────────────────────────
  const tabItems = [
    {
      key: 'profile',
      label: t('users.drawer.profile'),
      children: profileTab,
    },
    {
      key: 'addresses',
      label: detail ? `${t('users.drawer.addresses')} (${detail.addresses.length})` : t('users.drawer.addresses'),
      children: addressesTab,
    },
    {
      key: 'cart',
      label: cart.length ? `${t('users.drawer.cart')} (${cart.length})` : t('users.drawer.cart'),
      children: cartTab,
    },
    {
      key: 'orders',
      label: orders.length ? `${t('users.drawer.orders')} (${orders.length})` : t('users.drawer.orders'),
      children: ordersTab,
    },
  ];

  return (
    <Drawer
      open={!!userId}
      onClose={onClose}
      width={680}
      destroyOnClose
      styles={{ body: { padding: '0 20px 20px', overflow: 'auto' } }}
      title={
        loading || !detail ? null : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>
              {displayName}
            </span>
            <Tag color={detail.accountType === 'COMPANY' ? 'blue' : 'gold'} style={{ marginInlineEnd: 0 }}>
              {detail.accountType === 'COMPANY' ? t('users.company') : t('users.individual')}
            </Tag>
            {detail.isBlocked
              ? <Tag color="red" style={{ marginInlineEnd: 0 }}>{t('users.statusBlocked')}</Tag>
              : <Tag color="green" style={{ marginInlineEnd: 0 }}>{t('users.statusActive')}</Tag>}
            {detail.email !== displayName && (
              <span style={{ fontSize: 12, color: 'var(--text-tertiary)', fontWeight: 400 }}>
                {detail.email}
              </span>
            )}
          </div>
        )
      }
    >
      {loading
        ? <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 60 }}><Spin /></div>
        : <Tabs items={tabItems} size="small" />}
    </Drawer>
  );
}
