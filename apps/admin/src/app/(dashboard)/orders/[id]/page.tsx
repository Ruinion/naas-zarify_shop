'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  App, Button, Card, Col, Descriptions, Divider,
  Row, Space, Spin, Table, Tag, Popconfirm,
} from 'antd';
import { ArrowLeftOutlined } from '@ant-design/icons';
import type { OrderDetail, OrderItemView } from '@zarify/shared-types';
import { apiGet, apiPatch } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';

const STATUS_COLORS: Record<string, string> = {
  NEW: 'gold', PAID: 'blue', PROCESSING: 'orange',
  SHIPPED: 'cyan', DELIVERED: 'green', CANCELLED: 'red',
};

const PAYMENT_STATUS_COLORS: Record<string, string> = {
  UNPAID: 'gold', PARTIAL: 'orange', PAID: 'green',
};

const NEXT_STATUSES: Record<string, string[]> = {
  NEW: ['PAID', 'CANCELLED'],
  PAID: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

function formatRub(v: number): string {
  const int = Math.floor(v);
  const dec = Math.round((v - int) * 100);
  const intStr = int.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return dec > 0 ? `${intStr}.${String(dec).padStart(2, '0')} ₽` : `${intStr} ₽`;
}

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { message } = App.useApp();
  const { t } = useAdminI18n();

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const statusLabels: Record<string, string> = {
    NEW: t('orders.statusLabels.NEW'),
    PAID: t('orders.statusLabels.PAID'),
    PROCESSING: t('orders.statusLabels.PROCESSING'),
    SHIPPED: t('orders.statusLabels.SHIPPED'),
    DELIVERED: t('orders.statusLabels.DELIVERED'),
    CANCELLED: t('orders.statusLabels.CANCELLED'),
  };

  const deliveryLabels: Record<string, string> = {
    TRUCK: t('orders.deliveryLabels.TRUCK'),
    RAILWAY: t('orders.deliveryLabels.RAILWAY'),
    AIR: t('orders.deliveryLabels.AIR'),
  };

  const countryLabels: Record<string, string> = {
    RU: t('orders.countryLabels.RU'),
    BY: t('orders.countryLabels.BY'),
    TR: t('orders.countryLabels.TR'),
  };

  useEffect(() => {
    apiGet<OrderDetail>(`/orders/${id}`)
      .then(setOrder)
      .catch(() => message.error(t('orders.loadError')))
      .finally(() => setLoading(false));
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeStatus = async (status: string) => {
    if (!order) return;
    try {
      await apiPatch(`/orders/${order.id}/status`, { status });
      const updated = await apiGet<OrderDetail>(`/orders/${order.id}`);
      setOrder(updated);
      message.success(`${t('orders.statusChanged')} ${statusLabels[status]}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t('orders.statusChangeError');
      message.error(msg);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh' }}>
        <Spin size="large" />
      </div>
    );
  }

  if (!order) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-secondary)' }}>
        {t('orders.loadError')}
      </div>
    );
  }

  const addr = order.addressFull;

  const addrLines: string[] = [];
  if (addr?.zipCode) addrLines.push(addr.zipCode);
  if (addr?.city) addrLines.push(addr.city);
  if (addr?.street) addrLines.push(addr.street);
  if (addr?.building) addrLines.push(`${t('orders.addressBuilding')} ${addr.building}`);
  if (addr?.apartment) addrLines.push(`${t('orders.addressApartment')} ${addr.apartment}`);

  return (
    <div style={{ padding: '24px 32px', maxWidth: 1200, margin: '0 auto' }}>

      {/* ── Page header ── */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexWrap: 'wrap', gap: 12, marginBottom: 24,
      }}>
        <Space size={12} align="center">
          <Button
            icon={<ArrowLeftOutlined />}
            type="text"
            onClick={() => router.back()}
          />
          <span style={{ fontWeight: 700, fontSize: 20 }}>
            {t('orders.order')} {order.orderNumber}
          </span>
          <Tag color={STATUS_COLORS[order.status]}>{statusLabels[order.status]}</Tag>
          <Tag color={PAYMENT_STATUS_COLORS[order.paymentStatus]}>
            {t(`orders.paymentStatus.${order.paymentStatus}`)}
          </Tag>
          <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
            {new Date(order.createdAt).toLocaleString()}
          </span>
        </Space>

        {/* Status actions */}
        {(NEXT_STATUSES[order.status]?.length ?? 0) > 0 && (
          <Space wrap>
            {NEXT_STATUSES[order.status].map((s) => (
              <Popconfirm
                key={s}
                title={`${t('orders.changeStatusConfirm')} "${statusLabels[s]}"?`}
                onConfirm={() => changeStatus(s)}
              >
                <Button
                  type={s === 'CANCELLED' ? 'default' : 'primary'}
                  danger={s === 'CANCELLED'}
                  size="small"
                >
                  {statusLabels[s]}
                </Button>
              </Popconfirm>
            ))}
          </Space>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

        {/* ── Buyer + Financial summary ── */}
        <Row gutter={16}>
          <Col xs={24} lg={12}>
            <Card
              size="small"
              title={t('orders.customer')}
              style={{ border: '1px solid var(--border-light)', height: '100%' }}
            >
              <Descriptions column={1} size="small">
                <Descriptions.Item label={t('orders.customer')}>
                  <span style={{ fontWeight: 600 }}>
                    {order.buyer?.companyName || order.buyer?.fullName || '—'}
                  </span>
                  {order.buyer?.companyName && order.buyer?.fullName && (
                    <span style={{ color: 'var(--text-secondary)', marginLeft: 8 }}>
                      ({order.buyer.fullName})
                    </span>
                  )}
                </Descriptions.Item>
                <Descriptions.Item label="Email">
                  {order.buyer?.email
                    ? <a href={`mailto:${order.buyer.email}`}>{order.buyer.email}</a>
                    : '—'}
                </Descriptions.Item>
              </Descriptions>
            </Card>
          </Col>

          <Col xs={24} lg={12}>
            <Card
              size="small"
              title={t('orders.summary')}
              style={{ border: '1px solid var(--border-light)', height: '100%' }}
            >
              <Descriptions column={2} size="small">
                <Descriptions.Item label={t('orders.subtotal')}>
                  {formatRub(order.subtotal)}
                </Descriptions.Item>
                <Descriptions.Item label={t('orders.deliveryCost')}>
                  {formatRub(order.deliveryCost)}
                </Descriptions.Item>
                {order.paidAt && (
                  <Descriptions.Item label={t('orders.paidAt')} span={2}>
                    {new Date(order.paidAt).toLocaleString()}
                  </Descriptions.Item>
                )}
                <Descriptions.Item label={t('orders.total')} span={2}>
                  <span style={{ fontSize: 22, fontWeight: 700 }}>{formatRub(order.total)}</span>
                </Descriptions.Item>
              </Descriptions>
            </Card>
          </Col>
        </Row>

        {/* ── Delivery + Address ── */}
        <Card
          size="small"
          title={t('orders.delivery')}
          style={{ border: '1px solid var(--border-light)' }}
        >
          <Row gutter={32}>
            {/* Delivery method, country, tracking */}
            <Col xs={24} md={10}>
              <Descriptions column={1} size="small">
                <Descriptions.Item label={t('orders.delivery')}>
                  {deliveryLabels[order.deliveryType]}
                </Descriptions.Item>
                <Descriptions.Item label={t('orders.country')}>
                  {countryLabels[order.country]}
                </Descriptions.Item>
                {order.trackingNumber && (
                  <Descriptions.Item label={t('orders.trackingNumber')}>
                    <span style={{ fontFamily: 'monospace', fontWeight: 500 }}>
                      {order.trackingNumber}
                    </span>
                  </Descriptions.Item>
                )}
              </Descriptions>
            </Col>

            <Col xs={0} md={1} style={{ display: 'flex', justifyContent: 'center' }}>
              <Divider type="vertical" style={{ height: '100%' }} />
            </Col>

            {/* Full structured address */}
            <Col xs={24} md={13}>
              <div style={{
                fontSize: 11, color: 'var(--text-tertiary)', marginBottom: 8,
                textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600,
              }}>
                {t('orders.address')}
                {addr?.label && (
                  <Tag style={{ marginLeft: 8 }} color="default">{addr.label}</Tag>
                )}
              </div>
              {addrLines.length > 0 ? (
                <div style={{ lineHeight: 1.9 }}>
                  {addrLines.map((line, i) => (
                    <div key={i} style={{
                      color: i === 0 && addr?.zipCode ? 'var(--text-secondary)' : 'var(--text-primary)',
                      fontWeight: i === 0 && addr?.zipCode ? 400 : 500,
                    }}>
                      {line}
                    </div>
                  ))}
                </div>
              ) : (
                <span style={{ color: 'var(--text-tertiary)' }}>—</span>
              )}
            </Col>
          </Row>
        </Card>

        {/* ── Products table ── */}
        <Card
          size="small"
          title={t('orders.items')}
          style={{ border: '1px solid var(--border-light)' }}
        >
          <Table
            dataSource={order.items}
            rowKey="id"
            size="small"
            pagination={false}
            columns={[
              {
                title: t('orders.product'),
                dataIndex: 'name',
                render: (name: string, item: OrderItemView) => (
                  <div>
                    <div style={{ fontWeight: 500 }}>{name}</div>
                    {item.variantLabel && (
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                        {item.variantLabel}
                      </div>
                    )}
                  </div>
                ),
              },
              {
                title: t('orders.sku'),
                dataIndex: 'sku',
                width: 160,
                render: (sku: string) => (
                  <span style={{ fontFamily: 'monospace', fontSize: 12, color: 'var(--text-secondary)' }}>
                    {sku}
                  </span>
                ),
              },
              {
                title: t('orders.pricePerUnit'),
                dataIndex: 'unitPrice',
                width: 140,
                align: 'right' as const,
                render: (v: number) => formatRub(v),
              },
              {
                title: t('orders.qty'),
                dataIndex: 'quantity',
                width: 60,
                align: 'center' as const,
              },
              {
                title: t('orders.total'),
                dataIndex: 'total',
                width: 140,
                align: 'right' as const,
                render: (v: number) => (
                  <span style={{ fontWeight: 600 }}>{formatRub(v)}</span>
                ),
              },
            ]}
            summary={() => (
              <Table.Summary.Row>
                <Table.Summary.Cell index={0} colSpan={3} />
                <Table.Summary.Cell index={3} align="right" colSpan={2}>
                  <span style={{ fontWeight: 700, fontSize: 15 }}>
                    {t('orders.total')}: {formatRub(order.total)}
                  </span>
                </Table.Summary.Cell>
              </Table.Summary.Row>
            )}
          />
        </Card>

      </div>
    </div>
  );
}
