'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { interpolate, isolateLTR } from '@/lib/format';
import { DELIVERY_META, DELIVERY_ORDER, formatKg, formatM3 } from '@/lib/delivery';
import { optionFor, transitDays, useDeliveryQuote } from '@/lib/useDeliveryQuote';
import { useAuthStore } from '@/store/auth';
import { useCartStore } from '@/store/cart';
import { useCheckoutStore, useCheckoutHydrated } from '@/store/checkout';
import { CheckoutStep, RadioCard, SectionBand } from '@/components/checkout/CheckoutStep';
import { EmptyState } from '@/components/shell/EmptyState';
import { PrimaryButton } from '@/components/shell/FormField';
import { StickyFooter } from '@/components/shell/StickyFooter';

/**
 * Checkout step 2 of 3, like the app's checkout/delivery: the transports
 * that can reach the chosen address, as radio cards with the transit window
 * and the price. The server prices the synced cart per warehouse the goods
 * leave from, so a mixed cart may ship in several parts.
 */
export default function CheckoutDeliveryPage() {
  const { t, formatPrice } = useI18n();
  const router = useRouter();
  const { isAuthenticated, isReady } = useAuthStore();
  const hydrated = useCheckoutHydrated();
  const { addressId, country, deliveryType, setDeliveryType } = useCheckoutStore();
  const items = useCartStore((s) => s.items);
  const hasSynced = useCartStore((s) => s.hasSynced);
  const { state, retry } = useDeliveryQuote(addressId);

  useEffect(() => {
    if (!isReady) return;
    if (!isAuthenticated) router.replace('/login');
  }, [isReady, isAuthenticated, router]);

  const available = state.status === 'done' ? state.quote.options.filter((o) => o.available) : [];

  // A remembered choice that this address cannot take (or a single option) is
  // settled for the buyer.
  useEffect(() => {
    if (state.status !== 'done') return;
    if (deliveryType && available.some((o) => o.deliveryType === deliveryType)) return;
    if (available.length === 1) setDeliveryType(available[0].deliveryType);
  }, [state, deliveryType, available, setDeliveryType]);

  if (!hydrated) return <CheckoutStep title={t('shell.checkoutStepDelivery')} backHref="/checkout/address">{null}</CheckoutStep>;

  if (!addressId || !country) {
    return (
      <CheckoutStep title={t('shell.checkoutStepDelivery')} backHref="/cart">
        <EmptyState
          icon="location-outline"
          title={t('shell.checkoutPickAddressFirst')}
          action={
            <Link href="/checkout/address" className="t-strong inline-flex h-11 items-center rounded-xl bg-primary px-6 text-[15px] text-ink">
              {t('shell.checkoutChooseAddress')}
            </Link>
          }
        />
      </CheckoutStep>
    );
  }

  const selected = optionFor(state, deliveryType);
  const unitsTotal = items.reduce((sum, i) => sum + i.quantity, 0);
  const canContinue = selected?.available === true;
  const ordered = DELIVERY_ORDER.flatMap((type) => available.filter((o) => o.deliveryType === type));

  return (
    <CheckoutStep title={t('shell.checkoutStepDelivery')} backHref="/checkout/address">
      <SectionBand>{t('shell.checkoutShipment')}</SectionBand>
      <p className="t-body px-4 py-3 text-sm tabular-nums text-cream-dim">
        {interpolate(t('shell.checkoutShipmentLine'), {
          count: unitsTotal,
          weight: formatKg(state.status === 'done' ? state.quote.totalWeightKg : 0),
          volume: formatM3(state.status === 'done' ? state.quote.totalVolumeM3 : 0),
        })}
      </p>

      <SectionBand>{t('shell.checkoutDeliveryMethod')}</SectionBand>
      <div className="space-y-2.5 px-4 pb-6 pt-3" role="radiogroup" aria-label={t('shell.checkoutDeliveryMethod')}>
        {state.status === 'idle' || state.status === 'loading' || !hasSynced ? (
          [0, 1, 2].map((i) => (
            <div key={i} className="h-[84px] rounded-xl border border-border bg-surface animate-pulse-soft" />
          ))
        ) : state.status === 'failed' ? (
          <button type="button" onClick={retry} className="t-body w-full py-6 text-center text-sm text-cream-dim">
            {t('shell.checkoutTariffsFailed')} · <span className="text-primary-light">{t('shell.retry')}</span>
          </button>
        ) : ordered.length === 0 ? (
          <p className="t-body py-6 text-center text-sm text-cream-dim">{t('shell.checkoutNoDeliveryOptions')}</p>
        ) : (
          ordered.map((option) => {
            const meta = DELIVERY_META[option.deliveryType];
            const parts = option.shipments.length > 1
              ? ` · ${interpolate(t('shell.checkoutShipmentsCount'), { count: option.shipments.length })}`
              : '';
            return (
              <RadioCard
                key={option.deliveryType}
                selected={deliveryType === option.deliveryType}
                onSelect={() => setDeliveryType(option.deliveryType)}
                icon={meta.icon}
                title={t(meta.labelKey)}
                subtitle={`${interpolate(t('shell.coEstimated'), { days: isolateLTR(transitDays(option, option.deliveryType)) })} · ${formatPrice(option.cost ?? 0)}${parts}`}
              />
            );
          })
        )}
      </div>

      <StickyFooter className="md:px-4">
        {/* Always mounted at a fixed height so the Continue button never moves. */}
        <div className="flex h-7 items-center justify-between pb-1">
          <span className="t-body text-sm text-cream-dim">{t('shell.checkoutDelivery')}</span>
          <span className="t-label text-sm text-cream">
            {state.status === 'loading' || !hasSynced
              ? '…'
              : selected?.available && selected.cost !== null
                ? formatPrice(selected.cost)
                : '—'}
          </span>
        </div>
        <PrimaryButton testId="checkout-continue" disabled={!canContinue} onClick={() => router.push('/checkout/confirm')}>
          {t('shell.checkoutContinueToConfirm')}
        </PrimaryButton>
      </StickyFooter>
    </CheckoutStep>
  );
}
