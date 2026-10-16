'use client';

import { useEffect, useState } from 'react';
import {
  App, Button, Form, Image, Input, InputNumber, Modal, Popconfirm,
  Space, Switch, Table, Upload,
} from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined, UploadOutlined } from '@ant-design/icons';
import { apiGet, apiDelete, api, labelledApiError } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';

interface Banner {
  id: string;
  imageUrl: string;
  linkUrl: string | null;
  sortOrder: number;
  isActive: boolean;
}

export default function BannersPage() {
  const { message } = App.useApp();
  const { t } = useAdminI18n();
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
    } catch (err) {
      message.error(labelledApiError(err, t('banners.loadError')));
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
      message.warning(t('banners.imageRequired'));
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
        message.success(t('banners.updated'));
      } else {
        await api.post('/banners', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        message.success(t('banners.created'));
      }
      setModalOpen(false);
      form.resetFields();
      setImageFile(null);
      fetchBanners();
    } catch (err) {
      message.error(labelledApiError(err, t('banners.saveError')));
    } finally {
      setSaving(false);
    }
  };

  const deleteBanner = async (id: string) => {
    try {
      await apiDelete(`/banners/${id}`);
      message.success(t('banners.deleted'));
      fetchBanners();
    } catch (err) {
      message.error(labelledApiError(err, t('banners.deleteError')));
    }
  };

  const columns = [
    {
      title: t('common.preview'),
      dataIndex: 'imageUrl',
      width: 160,
      render: (url: string) => (
        <Image src={url} alt="" width={140} height={50} style={{ objectFit: 'cover', borderRadius: 4 }} />
      ),
    },
    { title: t('common.link'), dataIndex: 'linkUrl', render: (v: string | null) => v || '—' },
    { title: t('common.sortOrder'), dataIndex: 'sortOrder', width: 100 },
    {
      title: t('common.active'),
      dataIndex: 'isActive',
      width: 100,
      render: (v: boolean) => (v ? '✓' : '—'),
    },
    {
      title: t('common.actions'),
      width: 120,
      render: (_: unknown, r: Banner) => (
        <Space>
          <Button size="small" type="primary" icon={<EditOutlined />} onClick={() => openModal(r)} />
          <Popconfirm title={t('banners.deleteConfirm')} onConfirm={() => deleteBanner(r.id)}>
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <>
      <div className="page-header">
        <h1>{t('banners.title')}</h1>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => openModal()}>
          {t('banners.addBanner')}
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
        title={editing ? t('banners.editBanner') : t('banners.newBanner')}
        open={modalOpen}
        onOk={handleSubmit}
        onCancel={() => { setModalOpen(false); form.resetFields(); setImageFile(null); }}
        confirmLoading={saving}
        okText={t('common.save')}
        cancelText={t('common.cancel')}
      >
        <Form form={form} layout="vertical">
          <Form.Item label={t('banners.image')} required={!editing}>
            <Upload
              beforeUpload={(file) => { setImageFile(file); return false; }}
              maxCount={1}
              accept="image/*"
              fileList={imageFile ? [{ uid: '-1', name: imageFile.name, status: 'done' }] : []}
              onRemove={() => setImageFile(null)}
            >
              <Button type="primary" icon={<UploadOutlined />}>{t('banners.chooseFile')}</Button>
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

          <Form.Item name="linkUrl" label={t('banners.linkUrl')}>
            <Input placeholder="https://zarifyshop.com/promo" />
          </Form.Item>

          <Form.Item name="sortOrder" label={t('common.sortOrder')}>
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>

          <Form.Item name="isActive" label={t('common.active')} valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
