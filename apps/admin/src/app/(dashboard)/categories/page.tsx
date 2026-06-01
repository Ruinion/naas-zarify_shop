'use client';

import { useEffect, useState } from 'react';
import {
  App, Button, Form, Input, InputNumber, Modal, Popconfirm, Space,
  Table, Tag,
} from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import { apiGet, apiPost, apiPatch, apiDelete } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';

interface SubSubcategory {
  id: string;
  name: string;
  iconUrl: string | null;
  sortOrder: number;
  subcategoryId: string;
}

interface Subcategory {
  id: string;
  name: string;
  iconUrl: string | null;
  sortOrder: number;
  categoryId: string;
  subSubcategories: SubSubcategory[];
}

interface Category {
  id: string;
  name: string;
  iconUrl: string | null;
  sortOrder: number;
  subcategories: Subcategory[];
}

export default function CategoriesPage() {
  const { message } = App.useApp();
  const { t } = useAdminI18n();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  // ── Modal state, one per level ──
  const [modalOpen, setModalOpen] = useState(false);
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [subSubModalOpen, setSubSubModalOpen] = useState(false);

  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [editingSub, setEditingSub] = useState<Subcategory | null>(null);
  const [editingSubSub, setEditingSubSub] = useState<SubSubcategory | null>(null);

  const [parentCategoryId, setParentCategoryId] = useState<string>('');
  const [parentSubcategoryId, setParentSubcategoryId] = useState<string>('');

  const [form] = Form.useForm();
  const [subForm] = Form.useForm();
  const [subSubForm] = Form.useForm();

  const fetchCategories = async () => {
    setLoading(true);
    try {
      const data = await apiGet<Category[]>('/categories');
      setCategories(data);
    } catch {
      message.error(t('categories.loadError'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchCategories(); }, []);

  // ─── Category CRUD ───
  const openCategoryModal = (category?: Category) => {
    setEditingCategory(category || null);
    form.setFieldsValue(category || { name: '', sortOrder: 0 });
    setModalOpen(true);
  };

  const handleCategorySubmit = async () => {
    const values = await form.validateFields();
    try {
      if (editingCategory) {
        await apiPatch(`/categories/${editingCategory.id}`, values);
        message.success(t('categories.updated'));
      } else {
        await apiPost('/categories', values);
        message.success(t('categories.created'));
      }
      setModalOpen(false);
      form.resetFields();
      fetchCategories();
    } catch {
      message.error(t('categories.saveError'));
    }
  };

  const deleteCategory = async (id: string) => {
    try {
      await apiDelete(`/categories/${id}`);
      message.success(t('categories.deleted'));
      fetchCategories();
    } catch {
      message.error(t('categories.deleteError'));
    }
  };

  // ─── Subcategory CRUD ───
  const openSubModal = (categoryId: string, sub?: Subcategory) => {
    setParentCategoryId(categoryId);
    setEditingSub(sub || null);
    subForm.setFieldsValue(sub || { name: '', sortOrder: 0 });
    setSubModalOpen(true);
  };

  const handleSubSubmit = async () => {
    const values = await subForm.validateFields();
    try {
      if (editingSub) {
        await apiPatch(`/subcategories/${editingSub.id}`, values);
        message.success(t('categories.subUpdated'));
      } else {
        await apiPost('/subcategories', { ...values, categoryId: parentCategoryId });
        message.success(t('categories.subCreated'));
      }
      setSubModalOpen(false);
      subForm.resetFields();
      fetchCategories();
    } catch {
      message.error(t('categories.saveError'));
    }
  };

  const deleteSub = async (id: string) => {
    try {
      await apiDelete(`/subcategories/${id}`);
      message.success(t('categories.subDeleted'));
      fetchCategories();
    } catch {
      message.error(t('categories.deleteError'));
    }
  };

  // ─── Sub-subcategory (Type) CRUD ───
  const openSubSubModal = (subcategoryId: string, ssub?: SubSubcategory) => {
    setParentSubcategoryId(subcategoryId);
    setEditingSubSub(ssub || null);
    subSubForm.setFieldsValue(ssub || { name: '', sortOrder: 0 });
    setSubSubModalOpen(true);
  };

  const handleSubSubSubmit = async () => {
    const values = await subSubForm.validateFields();
    try {
      if (editingSubSub) {
        await apiPatch(`/sub-subcategories/${editingSubSub.id}`, values);
        message.success(t('categories.subSubUpdated'));
      } else {
        await apiPost('/sub-subcategories', { ...values, subcategoryId: parentSubcategoryId });
        message.success(t('categories.subSubCreated'));
      }
      setSubSubModalOpen(false);
      subSubForm.resetFields();
      fetchCategories();
    } catch {
      message.error(t('categories.saveError'));
    }
  };

  const deleteSubSub = async (id: string) => {
    try {
      await apiDelete(`/sub-subcategories/${id}`);
      message.success(t('categories.subSubDeleted'));
      fetchCategories();
    } catch {
      message.error(t('categories.deleteError'));
    }
  };

  // ─── Top-level (Category) table columns ───
  const columns = [
    {
      title: t('categories.icon'),
      dataIndex: 'iconUrl',
      width: 70,
      render: (url: string | null) =>
        url ? <img src={url} alt="" style={{ width: 32, height: 32, borderRadius: 4 }} /> : '—',
    },
    { title: t('categories.name'), dataIndex: 'name', key: 'name' },
    {
      title: t('categories.subcategories'),
      dataIndex: 'subcategories',
      render: (subs: Subcategory[]) => (
        <Space wrap>
          {subs.map((s) => <Tag key={s.id}>{s.name}</Tag>)}
          {subs.length === 0 && <span style={{ color: 'var(--text-tertiary)' }}>{t('categories.none')}</span>}
        </Space>
      ),
    },
    { title: t('common.sortOrder'), dataIndex: 'sortOrder', width: 100 },
    {
      title: t('common.actions'),
      width: 220,
      render: (_: unknown, record: Category) => (
        <Space>
          <Button size="small" icon={<PlusOutlined />} onClick={() => openSubModal(record.id)}>
            {t('categories.addSubcategory')}
          </Button>
          <Button size="small" icon={<EditOutlined />} onClick={() => openCategoryModal(record)} />
          <Popconfirm title={t('categories.deleteConfirm')} onConfirm={() => deleteCategory(record.id)}>
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <>
      <div className="page-header">
        <h1>{t('categories.title')}</h1>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => openCategoryModal()}>
          {t('categories.addCategory')}
        </Button>
      </div>

      <Table
        dataSource={categories}
        columns={columns}
        rowKey="id"
        loading={loading}
        pagination={false}
        expandable={{
          // Level 2 — subcategories
          expandedRowRender: (record) => (
            <Table
              dataSource={record.subcategories}
              rowKey="id"
              pagination={false}
              size="small"
              columns={[
                { title: t('categories.name'), dataIndex: 'name' },
                {
                  title: t('categories.subSubcategories'),
                  dataIndex: 'subSubcategories',
                  render: (ssubs: SubSubcategory[]) => (
                    <Space wrap>
                      {ssubs.map((ss) => <Tag key={ss.id}>{ss.name}</Tag>)}
                      {ssubs.length === 0 && (
                        <span style={{ color: 'var(--text-tertiary)' }}>{t('categories.none')}</span>
                      )}
                    </Space>
                  ),
                },
                { title: t('common.sortOrder'), dataIndex: 'sortOrder', width: 100 },
                {
                  title: t('common.actions'),
                  width: 180,
                  render: (_: unknown, sub: Subcategory) => (
                    <Space>
                      <Button size="small" icon={<PlusOutlined />} onClick={() => openSubSubModal(sub.id)}>
                        {t('categories.addSubSubcategory')}
                      </Button>
                      <Button size="small" icon={<EditOutlined />} onClick={() => openSubModal(record.id, sub)} />
                      <Popconfirm title={t('categories.deleteSubConfirm')} onConfirm={() => deleteSub(sub.id)}>
                        <Button size="small" danger icon={<DeleteOutlined />} />
                      </Popconfirm>
                    </Space>
                  ),
                },
              ]}
              expandable={{
                // Level 3 — sub-subcategories (types)
                expandedRowRender: (sub) => (
                  <Table
                    dataSource={sub.subSubcategories}
                    rowKey="id"
                    pagination={false}
                    size="small"
                    columns={[
                      { title: t('categories.name'), dataIndex: 'name' },
                      { title: t('common.sortOrder'), dataIndex: 'sortOrder', width: 100 },
                      {
                        title: t('common.actions'),
                        width: 120,
                        render: (_: unknown, ssub: SubSubcategory) => (
                          <Space>
                            <Button
                              size="small"
                              icon={<EditOutlined />}
                              onClick={() => openSubSubModal(sub.id, ssub)}
                            />
                            <Popconfirm
                              title={t('categories.deleteSubSubConfirm')}
                              onConfirm={() => deleteSubSub(ssub.id)}
                            >
                              <Button size="small" danger icon={<DeleteOutlined />} />
                            </Popconfirm>
                          </Space>
                        ),
                      },
                    ]}
                  />
                ),
                rowExpandable: (sub) => sub.subSubcategories.length > 0,
              }}
            />
          ),
          rowExpandable: (record) => record.subcategories.length > 0,
        }}
      />

      {/* Category modal */}
      <Modal
        title={editingCategory ? t('categories.editCategory') : t('categories.newCategory')}
        open={modalOpen}
        onOk={handleCategorySubmit}
        onCancel={() => { setModalOpen(false); form.resetFields(); }}
        okText={t('common.save')}
        cancelText={t('common.cancel')}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label={t('common.name')} rules={[{ required: true, message: t('common.required') }]}>
            <Input />
          </Form.Item>
          <Form.Item name="sortOrder" label={t('common.sortOrder')}>
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      {/* Subcategory modal */}
      <Modal
        title={editingSub ? t('categories.editSubcategory') : t('categories.newSubcategory')}
        open={subModalOpen}
        onOk={handleSubSubmit}
        onCancel={() => { setSubModalOpen(false); subForm.resetFields(); }}
        okText={t('common.save')}
        cancelText={t('common.cancel')}
      >
        <Form form={subForm} layout="vertical">
          <Form.Item name="name" label={t('common.name')} rules={[{ required: true, message: t('common.required') }]}>
            <Input />
          </Form.Item>
          <Form.Item name="sortOrder" label={t('common.sortOrder')}>
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      {/* Sub-subcategory (Type) modal */}
      <Modal
        title={editingSubSub ? t('categories.editSubSubcategory') : t('categories.newSubSubcategory')}
        open={subSubModalOpen}
        onOk={handleSubSubSubmit}
        onCancel={() => { setSubSubModalOpen(false); subSubForm.resetFields(); }}
        okText={t('common.save')}
        cancelText={t('common.cancel')}
      >
        <Form form={subSubForm} layout="vertical">
          <Form.Item name="name" label={t('common.name')} rules={[{ required: true, message: t('common.required') }]}>
            <Input />
          </Form.Item>
          <Form.Item name="sortOrder" label={t('common.sortOrder')}>
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
