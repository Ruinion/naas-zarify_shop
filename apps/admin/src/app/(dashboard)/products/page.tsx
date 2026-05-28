'use client';

import { useEffect, useState } from 'react';
import {
  Button, Card, Col, Empty, Input, Popconfirm, Row, Select, Space,
  Table, Tag, Tooltip, message, Image, Segmented, Spin,
} from 'antd';
import {
  AppstoreOutlined, DeleteOutlined, EditOutlined, PlusOutlined,
  SearchOutlined, UnorderedListOutlined,
} from '@ant-design/icons';
import { useRouter } from 'next/navigation';
import { apiGet, apiDelete } from '@/lib/api';
import { colors } from '@/theme';

interface ProductListItem {
  id: string;
  name: string;
  sku: string;
  basePrice: number;
  minOrderQty: number;
  stock: number;
  isActive: boolean;
  thumbnailUrl: string | null;
  media: { url: string }[];
  priceTiers: { minQty: number; price: number }[];
  subcategory?: { name: string; category: { name: string } };
}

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
    const prices = [Number(p.basePrice), ...p.priceTiers.map((t) => Number(t.price))];
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    if (min === max) return `${min.toFixed(2)} ₽`;
    return `${min.toFixed(2)} – ${max.toFixed(2)} ₽`;
  };

  const getStockTag = (stock: number) => {
    if (stock === 0) return <Tag color="error">Нет в наличии</Tag>;
    if (stock < 100) return <Tag color="warning">{stock} шт.</Tag>;
    return <Tag color="success">{stock} шт.</Tag>;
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
          <div style={{ width: 44, height: 44, background: '#F5F5F5', borderRadius: 4 }} />
        );
      },
    },
    {
      title: 'Товар',
      render: (_: unknown, r: ProductListItem) => (
        <div>
          <a onClick={() => router.push(`/products/${r.id}`)}
            style={{ fontWeight: 500, color: '#1A1A1A' }}>{r.name}</a>
          <div style={{ fontSize: 12, color: '#999' }}>{r.sku}</div>
        </div>
      ),
    },
    {
      title: 'Категория', width: 180,
      render: (_: unknown, r: ProductListItem) => (
        <span style={{ fontSize: 12, color: '#666' }}>
          {r.subcategory ? `${r.subcategory.category.name} → ${r.subcategory.name}` : '—'}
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
      title: 'Остаток', dataIndex: 'stock', width: 110,
      render: (stock: number) => getStockTag(stock),
    },
    {
      title: 'Статус', dataIndex: 'isActive', width: 90,
      render: (active: boolean) => (
        <Tag color={active ? 'processing' : 'default'}>{active ? 'Активен' : 'Скрыт'}</Tag>
      ),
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
          <div style={{ marginTop: 6 }}>{getStockTag(product.stock)}</div>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="page-header">
        <h1>Товары <span style={{ fontSize: 14, color: '#999', fontWeight: 400 }}>({total})</span></h1>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => router.push('/products/new')}>
          Добавить товар
        </Button>
      </div>

      {/* Search & filters */}
      <Card bodyStyle={{ padding: '12px 16px' }} style={{ marginBottom: 16, border: '1px solid #F0F0F0' }}>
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
