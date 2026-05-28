'use client';

import { useEffect, useState } from 'react';
import {
  Button, Card, Col, Form, Input, InputNumber, Row, Select, Space,
  Switch, Table, Upload, message, Divider, Image, Popconfirm,
} from 'antd';
import { DeleteOutlined, PlusOutlined, UploadOutlined, ArrowLeftOutlined } from '@ant-design/icons';
import { useRouter } from 'next/navigation';
import { apiGet, apiPost, apiPatch, apiDelete, api } from '@/lib/api';

const { TextArea } = Input;

interface Category {
  id: string;
  name: string;
  subcategories: { id: string; name: string }[];
}

interface PriceTier {
  minQty: number;
  price: number;
}

interface MediaItem {
  id: string;
  url: string;
  type: 'photo' | 'video';
}

interface ProductFormProps {
  productId?: string; // undefined = create mode
}

export default function ProductForm({ productId }: ProductFormProps) {
  const router = useRouter();
  const [form] = Form.useForm();
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<{ id: string; name: string }[]>([]);
  const [priceTiers, setPriceTiers] = useState<PriceTier[]>([]);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const isEdit = !!productId;

  // ─── Load categories ───
  useEffect(() => {
    apiGet<Category[]>('/categories').then(setCategories).catch(() => {});
  }, []);

  // ─── Load product for editing ───
  useEffect(() => {
    if (!productId) return;
    setLoading(true);
    apiGet<any>(`/products/${productId}`)
      .then((product) => {
        form.setFieldsValue({
          name: product.name,
          sku: product.sku,
          description: product.description,
          subcategoryId: product.subcategoryId,
          minOrderQty: product.minOrderQty,
          basePrice: Number(product.basePrice),
          stock: product.stock,
          weightKg: product.weightKg ? Number(product.weightKg) : undefined,
          volumeM3: product.volumeM3 ? Number(product.volumeM3) : undefined,
          keywords: product.keywords?.join(', '),
          isActive: product.isActive,
        });
        setPriceTiers(product.priceTiers.map((t: any) => ({ minQty: t.minQty, price: Number(t.price) })));
        setMedia(product.media || []);

        // Set subcategory dropdown based on category
        if (product.subcategory?.category?.id) {
          const cat = categories.find((c) => c.id === product.subcategory.category.id);
          if (cat) setSubcategories(cat.subcategories);
        }
      })
      .catch(() => message.error('Ошибка загрузки товара'))
      .finally(() => setLoading(false));
  }, [productId, categories]);

  // ─── Category → Subcategory cascade ───
  const onCategoryChange = (categoryId: string) => {
    const cat = categories.find((c) => c.id === categoryId);
    setSubcategories(cat?.subcategories || []);
    form.setFieldValue('subcategoryId', undefined);
  };

  // ─── Price tiers ───
  const addTier = () => {
    if (priceTiers.length >= 5) { message.warning('Максимум 5 порогов'); return; }
    setPriceTiers([...priceTiers, { minQty: 0, price: 0 }]);
  };

  const updateTier = (index: number, field: keyof PriceTier, value: number) => {
    const updated = [...priceTiers];
    updated[index] = { ...updated[index], [field]: value };
    setPriceTiers(updated);
  };

  const removeTier = (index: number) => {
    setPriceTiers(priceTiers.filter((_, i) => i !== index));
  };

  // ─── Media upload ───
  const handlePhotoUpload = async (options: any) => {
    const formData = new FormData();
    formData.append('files', options.file);
    try {
      const { data } = await api.post(`/products/${productId}/photos`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setMedia((prev) => [...prev, ...data]);
      message.success('Фото загружено');
      options.onSuccess?.(data);
    } catch {
      message.error('Ошибка загрузки');
      options.onError?.();
    }
  };

  const deleteMedia = async (mediaId: string) => {
    try {
      await apiDelete(`/products/${productId}/media/${mediaId}`);
      setMedia((prev) => prev.filter((m) => m.id !== mediaId));
      message.success('Файл удалён');
    } catch {
      message.error('Ошибка удаления');
    }
  };

  // ─── Submit ───
  const handleSubmit = async () => {
    const values = await form.validateFields();
    setSaving(true);

    const payload = {
      ...values,
      keywords: values.keywords
        ? values.keywords.split(',').map((k: string) => k.trim()).filter(Boolean)
        : [],
      priceTiers: priceTiers.filter((t) => t.minQty > 0 && t.price > 0),
    };

    try {
      if (isEdit) {
        await apiPatch(`/products/${productId}`, payload);
        message.success('Товар обновлён');
      } else {
        const created = await apiPost<any>('/products', payload);
        message.success('Товар создан');
        router.push(`/products/${created.id}`);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message;
      message.error(Array.isArray(msg) ? msg[0] : msg || 'Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="page-header">
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => router.push('/products')} />
          <h1>{isEdit ? 'Редактирование товара' : 'Новый товар'}</h1>
        </Space>
        <Button type="primary" onClick={handleSubmit} loading={saving}>
          Сохранить
        </Button>
      </div>

      <Row gutter={24}>
        <Col span={16}>
          <Card title="Основная информация" loading={loading}>
            <Form form={form} layout="vertical" initialValues={{ isActive: true, stock: 0 }}>
              <Row gutter={16}>
                <Col span={16}>
                  <Form.Item name="name" label="Название" rules={[{ required: true }]}>
                    <Input placeholder="Чехол для телефона" />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item name="sku" label="Артикул" rules={[{ required: true }]}>
                    <Input placeholder="ZS-0001" />
                  </Form.Item>
                </Col>
              </Row>

              <Form.Item name="description" label="Описание">
                <TextArea rows={4} placeholder="Описание товара..." />
              </Form.Item>

              <Row gutter={16}>
                <Col span={12}>
                  <Form.Item label="Категория">
                    <Select
                      placeholder="Выберите категорию"
                      onChange={onCategoryChange}
                      options={categories.map((c) => ({ value: c.id, label: c.name }))}
                    />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="subcategoryId" label="Подкатегория" rules={[{ required: true }]}>
                    <Select
                      placeholder="Выберите подкатегорию"
                      options={subcategories.map((s) => ({ value: s.id, label: s.name }))}
                    />
                  </Form.Item>
                </Col>
              </Row>

              <Form.Item name="keywords" label="Ключевые слова (через запятую)">
                <Input placeholder="чехол, телефон, защита" />
              </Form.Item>

              <Row gutter={16}>
                <Col span={6}>
                  <Form.Item name="basePrice" label="Цена за шт. (₽)" rules={[{ required: true }]}>
                    <InputNumber min={0} step={0.01} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col span={6}>
                  <Form.Item name="minOrderQty" label="Мин. партия (шт.)" rules={[{ required: true }]}>
                    <InputNumber min={1} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col span={6}>
                  <Form.Item name="stock" label="Остаток на складе">
                    <InputNumber min={0} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col span={6}>
                  <Form.Item name="isActive" label="Активен" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                </Col>
              </Row>

              <Row gutter={16}>
                <Col span={8}>
                  <Form.Item name="weightKg" label="Вес (кг)">
                    <InputNumber min={0} step={0.01} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col span={8}>
                  <Form.Item name="volumeM3" label="Объём (м³)">
                    <InputNumber min={0} step={0.001} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
              </Row>
            </Form>
          </Card>
        </Col>

        <Col span={8}>
          {/* Price tiers */}
          <Card
            title="Ценовые пороги"
            extra={
              <Button size="small" icon={<PlusOutlined />} onClick={addTier} disabled={priceTiers.length >= 5}>
                Добавить
              </Button>
            }
            style={{ marginBottom: 24 }}
          >
            {priceTiers.length === 0 && (
              <div style={{ color: '#999', textAlign: 'center', padding: 16 }}>
                Нет порогов — будет применена базовая цена
              </div>
            )}
            {priceTiers.map((tier, i) => (
              <Space key={i} style={{ display: 'flex', marginBottom: 8 }} align="center">
                <InputNumber
                  placeholder="От шт."
                  min={1}
                  value={tier.minQty}
                  onChange={(v) => updateTier(i, 'minQty', v || 0)}
                  style={{ width: 100 }}
                />
                <InputNumber
                  placeholder="Цена ₽"
                  min={0}
                  step={0.01}
                  value={tier.price}
                  onChange={(v) => updateTier(i, 'price', v || 0)}
                  style={{ width: 120 }}
                />
                <Button size="small" danger icon={<DeleteOutlined />} onClick={() => removeTier(i)} />
              </Space>
            ))}
          </Card>

          {/* Media (only in edit mode) */}
          {isEdit && (
            <Card title="Фото и видео">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                {media.map((m) => (
                  <div key={m.id} style={{ position: 'relative' }}>
                    <Image
                      src={m.url}
                      alt=""
                      width={80}
                      height={80}
                      style={{ objectFit: 'cover', borderRadius: 4 }}
                    />
                    <Popconfirm title="Удалить?" onConfirm={() => deleteMedia(m.id)}>
                      <Button
                        size="small"
                        danger
                        icon={<DeleteOutlined />}
                        style={{
                          position: 'absolute',
                          top: 2,
                          right: 2,
                          minWidth: 20,
                          width: 20,
                          height: 20,
                          padding: 0,
                        }}
                      />
                    </Popconfirm>
                  </div>
                ))}
              </div>

              <Upload
                customRequest={handlePhotoUpload}
                showUploadList={false}
                accept="image/*"
                multiple
              >
                <Button icon={<UploadOutlined />} disabled={media.filter((m) => m.type === 'photo').length >= 10}>
                  Загрузить фото (макс. 10)
                </Button>
              </Upload>
            </Card>
          )}
        </Col>
      </Row>
    </>
  );
}
