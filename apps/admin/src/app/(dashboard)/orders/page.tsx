'use client';

import { useEffect, useState } from 'react';
import {
  Badge, Button, Card, Col, Descriptions, Drawer, Row, Select, Space,
  Table, Tag, Timeline, message, Popconfirm, Statistic,
} from 'antd';
import { EyeOutlined } from '@ant-design/icons';
import { apiGet, apiPatch } from '@/lib/api';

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

const STATUS_LABELS: Record<string, string> = {
  NEW: 'Новый', PAID: 'Оплачен', PROCESSING: 'В обработке',
  SHIPPED: 'Отправлен', DELIVERED: 'Доставлен', CANCELLED: 'Отменён',
};

const NEXT_STATUSES: Record<string, string[]> = {
  NEW: ['PAID', 'CANCELLED'],
  PAID: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

const DELIVERY_LABELS: Record<string, string> = {
  TRUCK: 'Фура', RAILWAY: 'Ж/Д', AIR: 'Авиа',
};

const COUNTRY_LABELS: Record<string, string> = {
  RU: 'Россия', BY: 'Беларусь', TR: 'Турция',
};

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>();
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const data = await apiGet<Order[]>('/orders');
      setOrders(data);
    } catch {
      message.error('Ошибка загрузки заказов');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchOrders(); }, []);

  const changeStatus = async (orderId: string, status: string) => {
    try {
      await apiPatch(`/orders/${orderId}/status`, { status });
      message.success(`Статус изменён на "${STATUS_LABELS[status]}"`);
      fetchOrders();
      if (selectedOrder?.id === orderId) {
        const updated = await apiGet<Order>(`/orders/${orderId}`);
        setSelectedOrder(updated);
      }
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Ошибка смены статуса');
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
      title: '№ заказа', dataIndex: 'orderNumber', width: 180,
      render: (num: string, r: Order) => (
        <a onClick={() => openDetail(r)} style={{ fontWeight: 500 }}>{num}</a>
      ),
    },
    {
      title: 'Покупатель',
      render: (_: unknown, r: Order) => r.user.companyName || r.user.fullName || r.user.email,
    },
    {
      title: 'Статус', dataIndex: 'status', width: 140,
      render: (s: string) => <Tag color={STATUS_COLORS[s]}>{STATUS_LABELS[s]}</Tag>,
    },
    {
      title: 'Сумма', dataIndex: 'total', width: 140,
      render: (v: string) => `${Number(v).toFixed(2)} ₽`,
    },
    {
      title: 'Страна', dataIndex: 'country', width: 100,
      render: (c: string) => COUNTRY_LABELS[c] || c,
    },
    {
      title: 'Дата', dataIndex: 'createdAt', width: 160,
      render: (d: string) => new Date(d).toLocaleString('ru-RU'),
    },
    {
      title: '', width: 130,
      render: (_: unknown, r: Order) => {
        const next = NEXT_STATUSES[r.status] || [];
        if (next.length === 0) return null;
        return (
          <Space>
            {next.map((s) => (
              <Popconfirm key={s} title={`Сменить на "${STATUS_LABELS[s]}"?`} onConfirm={() => changeStatus(r.id, s)}>
                <Button size="small" type={s === 'CANCELLED' ? 'default' : 'primary'} danger={s === 'CANCELLED'}>
                  {STATUS_LABELS[s]}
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
        <h1>Заказы</h1>
        <Select
          placeholder="Фильтр по статусу"
          allowClear
          style={{ width: 200 }}
          value={statusFilter}
          onChange={setStatusFilter}
          options={Object.entries(STATUS_LABELS).map(([v, l]) => ({ value: v, label: l }))}
        />
      </div>

      <Row gutter={16} style={{ marginBottom: 24 }}>
        {['NEW', 'PAID', 'PROCESSING', 'SHIPPED'].map((s) => (
          <Col span={6} key={s}>
            <Card size="small">
              <Statistic
                title={STATUS_LABELS[s]}
                value={orders.filter((o) => o.status === s).length}
                valueStyle={{ color: s === 'NEW' ? '#faad14' : undefined }}
              />
            </Card>
          </Col>
        ))}
      </Row>

      <Table dataSource={filtered} columns={columns} rowKey="id" loading={loading} pagination={{ pageSize: 20 }} />

      <Drawer
        title={`Заказ ${selectedOrder?.orderNumber}`}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={600}
      >
        {selectedOrder && (
          <>
            <Descriptions column={2} bordered size="small" style={{ marginBottom: 24 }}>
              <Descriptions.Item label="Статус">
                <Tag color={STATUS_COLORS[selectedOrder.status]}>{STATUS_LABELS[selectedOrder.status]}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Дата">{new Date(selectedOrder.createdAt).toLocaleString('ru-RU')}</Descriptions.Item>
              <Descriptions.Item label="Покупатель">{selectedOrder.user.companyName || selectedOrder.user.fullName}</Descriptions.Item>
              <Descriptions.Item label="Email">{selectedOrder.user.email}</Descriptions.Item>
              <Descriptions.Item label="Страна">{COUNTRY_LABELS[selectedOrder.country]}</Descriptions.Item>
              <Descriptions.Item label="Доставка">{DELIVERY_LABELS[selectedOrder.deliveryType]}</Descriptions.Item>
              <Descriptions.Item label="Товары">{Number(selectedOrder.subtotal).toFixed(2)} ₽</Descriptions.Item>
              <Descriptions.Item label="Доставка">{Number(selectedOrder.deliveryCost).toFixed(2)} ₽</Descriptions.Item>
              <Descriptions.Item label="Итого" span={2}>
                <span style={{ fontSize: 18, fontWeight: 600 }}>{Number(selectedOrder.total).toFixed(2)} ₽</span>
              </Descriptions.Item>
              {selectedOrder.trackingNumber && (
                <Descriptions.Item label="Трек-номер" span={2}>{selectedOrder.trackingNumber}</Descriptions.Item>
              )}
            </Descriptions>

            <h4 style={{ marginBottom: 12 }}>Позиции заказа</h4>
            <Table
              dataSource={selectedOrder.items}
              rowKey="sku"
              size="small"
              pagination={false}
              columns={[
                { title: 'Товар', dataIndex: 'name' },
                { title: 'Артикул', dataIndex: 'sku', width: 100 },
                { title: 'Кол-во', dataIndex: 'quantity', width: 80 },
                { title: 'Цена/шт', dataIndex: 'unitPrice', width: 100, render: (v: string) => `${Number(v).toFixed(2)} ₽` },
                { title: 'Итого', dataIndex: 'total', width: 120, render: (v: string) => `${Number(v).toFixed(2)} ₽` },
              ]}
            />

            {NEXT_STATUSES[selectedOrder.status]?.length > 0 && (
              <Space style={{ marginTop: 24 }}>
                {NEXT_STATUSES[selectedOrder.status].map((s) => (
                  <Popconfirm key={s} title={`Сменить на "${STATUS_LABELS[s]}"?`} onConfirm={() => changeStatus(selectedOrder.id, s)}>
                    <Button type={s === 'CANCELLED' ? 'default' : 'primary'} danger={s === 'CANCELLED'}>
                      {STATUS_LABELS[s]}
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
