'use client';

import { useState } from 'react';
import { App, Button, Form, Input, InputNumber, Modal, Popconfirm, Space, Switch, Table, Tag } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import type { WarehouseDto } from '@zarify/shared-types';
import { apiDelete, apiPatch, apiPost } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';
import type { DeliveryData } from './shared';

interface Props {
  data: DeliveryData;
  onChanged: () => void;
}

/** Where goods ship from. The default warehouse serves unassigned products. */
export default function WarehousesTab({ data, onChanged }: Props) {
  const { t } = useAdminI18n();
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [editing, setEditing] = useState<WarehouseDto | 'new' | null>(null);
  const [saving, setSaving] = useState(false);

  const open = (w: WarehouseDto | 'new') => {
    form.resetFields();
    form.setFieldsValue(
      w === 'new'
        ? { country: 'CN', isActive: true, isDefault: data.warehouses.length === 0, sortOrder: data.warehouses.length }
        : w,
    );
    setEditing(w);
  };

  const save = async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      const body = { ...values, country: String(values.country).trim().toUpperCase() };
      if (editing === 'new') await apiPost('/warehouses', body);
      else if (editing) await apiPatch(`/warehouses/${editing.id}`, body);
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

  const remove = async (w: WarehouseDto) => {
    try {
      await apiDelete(`/warehouses/${w.id}`);
      message.success(t('delivery.deleted'));
      onChanged();
    } catch {
      message.error(t('delivery.saveFailed'));
    }
  };

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 16 }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => open('new')}>{t('delivery.addWarehouse')}</Button>
      </div>
      <Table
        rowKey="id"
        dataSource={data.warehouses}
        pagination={false}
        columns={[
          {
            title: t('delivery.name'),
            dataIndex: 'name',
            render: (name: string, w: WarehouseDto) => (
              <Space>
                {name}
                {w.isDefault && <Tag color="gold">{t('delivery.isDefault')}</Tag>}
                {!w.isActive && <Tag>{t('delivery.inactive')}</Tag>}
              </Space>
            ),
          },
          {
            title: t('delivery.city'),
            key: 'where',
            render: (_: unknown, w: WarehouseDto) => `${w.country} · ${w.city}${w.address ? `, ${w.address}` : ''}`,
          },
          { title: t('delivery.products'), dataIndex: 'productCount', width: 110 },
          {
            key: 'actions',
            width: 100,
            render: (_: unknown, w: WarehouseDto) => (
              <Space>
                <Button size="small" icon={<EditOutlined />} onClick={() => open(w)} />
                <Popconfirm title={t('delivery.deleteWarehouseConfirm')} onConfirm={() => remove(w)}>
                  <Button size="small" danger icon={<DeleteOutlined />} />
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        open={editing !== null}
        title={editing === 'new' ? t('delivery.addWarehouse') : t('delivery.warehouse')}
        onCancel={() => setEditing(null)}
        onOk={save}
        confirmLoading={saving}
        okText={t('common.save')}
        cancelText={t('common.cancel')}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label={t('delivery.name')} rules={[{ required: true, whitespace: true }]}>
            <Input maxLength={120} placeholder="Склад Гуанчжоу" />
          </Form.Item>
          <Space size={12} style={{ display: 'flex' }} align="start">
            <Form.Item
              name="country"
              label={t('delivery.originCountry')}
              rules={[{ required: true, pattern: /^[A-Za-z]{2}$/, message: 'CN, TR, RU…' }]}
            >
              <Input maxLength={2} style={{ width: 110, textTransform: 'uppercase' }} />
            </Form.Item>
            <Form.Item name="city" label={t('delivery.city')} rules={[{ required: true, whitespace: true }]} style={{ flex: 1 }}>
              <Input maxLength={120} placeholder="Guangzhou" />
            </Form.Item>
          </Space>
          <Form.Item name="address" label={t('delivery.address')}>
            <Input maxLength={300} />
          </Form.Item>
          <Space size={32}>
            {/* The default moves by marking another warehouse, never by switching it off. */}
            <Form.Item name="isDefault" label={t('delivery.isDefault')} valuePropName="checked" tooltip={t('delivery.defaultHint')}>
              <Switch disabled={editing !== null && editing !== 'new' && editing.isDefault} />
            </Form.Item>
            <Form.Item name="isActive" label={t('delivery.isActive')} valuePropName="checked">
              <Switch />
            </Form.Item>
            <Form.Item name="sortOrder" label={t('delivery.sortOrder')}>
              <InputNumber precision={0} style={{ width: 90 }} />
            </Form.Item>
          </Space>
        </Form>
      </Modal>
    </>
  );
}
