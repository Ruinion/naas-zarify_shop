'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Package, ChevronRight, Clock, CheckCircle, Truck, XCircle,
  X, SlidersHorizontal, BadgeCheck,
} from 'lucide-react';
import type { PaymentStage } from '@zarify/shared-types';
import { Button } from '@zarify/ui';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { StageBadge } from '@/components/payments/StageBadge';
import { useAuthStore } from '@/store/auth';
import { ordersApi, type OrderListItem } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { STAGE_BADGE } from '@/lib/payments';
import { OrdersMobile } from '@/components/orders/OrdersMobile';
import { useShell } from '@/components/shell/ShellProvider';

/** The app's Orders stack screen on phones; the filterable list on desktop. */
export default function OrdersPage() {
  const { isMobile, ready } = useShell();
  if (!ready) return null;
  return isMobile ? <OrdersMobile /> : <OrdersDesktop />;
}

// ─── Global order-lifecycle status ───────────────────────────────────────────

const ORDER_STATUS_CONFIG: Record<string, { icon: React.ElementType; color: string; key: string }> = {
  NEW:        { icon: Clock,        color: 'text-primary bg-primary/10',        key: 'new' },
  CONFIRMED:  { icon: BadgeCheck,   color: 'text-blue-400 bg-blue-400/10',      key: 'confirmed' },
  PAID:       { icon: Package,      color: 'text-purple-400 bg-purple-400/10',  key: 'paid' },       // legacy → shows as processing
  PROCESSING: { icon: Package,      color: 'text-purple-400 bg-purple-400/10',  key: 'processing' },
  SHIPPED:    { icon: Truck,        color: 'text-blue-400 bg-blue-400/10',      key: 'shipped' },
  DELIVERED:  { icon: CheckCircle,  color: 'text-success bg-success/10',        key: 'delivered' },
  CANCELLED:  { icon: XCircle,      color: 'text-error bg-error/10',            key: 'cancelled' },
};

