'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowLeft, Clock, CheckCircle, Package, Truck, XCircle } from 'lucide-react';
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

export default function OrderDetailPage() {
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

  const status = STATUS_CONFIG[order.status] ?? STATUS_CONFIG.pending;
  const StatusIcon = status.icon;
  const date = new Date(order.createdAt);
  const itemsTotal = order.items?.reduce((sum, item) => sum + item.price * item.quantity, 0) ?? 0;
  const deliveryCost = order.total - itemsTotal;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link
        href="/orders"
        className="mb-6 inline-flex items-center gap-1.5 text-sm text-cream/40 hover:text-primary transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to orders
      </Link>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-display text-2xl font-medium text-cream">Order #{order.id.slice(0, 8)}</h1>
        <span className={`inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ${status.color}`}>
          <StatusIcon className="h-4 w-4" />
          {status.label}
        </span>
      </div>

      <p className="mt-1 text-sm text-cream/40">
        Placed on {date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
      </p>

      <div className="mt-8 rounded-xl border border-primary/10 bg-surface">
        <div className="border-b border-primary/5 px-6 py-4">
          <h2 className="font-display font-medium text-cream">Items</h2>
        </div>
        <div className="divide-y divide-primary/5">
          {order.items?.map((item) => {
            const img = item.product?.images?.[0];
            const name = item.product?.name ?? 'Product';
            return (
              <div key={item.productId} className="flex items-center gap-4 px-6 py-4">
                <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-surface-deep">
                  {img ? (
                    <Image src={img} alt={name} fill className="object-cover" sizes="64px" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <Package className="h-6 w-6 text-cream/15" />
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="truncate text-sm font-semibold text-cream">{name}</p>
                  <p className="text-sm text-cream/40">Qty: {item.quantity} x ${item.price.toFixed(2)}</p>
                </div>
                <span className="shrink-0 font-display text-sm font-medium text-cream">
                  ${(item.price * item.quantity).toFixed(2)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-primary/10 bg-surface p-6">
        <h2 className="font-display font-medium text-cream">Summary</h2>
        <div className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-cream/40">Subtotal</span>
            <span className="font-medium text-cream">${itemsTotal.toFixed(2)}</span>
          </div>
          {deliveryCost > 0 && (
            <div className="flex justify-between">
              <span className="text-cream/40">Delivery</span>
              <span className="font-medium text-cream">${deliveryCost.toFixed(2)}</span>
            </div>
          )}
        </div>
        <div className="mt-4 flex justify-between border-t border-primary/10 pt-4">
          <span className="text-base font-bold text-cream">Total</span>
          <span className="font-display text-xl font-medium text-primary">${order.total.toFixed(2)}</span>
        </div>
      </div>

      <div className="mt-8 text-center">
        <Link href="/catalog">
          <Button variant="outline">Continue Shopping</Button>
        </Link>
      </div>
    </div>
  );
}
