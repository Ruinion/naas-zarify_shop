'use client';

import { useEffect, useState } from 'react';
import {
  Button, Card, Form, Input, InputNumber, Modal, Popconfirm, Space,
  Table, Upload, message, Tag, Collapse,
} from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined, UploadOutlined } from '@ant-design/icons';
import { apiGet, apiPost, apiPatch, apiDelete, apiUpload } from '@/lib/api';

interface Category {
  id: string;
  name: string;
  iconUrl: string | null;
  sortOrder: number;
  subcategories: Subcategory[];
}

interface Subcategory {
  id: string;
  name: string;
  iconUrl: string | null;
  sortOrder: number;
  categoryId: string;
}

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [editingSub, setEditingSub] = useState<Subcategory | null>(null);
  const [parentCategoryId, setParentCategoryId] = useState<string>('');
  const [form] = Form.useForm();
  const [subForm] = Form.useForm();

  const fetchCategories = async () => {
    setLoading(true);
    try {
      const data = await apiGet<Category[]>('/categories');
      setCategories(data);
    } catch {
      message.error('Ошибка загрузки категорий');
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
        message.success('Категория обновлена');
      } else {
        await apiPost('/categories', values);
        message.success('Категория создана');
      }
      setModalOpen(false);
      form.resetFields();
      fetchCategories();
    } catch {
      message.error('Ошибка сохранения');
    }
  };

  const deleteCategory = async (id: string) => {
    try {
      await apiDelete(`/categories/${id}`);
      message.success('Категория удалена');
      fetchCategories();
    } catch {
      message.error('Ошибка удаления');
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
        message.success('Подкатегория обновлена');
      } else {
        await apiPost('/subcategories', { ...values, categoryId: parentCategoryId });
        message.success('Подкатегория создана');
      }
      setSubModalOpen(false);
      subForm.resetFields();
      fetchCategories();
    } catch {
      message.error('Ошибка сохранения');
    }
  };

  const deleteSub = async (id: string) => {
    try {
      await apiDelete(`/subcategories/${id}`);
      message.success('Подкатегория удалена');
      fetchCategories();
    } catch {
      message.error('Ошибка удаления');
    }
  };

  // ─── Table columns ───

  const columns = [
    {
      title: 'Иконка',
      dataIndex: 'iconUrl',
      width: 70,
      render: (url: string | null) =>
        url ? <img src={url} alt="" style={{ width: 32, height: 32, borderRadius: 4 }} /> : '—',
    },
    { title: 'Название', dataIndex: 'name', key: 'name' },
    {
      title: 'Подкатегории',
      dataIndex: 'subcategories',
      render: (subs: Subcategory[]) => (
        <Space wrap>
          {subs.map((s) => <Tag key={s.id}>{s.name}</Tag>)}
          {subs.length === 0 && <span style={{ color: '#999' }}>нет</span>}
        </Space>
      ),
    },
    { title: 'Сортировка', dataIndex: 'sortOrder', width: 100 },
    {
      title: 'Действия',
      width: 200,
      render: (_: unknown, record: Category) => (
        <Space>
          <Button size="small" icon={<PlusOutlined />} onClick={() => openSubModal(record.id)}>
            Подкат.
          </Button>
          <Button size="small" icon={<EditOutlined />} onClick={() => openCategoryModal(record)} />
          <Popconfirm title="Удалить категорию?" onConfirm={() => deleteCategory(record.id)}>
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <>
      <div className="page-header">
        <h1>Категории</h1>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => openCategoryModal()}>
          Добавить категорию
        </Button>
      </div>

      <Table
        dataSource={categories}
        columns={columns}
        rowKey="id"
        loading={loading}
        pagination={false}
        expandable={{
          expandedRowRender: (record) => (
            <Table
              dataSource={record.subcategories}
              rowKey="id"
              pagination={false}
              size="small"
              columns={[
                { title: 'Подкатегория', dataIndex: 'name' },
                { title: 'Сортировка', dataIndex: 'sortOrder', width: 100 },
                {
                  title: 'Действия',
                  width: 120,
                  render: (_: unknown, sub: Subcategory) => (
                    <Space>
                      <Button size="small" icon={<EditOutlined />} onClick={() => openSubModal(record.id, sub)} />
                      <Popconfirm title="Удалить?" onConfirm={() => deleteSub(sub.id)}>
                        <Button size="small" danger icon={<DeleteOutlined />} />
                      </Popconfirm>
                    </Space>
                  ),
                },
              ]}
            />
          ),
          rowExpandable: (record) => record.subcategories.length > 0,
        }}
      />

      {/* Category modal */}
      <Modal
        title={editingCategory ? 'Редактировать категорию' : 'Новая категория'}
        open={modalOpen}
        onOk={handleCategorySubmit}
        onCancel={() => { setModalOpen(false); form.resetFields(); }}
        okText="Сохранить"
        cancelText="Отмена"
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="Название" rules={[{ required: true, message: 'Обязательное поле' }]}>
            <Input placeholder="Электроника" />
          </Form.Item>
          <Form.Item name="sortOrder" label="Порядок сортировки">
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      {/* Subcategory modal */}
      <Modal
        title={editingSub ? 'Редактировать подкатегорию' : 'Новая подкатегория'}
        open={subModalOpen}
        onOk={handleSubSubmit}
        onCancel={() => { setSubModalOpen(false); subForm.resetFields(); }}
        okText="Сохранить"
        cancelText="Отмена"
      >
        <Form form={subForm} layout="vertical">
          <Form.Item name="name" label="Название" rules={[{ required: true, message: 'Обязательное поле' }]}>
            <Input placeholder="Смартфоны" />
          </Form.Item>
          <Form.Item name="sortOrder" label="Порядок сортировки">
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
