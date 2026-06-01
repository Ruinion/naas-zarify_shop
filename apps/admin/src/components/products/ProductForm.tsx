'use client';

import { useEffect, useState } from 'react';
import {
  App, Button, Card, Col, Form, Input, InputNumber, Row, Select, Space,
  Table, Tag, Upload, Image, Popconfirm,
} from 'antd';
import { DeleteOutlined, PlusOutlined, UploadOutlined, ArrowLeftOutlined } from '@ant-design/icons';
import { useRouter } from 'next/navigation';
import { apiGet, apiPost, apiPatch, apiDelete, api } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';

const { TextArea } = Input;

interface SubSubcategory {
  id: string;
  name: string;
}

interface Subcategory {
  id: string;
  name: string;
  subSubcategories: SubSubcategory[];
}

interface Category {
  id: string;
  name: string;
  subcategories: Subcategory[];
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
  productId?: string;
}

export default function ProductForm({ productId }: ProductFormProps) {
  const router = useRouter();
  const { message } = App.useApp();
  const { t } = useAdminI18n();
  const [form] = Form.useForm();
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [subSubcategories, setSubSubcategories] = useState<SubSubcategory[]>([]);
  const [priceTiers, setPriceTiers] = useState<PriceTier[]>([]);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  type ProductStatus = 'ACTIVE' | 'HIDDEN' | 'OUT_OF_STOCK' | 'ARCHIVED';
  const [status, setStatus] = useState<ProductStatus>('ACTIVE');
  const isEdit = !!productId;

  const STATUS_COLORS: Record<ProductStatus, string> = {
    ACTIVE: '#4ADE80',
    HIDDEN: '#A09880',
    OUT_OF_STOCK: '#FBBF24',
    ARCHIVED: '#6B6355',
  };

  const statusOptions: { value: ProductStatus; labelKey: string }[] = [
    { value: 'ACTIVE',       labelKey: 'products.statusActive' },
    { value: 'OUT_OF_STOCK', labelKey: 'products.statusOutOfStock' },
    { value: 'HIDDEN',       labelKey: 'products.statusHidden' },
    { value: 'ARCHIVED',     labelKey: 'products.statusArchived' },
  ];

  const renderStatusOption = (s: ProductStatus, label: string) => (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <span style={{
        width: 8, height: 8, borderRadius: '50%',
        background: STATUS_COLORS[s], flexShrink: 0,
      }} />
      {label}
    </span>
  );

  useEffect(() => {
    apiGet<Category[]>('/categories').then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    if (!productId) return;
    setLoading(true);
    apiGet<any>(`/products/${productId}`)
      .then((product) => {
        const catId = product.subSubcategory?.subcategory?.category?.id;
        const subId = product.subSubcategory?.subcategory?.id;

        form.setFieldsValue({
          name: product.name,
          sku: product.sku,
          description: product.description,
          subSubcategoryId: product.subSubcategoryId,
          _subcategoryId: subId,
          _categoryId: catId,
          minOrderQty: product.minOrderQty,
          basePrice: Number(product.basePrice),
          weightKg: product.weightKg ? Number(product.weightKg) : undefined,
          volumeM3: product.volumeM3 ? Number(product.volumeM3) : undefined,
          keywords: product.keywords?.join(', '),
        });
        setStatus((product.status as ProductStatus) ?? (product.isActive ? 'ACTIVE' : 'HIDDEN'));
        setPriceTiers(product.priceTiers.map((pt: any) => ({ minQty: pt.minQty, price: Number(pt.price) })));
        setMedia(product.media || []);

        // Populate cascading dropdowns from the loaded category tree.
        if (catId) {
          const cat = categories.find((c) => c.id === catId);
          if (cat) {
            setSubcategories(cat.subcategories);
            const sub = cat.subcategories.find((s) => s.id === subId);
            if (sub) setSubSubcategories(sub.subSubcategories);
          }
        }
      })
      .catch(() => message.error(t('products.loadError')))
      .finally(() => setLoading(false));
  }, [productId, categories]);

  const onCategoryChange = (categoryId: string) => {
    const cat = categories.find((c) => c.id === categoryId);
    setSubcategories(cat?.subcategories || []);
    setSubSubcategories([]);
    form.setFieldValue('_subcategoryId', undefined);
    form.setFieldValue('subSubcategoryId', undefined);
  };

  const onSubcategoryChange = (subcategoryId: string) => {
    const sub = subcategories.find((s) => s.id === subcategoryId);
    setSubSubcategories(sub?.subSubcategories || []);
    form.setFieldValue('subSubcategoryId', undefined);
  };

  const addTier = () => {
    if (priceTiers.length >= 5) { message.warning(t('products.tierMaxWarning')); return; }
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

  // ─── Currency conversion rates (fetched once on mount) ───
  const [rates, setRates] = useState<Record<string, number>>({});

  useEffect(() => {
    apiGet<Array<{ from: string; to: string; rate: string }>>('/currency/rates')
      .then((data) => {
        const map: Record<string, number> = {};
        data.forEach((r) => { map[`${r.from}_${r.to}`] = Number(r.rate); });
        setRates(map);
      })
      .catch(() => {});
  }, []);

  const CURRENCY_SYMBOL: Record<string, string> = { CNY: '¥', RUB: '₽', USD: '$', TRY: '₺' };

  // Space-thousands formatter: 1234567.5 -> "1 234 567.50"
  const formatPrice = (n: number): string => {
    const [intPart, decPart = '00'] = n.toFixed(2).split('.');
    return `${intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}.${decPart}`;
  };

  // For antd InputNumber while typing (no forced decimals so user can still edit).
  const numberFormatter = (value: number | string | undefined): string => {
    if (value == null || value === '') return '';
    const [intPart, decPart] = String(value).split('.');
    const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return decPart !== undefined ? `${formattedInt}.${decPart}` : formattedInt;
  };

  const numberParser = (value: string | undefined): string => {
    if (!value) return '';
    return value.replace(/\s/g, '');
  };

  // CNY input variant — same number formatting plus a trailing ¥ glyph.
  // Replaces the deprecated `addonAfter` prop on InputNumber.
  const cnyFormatter = (value: number | string | undefined): string => {
    const formatted = numberFormatter(value);
    return formatted ? `${formatted} ¥` : '';
  };

  const cnyParser = (value: string | undefined): string => {
    if (!value) return '';
    return value.replace(/[\s¥]/g, '');
  };

  const convertFromCny = (cnyAmount: number, target: 'RUB' | 'USD' | 'TRY'): string => {
    const rate = rates[`CNY_${target}`];
    if (!rate || !cnyAmount) return '—';
    return `${formatPrice(cnyAmount * rate)} ${CURRENCY_SYMBOL[target]}`;
  };

  // Live-watch form values so the price-tier table can compute discounts.
  const basePriceWatch = Form.useWatch('basePrice', form);
  const minOrderQtyWatch = Form.useWatch('minOrderQty', form);

  interface PriceRow {
    qty: number;
    price: number;
    isBase: boolean;
    idx: number;
  }

  const tableRows: PriceRow[] = [
    { qty: Number(minOrderQtyWatch ?? 0), price: Number(basePriceWatch ?? 0), isBase: true, idx: -1 },
    ...priceTiers.map((tier, i) => ({ qty: tier.minQty, price: tier.price, isBase: false, idx: i })),
  ].sort((a, b) => a.qty - b.qty);

  const handlePhotoUpload = async (options: any) => {
    const formData = new FormData();
    formData.append('files', options.file);
    try {
      const { data } = await api.post(`/products/${productId}/photos`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setMedia((prev) => [...prev, ...data]);
      message.success(t('products.photoUploaded'));
      options.onSuccess?.(data);
    } catch {
      message.error(t('products.uploadError'));
      options.onError?.();
    }
  };

  const deleteMedia = async (mediaId: string) => {
    try {
      await apiDelete(`/products/${productId}/media/${mediaId}`);
      setMedia((prev) => prev.filter((m) => m.id !== mediaId));
      message.success(t('products.fileDeleted'));
    } catch {
      message.error(t('products.deleteError'));
    }
  };

  const handleSubmit = async () => {
    const values = await form.validateFields();
    setSaving(true);

    // Strip UI-only cascade-helpers (the API only takes subSubcategoryId).
    const { _categoryId: _dropCat, _subcategoryId: _dropSub, ...rest } = values;

    const payload = {
      ...rest,
      status,
      keywords: rest.keywords
        ? rest.keywords.split(',').map((k: string) => k.trim()).filter(Boolean)
        : [],
      priceTiers: priceTiers.filter((tier) => tier.minQty > 0 && tier.price > 0),
    };

    try {
      if (isEdit) {
        await apiPatch(`/products/${productId}`, payload);
        message.success(t('products.updated'));
      } else {
        const created = await apiPost<any>('/products', payload);
        message.success(t('products.created'));
        router.push(`/products/${created.id}`);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message;
      message.error(Array.isArray(msg) ? msg[0] : msg || t('products.saveError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="page-header">
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => router.push('/products')} />
          <h1>{isEdit ? t('products.edit') : t('products.new')}</h1>
        </Space>
        <Space size={12}>
          <Select<ProductStatus>
            value={status}
            onChange={setStatus}
            style={{ width: 180 }}
            optionLabelProp="label"
            options={statusOptions.map((o) => ({
              value: o.value,
              label: renderStatusOption(o.value, t(o.labelKey)),
            }))}
          />
          <Button type="primary" onClick={handleSubmit} loading={saving}>
            {saving ? t('common.saving') : t('common.save')}
          </Button>
        </Space>
      </div>

      <Form form={form} layout="vertical">
        {/* ─── Block 1: Main info ─── */}
        <Card title={t('products.basicInfo')} loading={loading} style={{ marginBottom: 24 }}>
          <Row gutter={16}>
            <Col span={16}>
              <Form.Item name="name" label={t('products.name')} rules={[{ required: true }]}>
                <Input placeholder={t('products.namePlaceholder')} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="sku" label={t('products.sku')} rules={[{ required: true }]}>
                <Input placeholder={t('products.skuPlaceholder')} />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="description" label={t('products.description')}>
            <TextArea rows={4} placeholder={t('products.descriptionPlaceholder')} />
          </Form.Item>

          <Row gutter={16}>
            <Col span={8}>
              <Form.Item name="_categoryId" label={t('products.category')} rules={[{ required: true }]}>
                <Select
                  placeholder={t('products.selectCategory')}
                  onChange={onCategoryChange}
                  options={categories.map((c) => ({ value: c.id, label: c.name }))}
                />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="_subcategoryId" label={t('products.subcategory')} rules={[{ required: true }]}>
                <Select
                  placeholder={t('products.selectSubcategory')}
                  onChange={onSubcategoryChange}
                  options={subcategories.map((s) => ({ value: s.id, label: s.name }))}
                  disabled={subcategories.length === 0}
                />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="subSubcategoryId" label={t('products.subSubcategory')} rules={[{ required: true }]}>
                <Select
                  placeholder={t('products.selectSubSubcategory')}
                  options={subSubcategories.map((s) => ({ value: s.id, label: s.name }))}
                  disabled={subSubcategories.length === 0}
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item name="keywords" label={t('products.keywords')}>
            <Input placeholder={t('products.keywordsPlaceholder')} />
          </Form.Item>

          <Row gutter={16}>
            <Col span={12}>
              <Form.Item name="weightKg" label={t('products.weight')} rules={[{ required: true }]}>
                <InputNumber min={0} step={0.01} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="volumeM3" label={t('products.volume')} rules={[{ required: true }]}>
                <InputNumber min={0} step={0.001} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
        </Card>

        {/* ─── Block 2: Pricing & discount tiers ─── */}
        <Card
          title={t('products.priceTiers')}
          extra={
            <Button size="small" icon={<PlusOutlined />} onClick={addTier} disabled={priceTiers.length >= 5}>
              {t('products.addTier')}
            </Button>
          }
          style={{ marginBottom: 24 }}
        >
          <Table<PriceRow>
            dataSource={tableRows}
            pagination={false}
            rowKey={(r) => r.isBase ? 'base' : `tier-${r.idx}`}
            size="middle"
            columns={[
              {
                title: t('products.tierTableQty'),
                width: 130,
                render: (_: unknown, row: PriceRow) =>
                  row.isBase ? (
                    <Form.Item name="minOrderQty" rules={[{ required: true }]} noStyle>
                      <InputNumber min={1} style={{ width: '100%' }} />
                    </Form.Item>
                  ) : (
                    <InputNumber
                      min={1}
                      value={row.qty}
                      onChange={(v) => updateTier(row.idx, 'minQty', v || 0)}
                      style={{ width: '100%' }}
                    />
                  ),
              },
              {
                title: 'CNY',
                width: 180,
                render: (_: unknown, row: PriceRow) =>
                  row.isBase ? (
                    <Form.Item name="basePrice" rules={[{ required: true }]} noStyle>
                      <InputNumber
                        min={0}
                        step={0.01}
                        formatter={cnyFormatter}
                        parser={cnyParser as any}
                        style={{ width: '100%' }}
                      />
                    </Form.Item>
                  ) : (
                    <InputNumber
                      min={0}
                      step={0.01}
                      value={row.price}
                      onChange={(v) => updateTier(row.idx, 'price', v || 0)}
                      formatter={cnyFormatter}
                      parser={cnyParser as any}
                      style={{ width: '100%' }}
                    />
                  ),
              },
              {
                title: 'RUB',
                width: 120,
                align: 'right' as const,
                render: (_: unknown, row: PriceRow) => convertFromCny(row.price, 'RUB'),
              },
              {
                title: 'USD',
                width: 120,
                align: 'right' as const,
                render: (_: unknown, row: PriceRow) => convertFromCny(row.price, 'USD'),
              },
              {
                title: 'TRY',
                width: 120,
                align: 'right' as const,
                render: (_: unknown, row: PriceRow) => convertFromCny(row.price, 'TRY'),
              },
              {
                title: t('products.tierTableDiscount'),
                width: 100,
                align: 'right' as const,
                render: (_: unknown, row: PriceRow) => {
                  const base = Number(basePriceWatch ?? 0);
                  if (row.isBase || !base || !row.price) return '—';
                  const discount = ((base - row.price) / base) * 100;
                  if (discount <= 0) return '—';
                  return <Tag color="success" style={{ margin: 0 }}>−{discount.toFixed(1)}%</Tag>;
                },
              },
              {
                title: '',
                width: 50,
                render: (_: unknown, row: PriceRow) =>
                  row.isBase ? null : (
                    <Button size="small" danger icon={<DeleteOutlined />} onClick={() => removeTier(row.idx)} />
                  ),
              },
            ]}
          />
        </Card>

        {/* ─── Block 3: Photo / video upload (edit mode only) ─── */}
        {isEdit && (
          <Card title={t('products.media')} style={{ marginBottom: 24 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
              {media.map((m) => (
                <div key={m.id} style={{ position: 'relative' }}>
                  <Image
                    src={m.url}
                    alt=""
                    width={100}
                    height={100}
                    style={{ objectFit: 'cover', borderRadius: 6 }}
                  />
                  <Popconfirm title={t('products.deleteConfirm')} onConfirm={() => deleteMedia(m.id)}>
                    <Button
                      size="small"
                      danger
                      icon={<DeleteOutlined />}
                      style={{
                        position: 'absolute', top: 4, right: 4,
                        minWidth: 22, width: 22, height: 22, padding: 0,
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
                {t('products.uploadPhoto')}
              </Button>
            </Upload>
          </Card>
        )}
      </Form>
    </>
  );
}
