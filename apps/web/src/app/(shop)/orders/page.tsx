'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Package, ChevronRight, Clock, CheckCircle, Truck, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/store/auth';
import { ordersApi, type Order } from '@/lib/api';

const STATUS_CONFIG: Record<string, { icon: React.ElementType; color: string; label: string }> = {
  pending: { icon: Clock, color: 'text-yellow-400 bg-yellow-400/10', label: 'Pending' },
  confirmed: { icon: CheckCircle, color: 'text-blue-400 bg-blue-400/10', label: 'Confirmed' },
  processing: { icon: Package, color: 'text-indigo-400 bg-indigo-400/10', label: 'Processing' },
  shipped: { icon: Truck, color: 'text-primary bg-primary/10', label: 'Shipped' },
  delivered: { icon: CheckCircle, color: 'text-success bg-success/10', label: 'Delivered' },
  cancelled: { icon: XCircle, color: 'text-error bg-error/10', label: 'Cancelled' },
};

export default function OrdersPage() {
  const router = useRouter();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }
    ordersApi
      .list()
      .then(setOrders)
      .catch(() => setOrders([]))
      .finally(() => setIsLoading(false));
  }, [isAuthenticated, router]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <h1 className="mb-8 font-display text-2xl font-medium text-cream">My Orders</h1>
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="animate-pulse rounded-xl border border-primary/10 bg-surface p-5">
              <div className="flex justify-between">
                <div className="h-4 w-32 rounded bg-surface-elevated" />
                <div className="h-4 w-20 rounded bg-surface-elevated" />
              </div>
              <div className="mt-4 h-3 w-48 rounded bg-surface-elevated" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="mb-8 font-display text-2xl font-medium text-cream">My Orders</h1>

      {orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <Package className="mb-4 h-16 w-16 text-cream/15" />
          <h2 className="font-display text-lg font-medium text-cream/70">No orders yet</h2>
          <p className="mt-2 text-sm text-cream/40">Start shopping to see your orders here</p>
          <Link href="/catalog">
            <Button className="mt-6">Browse Catalog</Button>
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const status = STATUS_CONFIG[order.status] ?? STATUS_CONFIG.pending;
            const StatusIcon = status.icon;
            const date = new Date(order.createdAt);

            return (
              <Link
                key={order.id}
                href={`/orders/${order.id}`}
                className="group flex items-center justify-between rounded-xl border border-primary/10 bg-surface p-5 transition-all hover:border-primary/25 hover:bg-surface-elevated"
              >
                <div className="flex-1">
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold text-cream">
                      Order #{order.id.slice(0, 8)}
                    </span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${status.color}`}>
                      <StatusIcon className="h-3 w-3" />
                      {status.label}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-4 text-sm text-cream/40">
                    <span>{date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                    <span>{order.items?.length ?? 0} item{(order.items?.length ?? 0) !== 1 ? 's' : ''}</span>
                    <span className="font-display font-medium text-primary">${order.total.toFixed(2)}</span>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 text-cream/25 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
