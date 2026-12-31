'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { App, Button, Col, Empty, Form, InputNumber, Modal, Popconfirm, Row, Segmented, Space, Table, Tag, Typography } from 'antd';
import { DownloadOutlined, UploadOutlined } from '@ant-design/icons';
import type { DeliveryRateDto, DeliveryType, DeliveryZoneDto } from '@zarify/shared-types';
import { apiDelete, apiPut, labelledApiError } from '@/lib/api';
import { useAdminI18n, flowArrow } from '@/lib/i18n';
import {
  DELIVERY_TYPES, countryLabel, csvToRates, downloadText, fill, ratesToCsv,
  type DeliveryData,
} from './shared';

interface Props {
  data: DeliveryData;
  onChanged: () => void;
}

interface Editing {
  zone: DeliveryZoneDto;
  deliveryType: DeliveryType;
  rate: DeliveryRateDto | undefined;
}

const rub = (n: number) => `${n.toLocaleString('ru-RU')} ₽`;

/** Grid of zones × transports for one warehouse; a cell opens its rate. */
export default function RatesTab({ data, onChanged }: Props) {
  const { t, dir } = useAdminI18n();
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const fileInput = useRef<HTMLInputElement>(null);
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [saving, setSaving] = useState(false);

  // Keep a valid selection as warehouses come and go (default warehouse first).
  useEffect(() => {
    if (warehouseId && data.warehouses.some((w) => w.id === warehouseId)) return;
    const first = data.warehouses.find((w) => w.isDefault) ?? data.warehouses[0];
    setWarehouseId(first?.id ?? null);
  }, [data.warehouses, warehouseId]);

  const zones = useMemo(
    () => [...data.zones].sort((a, b) => a.country.localeCompare(b.country) || Number(a.isFallback) - Number(b.isFallback) || a.sortOrder - b.sortOrder),
    [data.zones],
  );
  const rateFor = (zoneId: string, type: DeliveryType) =>
    data.rates.find((r) => r.warehouseId === warehouseId && r.zoneId === zoneId && r.deliveryType === type);

  if (data.warehouses.length === 0) return <Empty description={t('delivery.noWarehouses')} />;
  if (data.zones.length === 0) return <Empty description={t('delivery.noZones')} />;

  const openCell = (zone: DeliveryZoneDto, deliveryType: DeliveryType) => {
    const rate = rateFor(zone.id, deliveryType);
    form.resetFields();
    form.setFieldsValue(
      rate ?? { ratePerKg: undefined, ratePerM3: undefined, fixedFee: 0, minCharge: 0, transitDaysMin: null, transitDaysMax: null },
    );
    setEditing({ zone, deliveryType, rate });
  };

  const save = async () => {
    if (!editing || !warehouseId) return;
    const values = await form.validateFields();
    setSaving(true);
    try {
      await apiPut('/delivery/rates', {
        warehouseId,
        zoneId: editing.zone.id,
        deliveryType: editing.deliveryType,
        ...values,
        transitDaysMin: values.transitDaysMin ?? null,
        transitDaysMax: values.transitDaysMax ?? null,
      });
      message.success(t('delivery.saved'));
      setEditing(null);
      onChanged();
    } catch (err) {
      message.error(labelledApiError(err, t('delivery.saveFailed')));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!editing?.rate) return;
    try {
      await apiDelete(`/delivery/rates/${editing.rate.id}`);
      message.success(t('delivery.deleted'));
      setEditing(null);
      onChanged();
    } catch (err) {
      message.error(labelledApiError(err, t('delivery.saveFailed')));
    }
  };

  const importCsv = async (file: File) => {
    try {
      const rows = csvToRates(await file.text(), data);
      await apiPut('/delivery/rates/bulk', { rates: rows });
      message.success(fill(t('delivery.importDone'), { n: rows.length }));
      onChanged();
    } catch (err) {
      const row = (err as { row?: number })?.row;
      message.error(row ? fill(t('delivery.importBadRow'), { n: row }) : labelledApiError(err, t('delivery.importFailed')));
    }
  };

  const cell = (zone: DeliveryZoneDto, type: DeliveryType) => {
    const rate = rateFor(zone.id, type);
    if (!rate) {
      return <Button size="small" onClick={() => openCell(zone, type)}>{t('delivery.set')}</Button>;
    }
    const days = rate.transitDaysMin !== null || rate.transitDaysMax !== null
      ? `${rate.transitDaysMin ?? '?'}–${rate.transitDaysMax ?? '?'} ${t('delivery.days')}`
      : null;
    return (
      <button type="button" onClick={() => openCell(zone, type)} className="delivery-rate-cell" style={{
        all: 'unset', cursor: 'pointer', display: 'block', lineHeight: 1.5, padding: '2px 6px', borderRadius: 6,
      }}>
        {/* Each amount+unit stays on one line; the pair may wrap between them. */}
        <div>
          <span style={{ whiteSpace: 'nowrap' }}><strong>{rub(rate.ratePerKg)}</strong>{t('delivery.perKg')}</span>
          {' · '}
          <span style={{ whiteSpace: 'nowrap' }}><strong>{rub(rate.ratePerM3)}</strong>{t('delivery.perM3')}</span>
        </div>
        <div style={{ color: 'var(--text-tertiary)', fontSize: 12 }}>
          {[
            rate.fixedFee > 0 && `+ ${rub(rate.fixedFee)} ${t('delivery.fee')}`,
            rate.minCharge > 0 && `${t('delivery.min')} ${rub(rate.minCharge)}`,
            days,
          ].filter(Boolean).map((part, i) => (
            <span key={i} style={{ whiteSpace: 'nowrap' }}>{i > 0 && ' · '}{part}</span>
          ))}
        </div>
      </button>
    );
  };

  const columns = [
    {
      title: t('delivery.zone'),
      key: 'zone',
      width: 260,
      render: (_: unknown, zone: DeliveryZoneDto) => (
        <Space direction="vertical" size={0}>
          <span style={{ fontWeight: 600 }}>{zone.name}</span>
          <span style={{ color: 'var(--text-tertiary)', fontSize: 12 }}>
            {countryLabel(zone.country)} · {zone.isFallback ? t('delivery.fallback') : fill(t('delivery.citiesCount'), { n: zone.cities.length })}
          </span>
        </Space>
      ),
    },
    ...DELIVERY_TYPES.map((dt) => ({
      title: `${dt.icon} ${t(dt.labelKey)}`,
      key: dt.value,
      render: (_: unknown, zone: DeliveryZoneDto) => cell(zone, dt.value),
    })),
  ];

  const typeLabel = editing ? DELIVERY_TYPES.find((d) => d.value === editing.deliveryType) : null;
  const warehouse = data.warehouses.find((w) => w.id === warehouseId);

  return (
    <>
      <Row justify="space-between" align="middle" gutter={[12, 12]} style={{ marginBottom: 16 }}>
        <Col>
          <Segmented
            value={warehouseId ?? undefined}
            onChange={(v) => setWarehouseId(String(v))}
            options={data.warehouses.map((w) => ({
              value: w.id,
              label: `${w.name}${w.isActive ? '' : ` (${t('delivery.inactive')})`}`,
            }))}
          />
        </Col>
        <Col>
          <Space>
            <Button icon={<DownloadOutlined />} onClick={() => downloadText('delivery-rates.csv', ratesToCsv(data))}>
              {t('delivery.exportCsv')}
            </Button>
            <Button icon={<UploadOutlined />} onClick={() => fileInput.current?.click()}>{t('delivery.importCsv')}</Button>
            <input
              ref={fileInput}
              type="file"
              accept=".csv,text/csv"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void importCsv(file);
              }}
            />
          </Space>
        </Col>
      </Row>

      <Table rowKey="id" columns={columns} dataSource={zones} pagination={false} size="middle" />

      <Modal
        open={editing !== null}
        title={editing && `${t('delivery.editRate')}: ${warehouse?.name} ${flowArrow(dir)} ${editing.zone.name} · ${typeLabel?.icon} ${typeLabel ? t(typeLabel.labelKey) : ''}`}
        onCancel={() => setEditing(null)}
        onOk={save}
        confirmLoading={saving}
        okText={t('common.save')}
        cancelText={t('common.cancel')}
        footer={(_, { OkBtn, CancelBtn }) => (
          <Space style={{ width: '100%', justifyContent: 'space-between' }}>
            {editing?.rate ? (
              <Popconfirm title={t('delivery.removeRateConfirm')} onConfirm={remove}>
                <Button danger>{t('delivery.removeRate')}</Button>
              </Popconfirm>
            ) : <span />}
            <Space><CancelBtn /><OkBtn /></Space>
          </Space>
        )}
      >
        <Form form={form} layout="vertical">
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="ratePerKg" label={t('delivery.ratePerKg')} rules={[{ required: true }]}>
                <InputNumber min={0} step={1} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="ratePerM3" label={t('delivery.ratePerM3')} rules={[{ required: true }]}>
                <InputNumber min={0} step={100} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="fixedFee" label={t('delivery.fixedFee')}>
                <InputNumber min={0} step={100} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="minCharge" label={t('delivery.minCharge')} extra={t('delivery.minChargeHint')}>
                <InputNumber min={0} step={100} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="transitDaysMin" label={t('delivery.transitMin')}>
                <InputNumber min={0} precision={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="transitDaysMax"
                label={t('delivery.transitMax')}
                dependencies={['transitDaysMin']}
                rules={[({ getFieldValue }) => ({
                  validator: (_, v) => (v == null || getFieldValue('transitDaysMin') == null || v >= getFieldValue('transitDaysMin')
                    ? Promise.resolve() : Promise.reject(new Error('≥ min'))),
                })]}
              >
                <InputNumber min={0} precision={0} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>{t('delivery.intro')}</Typography.Text>
        {editing?.zone.isFallback === false && editing.zone.cities.length > 0 && (
          <div style={{ marginTop: 8 }}>
            {editing.zone.cities.slice(0, 12).map((c) => <Tag key={c}>{c}</Tag>)}
            {editing.zone.cities.length > 12 && <Tag>+{editing.zone.cities.length - 12}</Tag>}
          </div>
        )}
      </Modal>
    </>
  );
}
