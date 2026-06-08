'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowLeft, Clock, CheckCircle, Package, Truck, XCircle, CreditCard } from 'lucide-react';
import { useAuthStore } from '@/store/auth';
import { ordersApi, type OrderDetail, type OrderItem } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

const STATUS_CONFIG: Record<string, { icon: React.ElementType; color: string; key: string }> = {
  NEW:        { icon: Clock,       color: 'text-primary bg-primary/10',       key: 'new' },
  PAID:       { icon: Package,     color: 'text-purple-400 bg-purple-400/10', key: 'paid' },
  PROCESSING: { icon: Package,     color: 'text-purple-400 bg-purple-400/10', key: 'processing' },
  SHIPPED:    { icon: Truck,       color: 'text-blue-400 bg-blue-400/10',     key: 'shipped' },
  DELIVERED:  { icon: CheckCircle, color: 'text-success bg-success/10',       key: 'delivered' },
  CANCELLED:  { icon: XCircle,     color: 'text-error bg-error/10',           key: 'cancelled' },
};

const PAYMENT_STATUS_CONFIG: Record<string, { icon: React.ElementType; color: string; key: string }> = {
  UNPAID:  { icon: Clock,       color: 'text-primary bg-primary/10',    key: 'unpaid' },
  PARTIAL: { icon: CreditCard,  color: 'text-blue-400 bg-blue-400/10', key: 'partial' },
  PAID:    { icon: CheckCircle, color: 'text-success bg-success/10',   key: 'paid' },
};

function productNameFromItem(item: OrderItem): string {
  if (item.variantLabel) {
    const suffix = ' — ' + item.variantLabel;
    return item.name.endsWith(suffix) ? item.name.slice(0, -suffix.length) : item.name;
  }
  return item.name;
}

