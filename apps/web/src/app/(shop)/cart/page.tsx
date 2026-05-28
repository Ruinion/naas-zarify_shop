'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Minus, Plus, Trash2, ShoppingBag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCartStore } from '@/store/cart';
import { useAuthStore } from '@/store/auth';

export default function CartPage() {
  const { items, updateQuantity, removeItem, total } = useCartStore();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-32 text-center">
        <ShoppingBag className="mb-4 h-16 w-16 text-cream/15" />
        <h2 className="font-display text-xl font-medium text-cream/70">Your cart is empty</h2>
        <p className="mt-2 text-sm text-cream/40">Browse the catalog to add products</p>
        <Link href="/catalog">
          <Button className="mt-6">Browse Catalog</Button>
        </Link>
      </div>
    );
  }

  const cartTotal = total();

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="mb-8 font-display text-2xl font-medium text-cream">Shopping Cart</h1>

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          {items.map((item) => {
            const imageUrl = item.product.images?.[0];
            return (
              <div
                key={item.productId}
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
                    <p className="mt-0.5 text-xs text-cream/25">{item.product.category}</p>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center rounded-lg border border-primary/15">
                      <button
                        className="px-2.5 py-1.5 text-cream/40 hover:text-cream"
                        onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-10 text-center text-sm font-semibold text-cream">
                        {item.quantity}
                      </span>
                      <button
                        className="px-2.5 py-1.5 text-cream/40 hover:text-cream"
                        onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-display text-sm font-medium text-primary">
                        ${(item.product.price * item.quantity).toFixed(2)}
                      </span>
                      <button
                        className="text-cream/25 hover:text-error transition-colors"
                        onClick={() => removeItem(item.productId)}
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
          <h2 className="font-display text-lg font-medium text-cream">Order Summary</h2>
          <div className="mt-4 space-y-3 border-t border-primary/5 pt-4">
            <div className="flex justify-between text-sm">
              <span className="text-cream/40">Subtotal ({items.length} items)</span>
              <span className="font-semibold text-cream">${cartTotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-cream/40">Shipping</span>
              <span className="text-cream/40">Calculated at checkout</span>
            </div>
          </div>
          <div className="mt-4 flex justify-between border-t border-primary/10 pt-4">
            <span className="text-base font-bold text-cream">Total</span>
            <span className="font-display text-xl font-medium text-primary">${cartTotal.toFixed(2)}</span>
          </div>
          {isAuthenticated ? (
            <Link href="/checkout">
              <Button className="mt-6 w-full" size="lg">
                Proceed to Checkout
              </Button>
            </Link>
          ) : (
            <div className="mt-6 space-y-2">
              <Link href="/login">
                <Button className="w-full" size="lg">
                  Sign in to Checkout
                </Button>
              </Link>
              <p className="text-center text-xs text-cream/25">
                You need an account to place orders
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
