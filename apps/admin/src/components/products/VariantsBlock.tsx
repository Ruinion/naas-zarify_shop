'use client';

import { useEffect, useRef, useState } from 'react';
import {
  App, Button, Card, Empty, InputNumber, Popconfirm, Select, Space, Table, Tag, Typography,
} from 'antd';
import { DeleteOutlined, HolderOutlined, ThunderboltOutlined } from '@ant-design/icons';
import type {
  CharacteristicItem,
  ProductStatus,
  ProductVariantAxisItem,
  ProductVariantItem,
} from '@zarify/shared-types';
import { apiDelete, apiGet, apiPatch, apiPost, labelledApiError } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';

const { Text } = Typography;

interface VariantsBlockProps {
  productId: string;
  allChars: CharacteristicItem[];
}

interface VariantsResponse {
  axes: ProductVariantAxisItem[];
  variants: ProductVariantItem[];
}

const STATUS_COLORS: Record<ProductStatus, string> = {
  ACTIVE: '#4ADE80',
  HIDDEN: '#A09880',
  OUT_OF_STOCK: '#FBBF24',
  ARCHIVED: '#6B6355',
};

const STATUS_LABEL_KEY: Record<ProductStatus, string> = {
  ACTIVE: 'products.statusActive',
  OUT_OF_STOCK: 'products.statusOutOfStock',
  HIDDEN: 'products.statusHidden',
  ARCHIVED: 'products.statusArchived',
};

