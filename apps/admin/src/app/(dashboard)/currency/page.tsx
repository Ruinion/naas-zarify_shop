'use client';

import { useEffect, useState } from 'react';
import {
  Button, Card, Form, InputNumber, message, Modal,
  Skeleton, Space, Table, Tag, Tooltip, Typography,
} from 'antd';
import { EditOutlined, ReloadOutlined, SwapOutlined } from '@ant-design/icons';
import { apiGet, apiPatch, apiPost } from '@/lib/api';

const { Text } = Typography;

interface CurrencyRate {
  from: string;
  to: string;
  rate: string;
  updatedAt: string;
}

const CURRENCY_FLAG: Record<string, string> = {
  RUB: '🇷🇺', USD: '🇺🇸', TRY: '🇹🇷',
};

const CURRENCY_NAME: Record<string, string> = {
  RUB: 'Российский рубль',
  USD: 'Доллар США',
  TRY: 'Турецкая лира',
};

export default function CurrencyPage() {
  const [rates, setRates] = useState<CurrencyRate[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [editTarget, setEditTarget] = useState<CurrencyRate | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  const fetchRates = async () => {
    setLoading(true);
    try {
      const data = await apiGet<CurrencyRate[]>('/currency/rates');
      setRates(data);
    } catch {
      message.error('Ошибка загрузки курсов');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchRates(); }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await apiPost('/currency/refresh');
      message.info('Обновление выполнено (mock-режим — курсы не изменились)');
      await fetchRates();
    } catch {
      message.error('Ошибка обновления');
    } finally {
      setRefreshing(false);
    }
  };

  const openEdit = (rate: CurrencyRate) => {
    setEditTarget(rate);
    form.setFieldValue('rate', parseFloat(rate.rate));
  };

  const handleSave = async () => {
    const { rate } = await form.validateFields();
    if (!editTarget) return;
    setSaving(true);
    try {
      await apiPatch('/currency/rates', { from: editTarget.from, to: editTarget.to, rate });
      message.success(`Курс ${editTarget.from} → ${editTarget.to} обновлён`);
      setEditTarget(null);
      await fetchRates();
    } catch (err: any) {
      message.error(err?.response?.data?.message || 'Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      title: 'Откуда',
      dataIndex: 'from',
      width: 200,
      render: (c: string) => (
        <Space>
          <span style={{ fontSize: 20 }}>{CURRENCY_FLAG[c] ?? '🌐'}</span>
          <div>
            <div style={{ fontWeight: 600 }}>{c}</div>
            <Text type="secondary" style={{ fontSize: 11 }}>{CURRENCY_NAME[c] ?? c}</Text>
          </div>
        </Space>
      ),
    },
    {
      title: '',
      width: 40,
      render: () => <SwapOutlined style={{ color: '#bbb' }} />,
    },
    {
      title: 'Куда',
      dataIndex: 'to',
      width: 200,
      render: (c: string) => (
        <Space>
          <span style={{ fontSize: 20 }}>{CURRENCY_FLAG[c] ?? '🌐'}</span>
          <div>
            <div style={{ fontWeight: 600 }}>{c}</div>
            <Text type="secondary" style={{ fontSize: 11 }}>{CURRENCY_NAME[c] ?? c}</Text>
          </div>
        </Space>
      ),
    },
    {
      title: 'Курс',
      dataIndex: 'rate',
      width: 160,
      render: (v: string) => (
        <Text style={{ fontSize: 20, fontWeight: 700, color: '#1A1A1A' }}>
          {parseFloat(v).toFixed(4)}
        </Text>
      ),
    },
    {
      title: 'Обновлено',
      dataIndex: 'updatedAt',
      width: 200,
      render: (d: string) =>
        d ? new Date(d).toLocaleString('ru-RU') : <Tag color="warning">не задано</Tag>,
    },
    {
      title: '',
      width: 60,
      render: (_: unknown, record: CurrencyRate) => (
        <Tooltip title="Изменить курс">
          <Button icon={<EditOutlined />} size="small" onClick={() => openEdit(record)} />
        </Tooltip>
      ),
    },
  ];

  return (
    <>
      <div className="page-header">
        <h1>Курсы валют</h1>
        <Button icon={<ReloadOutlined />} loading={refreshing} onClick={handleRefresh}>
          Обновить (mock)
        </Button>
      </div>

      <Card
        style={{ borderRadius: 12, border: '1px solid #F0F0F0' }}
        styles={{ body: { padding: 0 } }}
      >
        {loading ? (
          <div style={{ padding: 24 }}>
            <Skeleton active paragraph={{ rows: 6 }} />
          </div>
        ) : rates.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center' }}>
            <Text type="secondary">Курсы не настроены</Text>
          </div>
        ) : (
          <Table
            dataSource={rates}
            columns={columns}
            rowKey={(r) => `${r.from}_${r.to}`}
            pagination={false}
            size="middle"
          />
        )}
      </Card>

      {/* Edit rate modal */}
      <Modal
        title={editTarget ? `Курс ${editTarget.from} → ${editTarget.to}` : 'Редактировать курс'}
        open={!!editTarget}
        onOk={handleSave}
        onCancel={() => setEditTarget(null)}
        confirmLoading={saving}
        okText="Сохранить"
        cancelText="Отмена"
        width={380}
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="rate"
            label={`1 ${editTarget?.from} = ? ${editTarget?.to}`}
            rules={[
              { required: true, message: 'Введите курс' },
              { type: 'number', min: 0.000001, message: 'Курс должен быть больше 0' },
            ]}
          >
            <InputNumber
              style={{ width: '100%' }}
              step={0.01}
              precision={4}
              size="large"
              placeholder="Например: 92.5000"
            />
          </Form.Item>
          <Text type="secondary" style={{ fontSize: 12 }}>
            В dev-режиме курсы хранятся в БД. На облаке будет подключён CBR/ECB API (Sprint 13).
          </Text>
        </Form>
      </Modal>
    </>
  );
}
