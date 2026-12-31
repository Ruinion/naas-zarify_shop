'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowDown, ArrowUp, ArrowUpDown, ShoppingBag, Trash2 } from 'lucide-react';
import { QuantityInput } from '@/components/ui/quantity-input';
import { Button } from '@zarify/ui';
import { useCartStore } from '@/store/cart';
import { useAuthStore } from '@/store/auth';
import { useI18n } from '@/lib/i18n';
import { CartMobile } from '@/components/cart/CartMobile';
import { useShell } from '@/components/shell/ShellProvider';

type SortKey = 'variant' | 'qty' | 'pricePerUnit' | 'subtotal';
type SortDir = 'asc' | 'desc';

function SortIcon({ active, dir }: { active: boolean; dir?: SortDir }) {
  if (!active) return <ArrowUpDown className="ml-1 inline h-3 w-3 opacity-30" />;
  return dir === 'asc'
    ? <ArrowUp className="ml-1 inline h-3 w-3" />
    : <ArrowDown className="ml-1 inline h-3 w-3" />;
}

/** The app's Cart tab on phones; the grouped variants table on desktop. */
export default function CartPage() {
  const { isMobile, ready } = useShell();
  if (!ready) return null;
  return isMobile ? <CartMobile /> : <CartDesktop />;
}

