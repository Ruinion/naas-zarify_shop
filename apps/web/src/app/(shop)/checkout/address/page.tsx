'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { addressApi, type Address } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { buildAddressPayload, formatAddressLine } from '@/lib/address';
import { useAuthStore } from '@/store/auth';
import { useCheckoutStore, useCheckoutHydrated } from '@/store/checkout';
import { toast } from '@/store/toast';
import { AddressMapForm, type SavedAddress } from '@/components/ui/AddressMapForm';
import { CheckoutStep, RadioCard } from '@/components/checkout/CheckoutStep';
import { PrimaryButton } from '@/components/shell/FormField';
import { IonIcon } from '@/components/shell/IonIcon';
import { StickyFooter } from '@/components/shell/StickyFooter';

/**
 * Checkout step 1 of 3, like the app's checkout/address: pick a saved
 * address (radio cards) or add one, then continue to delivery.
 */
export default function CheckoutAddressPage() {
  const { t } = useI18n();
  const router = useRouter();
  const { isAuthenticated, isReady } = useAuthStore();
  const hydrated = useCheckoutHydrated();
  const addressId = useCheckoutStore((s) => s.addressId);
  const setAddress = useCheckoutStore((s) => s.setAddress);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isReady) return;
    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }
    addressApi
      .list()
      .then(setAddresses)
      .catch(() => toast.error(t('shell.error')))
      .finally(() => setIsLoading(false));
  }, [isReady, isAuthenticated, router, t]);

  // Preselect the first address once both the list and the saved choice are known.
  useEffect(() => {
    if (!hydrated || isLoading) return;
    const current = addresses.find((a) => a.id === addressId);
    if (!current && addresses[0]) setAddress(addresses[0].id, addresses[0].country);
  }, [hydrated, isLoading, addresses, addressId, setAddress]);

  const selected = addresses.find((a) => a.id === addressId);

  const handleSave = async (draft: SavedAddress) => {
    setIsSaving(true);
    try {
      const created = await addressApi.create(buildAddressPayload(draft));
      setAddresses((prev) => [...prev, created]);
      setAddress(created.id, created.country);
      setAdding(false);
    } catch {
      toast.error(t('checkout.failedAdd'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <CheckoutStep title={t('shell.checkoutStepAddress')} backHref="/cart">
      {adding ? (
        <div className="px-4 pb-6 pt-2">
          <p className="t-strong pb-3 text-base text-cream">{t('shell.checkoutNewAddress')}</p>
          <AddressMapForm onSave={handleSave} onCancel={() => setAdding(false)} isSaving={isSaving} />
        </div>
      ) : (
        <>
          <div className="space-y-2.5 px-4 pb-4 pt-2" role="radiogroup" aria-label={t('shell.coAddress')}>
            {isLoading ? (
              [0, 1].map((i) => (
                <div key={i} className="h-[84px] rounded-xl border border-border bg-surface animate-pulse-soft" />
              ))
            ) : addresses.length === 0 ? (
              <p className="t-body py-6 text-center text-sm text-cream-dim">{t('shell.checkoutAddressesEmpty')}</p>
            ) : (
              addresses.map((addr) => (
                <RadioCard
                  key={addr.id}
                  selected={addr.id === addressId}
                  onSelect={() => setAddress(addr.id, addr.country)}
                  icon="location-outline"
                  title={addr.label || addr.city}
                  subtitle={formatAddressLine(addr, t)}
                />
              ))
            )}
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="t-label flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border text-[15px] text-cream-dim active:bg-surface"
            >
              <IonIcon name="add" size={20} />
              {t('shell.checkoutNewAddress')}
            </button>
          </div>

          <StickyFooter className="md:px-4">
            <PrimaryButton
              testId="checkout-continue"
              disabled={!selected}
              onClick={() => router.push('/checkout/delivery')}
            >
              {t('shell.checkoutContinueToDelivery')}
            </PrimaryButton>
          </StickyFooter>
        </>
      )}
    </CheckoutStep>
  );
}
