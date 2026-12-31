'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ordersApi, type OrderListItem } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { interpolate } from '@/lib/format';
import { useAuthStore } from '@/store/auth';
import { StageBadge } from '@/components/payments/StageBadge';
import { EmptyState } from '@/components/shell/EmptyState';
import { StackHeader } from '@/components/shell/StackHeader';
import { OrderStatusBadge, formatOrderDate } from './OrderStatusBadge';

/**
 * The app's Orders stack screen: bordered cards with the order number, the
 * status chip, the date, the item count and the gold total.
 */
export function OrdersMobile() {
  const { t, formatPrice } = useI18n();
  const router = useRouter();
  const { isAuthenticated, isReady } = useAuthStore();
  const [orders, setOrders] = useState<OrderListItem[] | null>(null);
  const [isError, setIsError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isReady) return;
    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }
    let active = true;
    setIsError(false);
    ordersApi
      .list()
      .then((list) => {
        if (active) setOrders(list);
      })
      .catch(() => {
        if (active) setIsError(true);
      });
    return () => {
      active = false;
    };
  }, [isReady, isAuthenticated, router, attempt]);

  let body: React.ReactNode;
  if (isError) {
    body = (
      <EmptyState
        icon="alert-circle-outline"
        title={t('shell.error')}
        action={
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="t-strong h-11 rounded-xl bg-primary px-6 text-[15px] text-ink">
            {t('shell.retry')}
          </button>
        }
      />
    );
  } else if (orders === null) {
    body = (
      <ul className="space-y-2.5 p-3">
        {[0, 1, 2].map((i) => (
          <li key={i} className="h-[104px] rounded-xl border border-border bg-surface animate-pulse-soft" />
        ))}
      </ul>
    );
  } else if (orders.length === 0) {
    body = (
      <EmptyState
        icon="cube-outline"
        title={t('shell.ordersEmpty')}
        action={
          <Link href="/" className="t-strong inline-flex h-11 items-center rounded-xl bg-primary px-7 text-[15px] text-ink">
            {t('shell.cartContinueShopping')}
          </Link>
        }
      />
    );
  } else {
    body = (
      <ul className="space-y-2.5 p-3 pb-6">
        {orders.map((order) => (
          <li key={order.id}>
            <Link
              href={`/orders/${order.id}`}
              className="block space-y-1.5 rounded-xl border border-border bg-surface p-3.5 transition-colors active:bg-surface-elevated"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="t-strong min-w-0 flex-1 truncate text-[15px] text-cream">{order.orderNumber}</span>
                <OrderStatusBadge status={order.status} />
              </div>
              <div className="flex items-center gap-2">
                <span className="t-body text-[13px] text-cream-dim">{formatOrderDate(order.createdAt)}</span>
                <StageBadge stage={order.paymentStage} size="sm" />
              </div>
              <div className="flex items-baseline justify-between pt-1">
                <span className="t-body text-[13px] text-cream-dim">
                  {interpolate(t('shell.ordersItemCount'), { count: order.itemCount })}
                </span>
                <span className="t-price text-lg">{formatPrice(order.total)}</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <StackHeader title={t('shell.ordersTitle')} backHref="/" />
      {body}
    </div>
  );
}
