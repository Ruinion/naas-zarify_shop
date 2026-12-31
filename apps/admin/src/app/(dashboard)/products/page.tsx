'use client';

import { useEffect, useState } from 'react';
import {
  App, Button, Card, Col, Empty, Input, Popconfirm, Row, Select, Space,
  Table, Tag, Tooltip, Image, Segmented, Spin,
} from 'antd';
import {
  AppstoreOutlined, CaretDownFilled, CaretRightFilled, DeleteOutlined,
  EditOutlined, PlusOutlined, SearchOutlined, UnorderedListOutlined,
} from '@ant-design/icons';
import { useRouter } from 'next/navigation';
import type { ProductVariantItem } from '@zarify/shared-types';
import { apiGet, apiDelete, labelledApiError } from '@/lib/api';
import { colors } from '@/theme';
import { useAdminI18n, flowArrow, fill } from '@/lib/i18n';

type ProductStatus = 'ACTIVE' | 'HIDDEN' | 'OUT_OF_STOCK' | 'ARCHIVED';

interface ProductListItem {
  id: string;
  name: string;
  sku: string;
  basePrice: number;
  minOrderQty: number;
  isActive: boolean;
  status: ProductStatus;
  thumbnailUrl: string | null;
  media: { url: string }[];
  priceTiers: { minQty: number; price: number }[];
  categoryName: string | null;
  subcategoryName: string | null;
  subSubcategoryName: string | null;
  variantsCount?: number;
}

const STATUS_TAG: Record<ProductStatus, { color: string; key: string }> = {
  ACTIVE:       { color: 'success', key: 'products.statusActive' },
  OUT_OF_STOCK: { color: 'warning', key: 'products.statusOutOfStock' },
  HIDDEN:       { color: 'default', key: 'products.statusHidden' },
  ARCHIVED:     { color: 'default', key: 'products.statusArchived' },
};

interface ProductsResponse {
  data: ProductListItem[];
  meta: { total: number; page: number; pageSize: number; totalPages: number };
}

interface Category {
  id: string;
  name: string;
  subcategories: { id: string; name: string }[];
}

