'use client';

import { useEffect, useState } from 'react';
import {
  App, Button, Card, Col, Empty, Input, Popconfirm, Row, Select, Space,
  Table, Tag, Tooltip, Image, Segmented, Spin,
} from 'antd';
import {
  AppstoreOutlined, DeleteOutlined, EditOutlined, PlusOutlined,
  SearchOutlined, UnorderedListOutlined,
} from '@ant-design/icons';
import { useRouter } from 'next/navigation';
import { apiGet, apiDelete } from '@/lib/api';
import { colors } from '@/theme';
import { useAdminI18n } from '@/lib/i18n';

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
  const { t } = useAdminI18n();
  const [products, setProducts] = useState<ProductListItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<string>();
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const pageSize = viewMode === 'grid' ? 24 : 20;

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const params: Record<string, unknown> = { page, pageSize, isActive: undefined };
      if (search) params.search = search;
      if (categoryId) params.categoryId = categoryId;
      const res = await apiGet<ProductsResponse>('/products', params);
      setProducts(res.data);
      setTotal(res.meta.total);
    } catch {
      message.error('Ошибка загрузки');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { apiGet<Category[]>('/categories').then(setCategories).catch(() => {}); }, []);
  useEffect(() => { fetchProducts(); }, [page, search, categoryId, viewMode]);

  const deleteProduct = async (id: string) => {
    await apiDelete(`/products/${id}`);
    message.success('Товар удалён');
    fetchProducts();
  };

  const getPriceRange = (p: ProductListItem) => {
    const fmt = (n: number) => {
      const [intPart, decPart = '00'] = n.toFixed(2).split('.');
      return `${intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}.${decPart}`;
    };
    const prices = [Number(p.basePrice), ...p.priceTiers.map((t) => Number(t.price))];
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    if (min === max) return `${fmt(min)} ₽`;
    return `${fmt(min)} – ${fmt(max)} ₽`;
  };

  const columns = [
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
      title: 'Товар',
      render: (_: unknown, r: ProductListItem) => (
        <div>
          <a onClick={() => router.push(`/products/${r.id}`)}
            style={{ fontWeight: 500 }}>{r.name}</a>
          <div style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>{r.sku}</div>
        </div>
      ),
    },
    {
      title: 'Категория', width: 180,
      render: (_: unknown, r: ProductListItem) => (
        <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
          {r.categoryName && r.subcategoryName && r.subSubcategoryName
            ? `${r.categoryName} → ${r.subcategoryName} → ${r.subSubcategoryName}`
            : r.categoryName ?? '—'}
        </span>
      ),
    },
    {
      title: 'Цена', width: 150,
      render: (_: unknown, r: ProductListItem) => (
        <span className="text-price" style={{ fontWeight: 600 }}>{getPriceRange(r)}</span>
      ),
    },
    {
      title: 'Мин.', dataIndex: 'minOrderQty', width: 70,
      render: (v: number) => <span className="moq-badge">{v} шт</span>,
    },
    {
      title: 'Статус', dataIndex: 'status', width: 110,
      render: (s: ProductStatus, r: ProductListItem) => {
        const meta = STATUS_TAG[s] ?? STATUS_TAG[r.isActive ? 'ACTIVE' : 'HIDDEN'];
        return <Tag color={meta.color}>{t(meta.key)}</Tag>;
      },
    },
    {
      title: '', width: 80,
      render: (_: unknown, r: ProductListItem) => (
        <Space size={4}>
          <Tooltip title="Редактировать">
            <Button size="small" type="text" icon={<EditOutlined />}
              onClick={() => router.push(`/products/${r.id}`)} />
          </Tooltip>
          <Popconfirm title="Удалить товар?" onConfirm={() => deleteProduct(r.id)}>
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
          <div className="product-card-price">{getPriceRange(product)}</div>
          <div className="product-card-moq">от {product.minOrderQty} шт.</div>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="page-header">
        <h1>Товары <span style={{ fontSize: 14, color: 'var(--text-tertiary)', fontWeight: 400 }}>({total})</span></h1>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => router.push('/products/new')}>
          Добавить товар
        </Button>
      </div>

      {/* Search & filters */}
      <Card styles={{ body: { padding: '12px 16px' } }} style={{ marginBottom: 16 }}>
        <Row gutter={12} align="middle">
          <Col flex="auto">
            <div className="search-bar">
              <input
                placeholder="Поиск по названию, артикулу, ключевым словам..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              />
              <button><SearchOutlined /> Поиск</button>
            </div>
          </Col>
          <Col>
            <Select
              placeholder="Категория"
              allowClear
              style={{ width: 180 }}
              value={categoryId}
              onChange={(v) => { setCategoryId(v); setPage(1); }}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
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
        <Empty description="Товары не найдены" />
      ) : viewMode === 'table' ? (
        <Table
          dataSource={products}
          columns={columns}
          rowKey="id"
          pagination={{
            current: page, pageSize, total,
            onChange: setPage, showSizeChanger: false,
            showTotal: (t) => `Всего: ${t}`,
          }}
        />
      ) : (
        <>
          <div className="product-grid">
            {products.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
          <div style={{ textAlign: 'center', marginTop: 24 }}>
            <Button
              disabled={page * pageSize >= total}
              onClick={() => setPage(page + 1)}
            >
              Показать ещё
            </Button>
          </div>
        </>
      )}
    </>
  );
}
