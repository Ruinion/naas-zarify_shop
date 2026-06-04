'use client';

import { useEffect, useState } from 'react';
import {
  App, Button, Card, Col, Form, InputNumber, Modal, Row, Space,
  Statistic, Table, Tag,
} from 'antd';
import { EditOutlined, PlusOutlined } from '@ant-design/icons';
import { apiGet, apiPost, apiPatch, apiDelete } from '@/lib/api';
import type { DeliveryTariffDto } from '@zarify/shared-types';

// Local alias — the wire shape from /delivery/tariffs (numbers, not strings).
type Tariff = DeliveryTariffDto;

const COUNTRIES = [
  { value: 'RU', label: '🇷🇺 Россия' },
  { value: 'BY', label: '🇧🇾 Беларусь' },
  { value: 'TR', label: '🇹🇷 Турция' },
];

const DELIVERY_TYPES = [
  { value: 'TRUCK', label: 'Фура', icon: '🚛' },
  { value: 'RAILWAY', label: 'Ж/Д', icon: '🚂' },
  { value: 'AIR', label: 'Авиа', icon: '✈️' },
];

export default function DeliveryPage() {
  const { message } = App.useApp();
  const [tariffs, setTariffs] = useState<Tariff[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingTariff, setEditingTariff] = useState<Tariff | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form] = Form.useForm();

  const fetchTariffs = async () => {
    setLoading(true);
    try {
      const data = await apiGet<Tariff[]>('/delivery/tariffs');
      setTariffs(data);
    } catch {
      message.error('Ошибка загрузки тарифов');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchTariffs(); }, []);

  const getTariff = (country: string, type: string) =>
    tariffs.find((t) => t.country === country && t.deliveryType === type);

  const openEdit = (tariff: Tariff) => {
    setEditingTariff(tariff);
    form.setFieldsValue({
      ratePerKg: Number(tariff.ratePerKg),
      ratePerM3: Number(tariff.ratePerM3),
      fixedFee: Number(tariff.fixedFee),
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    const values = await form.validateFields();
    if (!editingTariff) return;
    try {
      await apiPatch(`/delivery/tariffs/${editingTariff.id}`, values);
      message.success('Тариф обновлён');
      setModalOpen(false);
      fetchTariffs();
    } catch {
      message.error('Ошибка сохранения');
    }
  };

  return (
    <>
      <div className="page-header">
        <h1>Тарифы доставки</h1>
      </div>

      {COUNTRIES.map((country) => (
        <Card
          key={country.value}
          title={`${country.label}`}
          style={{ marginBottom: 24 }}
          loading={loading}
        >
          <Row gutter={16}>
            {DELIVERY_TYPES.map((dt) => {
              const tariff = getTariff(country.value, dt.value);
              return (
                <Col span={8} key={dt.value}>
                  <Card
                    size="small"
                    title={<span>{dt.icon} {dt.label}</span>}
                    extra={
                      tariff && (
                        <Button size="small" type="primary" icon={<EditOutlined />} onClick={() => openEdit(tariff)} />
                      )
                    }
                    style={{ textAlign: 'center' }}
                  >
                    {tariff ? (
                      <Space direction="vertical" size={4}>
                        <div><strong>{Number(tariff.ratePerKg).toFixed(0)}</strong> ₽/кг</div>
                        <div><strong>{Number(tariff.ratePerM3).toFixed(0)}</strong> ₽/м³</div>
                        <div style={{ color: '#999', fontSize: 12 }}>
                          + {Number(tariff.fixedFee).toFixed(0)} ₽ фикс.
                        </div>
                      </Space>
                    ) : (
                      <Tag color="default">Не задан</Tag>
                    )}
                  </Card>
                </Col>
              );
            })}
          </Row>
        </Card>
      ))}

      <Modal
        title="Редактировать тариф"
        open={modalOpen}
        onOk={handleSave}
        onCancel={() => setModalOpen(false)}
        okText="Сохранить"
        cancelText="Отмена"
      >
        {editingTariff && (
          <div style={{ marginBottom: 16, color: '#666' }}>
            {COUNTRIES.find((c) => c.value === editingTariff.country)?.label} —{' '}
            {DELIVERY_TYPES.find((d) => d.value === editingTariff.deliveryType)?.label}
          </div>
        )}
        <Form form={form} layout="vertical">
          <Form.Item name="ratePerKg" label="Ставка за кг (₽)" rules={[{ required: true }]}>
            <InputNumber min={0} step={1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="ratePerM3" label="Ставка за м³ (₽)" rules={[{ required: true }]}>
            <InputNumber min={0} step={100} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="fixedFee" label="Фиксированная надбавка (₽)">
            <InputNumber min={0} step={100} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
