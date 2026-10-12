'use client';

import { useState } from 'react';
import { App, Button, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Switch, Table, Tag } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import type { DeliveryZoneDto } from '@zarify/shared-types';
import { apiDelete, apiPatch, apiPost } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';
import { DESTINATIONS, countryLabel, fill, type DeliveryData } from './shared';

interface Props {
  data: DeliveryData;
  onChanged: () => void;
}

/** Destination zones: named city lists per country plus one "rest of the country". */
export default function ZonesTab({ data, onChanged }: Props) {
  const { t } = useAdminI18n();
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [editing, setEditing] = useState<DeliveryZoneDto | 'new' | null>(null);
  const [saving, setSaving] = useState(false);
  const isFallback = Form.useWatch('isFallback', form);

  const open = (zone: DeliveryZoneDto | 'new') => {
    form.resetFields();
    form.setFieldsValue(zone === 'new' ? { country: 'RU', cities: [], isFallback: false, sortOrder: 0 } : zone);
    setEditing(zone);
  };

  const save = async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      const body = { ...values, cities: values.isFallback ? [] : values.cities ?? [] };
      if (editing === 'new') await apiPost('/delivery/zones', body);
      else if (editing) await apiPatch(`/delivery/zones/${editing.id}`, body);
      message.success(t('delivery.saved'));
      setEditing(null);
      onChanged();
    } catch (err) {
      const text = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      message.error(typeof text === 'string' ? text : t('delivery.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (zone: DeliveryZoneDto) => {
    try {
      await apiDelete(`/delivery/zones/${zone.id}`);
      message.success(t('delivery.deleted'));
      onChanged();
    } catch {
      message.error(t('delivery.saveFailed'));
    }
  };

  const zones = [...data.zones].sort(
    (a, b) => a.country.localeCompare(b.country) || Number(a.isFallback) - Number(b.isFallback) || a.sortOrder - b.sortOrder,
  );

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 16 }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => open('new')}>{t('delivery.addZone')}</Button>
      </div>
      <Table
        rowKey="id"
        dataSource={zones}
        pagination={false}
        columns={[
          { title: t('delivery.country'), dataIndex: 'country', width: 140, render: (c: string) => countryLabel(c) },
          {
            title: t('delivery.zoneName'),
            dataIndex: 'name',
            render: (name: string, z: DeliveryZoneDto) => (
              <Space>{name}{z.isFallback && <Tag color="gold">{t('delivery.fallback')}</Tag>}</Space>
            ),
          },
          {
            title: t('delivery.cities'),
            dataIndex: 'cities',
            render: (cities: string[], z: DeliveryZoneDto) =>
              z.isFallback ? <span style={{ color: 'var(--text-tertiary)' }}>{t('delivery.fallbackHint')}</span> : (
                <span>
                  {cities.slice(0, 8).map((c) => <Tag key={c}>{c}</Tag>)}
                  {cities.length > 8 && <Tag>{fill(t('delivery.citiesCount'), { n: cities.length })}</Tag>}
                </span>
              ),
          },
          { title: t('delivery.sortOrder'), dataIndex: 'sortOrder', width: 90 },
          {
            key: 'actions',
            width: 100,
            render: (_: unknown, z: DeliveryZoneDto) => (
              <Space>
                <Button size="small" icon={<EditOutlined />} onClick={() => open(z)} />
                <Popconfirm title={t('delivery.deleteZoneConfirm')} onConfirm={() => remove(z)}>
                  <Button size="small" danger icon={<DeleteOutlined />} />
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        open={editing !== null}
        title={editing === 'new' ? t('delivery.addZone') : t('delivery.zone')}
        onCancel={() => setEditing(null)}
        onOk={save}
        confirmLoading={saving}
        okText={t('common.save')}
        cancelText={t('common.cancel')}
        width={620}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="country" label={t('delivery.country')} rules={[{ required: true }]}>
            <Select options={DESTINATIONS.map((d) => ({ value: d.value, label: d.label }))} />
          </Form.Item>
          <Form.Item name="name" label={t('delivery.zoneName')} rules={[{ required: true, whitespace: true }]}>
            <Input maxLength={120} placeholder="Москва и МО" />
          </Form.Item>
          <Form.Item name="isFallback" label={t('delivery.fallback')} valuePropName="checked" extra={t('delivery.fallbackHint')}>
            <Switch />
          </Form.Item>
          {!isFallback && (
            <Form.Item name="cities" label={t('delivery.cities')} extra={t('delivery.citiesHint')}>
              <Select mode="tags" tokenSeparators={[',', ';', '\n']} open={false} placeholder="Москва, Химки, Королёв" />
            </Form.Item>
          )}
          <Form.Item name="sortOrder" label={t('delivery.sortOrder')}>
            <InputNumber precision={0} style={{ width: 120 }} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
