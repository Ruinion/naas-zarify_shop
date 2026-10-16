'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  App, Button, Card, Col, Form, Input, InputNumber, Row, Select, Space,
  Table, Tag, Upload, Image, Popconfirm,
} from 'antd';
import { DeleteOutlined, PlusOutlined, UploadOutlined, ArrowLeftOutlined } from '@ant-design/icons';
import { useRouter } from 'next/navigation';
import { apiGet, apiPost, apiPatch, apiDelete, api, labelledApiError } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';
import type { CharacteristicItem, WarehouseDto } from '@zarify/shared-types';
import { TranslationsButton } from '@/components/i18n/TranslationsButton';
import VariantsBlock from './VariantsBlock';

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
  const [warehouses, setWarehouses] = useState<WarehouseDto[]>([]);

  // Characteristics
  const [allChars, setAllChars] = useState<CharacteristicItem[]>([]);
  interface AssignedChar { characteristicId: string; characteristicValueId: string }
  const [assignedChars, setAssignedChars] = useState<AssignedChar[]>([]);
  const [addingRow, setAddingRow] = useState(false);
  const [pendingCharId, setPendingCharId] = useState<string | undefined>();
  const [pendingValueId, setPendingValueId] = useState<string | undefined>();

  // Attributes sorted alphabetically by RU name
  const sortedAssignedChars = useMemo(() =>
    [...assignedChars].sort((a, b) => {
      const aName = allChars.find((c) => c.id === a.characteristicId)?.nameRu ?? '';
      const bName = allChars.find((c) => c.id === b.characteristicId)?.nameRu ?? '';
      return aName.localeCompare(bName, 'ru');
    }),
  [assignedChars, allChars]);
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
    apiGet<CharacteristicItem[]>('/characteristics').then(setAllChars).catch(() => {});
    apiGet<WarehouseDto[]>('/warehouses').then(setWarehouses).catch(() => {});
  }, []);

  useEffect(() => {
    if (!productId) return;
    setLoading(true);
    apiGet<any>(`/products/${productId}`)
      .then((product) => {
        const catId = product.categoryId;
        const subId = product.subcategoryId;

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
          warehouseIds: product.warehouseIds ?? [],
        });
        setStatus((product.status as ProductStatus) ?? (product.isActive ? 'ACTIVE' : 'HIDDEN'));
        setPriceTiers(product.priceTiers.map((pt: any) => ({ minQty: pt.minQty, price: Number(pt.price) })));
        setMedia(product.media || []);
        setAssignedChars((product.characteristics || []).map((c: any) => ({
          characteristicId: c.characteristicId,
          characteristicValueId: c.valueId,
        })));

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
      .catch((err) => message.error(labelledApiError(err, t('products.loadError'))))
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
    } catch (err) {
      message.error(labelledApiError(err, t('products.uploadError')));
      options.onError?.();
    }
  };

  const deleteMedia = async (mediaId: string) => {
    try {
      await apiDelete(`/products/${productId}/media/${mediaId}`);
      setMedia((prev) => prev.filter((m) => m.id !== mediaId));
      message.success(t('products.fileDeleted'));
    } catch (err) {
      message.error(labelledApiError(err, t('products.deleteError')));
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
      characteristics: assignedChars.map((c, i) => ({ characteristicValueId: c.characteristicValueId, sortOrder: i })),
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
              {/* Translations sit beside the name but are written through
                  /translations — this form stays single-language. */}
              <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', marginBottom: 24 }}>
                <Form.Item
                  name="name"
                  label={t('products.name')}
                  rules={[{ required: true }]}
                  style={{ flex: 1, marginBottom: 0 }}
                >
                  <Input placeholder={t('products.namePlaceholder')} />
                </Form.Item>
                <TranslationsButton entity="product" id={productId} />
              </div>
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

          {/* Hidden until a warehouse exists; an absent field leaves the
              product's assignment untouched on save. */}
          {warehouses.length > 0 && (
            <Form.Item
              name="warehouseIds"
              label={t('delivery.productWarehouses')}
              extra={t('delivery.productWarehousesHint')}
            >
              <Select
                mode="multiple"
                allowClear
                placeholder={warehouses.find((w) => w.isDefault)?.name}
                options={warehouses.map((w) => ({
                  value: w.id,
                  label: `${w.name} · ${w.country}, ${w.city}${w.isActive ? '' : ` (${t('delivery.inactive')})`}`,
                }))}
              />
            </Form.Item>
          )}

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

        {/* ─── Block 3: Static attributes ─── */}
        <Card
          title={t('characteristics.typeStatic')}
          extra={
            assignedChars.length < 20 && !addingRow
              ? <Button size="small" icon={<PlusOutlined />} onClick={() => setAddingRow(true)}>{t('common.add')}</Button>
              : assignedChars.length >= 20
                ? <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{t('products.charMaxWarning')}</span>
                : null
          }
          style={{ marginBottom: 24 }}
        >
          {sortedAssignedChars.length === 0 && !addingRow && (
            <span style={{ color: 'var(--text-tertiary)', fontSize: 13 }}>{t('products.noCharacteristics')}</span>
          )}

          {sortedAssignedChars.map((a) => {
            const char = allChars.find((c) => c.id === a.characteristicId);
            const val = char?.values.find((v) => v.id === a.characteristicValueId);
            if (!char || !val) return null;
            return (
              <div
                key={`${a.characteristicId}-${a.characteristicValueId}`}
                style={{ display: 'flex', alignItems: 'center', padding: '7px 0', borderBottom: '1px solid var(--border-light)' }}
              >
                <span style={{ flex: 1, fontSize: 13 }}>
                  <span style={{ color: 'var(--text-secondary)' }}>{char.nameRu || char.name}</span>
                  <span style={{ color: 'var(--text-tertiary)', margin: '0 8px' }}>·</span>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{val.valueRu || val.value}</span>
                </span>
                <Button
                  type="text" size="small" danger icon={<DeleteOutlined />}
                  onClick={() => setAssignedChars(
                    assignedChars.filter((x) => !(x.characteristicId === a.characteristicId && x.characteristicValueId === a.characteristicValueId))
                  )}
                />
              </div>
            );
          })}

          {addingRow && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingTop: sortedAssignedChars.length > 0 ? 10 : 0 }}>
              <Select
                placeholder={t('products.selectCharacteristic')}
                value={pendingCharId}
                onChange={(v) => { setPendingCharId(v); setPendingValueId(undefined); }}
                style={{ width: 200 }}
                autoFocus
                options={allChars
                  .filter((c) => c.type === 'STATIC' && !assignedChars.some((a) => a.characteristicId === c.id))
                  .map((c) => ({ value: c.id, label: c.nameRu || c.name }))}
              />
              <Select
                placeholder={t('products.selectValue')}
                value={pendingValueId}
                onChange={setPendingValueId}
                style={{ width: 180 }}
                disabled={!pendingCharId}
                options={(allChars.find((c) => c.id === pendingCharId)?.values || []).map((v) => ({
                  value: v.id,
                  label: v.valueRu || v.value,
                  disabled: false,
                }))}
              />
              <Button
                type="primary" size="small"
                disabled={!pendingCharId || !pendingValueId}
                onClick={() => {
                  if (!pendingCharId || !pendingValueId) return;
                  setAssignedChars([...assignedChars, { characteristicId: pendingCharId, characteristicValueId: pendingValueId }]);
                  setPendingCharId(undefined);
                  setPendingValueId(undefined);
                  setAddingRow(false);
                }}
              >✓</Button>
              <Button
                size="small"
                onClick={() => { setAddingRow(false); setPendingCharId(undefined); setPendingValueId(undefined); }}
              >✕</Button>
            </div>
          )}
        </Card>

        {/* ─── Block 4: Variants (edit mode only — needs a saved product) ─── */}
        {isEdit && productId && (
          <VariantsBlock productId={productId} allChars={allChars} />
        )}

        {/* ─── Block 5: Photo / video upload (edit mode only) ─── */}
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