function CartDesktop() {
  // Cart lines are catalog prices (yuan) until the order converts them.
  const { t, formatCatalogPrice } = useI18n();
  const { items, updateQuantity, removeItem, total } = useCartStore();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [sortState, setSortState] = useState<Record<string, { key: SortKey; dir: SortDir }>>({});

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
  const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);

  function handleSort(productId: string, key: SortKey) {
    setSortState((prev) => {
      const current = prev[productId];
      const dir: SortDir = current?.key === key && current.dir === 'asc' ? 'desc' : 'asc';
      return { ...prev, [productId]: { key, dir } };
    });
  }

  const groupedItems = Object.values(
    items.reduce(
      (acc, item) => {
        if (!acc[item.productId]) {
          acc[item.productId] = { productId: item.productId, product: item.product, items: [] as typeof items };
        }
        acc[item.productId].items.push(item);
        return acc;
      },
      {} as Record<string, { productId: string; product: (typeof items)[number]['product']; items: typeof items }>,
    ),
  );

  return (
    <div className="mx-auto max-w-[95rem] px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="mb-8 font-display text-2xl font-medium text-cream">{t('cart.title')}</h1>

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        {/* Product groups */}
        <div className="space-y-4">
          {groupedItems.map(({ productId, product, items: groupItems }) => {
            const imageUrl = product.thumbnailUrl ?? undefined;
            const totalQty = groupItems.reduce((sum, item) => sum + item.quantity, 0);
            const productSubtotal = groupItems.reduce(
              (sum, item) => sum + (item.unitPrice ?? item.product.basePrice) * item.quantity,
              0,
            );

            const sort = sortState[productId];
            const sortedItems = sort
              ? [...groupItems].sort((a, b) => {
                  switch (sort.key) {
                    case 'variant': {
                      const av = a.variantLabel ?? '';
                      const bv = b.variantLabel ?? '';
                      return sort.dir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
                    }
                    case 'qty':
                      return sort.dir === 'asc' ? a.quantity - b.quantity : b.quantity - a.quantity;
                    case 'pricePerUnit': {
                      const ap = a.unitPrice ?? a.product.basePrice;
                      const bp = b.unitPrice ?? b.product.basePrice;
                      return sort.dir === 'asc' ? ap - bp : bp - ap;
                    }
                    case 'subtotal': {
                      const aSubtotal = (a.unitPrice ?? a.product.basePrice) * a.quantity;
                      const bSubtotal = (b.unitPrice ?? b.product.basePrice) * b.quantity;
                      return sort.dir === 'asc' ? aSubtotal - bSubtotal : bSubtotal - aSubtotal;
                    }
                    default:
                      return 0;
                  }
                })
              : groupItems;

            return (
              <div key={productId} className="overflow-hidden rounded-xl border border-primary/10 bg-surface">
                {/* Product header */}
                <div className="flex items-center gap-3 border-b border-primary/5 px-4 py-3">
                  <Link
                    href={`/product/${productId}`}
                    className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-surface-deep"
                  >
                    {imageUrl ? (
                      <Image src={imageUrl} alt={product.name} fill className="object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-cream/15">
                        <ShoppingBag className="h-5 w-5" />
                      </div>
                    )}
                  </Link>
                  <div>
                    <Link
                      href={`/product/${productId}`}
                      className="text-sm font-semibold text-cream hover:text-primary"
                    >
                      {product.name}
                    </Link>
                    {product.categoryName && (
                      <p className="text-xs text-cream/40">{product.categoryName}</p>
                    )}
                  </div>
                </div>

                {/* Variants table */}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[540px]">
                    <thead>
                      <tr className="border-b border-primary/5">
                        <th className="w-8 px-4 py-2.5 text-center text-xs font-medium uppercase tracking-wide text-cream/30">
                          №
                        </th>
                        <th
                          className="cursor-pointer select-none px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wide text-cream/30 hover:text-cream/60"
                          onClick={() => handleSort(productId, 'variant')}
                        >
                          {t('cart.variant')}
                          <SortIcon active={sort?.key === 'variant'} dir={sort?.key === 'variant' ? sort.dir : undefined} />
                        </th>
                        <th
                          className="cursor-pointer select-none px-4 py-2.5 text-center text-xs font-medium uppercase tracking-wide text-cream/30 hover:text-cream/60"
                          onClick={() => handleSort(productId, 'qty')}
                        >
                          {t('cart.qty')}
                          <SortIcon active={sort?.key === 'qty'} dir={sort?.key === 'qty' ? sort.dir : undefined} />
                        </th>
                        <th
                          className="cursor-pointer select-none px-4 py-2.5 text-right text-xs font-medium uppercase tracking-wide text-cream/30 hover:text-cream/60"
                          onClick={() => handleSort(productId, 'pricePerUnit')}
                        >
                          {t('cart.pricePerUnit')}
                          <SortIcon active={sort?.key === 'pricePerUnit'} dir={sort?.key === 'pricePerUnit' ? sort.dir : undefined} />
                        </th>
                        <th
                          className="cursor-pointer select-none px-4 py-2.5 text-right text-xs font-medium uppercase tracking-wide text-cream/30 hover:text-cream/60"
                          onClick={() => handleSort(productId, 'subtotal')}
                        >
                          {t('cart.subtotal')}
                          <SortIcon active={sort?.key === 'subtotal'} dir={sort?.key === 'subtotal' ? sort.dir : undefined} />
                        </th>
                        <th className="w-8 px-4 py-2.5" />
                      </tr>
                    </thead>
                    <tbody>
                      {sortedItems.map((item, index) => {
                        const unitPrice = item.unitPrice ?? item.product.basePrice;
                        return (
                          <tr key={item.id} className="border-b border-primary/5 last:border-0">
                            <td className="px-4 py-3 text-center text-xs text-cream/30">
                              {index + 1}
                            </td>
                            <td className="px-4 py-3 text-sm text-cream/70">
                              {item.variantLabel ?? '—'}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex justify-center">
                                <QuantityInput
                                  value={item.quantity}
                                  lot={item.lot ?? item.product.minOrderQty}
                                  onChange={(qty) => updateQuantity(item.productId, qty, item.variantId)}
                                />
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right text-sm text-cream/60">
                              {formatCatalogPrice(unitPrice)}
                            </td>
                            <td className="px-4 py-3 text-right">
                              <span className="font-display text-sm font-medium text-primary">
                                {formatCatalogPrice(unitPrice * item.quantity)}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                className="text-cream/25 transition-colors hover:text-red-400"
                                onClick={() => removeItem(item.productId, item.variantId)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-primary/10 bg-primary/[0.03]">
                        <td />
                        <td className="px-4 py-2.5 text-xs font-medium uppercase tracking-wide text-cream/40">
                          {t('cart.total')}
                        </td>
                        <td className="px-4 py-2.5 text-center text-sm font-semibold text-cream">
                          {totalQty}
                        </td>
                        <td />
                        <td className="px-4 py-2.5 text-right">
                          <span className="font-display text-sm font-semibold text-primary">
                            {formatCatalogPrice(productSubtotal)}
                          </span>
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            );
          })}
        </div>

        {/* Order summary */}
        <div className="sticky top-[4.5rem] h-fit rounded-xl border border-primary/10 bg-surface p-6">
          <h2 className="font-display text-lg font-medium text-cream">{t('cart.orderTotal')}</h2>
          <div className="mt-4 flex items-center justify-between border-t border-primary/5 pt-4">
            <span className="text-sm text-cream/50">
              {totalQuantity} {t('cart.items')}
            </span>
            <span className="font-display text-xl font-medium text-primary">{formatCatalogPrice(cartTotal)}</span>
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
