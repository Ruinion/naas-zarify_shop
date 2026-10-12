'use client';

import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Country, DeliveryType } from '@zarify/shared-types';

interface CheckoutState {
  addressId: string | null;
  /** Destination country of the chosen address — filters the tariffs. */
  country: Country | null;
  deliveryType: DeliveryType | null;
  setAddress: (addressId: string, country: Country) => void;
  setDeliveryType: (deliveryType: DeliveryType) => void;
  reset: () => void;
}

/**
 * The three checkout steps (address → delivery → confirm) share their
 * choices here, the way the app passes them as route params. Kept in
 * sessionStorage so a reload mid-flow lands on the same step with the same
 * selections, and cleared once the order is placed.
 */
export const useCheckoutStore = create<CheckoutState>()(
  persist(
    (set) => ({
      addressId: null,
      country: null,
      deliveryType: null,
      // Another address may be another delivery zone (or ship differently), so
      // the transport choice only survives re-picking the same address.
      setAddress: (addressId, country) =>
        set((state) => ({
          addressId,
          country,
          deliveryType: state.addressId === addressId ? state.deliveryType : null,
        })),
      setDeliveryType: (deliveryType) => set({ deliveryType }),
      reset: () => set({ addressId: null, country: null, deliveryType: null }),
    }),
    {
      name: 'zarify-checkout',
      storage: createJSONStorage(() => sessionStorage),
      skipHydration: true,
    },
  ),
);

/**
 * True once the persisted choices have been read back (AppShell triggers the
 * rehydrate after mount). A step must not judge "no address chosen" before
 * that, or a reload mid-flow would bounce back to step one.
 */
export function useCheckoutHydrated(): boolean {
  // `persist` is absent on the server (no sessionStorage), so the pre-render
  // and the first client render both report "not hydrated".
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const api = useCheckoutStore.persist;
    if (!api) return;
    const unsubscribe = api.onFinishHydration(() => setHydrated(true));
    if (api.hasHydrated()) setHydrated(true);
    return unsubscribe;
  }, []);
  return hydrated;
}
