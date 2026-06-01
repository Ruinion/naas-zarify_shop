'use client';

import { useEffect, useState } from 'react';
import {
  App, Badge, Button, Card, Col, Descriptions, Drawer, Row, Select, Space,
  Table, Tag, Timeline, Popconfirm, Statistic,
} from 'antd';
import { EyeOutlined } from '@ant-design/icons';
import { apiGet, apiPatch } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';

interface OrderItem {
  name: string;
  sku: string;
  quantity: number;
  unitPrice: string;
  total: string;
}

interface Order {
  id: string;
  orderNumber: string;
  status: string;
  subtotal: string;
  deliveryCost: string;
  total: string;
  country: string;
  deliveryType: string;
  trackingNumber: string | null;
  createdAt: string;
  paidAt: string | null;
  items: OrderItem[];
  user: { id: string; email: string; fullName: string | null; companyName: string | null };
  address?: { city: string; street: string; country: string };
}

const STATUS_COLORS: Record<string, string> = {
  NEW: 'default', PAID: 'blue', PROCESSING: 'orange',
  SHIPPED: 'cyan', DELIVERED: 'green', CANCELLED: 'red',
};

const NEXT_STATUSES: Record<string, string[]> = {
  NEW: ['PAID', 'CANCELLED'],
  PAID: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

export default function OrdersPage() {
  const { message } = App.useApp();
  const { t } = useAdminI18n();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>();
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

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

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const data = await apiGet<Order[]>('/orders');
      setOrders(data);
    } catch {
      message.error(t('orders.loadError'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchOrders(); }, []);

  const changeStatus = async (orderId: string, status: string) => {
    try {
      await apiPatch(`/orders/${orderId}/status`, { status });
      message.success(`${t('orders.statusChanged')} "${statusLabels[status]}"`);
      fetchOrders();
      if (selectedOrder?.id === orderId) {
        const updated = await apiGet<Order>(`/orders/${orderId}`);
        setSelectedOrder(updated);
      }
    } catch (err: any) {
      message.error(err?.response?.data?.message || t('orders.statusChangeError'));
    }
  };

  const openDetail = (order: Order) => {
    setSelectedOrder(order);
    setDrawerOpen(true);
  };

  const filtered = statusFilter
    ? orders.filter((o) => o.status === statusFilter)
    : orders;

  const columns = [
    {
      title: t('orders.order'), dataIndex: 'orderNumber', width: 180,
      render: (num: string, r: Order) => (
        <a onClick={() => openDetail(r)} style={{ fontWeight: 500 }}>{num}</a>
      ),
    },
    {
      title: t('orders.customer'),
      render: (_: unknown, r: Order) => r.user.companyName || r.user.fullName || r.user.email,
    },
    {
      title: t('orders.status'), dataIndex: 'status', width: 140,
      render: (s: string) => <Tag color={STATUS_COLORS[s]}>{statusLabels[s]}</Tag>,
    },
    {
      title: t('orders.amount'), dataIndex: 'total', width: 140,
      render: (v: string) => `${Number(v).toFixed(2)} ₽`,
    },
    {
      title: t('orders.country'), dataIndex: 'country', width: 100,
      render: (c: string) => countryLabels[c] || c,
    },
    {
      title: t('orders.date'), dataIndex: 'createdAt', width: 160,
      render: (d: string) => new Date(d).toLocaleString(),
    },
    {
      title: '', width: 130,
      render: (_: unknown, r: Order) => {
        const next = NEXT_STATUSES[r.status] || [];
        if (next.length === 0) return null;
        return (
          <Space>
            {next.map((s) => (
              <Popconfirm
                key={s}
                title={`${t('orders.changeStatusConfirm')} "${statusLabels[s]}"?`}
                onConfirm={() => changeStatus(r.id, s)}
              >
                <Button size="small" type={s === 'CANCELLED' ? 'default' : 'primary'} danger={s === 'CANCELLED'}>
                  {statusLabels[s]}
                </Button>
              </Popconfirm>
            ))}
          </Space>
        );
      },
    },
  ];

  return (
    <>
      <div className="page-header">
        <h1>{t('orders.title')}</h1>
        <Select
          placeholder={t('orders.statusFilter')}
          allowClear
          style={{ width: 200 }}
          value={statusFilter}
          onChange={setStatusFilter}
          options={Object.entries(statusLabels).map(([v, l]) => ({ value: v, label: l }))}
        />
      </div>

      <Row gutter={16} style={{ marginBottom: 24 }}>
        {['NEW', 'PAID', 'PROCESSING', 'SHIPPED'].map((s) => (
          <Col span={6} key={s}>
            <Card size="small">
              <Statistic
                title={statusLabels[s]}
                value={orders.filter((o) => o.status === s).length}
                valueStyle={{ color: s === 'NEW' ? '#faad14' : undefined }}
              />
            </Card>
          </Col>
        ))}
      </Row>

      <Table dataSource={filtered} columns={columns} rowKey="id" loading={loading} pagination={{ pageSize: 20 }} />

      <Drawer
        title={`${t('orders.order')} ${selectedOrder?.orderNumber}`}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={600}
      >
        {selectedOrder && (
          <>
            <Descriptions column={2} bordered size="small" style={{ marginBottom: 24 }}>
              <Descriptions.Item label={t('orders.status')}>
                <Tag color={STATUS_COLORS[selectedOrder.status]}>{statusLabels[selectedOrder.status]}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label={t('orders.date')}>
                {new Date(selectedOrder.createdAt).toLocaleString()}
              </Descriptions.Item>
              <Descriptions.Item label={t('orders.customer')}>
                {selectedOrder.user.companyName || selectedOrder.user.fullName}
              </Descriptions.Item>
              <Descriptions.Item label="Email">{selectedOrder.user.email}</Descriptions.Item>
              <Descriptions.Item label={t('orders.country')}>{countryLabels[selectedOrder.country]}</Descriptions.Item>
              <Descriptions.Item label={t('orders.delivery')}>{deliveryLabels[selectedOrder.deliveryType]}</Descriptions.Item>
              <Descriptions.Item label={t('orders.subtotal')}>
                {Number(selectedOrder.subtotal).toFixed(2)} ₽
              </Descriptions.Item>
              <Descriptions.Item label={t('orders.delivery')}>
                {Number(selectedOrder.deliveryCost).toFixed(2)} ₽
              </Descriptions.Item>
              <Descriptions.Item label={t('orders.total')} span={2}>
                <span style={{ fontSize: 18, fontWeight: 600 }}>{Number(selectedOrder.total).toFixed(2)} ₽</span>
              </Descriptions.Item>
              {selectedOrder.trackingNumber && (
                <Descriptions.Item label={t('orders.trackingNumber')} span={2}>
                  {selectedOrder.trackingNumber}
                </Descriptions.Item>
              )}
            </Descriptions>

            <h4 style={{ marginBottom: 12 }}>{t('orders.items')}</h4>
            <Table
              dataSource={selectedOrder.items}
              rowKey="sku"
              size="small"
              pagination={false}
              columns={[
                { title: t('orders.product'), dataIndex: 'name' },
                { title: t('orders.sku'), dataIndex: 'sku', width: 100 },
                { title: t('orders.qty'), dataIndex: 'quantity', width: 80 },
                { title: t('orders.pricePerUnit'), dataIndex: 'unitPrice', width: 100, render: (v: string) => `${Number(v).toFixed(2)} ₽` },
                { title: t('orders.total'), dataIndex: 'total', width: 120, render: (v: string) => `${Number(v).toFixed(2)} ₽` },
              ]}
            />

            {NEXT_STATUSES[selectedOrder.status]?.length > 0 && (
              <Space style={{ marginTop: 24 }}>
                {NEXT_STATUSES[selectedOrder.status].map((s) => (
                  <Popconfirm
                    key={s}
                    title={`${t('orders.changeStatusConfirm')} "${statusLabels[s]}"?`}
                    onConfirm={() => changeStatus(selectedOrder.id, s)}
                  >
                    <Button type={s === 'CANCELLED' ? 'default' : 'primary'} danger={s === 'CANCELLED'}>
                      {statusLabels[s]}
                    </Button>
                  </Popconfirm>
                ))}
              </Space>
            )}
          </>
        )}
      </Drawer>
    </>
  );
}
