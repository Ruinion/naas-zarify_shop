'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Trash2, ShoppingBag } from 'lucide-react';
import { QuantityInput } from '@/components/ui/quantity-input';
import { Button } from '@/components/ui/button';
import { useCartStore } from '@/store/cart';
import { useAuthStore } from '@/store/auth';
import { useI18n } from '@/lib/i18n';

export default function CartPage() {
  const { t, formatPrice } = useI18n();
  const { items, updateQuantity, removeItem, total } = useCartStore();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-32 text-center">
        <ShoppingBag className="mb-4 h-16 w-16 text-cream/15" />
        <h2 className="font-display text-xl font-medium text-cream/70">{t('cart.empty')}</h2>
        <p className="mt-2 text-sm text-cream/40">{t('cart.emptyDesc')}</p>
        <Link href="/catalog">
          <Button className="mt-6">{t('cart.browseCatalog')}</Button>
        </Link>
      </div>
    );
  }

  const cartTotal = total();

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="mb-8 font-display text-2xl font-medium text-cream">{t('cart.title')}</h1>

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          {items.map((item) => {
            const imageUrl = item.product.thumbnailUrl ?? undefined;
            return (
              <div
                key={item.id}
                className="flex gap-4 rounded-xl border border-primary/10 bg-surface p-4"
              >
                <Link
                  href={`/product/${item.productId}`}
                  className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-surface-deep"
                >
                  {imageUrl ? (
                    <Image src={imageUrl} alt={item.product.name} fill className="object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-cream/15">
                      <ShoppingBag className="h-8 w-8" />
                    </div>
                  )}
                </Link>

                <div className="flex flex-1 flex-col justify-between">
                  <div>
                    <Link
                      href={`/product/${item.productId}`}
                      className="text-sm font-semibold text-cream hover:text-primary"
                    >
                      {item.product.name}
                    </Link>
                    <p className="mt-0.5 text-xs text-cream/25">
                      {item.product.categoryName}
                      {item.variantLabel && <span className="ml-1 text-cream/40">· {item.variantLabel}</span>}
                    </p>
                  </div>
                  <div className="flex items-center justify-between">
                    <QuantityInput
                      value={item.quantity}
                      min={item.product.minOrderQty ?? 1}
                      onChange={(qty) => updateQuantity(item.productId, qty, item.variantId)}
                    />
                    <div className="flex items-center gap-3">
                      <span className="font-display text-sm font-medium text-primary">
                        {formatPrice((item.unitPrice ?? item.product.basePrice) * item.quantity)}
                      </span>
                      <button
                        className="text-cream/25 hover:text-error transition-colors"
                        onClick={() => removeItem(item.productId, item.variantId)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="h-fit rounded-xl border border-primary/10 bg-surface p-6">
          <h2 className="font-display text-lg font-medium text-cream">{t('cart.orderSummary')}</h2>
          <div className="mt-4 space-y-3 border-t border-primary/5 pt-4">
            <div className="flex justify-between text-sm">
              <span className="text-cream/40">{t('cart.subtotal')} ({items.length} {t('cart.items')})</span>
              <span className="font-semibold text-cream">{formatPrice(cartTotal)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-cream/40">{t('cart.shipping')}</span>
              <span className="text-cream/40">{t('cart.shippingCalc')}</span>
            </div>
          </div>
          <div className="mt-4 flex justify-between border-t border-primary/10 pt-4">
            <span className="text-base font-bold text-cream">{t('cart.total')}</span>
            <span className="font-display text-xl font-medium text-primary">{formatPrice(cartTotal)}</span>
          </div>
          {isAuthenticated ? (
            <Link href="/checkout">
              <Button className="mt-6 w-full" size="lg">
                {t('cart.checkout')}
              </Button>
            </Link>
          ) : (
            <div className="mt-6 space-y-2">
              <Link href="/login">
                <Button className="w-full" size="lg">
                  {t('cart.signInCheckout')}
                </Button>
              </Link>
              <p className="text-center text-xs text-cream/25">
                {t('cart.needAccount')}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