// Chips shown in the filter (PAID is a legacy DB value, mapped to PROCESSING)
const ORDER_STATUS_CHIPS = ['NEW', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'] as const;

// When a chip is selected, which DB values count as a match
const ORDER_STATUS_GROUPS: Record<string, string[]> = {
  NEW:        ['NEW'],
  CONFIRMED:  ['CONFIRMED'],
  PROCESSING: ['PROCESSING', 'PAID'],
  SHIPPED:    ['SHIPPED'],
  DELIVERED:  ['DELIVERED'],
  CANCELLED:  ['CANCELLED'],
};

// ─── Payment status ───────────────────────────────────────────────────────────

// The payment filter works on stages: "what does this order wait for money-wise".
const PAYMENT_STAGE_CHIPS: readonly PaymentStage[] = [
  'AWAITING_DEPOSIT',
  'AWAITING_CONFIRMATION',
  'AWAITING_BALANCE',
  'PAID',
];

// ─── Filters ──────────────────────────────────────────────────────────────────

interface Filters {
  orderStatuses: string[];
  paymentStatuses: PaymentStage[];
  dateFrom: string;
  dateTo: string;
  priceMin: string;
  priceMax: string;
}

const EMPTY_FILTERS: Filters = {
  orderStatuses: [], paymentStatuses: [],
  dateFrom: '', dateTo: '', priceMin: '', priceMax: '',
};

const INPUT_CLS =
  'h-8 rounded-lg border border-primary/15 bg-surface-deep px-3 text-xs text-cream/70 placeholder:text-cream/25 focus:border-primary/30 focus:outline-none transition-colors';

// ─── Component ────────────────────────────────────────────────────────────────

// Format raw digits with thin-space thousand separators: "1000000" → "1 000 000"
function formatThousands(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function stripFormatting(formatted: string): string {
  return formatted.replace(/\D/g, '');
}

function OrdersDesktop() {
  const { t, formatPrice, currency, currencies } = useI18n();
  const currencySymbol =
    currencies.find((c) => c.code === currency)?.symbol ?? '';
  const router = useRouter();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isAuthReady = useAuthStore((s) => s.isReady);
  const [orders, setOrders] = useState<OrderListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);

  useEffect(() => {
    if (!isAuthReady) return;
    if (!isAuthenticated) { router.replace('/login'); return; }
    ordersApi.list()
      .then(setOrders)
      .catch(() => setOrders([]))
      .finally(() => setIsLoading(false));
  }, [isAuthReady, isAuthenticated, router]);

  const hasActiveFilters =
    filters.orderStatuses.length > 0 || filters.paymentStatuses.length > 0 ||
    filters.dateFrom !== '' || filters.dateTo !== '' ||
    filters.priceMin !== '' || filters.priceMax !== '';

  const filtered = useMemo(() => orders.filter((order) => {
    if (filters.orderStatuses.length > 0) {
      const expanded = filters.orderStatuses.flatMap((s) => ORDER_STATUS_GROUPS[s] ?? [s]);
      if (!expanded.includes(order.status)) return false;
    }
    if (filters.paymentStatuses.length > 0 && !filters.paymentStatuses.includes(order.paymentStage)) return false;
    const d = new Date(order.createdAt);
    if (filters.dateFrom && d < new Date(filters.dateFrom)) return false;
    if (filters.dateTo) {
      const to = new Date(filters.dateTo);
      to.setHours(23, 59, 59, 999);
      if (d > to) return false;
    }
    if (filters.priceMin !== '' && order.total < Number(filters.priceMin)) return false;
    if (filters.priceMax !== '' && order.total > Number(filters.priceMax)) return false;
    return true;
  }), [orders, filters]);

  const toggleOrderStatus = (s: string) =>
    setFilters((f) => ({
      ...f,
      orderStatuses: f.orderStatuses.includes(s)
        ? f.orderStatuses.filter((x) => x !== s)
        : [...f.orderStatuses, s],
    }));

  const togglePaymentStatus = (s: PaymentStage) =>
    setFilters((f) => ({
      ...f,
      paymentStatuses: f.paymentStatuses.includes(s)
        ? f.paymentStatuses.filter((x) => x !== s)
        : [...f.paymentStatuses, s],
    }));

  // ── Loading skeleton ────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="mx-auto max-w-[95rem] px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="mb-6 font-display text-2xl font-medium text-cream">{t('orders.title')}</h1>
        <div className="mb-6 h-28 animate-pulse rounded-xl border border-primary/10 bg-surface" />
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="animate-pulse rounded-xl border border-primary/10 bg-surface px-5 py-3.5">
              <div className="flex items-center gap-3">
                <div className="h-4 w-28 rounded bg-surface-elevated" />
                <div className="h-5 w-20 rounded-full bg-surface-elevated" />
                <div className="h-5 w-20 rounded-full bg-surface-elevated" />
                <div className="h-4 w-36 rounded bg-surface-elevated" />
                <div className="flex-1" />
                <div className="h-4 w-24 rounded bg-surface-elevated" />
                <div className="h-4 w-28 rounded bg-surface-elevated" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ── Empty (no orders at all) ────────────────────────────────────────────────
  if (orders.length === 0) {
    return (
      <div className="mx-auto max-w-[95rem] px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="mb-6 font-display text-2xl font-medium text-cream">{t('orders.title')}</h1>
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <Package className="mb-4 h-16 w-16 text-cream/15" />
          <h2 className="font-display text-lg font-medium text-cream/70">{t('orders.empty')}</h2>
          <p className="mt-2 text-sm text-cream/40">{t('orders.emptyDesc')}</p>
          <Link href="/catalog"><Button className="mt-6">{t('orders.browseCatalog')}</Button></Link>
        </div>
      </div>
    );
  }

  // ── Main render ─────────────────────────────────────────────────────────────
  return (
    <div className="mx-auto max-w-[95rem] px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="mb-6 font-display text-2xl font-medium text-cream">{t('orders.title')}</h1>

      {/* Filter bar */}
      <div className="mb-6 rounded-xl border border-primary/10 bg-surface p-4 space-y-3">

        {/* Row 1 — order lifecycle status */}
        <p className="text-xs font-medium text-cream/70 uppercase tracking-wide">{t('orders.filter.groupOrder')}</p>
        <div className="flex flex-wrap gap-2">
          {ORDER_STATUS_CHIPS.map((key) => {
            const cfg = ORDER_STATUS_CONFIG[key];
            const Icon = cfg.icon;
            const active = filters.orderStatuses.includes(key);
            return (
              <button
                key={key}
                onClick={() => toggleOrderStatus(key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all ${
                  active
                    ? `${cfg.color} border-current/20`
                    : 'border-primary/10 text-cream/40 hover:border-primary/20 hover:text-cream/70'
                }`}
              >
                <Icon className="h-3 w-3" />
                {t(`orders.status.${cfg.key}`)}
              </button>
            );
          })}
        </div>

        <div className="border-t border-primary/5" />

        {/* Row 2 — payment status */}
        <p className="text-xs font-medium text-cream/70 uppercase tracking-wide">{t('orders.filter.groupPayment')}</p>
        <div className="flex flex-wrap gap-2">
          {PAYMENT_STAGE_CHIPS.map((stage) => {
            const active = filters.paymentStatuses.includes(stage);
            return (
              <button
                key={stage}
                onClick={() => togglePaymentStatus(stage)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all ${
                  active
                    ? `${STAGE_BADGE[stage]} border-current/20`
                    : 'border-primary/10 text-cream/40 hover:border-primary/20 hover:text-cream/70'
                }`}
              >
                {t(`payments.stage.${stage}`)}
              </button>
            );
          })}
        </div>

        <div className="border-t border-primary/5" />

        {/* Row 3 — date range + price range + clear */}
        <div className="flex flex-wrap items-center gap-3">
          <DateRangePicker
            from={filters.dateFrom}
            to={filters.dateTo}
            onChange={(f, t) => setFilters((prev) => ({ ...prev, dateFrom: f, dateTo: t }))}
            placeholder={t('orders.filter.datePlaceholder')}
            selectEndHint={t('orders.filter.selectEndDate')}
          />
          <div className="flex items-center gap-2">
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                placeholder={t('orders.filter.priceMin')}
                value={formatThousands(filters.priceMin)}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, priceMin: stripFormatting(e.target.value) }))
                }
                className={`${INPUT_CLS} w-32 pr-7 tabular-nums`}
              />
              {currencySymbol && (
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-cream/35">
                  {currencySymbol}
                </span>
              )}
            </div>
            <span className="text-xs text-cream/30">—</span>
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                placeholder={t('orders.filter.priceMax')}
                value={formatThousands(filters.priceMax)}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, priceMax: stripFormatting(e.target.value) }))
                }
                className={`${INPUT_CLS} w-32 pr-7 tabular-nums`}
              />
              {currencySymbol && (
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-cream/35">
                  {currencySymbol}
                </span>
              )}
            </div>
          </div>
          {hasActiveFilters && (
            <button
              onClick={() => setFilters(EMPTY_FILTERS)}
              className="ml-auto flex items-center gap-1.5 text-xs text-cream/40 transition-colors hover:text-cream"
            >
              <X className="h-3.5 w-3.5" />
              {t('orders.filter.clear')}
            </button>
          )}
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <SlidersHorizontal className="mb-4 h-12 w-12 text-cream/15" />
          <p className="text-sm text-cream/40">{t('orders.filter.noResults')}</p>
          <button
            onClick={() => setFilters(EMPTY_FILTERS)}
            className="mt-3 text-sm text-primary transition-opacity hover:opacity-70"
          >
            {t('orders.filter.clear')}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((order) => {
            const orderCfg = ORDER_STATUS_CONFIG[order.status] ?? ORDER_STATUS_CONFIG.NEW;
            const OrderIcon = orderCfg.icon;
            const d = new Date(order.createdAt);
            const pad = (n: number) => String(n).padStart(2, '0');
            const dateStr = `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;

            return (
              <Link
                key={order.id}
                href={`/orders/${order.id}`}
                className="group flex items-center gap-3 rounded-xl border border-primary/10 bg-surface px-5 py-3.5 transition-all hover:border-primary/25 hover:bg-surface-elevated"
              >
                <span className="shrink-0 text-sm text-cream/80">
                  {order.orderNumber ?? `#${order.id.slice(0, 8)}`}
                </span>

                {/* Global status badge */}
                <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${orderCfg.color}`}>
                  <OrderIcon className="h-3 w-3" />
                  {t(`orders.status.${orderCfg.key}`)}
                </span>

                {/* Payment stage badge */}
                <StageBadge stage={order.paymentStage} size="sm" />

                <span className="select-none text-cream/20">·</span>
                <span className="shrink-0 text-sm text-cream/40">{dateStr}</span>
                <span className="flex-1" />
                <span className="w-24 shrink-0 text-right text-sm text-cream/40">
                  {order.itemCount} {order.itemCount !== 1 ? t('orders.items') : t('orders.item')}
                </span>
                <span className="w-28 shrink-0 text-right font-display text-sm font-medium tabular-nums text-primary">
                  {formatPrice(order.total)}
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-cream/25 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
