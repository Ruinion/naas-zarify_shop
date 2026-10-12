'use client';

import { useEffect, useState } from 'react';
import type { DeliveryOptionQuote, DeliveryQuote, DeliveryType } from '@zarify/shared-types';
import { deliveryApi } from '@/lib/api';
import { DELIVERY_META } from '@/lib/delivery';
import { useCartStore } from '@/store/cart';

export type QuoteState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; quote: DeliveryQuote }
  | { status: 'failed' };

/**
 * The server's price for the synced cart to `addressId`, per transport. It
 * refetches when the cart changes (quantities move weight and volume, and
 * different products may ship from different warehouses).
 */
export function useDeliveryQuote(addressId: string | null): { state: QuoteState; retry: () => void } {
  const hasSynced = useCartStore((s) => s.hasSynced);
  const totalWeight = useCartStore((s) => s.totalWeight);
  const totalVolume = useCartStore((s) => s.totalVolume);
  const itemCount = useCartStore((s) => s.items.length);
  const [state, setState] = useState<QuoteState>({ status: 'idle' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!addressId || !hasSynced) return;
    let active = true;
    setState({ status: 'loading' });
    deliveryApi
      .quote(addressId)
      .then((quote) => {
        if (active) setState({ status: 'done', quote });
      })
      .catch(() => {
        if (active) setState({ status: 'failed' });
      });
    return () => {
      active = false;
    };
  }, [addressId, hasSynced, totalWeight, totalVolume, itemCount, attempt]);

  return { state, retry: () => setAttempt((n) => n + 1) };
}

export function optionFor(state: QuoteState, type: DeliveryType | null): DeliveryOptionQuote | null {
  if (state.status !== 'done' || !type) return null;
  return state.quote.options.find((o) => o.deliveryType === type) ?? null;
}

/** "10–20" from the lane's transit days; the generic window when the owner set none. */
export function transitDays(option: DeliveryOptionQuote | null, type: DeliveryType): string {
  const min = option?.transitDaysMin ?? null;
  const max = option?.transitDaysMax ?? null;
  if (min !== null && max !== null) return min === max ? String(min) : `${min}–${max}`;
  if (min !== null || max !== null) return String(min ?? max);
  return DELIVERY_META[type].days;
}