export default function ProductsPage() {
  const router = useRouter();
  const { message } = App.useApp();
  const { t, dir } = useAdminI18n();
  const [products, setProducts] = useState<ProductListItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<string>();
  const [hasVariants, setHasVariants] = useState<boolean | undefined>();
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [sortField, setSortField] = useState<string | undefined>();
  const [sortDir, setSortDir] = useState<'ascend' | 'descend' | undefined>();
  const [expandedRowKeys, setExpandedRowKeys] = useState<string[]>([]);
  const [variantsCache, setVariantsCache] = useState<Record<string, ProductVariantItem[]>>({});
  const [variantsLoading, setVariantsLoading] = useState<Record<string, boolean>>({});
  const pageSize = viewMode === 'grid' ? 24 : 20;

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const params: Record<string, unknown> = { page, pageSize, isActive: undefined };
      if (search) params.search = search;
      if (categoryId) params.categoryId = categoryId;
      if (hasVariants !== undefined) params.hasVariants = hasVariants;
      if (sortField) params.sortBy = sortField;
      if (sortField && sortDir) params.sortOrder = sortDir === 'ascend' ? 'asc' : 'desc';
      const res = await apiGet<ProductsResponse>('/products', params);
      setProducts(res.data);
      setTotal(res.meta.total);
    } catch (err) {
      message.error(labelledApiError(err, t('products.loadError')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { apiGet<Category[]>('/categories').then(setCategories).catch(() => {}); }, []);
  useEffect(() => { fetchProducts(); }, [page, search, categoryId, hasVariants, viewMode, sortField, sortDir]);

  const handleTableChange = (_: unknown, __: unknown, sorter: any) => {
    const s = Array.isArray(sorter) ? sorter[0] : sorter;
    setSortField(s?.order ? (s.columnKey as string) : undefined);
    setSortDir(s?.order ?? undefined);
    setPage(1);
    setExpandedRowKeys([]);
  };

  const fetchVariants = async (productId: string) => {
    if (variantsCache[productId] !== undefined) return;
    setVariantsLoading((prev) => ({ ...prev, [productId]: true }));
    try {
      const res = await apiGet<{ variants: ProductVariantItem[]; axes: unknown[] }>(`/products/${productId}/variants`);
      setVariantsCache((prev) => ({ ...prev, [productId]: res.variants }));
    } catch {
      setVariantsCache((prev) => ({ ...prev, [productId]: [] }));
    } finally {
      setVariantsLoading((prev) => ({ ...prev, [productId]: false }));
    }
  };

  const handleExpand = async (expanded: boolean, record: ProductListItem) => {
    if (expanded) {
      setExpandedRowKeys((prev) => [...prev, record.id]);
      await fetchVariants(record.id);
    } else {
      setExpandedRowKeys((prev) => prev.filter((k) => k !== record.id));
    }
  };

  const deleteProduct = async (id: string) => {
    await apiDelete(`/products/${id}`);
    message.success(t('products.deleted'));
    fetchProducts();
  };

  // Catalog prices are entered in yuan (the product form's CNY column).
  const fmt = (n: number) => {
    const [intPart, decPart = '00'] = n.toFixed(2).split('.');
    return `${intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}.${decPart}`;
  };

  const getPrices = (p: ProductListItem) => {
    const prices = [Number(p.basePrice), ...p.priceTiers.map((t) => Number(t.price))];
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    return { min: `${fmt(min)} ¥`, max: min === max ? null : `${fmt(max)} ¥` };
  };

  // Must match the expandColumnWidth prop on the Table below
  const EXPAND_COL_W = 48;

  const VariantRow = ({
    variant, product, isLast,
  }: { variant: ProductVariantItem; product: ProductListItem; isLast: boolean }) => {
    const label = variant.values.map((v) => v.valueRu ?? v.value).join(' / ');
    const statusMeta = STATUS_TAG[variant.status as ProductStatus] ?? STATUS_TAG['HIDDEN'];

    const priceCell = variant.hasPriceOverride ? (
      <div>
        <div style={{ color: 'var(--price-color)', fontWeight: 300, lineHeight: 1.4 }}>
          {fmt(variant.price)} ¥
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-tertiary)', fontWeight: 300, lineHeight: 1.4 }}>
          {t('products.priceFrom')} {fmt(Number(product.basePrice))} ¥
        </div>
      </div>
    ) : <span style={{ color: 'var(--text-tertiary)', fontSize: 13 }}>—</span>;

    const moqCell = variant.hasMinOrderQtyOverride ? (
      <div>
        <span className="moq-badge">{variant.minOrderQty} {t('products.pcsShort')}</span>
        <div style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 2, lineHeight: 1.4 }}>
          {t('products.priceFrom')} {product.minOrderQty} {t('products.pcsShort')}
        </div>
      </div>
    ) : <span style={{ color: 'var(--text-tertiary)', fontSize: 13 }}>—</span>;

    return (
      <div style={{
        display: 'flex', alignItems: 'center', gap: 0, padding: '7px 0',
        borderBottom: isLast ? 'none' : '1px solid var(--border-light)',
        background: 'rgba(145, 202, 255, 0.025)',
      }}>
        <span style={{ width: EXPAND_COL_W, flexShrink: 0 }} />
        {/* Артикул — 160px */}
        <span style={{ width: 160, flexShrink: 0, paddingInlineEnd: 8 }}>
          <span style={{ fontSize: 12, fontFamily: 'monospace', color: 'var(--text-tertiary)' }}>{variant.sku}</span>
        </span>
        {/* Thumbnail — 60px */}
        <span style={{ width: 60, flexShrink: 0, display: 'flex', alignItems: 'center' }}>
          {variant.thumbnailUrl ? (
            <img src={variant.thumbnailUrl} alt="" width={28} height={28}
              style={{ borderRadius: 3, objectFit: 'cover', border: '1px solid var(--border-light)' }} />
          ) : (
            <span style={{ width: 28, height: 28, background: 'var(--bg-elevated)', borderRadius: 3, display: 'inline-block', border: '1px solid var(--border-light)' }} />
          )}
        </span>
        {/* Товар — flex */}
        <span style={{ flex: 1, fontSize: 13, color: 'var(--text-secondary)', paddingInlineEnd: 8 }}>{label || '—'}</span>
        {/* Категория gap — 180px */}
        <span style={{ width: 180, flexShrink: 0 }} />
        {/* Вариантов gap — 90px */}
        <span style={{ width: 90, flexShrink: 0 }} />
        {/* Цена — 150px */}
        <span style={{ width: 150, flexShrink: 0, paddingInlineEnd: 8 }}>{priceCell}</span>
        {/* Мин. партия — 150px */}
        <span style={{ width: 150, flexShrink: 0, paddingInlineEnd: 8 }}>{moqCell}</span>
        {/* Статус — 110px */}
        <span style={{ width: 110, flexShrink: 0 }}>
          <Tag color={statusMeta.color} style={{ margin: 0 }}>{t(statusMeta.key)}</Tag>
        </span>
        {/* Actions gap — 80px */}
        <span style={{ width: 80, flexShrink: 0 }} />
      </div>
    );
  };

  const expandedVariantsRender = (product: ProductListItem) => {
    const variants = variantsCache[product.id] ?? [];
    const loading = variantsLoading[product.id];
    if (loading) {
      return <div style={{ padding: '8px 16px' }}><Spin size="small" /></div>;
    }
    if (!variants.length) {
      return <div style={{ padding: '6px 16px', color: 'var(--text-tertiary)', fontSize: 13 }}>{t('products.noVariantsShort')}</div>;
    }
    return (
      <div style={{ borderTop: '1px solid var(--border-light)', borderInlineStart: '3px solid #91caff', marginInlineStart: -8, paddingInlineStart: 8 }}>
        {variants.map((v, i) => (
          <VariantRow key={v.id} variant={v} product={product} isLast={i === variants.length - 1} />
        ))}
      </div>
    );
  };

  const columns = [
    {
      title: t('products.sku'), dataIndex: 'sku', key: 'sku', width: 160,
      sorter: true, sortOrder: sortField === 'sku' ? sortDir : null,
      render: (v: string) => (
        <span style={{ fontSize: 12, fontFamily: 'monospace', color: 'var(--text-secondary)' }}>{v}</span>
      ),
    },
    {
      title: '', width: 60,
      render: (_: unknown, r: ProductListItem) => {
        const url = r.thumbnailUrl || r.media?.[0]?.url;
        return url ? (
          <Image src={url} alt="" width={44} height={44}
            style={{ objectFit: 'cover', borderRadius: 4 }} preview={false} />
        ) : (
          <div style={{ width: 44, height: 44, background: 'var(--bg-elevated)', borderRadius: 4 }} />
        );
      },
    },
    {
      title: t('products.name'), key: 'name',
      sorter: true, sortOrder: sortField === 'name' ? sortDir : null,
      render: (_: unknown, r: ProductListItem) => (
        <div>
          <a onClick={() => router.push(`/products/${r.id}`)}
            style={{ fontWeight: 500 }}>{r.name}</a>
        </div>
      ),
    },
    {
      title: t('products.category'), key: 'categoryName', width: 180,
      sorter: true, sortOrder: sortField === 'categoryName' ? sortDir : null,
      render: (_: unknown, r: ProductListItem) => (
        <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
          {r.categoryName && r.subcategoryName && r.subSubcategoryName
            ? `${r.categoryName} ${flowArrow(dir)} ${r.subcategoryName} ${flowArrow(dir)} ${r.subSubcategoryName}`
            : r.categoryName ?? '—'}
        </span>
      ),
    },
    {
      title: t('products.variantsCountCol'), key: 'variantsCount', width: 90,
      sorter: true, sortOrder: sortField === 'variantsCount' ? sortDir : null,
      render: (_: unknown, r: ProductListItem) => (
        r.variantsCount != null
          ? <span className="moq-badge">{r.variantsCount} {t('products.pcsShort')}</span>
          : <span style={{ color: 'var(--text-tertiary)' }}>—</span>
      ),
    },
    {
      title: t('products.priceCol'), key: 'basePrice', width: 150,
      sorter: true, sortOrder: sortField === 'basePrice' ? sortDir : null,
      render: (_: unknown, r: ProductListItem) => {
        const { min, max } = getPrices(r);
        return (
          <div>
            <div style={{ lineHeight: 1.6 }}>
              {max && <span style={{ fontSize: 11, color: 'var(--text-secondary)', marginInlineEnd: 4 }}>{t('products.priceFrom')}</span>}
              <span style={{ color: 'var(--price-color)', fontWeight: 300 }}>{min}</span>
            </div>
            {max && (
              <div style={{ lineHeight: 1.6 }}>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)', marginInlineEnd: 4 }}>{t('products.priceTo')}</span>
                <span style={{ color: 'var(--price-color)', fontWeight: 300 }}>{max}</span>
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: t('products.minOrderQty'), dataIndex: 'minOrderQty', key: 'minOrderQty', width: 150,
      sorter: true, sortOrder: sortField === 'minOrderQty' ? sortDir : null,
      render: (v: number) => <span className="moq-badge">{v} {t('products.pcsShort')}</span>,
    },
    {
      title: t('products.statusCol'), dataIndex: 'status', key: 'status', width: 110,
      sorter: true, sortOrder: sortField === 'status' ? sortDir : null,
      render: (s: ProductStatus, r: ProductListItem) => {
        const meta = STATUS_TAG[s] ?? STATUS_TAG[r.isActive ? 'ACTIVE' : 'HIDDEN'];
        return <Tag color={meta.color}>{t(meta.key)}</Tag>;
      },
    },
    {
      title: '', width: 80,
      render: (_: unknown, r: ProductListItem) => (
        <Space size={4}>
          <Tooltip title={t('common.edit')}>
            <Button size="small" type="text" icon={<EditOutlined />}
              onClick={() => router.push(`/products/${r.id}`)} />
          </Tooltip>
          <Popconfirm title={t('products.deleteProductConfirm')} onConfirm={() => deleteProduct(r.id)}>
            <Button size="small" type="text" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  // ─── Grid card ───
  const ProductCard = ({ product }: { product: ProductListItem }) => {
    const url = product.thumbnailUrl || product.media?.[0]?.url;
    return (
      <div className="product-card card-hover" onClick={() => router.push(`/products/${product.id}`)}>
        {url ? (
          <img src={url} alt={product.name} className="product-card-image" />
        ) : (
          <div className="product-card-image" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ccc', fontSize: 32 }}>
            📦
          </div>
        )}
        <div className="product-card-body">
          <div className="product-card-title">{product.name}</div>
          {(() => { const { min, max } = getPrices(product); return (
            <div>
              <div className="product-card-price">{min}</div>
              {max && <div className="product-card-price" style={{ fontSize: 13, opacity: 0.7 }}>{max}</div>}
            </div>
          ); })()}
          <div className="product-card-moq">{fill(t('products.moqFrom'), { n: product.minOrderQty })}</div>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="page-header">
        <h1>{t('products.title')} <span style={{ fontSize: 14, color: 'var(--text-tertiary)', fontWeight: 400 }}>({total})</span></h1>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => router.push('/products/new')}>
          {t('products.addProduct')}
        </Button>
      </div>

      {/* Search & filters */}
      <Card styles={{ body: { padding: '12px 16px' } }} style={{ marginBottom: 16 }}>
        <Row gutter={12} align="middle">
          <Col flex="auto">
            <div className="search-bar">
              <input
                placeholder={t('products.searchPlaceholder')}
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              />
              <button><SearchOutlined /> {t('products.search')}</button>
            </div>
          </Col>
          <Col>
            <Select
              placeholder={t('products.category')}
              allowClear
              style={{ width: 180 }}
              value={categoryId}
              onChange={(v) => { setCategoryId(v); setPage(1); }}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
            />
          </Col>
          <Col>
            <Select
              placeholder={t('products.filterVariants')}
              allowClear
              style={{ width: 160 }}
              value={hasVariants === undefined ? undefined : hasVariants ? 'yes' : 'no'}
              onChange={(v) => {
                setHasVariants(v === 'yes' ? true : v === 'no' ? false : undefined);
                setPage(1);
              }}
              options={[
                { value: 'yes', label: t('products.withVariants') },
                { value: 'no', label: t('products.withoutVariants') },
              ]}
            />
          </Col>
          <Col>
            <Segmented
              value={viewMode}
              onChange={(v) => { setViewMode(v as 'table' | 'grid'); setPage(1); }}
              options={[
                { value: 'table', icon: <UnorderedListOutlined /> },
                { value: 'grid', icon: <AppstoreOutlined /> },
              ]}
            />
          </Col>
        </Row>
      </Card>

      {/* Content */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: 60 }}><Spin size="large" /></div>
      ) : products.length === 0 ? (
        <Empty description={t('products.notFound')} />
      ) : viewMode === 'table' ? (
        <Table
          dataSource={products}
          columns={columns}
          rowKey="id"
          onChange={handleTableChange}
          showSorterTooltip={false}
          expandedRowKeys={expandedRowKeys}
          onExpand={handleExpand}
          expandable={{
            expandedRowRender: expandedVariantsRender,
            rowExpandable: (record) => (record.variantsCount ?? 0) > 0,
            expandIcon: ({ expanded, onExpand, record }) =>
              (record.variantsCount ?? 0) > 0 ? (
                <Button
                  type="text" size="small"
                  icon={expanded
                    ? <CaretDownFilled style={{ fontSize: 10, color: '#8c8c8c' }} />
                    : <CaretRightFilled style={{ fontSize: 10, color: '#bfbfbf' }} />}
                  style={{ width: 22, height: 22, padding: 0 }}
                  onClick={(e) => onExpand(record, e)}
                />
              ) : <span style={{ display: 'inline-block', width: 22 }} />,
          }}
          pagination={{
            current: page, pageSize, total,
            onChange: setPage, showSizeChanger: false,
            showTotal: (n) => fill(t('products.totalCount'), { n }),
          }}
        />
      ) : (
        <>
          <div className="product-grid">
            {products.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
          <div style={{ textAlign: 'center', marginTop: 24 }}>
            <Button
              type="primary"
              disabled={page * pageSize >= total}
              onClick={() => setPage(page + 1)}
            >
              {t('products.showMore')}
            </Button>
          </div>
        </>
      )}
    </>
  );
}
