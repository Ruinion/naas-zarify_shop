'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  App, Button, Card, Divider,
  InputNumber, Select, Space, Spin, Table, Tag,
  Tooltip, Dropdown,
} from 'antd';
import { CloseOutlined, MoreOutlined, RightOutlined } from '@ant-design/icons';
import type { OrderDetail, OrderListItem, OrderItemView, PaymentStage } from '@zarify/shared-types';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { apiGet, apiPatch, apiErrorMessage, labelledApiError } from '@/lib/api';
import { useAdminI18n } from '@/lib/i18n';
import { PAYMENT_STAGES, STAGE_COLORS, formatRubExact } from '@/lib/payments';
import { ScopeNotice } from '@/lib/regions';

type AdminOrderListItem = OrderListItem & { buyer: NonNullable<OrderListItem['buyer']> };

const STATUS_COLORS: Record<string, string> = {
  NEW: 'gold', CONFIRMED: 'geekblue', PAID: 'blue', PROCESSING: 'orange',
  SHIPPED: 'cyan', DELIVERED: 'green', CANCELLED: 'red',
};

// Quick actions. Confirming (with a final price) happens on the order page, and
// PAID follows from the payments ledger, so neither is offered here.
const NEXT_STATUSES: Record<string, string[]> = {
  NEW: ['CANCELLED'],
  CONFIRMED: ['PROCESSING', 'CANCELLED'],
  PAID: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

interface AdminFilters {
  statuses: string[];
  paymentStatuses: PaymentStage[];
  dateFrom: string;
  dateTo: string;
  priceMin: number | null;
  priceMax: number | null;
  buyerEmails: string[];
}

const EMPTY_FILTERS: AdminFilters = {
  statuses: [], paymentStatuses: [],
  dateFrom: '', dateTo: '',
  priceMin: null, priceMax: null,
  buyerEmails: [],
};

// Format number as "1 000 000 ₽" with non-breaking space separators
function formatRub(v: number): string {
  const int = Math.round(v);
  return int.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₽';
}

// Truncate address to max chars; returns display text and original if truncated
function truncateAddr(addr: string | null | undefined, max = 30): { text: string; full: string | null } {
  if (!addr) return { text: '—', full: null };
  if (addr.length <= max) return { text: addr, full: null };
  return { text: addr.slice(0, max) + '…', full: addr };
}

// Group order items by productId, preserving insertion order
function groupByProduct(items: OrderItemView[]): Map<string, OrderItemView[]> {
  const map = new Map<string, OrderItemView[]>();
  for (const item of items) {
    const list = map.get(item.productId);
    if (list) list.push(item);
    else map.set(item.productId, [item]);
  }
  return map;
}

// Strip " — Variant Label" suffix that the API appends to variant item names
function productBaseName(item: OrderItemView): string {
  if (!item.variantLabel) return item.name;
  const suffix = ` — ${item.variantLabel}`;
  return item.name.endsWith(suffix) ? item.name.slice(0, -suffix.length) : item.name;
}

export default function OrdersPage() {
  const { message, modal } = App.useApp();
  const { t, dir } = useAdminI18n();

  const [orders, setOrders] = useState<AdminOrderListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<AdminFilters>(EMPTY_FILTERS);
  const [detailsCache, setDetailsCache] = useState<Record<string, OrderDetail>>({});
  const [loadingDetails, setLoadingDetails] = useState<Record<string, boolean>>({});

  const statusLabels: Record<string, string> = {
    NEW: t('orders.statusLabels.NEW'),
    CONFIRMED: t('orders.statusLabels.CONFIRMED'),
    PAID: t('orders.statusLabels.PAID'),
    PROCESSING: t('orders.statusLabels.PROCESSING'),
    SHIPPED: t('orders.statusLabels.SHIPPED'),
    DELIVERED: t('orders.statusLabels.DELIVERED'),
    CANCELLED: t('orders.statusLabels.CANCELLED'),
  };

  const deliveryLabels: Record<string, string> = {
    TRUCK: t('orders.deliveryLabels.TRUCK'),
    RAILWAY: t('orders.deliveryLabels.RAILWAY'),
    AIR: t('orders.deliveryLabels.AIR'),
  };

  const countryLabels: Record<string, string> = {
    RU: t('orders.countryLabels.RU'),
    BY: t('orders.countryLabels.BY'),
    TR: t('orders.countryLabels.TR'),
  };

  const stageLabel = (stage: PaymentStage) => t(`payments.stage.${stage}`);

  // A buyer who deleted their account has no email left; a business keeps its name.
  const buyerLabel = (b: AdminOrderListItem['buyer']) => {
    const name = b.companyName || b.fullName || b.email;
    if (!b.deleted) return name;
    return name ? `${name} (${t('regions.deletedAccount')})` : t('regions.deletedAccount');
  };

  const buyerOptions = useMemo(() => {
    const seen = new Set<string>();
    const opts: { value: string; label: string }[] = [];
    for (const o of orders) {
      const email = o.buyer.email;
      if (!seen.has(email)) {
        seen.add(email);
        opts.push({ value: email, label: buyerLabel(o.buyer) });
      }
    }
    return opts.sort((a, b) => a.label.localeCompare(b.label));
  }, [orders, t]); // eslint-disable-line react-hooks/exhaustive-deps

  const hasActiveFilters =
    filters.statuses.length > 0 || filters.paymentStatuses.length > 0 ||
    filters.dateFrom !== '' || filters.dateTo !== '' ||
    filters.priceMin !== null || filters.priceMax !== null ||
    filters.buyerEmails.length > 0;

  const filtered = useMemo(() => orders.filter((o) => {
    if (filters.statuses.length > 0 && !filters.statuses.includes(o.status)) return false;
    if (filters.paymentStatuses.length > 0 && !filters.paymentStatuses.includes(o.paymentStage)) return false;
    const d = new Date(o.createdAt);
    if (filters.dateFrom && d < new Date(filters.dateFrom)) return false;
    if (filters.dateTo) {
      const to = new Date(filters.dateTo);
      to.setHours(23, 59, 59, 999);
      if (d > to) return false;
    }
    if (filters.priceMin !== null && o.total < filters.priceMin) return false;
    if (filters.priceMax !== null && o.total > filters.priceMax) return false;
    if (filters.buyerEmails.length > 0 && !filters.buyerEmails.includes(o.buyer.email)) return false;
    return true;
  }), [orders, filters]);

  const toggleStatus = (s: string) =>
    setFilters((f) => ({
      ...f,
      statuses: f.statuses.includes(s) ? f.statuses.filter((x) => x !== s) : [...f.statuses, s],
    }));

  const togglePaymentStatus = (s: PaymentStage) =>
    setFilters((f) => ({
      ...f,
      paymentStatuses: f.paymentStatuses.includes(s)
        ? f.paymentStatuses.filter((x) => x !== s)
        : [...f.paymentStatuses, s],
    }));

  const statusCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const o of orders) c[o.status] = (c[o.status] ?? 0) + 1;
    return c;
  }, [orders]);

  const paymentCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const o of orders) c[o.paymentStage] = (c[o.paymentStage] ?? 0) + 1;
    return c;
  }, [orders]);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      // GET /orders now returns a { data, meta } envelope. Without pagination
      // params the full list is returned, so the client-side filters/aggregations
      // below operate over the complete dataset exactly as before.
      const res = await apiGet<{ data: AdminOrderListItem[] }>('/orders');
      setOrders(res.data);
    } catch (err) {
      message.error(labelledApiError(err, t('orders.loadError')));
    } finally {
      setLoading(false);
    }
  }, [message, t]);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  const changeStatus = async (orderId: string, status: string) => {
    try {
      await apiPatch(`/orders/${orderId}/status`, { status });
      message.success(`${t('orders.statusChanged')} "${statusLabels[status]}"`);
      await fetchOrders();
      if (detailsCache[orderId]) {
        const updated = await apiGet<OrderDetail>(`/orders/${orderId}`);
        setDetailsCache((prev) => ({ ...prev, [orderId]: updated }));
      }
    } catch (err: unknown) {
      message.error(apiErrorMessage(err, t('orders.statusChangeError')));
    }
  };

  const confirmChangeStatus = (orderId: string, status: string) => {
    modal.confirm({
      title: `${t('orders.changeStatusConfirm')} "${statusLabels[status]}"?`,
      okButtonProps: { danger: status === 'CANCELLED' },
      onOk: () => changeStatus(orderId, status),
    });
  };

  const handleExpand = useCallback(async (expanded: boolean, record: AdminOrderListItem) => {
    if (!expanded || detailsCache[record.id]) return;
    setLoadingDetails((prev) => ({ ...prev, [record.id]: true }));
    try {
      const detail = await apiGet<OrderDetail>(`/orders/${record.id}`);
      setDetailsCache((prev) => ({ ...prev, [record.id]: detail }));
    } catch (err) {
      message.error(labelledApiError(err, t('orders.loadError')));
    } finally {
      setLoadingDetails((prev) => ({ ...prev, [record.id]: false }));
    }
  }, [detailsCache, message, t]);

  // ─── Accordion content ─────────────────────────────────────────────────────

  const expandedRowRender = (record: AdminOrderListItem) => {
    if (loadingDetails[record.id]) {
      return (
        <div style={{ padding: '12px 48px' }}>
          <Spin size="small" />
        </div>
      );
    }
    const detail = detailsCache[record.id];
    if (!detail) return null;

    const groups = groupByProduct(detail.items);

    return (
      <div style={{ padding: '8px 48px 16px' }}>
        {Array.from(groups.entries()).map(([productId, items]) => {
          const first = items[0];
          const baseName = productBaseName(first);
          const hasVariants = items.some((i) => i.variantLabel);

          const itemCols = [
            ...(hasVariants
              ? [{
                  title: t('orders.variant'),
                  dataIndex: 'variantLabel',
                  render: (v: string | null) => v || '—',
                }]
              : []),
            {
              title: t('orders.sku'),
              dataIndex: 'sku',
              width: 160,
              render: (v: string) => <span style={{ whiteSpace: 'nowrap' }}>{v}</span>,
            },
            {
              title: t('orders.pricePerUnit'),
              dataIndex: 'unitPrice',
              width: 130,
              align: 'end' as const,
              render: (v: number) => formatRub(v),
            },
            {
              title: t('orders.qty'),
              dataIndex: 'quantity',
              width: 70,
              align: 'center' as const,
            },
            {
              title: t('orders.total'),
              dataIndex: 'total',
              width: 130,
              align: 'end' as const,
              render: (v: number) => formatRub(v),
            },
          ];

          const groupSubtotal = items.reduce((sum, i) => sum + i.total, 0);
          const groupQty = items.reduce((sum, i) => sum + i.quantity, 0);
          // label spans variant col (if present) + sku col; then qty / empty / total
          const labelSpan = hasVariants ? 2 : 1;

          return (
            <div key={productId} style={{ marginBottom: 16 }}>
              <Space align="center" style={{ marginBottom: 6 }}>
                {first.thumbnailUrl && (
                  <img
                    src={first.thumbnailUrl}
                    alt=""
                    style={{
                      width: 28, height: 28,
                      objectFit: 'cover', borderRadius: 4,
                      verticalAlign: 'middle', flexShrink: 0,
                    }}
                  />
                )}
                <span style={{ fontWeight: 500, fontSize: 13 }}>{baseName}</span>
              </Space>
              <Table
                dataSource={items}
                rowKey="id"
                size="small"
                pagination={false}
                columns={itemCols}
                summary={() => (
                  <Table.Summary.Row>
                    {/* variant + sku columns — empty */}
                    <Table.Summary.Cell index={0} colSpan={labelSpan} />
                    {/* label sits under price/unit column */}
                    <Table.Summary.Cell index={labelSpan} align="right">
                      <span style={{ fontWeight: 600 }}>
                        {t('orders.subtotal')}
                      </span>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={labelSpan + 1} align="center">
                      <span style={{ fontWeight: 600 }}>{groupQty}</span>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={labelSpan + 2} align="right">
                      <span style={{ fontWeight: 600 }}>{formatRub(groupSubtotal)}</span>
                    </Table.Summary.Cell>
                  </Table.Summary.Row>
                )}
              />
            </div>
          );
        })}
      </div>
    );
  };

  // ─── Main columns ──────────────────────────────────────────────────────────

  const columns = [
    {
      title: t('orders.status'),
      dataIndex: 'status',
      width: 120,
      render: (s: string) => <Tag color={STATUS_COLORS[s]}>{statusLabels[s]}</Tag>,
    },
    {
      title: t('orders.date'),
      dataIndex: 'createdAt',
      width: 170,
      render: (d: string) => {
        const dt = new Date(d);
        const p = (n: number) => String(n).padStart(2, '0');
        return (
          <span style={{ whiteSpace: 'nowrap' }}>
            {`${p(dt.getDate())}.${p(dt.getMonth() + 1)}.${dt.getFullYear()} ${p(dt.getHours())}:${p(dt.getMinutes())}`}
          </span>
        );
      },
    },
    {
      title: t('orders.order'),
      dataIndex: 'orderNumber',
      width: 195,
      render: (num: string, record: AdminOrderListItem) => (
        <Button
          type="link"
          style={{ padding: 0, fontWeight: 500, height: 'auto', fontSize: 13 }}
          onClick={() => window.open(`/orders/${record.id}`, '_blank')}
        >
          {num}
        </Button>
      ),
    },
    {
      title: t('orders.customer'),
      render: (_: unknown, r: AdminOrderListItem) => buyerLabel(r.buyer),
    },
    {
      title: t('orders.address'),
      dataIndex: 'deliveryAddress',
      width: 190,
      render: (addr: string | null) => {
        const { text, full } = truncateAddr(addr);
        return full ? (
          <Tooltip title={full} mouseEnterDelay={0.2}>
            <span style={{ cursor: 'default' }}>{text}</span>
          </Tooltip>
        ) : (
          <span>{text}</span>
        );
      },
    },
    {
      title: t('orders.productsQty'),
      dataIndex: 'itemCount',
      width: 80,
      align: 'center' as const,
    },
    {
      title: t('orders.amount'),
      dataIndex: 'total',
      width: 130,
      align: 'end' as const,
      render: (v: number) => (
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatRub(v)}</span>
      ),
    },
    {
      title: t('orders.payment'),
      dataIndex: 'paymentStage',
      width: 170,
      render: (stage: PaymentStage, r: AdminOrderListItem) => (
        <Tooltip title={r.amountDue > 0 ? `${t('payments.due')}: ${formatRubExact(r.amountDue)}` : undefined}>
          <Tag color={STAGE_COLORS[stage]}>{stageLabel(stage)}</Tag>
        </Tooltip>
      ),
    },
    {
      title: '',
      key: 'options',
      width: 48,
      align: 'center' as const,
      render: (_: unknown, r: AdminOrderListItem) => {
        const next = NEXT_STATUSES[r.status] ?? [];
        const menuItems = [
          {
            key: 'view',
            label: t('orders.viewDetails'),
            onClick: () => window.open(`/orders/${r.id}`, '_blank'),
          },
          ...(next.length > 0 ? [{ type: 'divider' as const }] : []),
          ...next.map((s) => ({
            key: s,
            label: statusLabels[s],
            danger: s === 'CANCELLED',
            onClick: () => confirmChangeStatus(r.id, s),
          })),
        ];
        return (
          <Dropdown menu={{ items: menuItems }} trigger={['click']} placement="bottomRight">
            <Button type="text" icon={<MoreOutlined />} size="small" />
          </Dropdown>
        );
      },
    },
  ];

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      <div className="page-header">
        <h1>{t('orders.title')}</h1>
      </div>

      <ScopeNotice />

      {/* ── Filter card ── */}
      <Card size="small" style={{ marginBottom: 16 }}>

        {/* Order status chips */}
        <div style={{ marginBottom: 8 }}>
          <span style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#8c8c8c', marginInlineEnd: 10 }}>
            {t('orders.filter.status')}
          </span>
          {Object.entries(statusLabels).map(([key, label]) => (
            <Tag
              key={key}
              color={filters.statuses.includes(key) ? STATUS_COLORS[key] : 'default'}
              onClick={() => toggleStatus(key)}
              style={{ cursor: 'pointer', userSelect: 'none', marginBottom: 4 }}
            >
              {label}{statusCounts[key] ? ` (${statusCounts[key]})` : ' (0)'}
            </Tag>
          ))}
        </div>

        <Divider style={{ margin: '8px 0' }} />

        {/* Payment status chips */}
        <div style={{ marginBottom: 8 }}>
          <span style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#8c8c8c', marginInlineEnd: 10 }}>
            {t('orders.filter.payment')}
          </span>
          {PAYMENT_STAGES.map((stage) => (
            <Tag
              key={stage}
              color={filters.paymentStatuses.includes(stage) ? STAGE_COLORS[stage] : 'default'}
              onClick={() => togglePaymentStatus(stage)}
              style={{ cursor: 'pointer', userSelect: 'none', marginBottom: 4 }}
            >
              {stageLabel(stage)}{paymentCounts[stage] ? ` (${paymentCounts[stage]})` : ' (0)'}
            </Tag>
          ))}
        </div>

        <Divider style={{ margin: '8px 0' }} />

        {/* Date range · price range · buyer · clear */}
        <Space wrap size={8} align="center">
          <DateRangePicker
            from={filters.dateFrom}
            to={filters.dateTo}
            onChange={(f, t) => setFilters((prev) => ({ ...prev, dateFrom: f, dateTo: t }))}
          />

          <Space.Compact size="small">
            <InputNumber
              size="small"
              placeholder={t('orders.filter.priceMin')}
              value={filters.priceMin}
              onChange={(v) => setFilters((f) => ({ ...f, priceMin: v }))}
              formatter={(v) => v != null ? String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : ''}
              parser={(v) => Number((v ?? '').replace(/\s/g, '')) as any}
              style={{ width: 120 }}
            />
            <Button size="small" disabled style={{ cursor: 'default', color: 'rgba(0,0,0,0.45)' }}>₽</Button>
          </Space.Compact>
          <span style={{ color: '#8c8c8c' }}>—</span>
          <Space.Compact size="small">
            <InputNumber
              size="small"
              placeholder={t('orders.filter.priceMax')}
              value={filters.priceMax}
              onChange={(v) => setFilters((f) => ({ ...f, priceMax: v }))}
              formatter={(v) => v != null ? String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : ''}
              parser={(v) => Number((v ?? '').replace(/\s/g, '')) as any}
              style={{ width: 120 }}
            />
            <Button size="small" disabled style={{ cursor: 'default', color: 'rgba(0,0,0,0.45)' }}>₽</Button>
          </Space.Compact>

          <Select
            mode="multiple"
            size="small"
            showSearch
            allowClear
            placeholder={t('orders.filter.allBuyers')}
            style={{ minWidth: 230, maxWidth: 400 }}
            value={filters.buyerEmails}
            onChange={(v: string[]) => setFilters((f) => ({ ...f, buyerEmails: v }))}
            options={buyerOptions}
            maxTagCount="responsive"
            filterOption={(input, opt) =>
              String(opt?.label ?? '').toLowerCase().includes(input.toLowerCase())
            }
          />

          {hasActiveFilters && (
            <Button
              size="small"
              type="text"
              icon={<CloseOutlined />}
              onClick={() => setFilters(EMPTY_FILTERS)}
            >
              {t('orders.filter.clear')}
            </Button>
          )}
        </Space>
      </Card>


      <Table
        dataSource={filtered}
        columns={columns}
        rowKey="id"
        loading={loading}
        pagination={{ pageSize: 20 }}
        expandable={{
          expandedRowRender,
          onExpand: handleExpand,
          rowExpandable: () => true,
          expandIcon: ({ expanded, onExpand, record }) => (
            <RightOutlined
              onClick={(e) => onExpand(record, e)}
              style={{
                fontSize: 11,
                color: '#8c8c8c',
                transition: 'transform 0.2s',
                // Points along the reading direction while closed, down when open.
                transform: expanded ? 'rotate(90deg)' : dir === 'rtl' ? 'rotate(180deg)' : 'rotate(0deg)',
                cursor: 'pointer',
              }}
            />
          ),
        }}
        scroll={{ x: 'max-content' }}
      />

    </>
  );
}
