'use client';

import { useEffect, useState } from 'react';
import {
  Button, Card, Form, Image, Input, InputNumber, Modal, Popconfirm,
  Space, Switch, Table, Upload, message,
} from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined, UploadOutlined } from '@ant-design/icons';
import { apiGet, apiDelete, api } from '@/lib/api';

interface Banner {
  id: string;
  imageUrl: string;
  linkUrl: string | null;
  sortOrder: number;
  isActive: boolean;
}

export default function BannersPage() {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Banner | null>(null);
  const [form] = Form.useForm();
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchBanners = async () => {
    setLoading(true);
    try {
      const data = await apiGet<Banner[]>('/banners/all');
      setBanners(data);
    } catch {
      message.error('Ошибка загрузки баннеров');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchBanners(); }, []);

  const openModal = (banner?: Banner) => {
    setEditing(banner || null);
    setImageFile(null);
    form.setFieldsValue(
      banner || { linkUrl: '', sortOrder: 0, isActive: true },
    );
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    const values = await form.validateFields();
    if (!editing && !imageFile) {
      message.warning('Загрузите изображение баннера');
      return;
    }

    setSaving(true);
    const formData = new FormData();
    if (imageFile) formData.append('image', imageFile);
    if (values.linkUrl) formData.append('linkUrl', values.linkUrl);
    formData.append('sortOrder', String(values.sortOrder ?? 0));
    formData.append('isActive', String(values.isActive ?? true));

    try {
      if (editing) {
        await api.patch(`/banners/${editing.id}`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        message.success('Баннер обновлён');
      } else {
        await api.post('/banners', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        message.success('Баннер создан');
      }
      setModalOpen(false);
      form.resetFields();
      setImageFile(null);
      fetchBanners();
    } catch {
      message.error('Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  };

  const deleteBanner = async (id: string) => {
    try {
      await apiDelete(`/banners/${id}`);
      message.success('Баннер удалён');
      fetchBanners();
    } catch {
      message.error('Ошибка удаления');
    }
  };

  const columns = [
    {
      title: 'Превью',
      dataIndex: 'imageUrl',
      width: 160,
      render: (url: string) => (
        <Image src={url} alt="" width={140} height={50} style={{ objectFit: 'cover', borderRadius: 4 }} />
      ),
    },
    { title: 'Ссылка', dataIndex: 'linkUrl', render: (v: string | null) => v || '—' },
    { title: 'Порядок', dataIndex: 'sortOrder', width: 100 },
    {
      title: 'Активен',
      dataIndex: 'isActive',
      width: 100,
      render: (v: boolean) => (v ? '✓' : '—'),
    },
    {
      title: 'Действия',
      width: 120,
      render: (_: unknown, r: Banner) => (
        <Space>
          <Button size="small" icon={<EditOutlined />} onClick={() => openModal(r)} />
          <Popconfirm title="Удалить баннер?" onConfirm={() => deleteBanner(r.id)}>
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <>
      <div className="page-header">
        <h1>Баннеры</h1>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => openModal()}>
          Добавить баннер
        </Button>
      </div>

      <Table
        dataSource={banners}
        columns={columns}
        rowKey="id"
        loading={loading}
        pagination={false}
      />

      <Modal
        title={editing ? 'Редактировать баннер' : 'Новый баннер'}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => { setModalOpen(false); form.resetFields(); setImageFile(null); }}
        confirmLoading={saving}
        okText="Сохранить"
        cancelText="Отмена"
      >
        <Form form={form} layout="vertical">
          <Form.Item label="Изображение" required={!editing}>
            <Upload
              beforeUpload={(file) => { setImageFile(file); return false; }}
              maxCount={1}
              accept="image/*"
              fileList={imageFile ? [{ uid: '-1', name: imageFile.name, status: 'done' }] : []}
              onRemove={() => setImageFile(null)}
            >
              <Button icon={<UploadOutlined />}>Выбрать файл</Button>
            </Upload>
            {editing && !imageFile && (
              <Image
                src={editing.imageUrl}
                alt=""
                width={200}
                style={{ marginTop: 8, borderRadius: 4 }}
              />
            )}
          </Form.Item>

          <Form.Item name="linkUrl" label="URL ссылки">
            <Input placeholder="https://zarifyshop.com/promo" />
          </Form.Item>

          <Form.Item name="sortOrder" label="Порядок сортировки">
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>

          <Form.Item name="isActive" label="Активен" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