export default function OrderDetailPage() {
  const { t, formatPrice } = useI18n();
  const params = useParams();
  const router = useRouter();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }
    const id = params.id as string;
    ordersApi
      .get(id)
      .then(setOrder)
      .catch(() => router.replace('/orders'))
      .finally(() => setIsLoading(false));
  }, [isAuthenticated, router, params.id]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[95rem] px-4 py-8 sm:px-6 lg:px-8">
        <div className="animate-pulse space-y-6">
          <div className="h-6 w-48 rounded bg-surface-elevated" />
          <div className="h-40 rounded-xl bg-surface-elevated" />
          <div className="h-32 rounded-xl bg-surface-elevated" />
        </div>
      </div>
    );
  }

  if (!order) return null;

  const status = STATUS_CONFIG[order.status] ?? STATUS_CONFIG.NEW;
  const StatusIcon = status.icon;
  const payCfg = PAYMENT_STATUS_CONFIG[order.paymentStatus] ?? PAYMENT_STATUS_CONFIG.UNPAID;
  const PayIcon = payCfg.icon;
  const date = new Date(order.createdAt);
  const { subtotal, deliveryCost, total } = order;
  const items = order.items ?? [];

  const groupedItems = Object.values(
    items.reduce(
      (acc, item) => {
        if (!acc[item.productId]) {
          acc[item.productId] = {
            productId: item.productId,
            productName: productNameFromItem(item),
            items: [] as typeof items,
          };
        }
        acc[item.productId].items.push(item);
        return acc;
      },
      {} as Record<string, { productId: string; productName: string; items: typeof items }>,
    ),
  );

  const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="mx-auto max-w-[95rem] px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href="/orders"
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-cream/40 transition-colors hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" />
        {t('orders.backToOrders')}
      </Link>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-display text-2xl font-medium text-cream">
          {order.orderNumber ?? `${t('orders.order')} #${order.id.slice(0, 8)}`}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ${status.color}`}>
            <StatusIcon className="h-4 w-4" />
            {t(`orders.status.${status.key}`)}
          </span>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ${payCfg.color}`}>
            <PayIcon className="h-4 w-4" />
            {t(`orders.paymentStatus.${payCfg.key}`)}
          </span>
        </div>
      </div>

      <p className="mt-1 text-sm text-cream/40">
        {t('orders.placedOn')} {date.toLocaleDateString('ru-RU', { month: 'long', day: 'numeric', year: 'numeric' })}
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
        {/* Product groups */}
        <div className="space-y-4">
          {groupedItems.map(({ productId, productName, items: groupItems }) => {
            const groupQty = groupItems.reduce((sum, item) => sum + item.quantity, 0);
            const groupSubtotal = groupItems.reduce((sum, item) => sum + item.total, 0);
            const thumbnailUrl = groupItems[0]?.thumbnailUrl ?? null;

            return (
              <div key={productId} className="overflow-hidden rounded-xl border border-primary/10 bg-surface">
                {/* Product header */}
                <div className="flex items-center gap-3 border-b border-primary/5 px-4 py-3">
                  <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-surface-deep">
                    {thumbnailUrl ? (
                      <Image src={thumbnailUrl} alt={productName} fill className="object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center">
                        <Package className="h-5 w-5 text-cream/15" />
                      </div>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-cream">{productName}</p>
                </div>

                {/* Variants table */}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[480px]">
                    <thead>
                      <tr className="border-b border-primary/5">
                        <th className="w-8 px-4 py-2.5 text-center text-xs font-medium uppercase tracking-wide text-cream/30">
                          №
                        </th>
                        <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-cream/30">
                          {t('cart.variant')}
                        </th>
                        <th className="px-4 py-2.5 text-center text-xs font-medium uppercase tracking-wide text-cream/30">
                          {t('cart.qty')}
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium uppercase tracking-wide text-cream/30">
                          {t('cart.pricePerUnit')}
                        </th>
                        <th className="px-4 py-2.5 text-right text-xs font-medium uppercase tracking-wide text-cream/30">
                          {t('cart.subtotal')}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {groupItems.map((item, index) => (
                        <tr key={item.id} className="border-b border-primary/5 last:border-0">
                          <td className="px-4 py-3 text-center text-xs text-cream/30">{index + 1}</td>
                          <td className="px-4 py-3 text-sm text-cream/70">{item.variantLabel ?? '—'}</td>
                          <td className="px-4 py-3 text-center text-sm font-semibold text-cream">{item.quantity}</td>
                          <td className="px-4 py-3 text-right text-sm text-cream/60">{formatPrice(item.unitPrice)}</td>
                          <td className="px-4 py-3 text-right">
                            <span className="font-display text-sm font-medium text-primary">
                              {formatPrice(item.total)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-primary/10 bg-primary/[0.03]">
                        <td />
                        <td className="px-4 py-2.5 text-xs font-medium uppercase tracking-wide text-cream/40">
                          {t('cart.total')}
                        </td>
                        <td className="px-4 py-2.5 text-center text-sm font-semibold text-cream">{groupQty}</td>
                        <td />
                        <td className="px-4 py-2.5 text-right">
                          <span className="font-display text-sm font-semibold text-primary">
                            {formatPrice(groupSubtotal)}
                          </span>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            );
          })}
        </div>

        {/* Order summary — sticky panel */}
        <div className="sticky top-[4.5rem] h-fit rounded-xl border border-primary/10 bg-surface p-6">
          <h2 className="font-display text-lg font-medium text-cream">{t('orders.summary')}</h2>
          <div className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-cream/40">{t('orders.subtotal')}</span>
              <span className="font-medium text-cream">{formatPrice(subtotal)}</span>
            </div>
            {deliveryCost > 0 && (
              <div className="flex justify-between">
                <span className="text-cream/40">{t('orders.delivery')}</span>
                <span className="font-medium text-cream">{formatPrice(deliveryCost)}</span>
              </div>
            )}
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-primary/10 pt-4">
            <span className="text-sm text-cream/50">
              {totalQuantity} {t('cart.items')}
            </span>
            <span className="font-display text-xl font-medium text-primary">{formatPrice(total)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