export default function VariantsBlock({ productId, allChars }: VariantsBlockProps) {
  const { message } = App.useApp();
  const { t } = useAdminI18n();

  const [axes, setAxes] = useState<ProductVariantAxisItem[]>([]);
  const [variants, setVariants] = useState<ProductVariantItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  /** Characteristic IDs selected as axes. */
  const [selectedAxisIds, setSelectedAxisIds] = useState<string[]>([]);

  // ── Drag-sort ──
  const dragFromIndex = useRef<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  /**
   * Per-axis value filter: charId → selected valueIds[].
   * All values pre-selected by default when an axis is first added.
   */
  const [selectedValueIds, setSelectedValueIds] = useState<Record<string, string[]>>({});

  // ── Load ──

  async function load() {
    setLoading(true);
    try {
      const data = await apiGet<VariantsResponse>(`/products/${productId}/variants`);
      setAxes(data.axes);
      setVariants(data.variants);

      const axisIds = data.axes.map((a) => a.characteristicId);
      setSelectedAxisIds(axisIds);

      // Pre-select all values for each loaded axis.
      const initMap: Record<string, string[]> = {};
      for (const axis of data.axes) {
        initMap[axis.characteristicId] = axis.values.map((v) => v.id);
      }
      setSelectedValueIds(initMap);
    } catch (err) {
      message.error(labelledApiError(err, t('variants.loadError')));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [productId]);

  // When axes change: add newly-selected axes with all values pre-checked, drop removed ones.
  useEffect(() => {
    setSelectedValueIds((prev) => {
      const next: Record<string, string[]> = {};
      for (const id of selectedAxisIds) {
        if (prev[id]) {
          next[id] = prev[id];
        } else {
          const char = allChars.find((c) => c.id === id);
          next[id] = char ? char.values.map((v) => v.id) : [];
        }
      }
      return next;
    });
  }, [selectedAxisIds, allChars]);

  // ── Generate ──

  async function regenerate() {
    setGenerating(true);
    try {
      const axesPayload = selectedAxisIds.map((id) => ({
        characteristicId: id,
        valueIds: selectedValueIds[id] ?? [],
      }));
      const data = await apiPost<VariantsResponse>(
        `/products/${productId}/variants/generate`,
        { axes: axesPayload },
      );
      setAxes(data.axes);
      setVariants(data.variants);
      message.success(t('variants.generated'));
    } catch (err: unknown) {
      const msg = (err as any)?.response?.data?.message;
      message.error(Array.isArray(msg) ? msg[0] : msg || t('variants.generateError'));
    } finally {
      setGenerating(false);
    }
  }

  // ── Patch / delete ──

  async function patchVariant(variantId: string, body: Record<string, unknown>) {
    try {
      const updated = await apiPatch<ProductVariantItem>(
        `/products/${productId}/variants/${variantId}`,
        body,
      );
      setVariants((prev) => prev.map((v) => (v.id === variantId ? updated : v)));
    } catch (err: unknown) {
      const msg = (err as any)?.response?.data?.message;
      message.error(Array.isArray(msg) ? msg[0] : msg || t('variants.saveError'));
    }
  }

  async function deleteVariant(variantId: string) {
    try {
      await apiDelete(`/products/${productId}/variants/${variantId}`);
      setVariants((prev) => prev.filter((v) => v.id !== variantId));
      message.success(t('variants.deleted'));
    } catch (err) {
      message.error(labelledApiError(err, t('variants.deleteError')));
    }
  }

  // ── Drag sort ──

  async function handleDrop(toIndex: number) {
    const from = dragFromIndex.current;
    dragFromIndex.current = null;
    setDragOverIndex(null);
    if (from === null || from === toIndex) return;

    const reordered = [...variants];
    const [moved] = reordered.splice(from, 1);
    reordered.splice(toIndex, 0, moved);
    setVariants(reordered);

    try {
      await Promise.all(
        reordered
          .map((v, i) => (v.sortOrder !== i ? patchVariant(v.id, { sortOrder: i }) : Promise.resolve()))
      );
    } catch {
      load();
    }
  }

  // ── Table columns ──

  const valueColumns = axes.map((axis) => ({
    title: axis.characteristicNameRu ?? axis.characteristicName,
    key: `axis-${axis.characteristicId}`,
    width: 110,
    render: (_: unknown, record: ProductVariantItem) => {
      const v = record.values.find((vv) => vv.characteristicId === axis.characteristicId);
      if (!v) return '—';
      return <Tag>{v.valueRu ?? v.value}</Tag>;
    },
  }));

  const columns = [
    {
      title: '',
      key: 'drag',
      width: 32,
      render: () => (
        <HolderOutlined style={{ cursor: 'grab', color: '#bfbfbf', fontSize: 14 }} />
      ),
    },
    ...valueColumns,
    {
      title: t('variants.sku'),
      key: 'sku',
      width: 180,
      render: (_: unknown, record: ProductVariantItem) => (
        <InputAutoSave value={record.sku} onSave={(v) => patchVariant(record.id, { sku: v })} />
      ),
    },
    {
      title: t('variants.priceOverride'),
      key: 'price',
      width: 140,
      render: (_: unknown, record: ProductVariantItem) => (
        <NumberAutoSave
          value={record.hasPriceOverride ? record.price : undefined}
          placeholder={`${record.price} ¥`}
          onSave={(v) => patchVariant(record.id, { priceOverride: v ?? null })}
        />
      ),
    },
    {
      title: t('variants.minOrderQty'),
      key: 'minOrderQty',
      width: 130,
      render: (_: unknown, record: ProductVariantItem) => (
        <NumberAutoSave
          value={record.hasMinOrderQtyOverride ? record.minOrderQty : undefined}
          placeholder={t('variants.minOrderQtyPlaceholder')}
          onSave={(v) => patchVariant(record.id, { minOrderQtyOverride: v ?? null })}
          min={1} step={1} precision={0}
        />
      ),
    },
    {
      title: t('common.actions'),
      key: 'actions',
      width: 200,
      render: (_: unknown, record: ProductVariantItem) => (
        <Space>
          <Select<ProductStatus>
            size="small"
            value={record.status}
            onChange={(v) => patchVariant(record.id, { status: v })}
            style={{ width: 130 }}
            options={(['ACTIVE', 'OUT_OF_STOCK', 'HIDDEN', 'ARCHIVED'] as ProductStatus[]).map((s) => ({
              value: s,
              label: (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: STATUS_COLORS[s], flexShrink: 0 }} />
                  {t(STATUS_LABEL_KEY[s])}
                </span>
              ),
            }))}
          />
          <Popconfirm
            title={t('variants.deleteConfirm')}
            onConfirm={() => deleteVariant(record.id)}
            okText={t('common.delete')}
            cancelText={t('common.cancel')}
            okButtonProps={{ danger: true }}
          >
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  // ── Render ──

  const variantChars = allChars.filter((c) => c.type === 'VARIANT' && c.values.length > 0);

  return (
    <Card
      title={t('variants.title')}
      style={{ marginBottom: 24 }}
      extra={
        <Button
          type="primary"
          icon={<ThunderboltOutlined />}
          loading={generating}
          onClick={regenerate}
          disabled={loading || selectedAxisIds.length === 0}
        >
          {t('variants.generate')}
        </Button>
      }
    >
      {/* ── Step 1: pick axes ── */}
      <div style={{ marginBottom: selectedAxisIds.length > 0 ? 16 : 24 }}>
        <Text style={{ display: 'block', marginBottom: 6, fontSize: 13, color: 'var(--text-secondary)' }}>
          {t('variants.pickAxes')}
        </Text>
        <Select
          mode="multiple"
          placeholder={t('variants.pickAxes')}
          value={selectedAxisIds}
          onChange={setSelectedAxisIds}
          style={{ width: '100%', maxWidth: 600 }}
          options={variantChars.map((c) => ({
            value: c.id,
            label: c.nameRu ?? c.name,
          }))}
        />
      </div>

      {/* ── Step 2: per-axis value filters ── */}
      {selectedAxisIds.length > 0 && (
        <div style={{
          padding: '10px 14px', marginBottom: 20,
          background: 'var(--bg-elevated)', borderRadius: 8, border: '1px solid var(--border-light)',
        }}>
          <Text style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10 }}>
            {t('variants.axesHelp')}
          </Text>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {selectedAxisIds.map((charId) => {
              const char = variantChars.find((c) => c.id === charId);
              if (!char) return null;
              const selected = selectedValueIds[charId] ?? [];
              const total = char.values.length;
              const isFiltered = selected.length < total;
              return (
                <div key={charId} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Text style={{ minWidth: 110, fontSize: 13, fontWeight: 500, flexShrink: 0 }}>
                    {char.nameRu ?? char.name}
                    {' '}
                    <span style={{ fontWeight: 400, color: isFiltered ? '#fa8c16' : '#8c8c8c' }}>
                      {selected.length}/{total}
                    </span>
                  </Text>
                  <Select
                    mode="multiple"
                    size="small"
                    style={{ flex: 1, maxWidth: 480 }}
                    value={selected}
                    onChange={(ids) =>
                      setSelectedValueIds((prev) => ({ ...prev, [charId]: ids }))
                    }
                    options={char.values.map((v) => ({
                      value: v.id,
                      label: v.valueRu ?? v.value,
                    }))}
                    maxTagCount="responsive"
                    placeholder="—"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Step 3: variants table ── */}
      {variants.length === 0 ? (
        <Empty description={axes.length === 0 ? t('variants.empty') : t('variants.emptyAfterAxes')} />
      ) : (
        <Table
          dataSource={variants}
          columns={columns}
          rowKey="id"
          pagination={false}
          loading={loading}
          size="middle"
          scroll={{ x: 'max-content' }}
          onRow={(_record, index) => ({
            draggable: true,
            onDragStart: () => { dragFromIndex.current = index ?? 0; },
            onDragOver: (e: React.DragEvent) => { e.preventDefault(); setDragOverIndex(index ?? 0); },
            onDrop: () => handleDrop(index ?? 0),
            onDragEnd: () => { dragFromIndex.current = null; setDragOverIndex(null); },
            style: {
              cursor: 'grab',
              background: dragOverIndex === index ? '#e6f4ff' : undefined,
              transition: 'background 0.15s',
            },
          })}
        />
      )}
    </Card>
  );
}

// ── Inline auto-save inputs ──

function InputAutoSave({ value, onSave, placeholder }: {
  value: string;
  onSave: (v: string) => void;
  placeholder?: string;
}) {
  const [local, setLocal] = useState(value);
  useEffect(() => setLocal(value), [value]);
  const commit = () => {
    if (local !== value && local.trim()) onSave(local.trim());
    else setLocal(value);
  };
  return (
    <input
      value={local}
      placeholder={placeholder}
      onChange={(e) => setLocal(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      style={{
        width: '100%', padding: '4px 8px',
        border: '1px solid var(--border-light)', borderRadius: 4,
        background: 'transparent', color: 'var(--text-primary)', fontSize: 13,
      }}
    />
  );
}

function NumberAutoSave({ value, onSave, placeholder, min = 0, step = 0.01, precision }: {
  value: number | undefined;
  onSave: (v: number | undefined) => void;
  placeholder?: string;
  min?: number;
  step?: number;
  precision?: number;
}) {
  const [local, setLocal] = useState<number | undefined>(value);
  useEffect(() => setLocal(value), [value]);
  return (
    <InputNumber
      value={local}
      placeholder={placeholder}
      onChange={(v) => setLocal(v === null ? undefined : (v as number | undefined))}
      onBlur={() => { if (local !== value) onSave(local); }}
      min={min} step={step} precision={precision}
      style={{ width: '100%' }}
      size="small"
    />
  );
}
