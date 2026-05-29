'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Clock, CheckCircle, Package, Truck, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/store/auth';
import { ordersApi, type Order } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

const STATUS_CONFIG: Record<string, { icon: React.ElementType; color: string; key: string }> = {
  NEW: { icon: Clock, color: 'text-yellow-400 bg-yellow-400/10', key: 'new' },
  PAID: { icon: CheckCircle, color: 'text-blue-400 bg-blue-400/10', key: 'paid' },
  PROCESSING: { icon: Package, color: 'text-indigo-400 bg-indigo-400/10', key: 'processing' },
  SHIPPED: { icon: Truck, color: 'text-primary bg-primary/10', key: 'shipped' },
  DELIVERED: { icon: CheckCircle, color: 'text-success bg-success/10', key: 'delivered' },
  CANCELLED: { icon: XCircle, color: 'text-error bg-error/10', key: 'cancelled' },
};

export default function OrderDetailPage() {
  const { t, formatPrice } = useI18n();
  const params = useParams();
  const router = useRouter();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [order, setOrder] = useState<Order | null>(null);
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
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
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
  const date = new Date(order.createdAt);
  const subtotal = Number(order.subtotal) || 0;
  const deliveryCost = Number(order.deliveryCost) || 0;
  const total = Number(order.total) || 0;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link
        href="/orders"
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-cream/40 hover:text-primary transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        {t('orders.backToOrders')}
      </Link>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-display text-2xl font-medium text-cream">
          {order.orderNumber ?? `${t('orders.order')} #${order.id.slice(0, 8)}`}
        </h1>
        <span className={`inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ${status.color}`}>
          <StatusIcon className="h-4 w-4" />
          {t(`orders.status.${status.key}`)}
        </span>
      </div>

      <p className="mt-1 text-sm text-cream/40">
        {t('orders.placedOn')} {date.toLocaleDateString('ru-RU', { month: 'long', day: 'numeric', year: 'numeric' })}
      </p>

      <div className="mt-8 rounded-xl border border-primary/10 bg-surface">
        <div className="border-b border-primary/5 px-6 py-4">
          <h2 className="font-display font-medium text-cream">{t('orders.itemsSection')}</h2>
        </div>
        <div className="divide-y divide-primary/5">
          {order.items?.map((item) => (
            <div key={item.id} className="flex items-center gap-4 px-6 py-4">
              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-surface-deep flex items-center justify-center">
                <Package className="h-6 w-6 text-cream/15" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="truncate text-sm font-semibold text-cream">{item.name}</p>
                <p className="text-sm text-cream/40">
                  {item.quantity} x {formatPrice(item.unitPrice)}
                </p>
              </div>
              <span className="shrink-0 font-display text-sm font-medium text-cream">
                {formatPrice(item.total)}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-primary/10 bg-surface p-6">
        <h2 className="font-display font-medium text-cream">{t('orders.summary')}</h2>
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
        <div className="mt-4 flex justify-between border-t border-primary/10 pt-4">
          <span className="text-base font-bold text-cream">{t('orders.total')}</span>
          <span className="font-display text-xl font-medium text-primary">{formatPrice(total)}</span>
        </div>
      </div>

      <div className="mt-8 text-center">
        <Link href="/catalog">
          <Button variant="outline">{t('orders.continueShopping')}</Button>
        </Link>
      </div>
    </div>
  );
}
