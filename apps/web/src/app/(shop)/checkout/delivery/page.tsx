'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { DeliveryType } from '@zarify/shared-types';
import { deliveryApi, type DeliveryCalcResult, type DeliveryTariff } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { interpolate, isolateLTR } from '@/lib/format';
import { DELIVERY_META, DELIVERY_ORDER, formatKg, formatM3 } from '@/lib/delivery';
import { useAuthStore } from '@/store/auth';
import { useCartStore } from '@/store/cart';
import { useCheckoutStore, useCheckoutHydrated } from '@/store/checkout';
import { CheckoutStep, RadioCard, SectionBand } from '@/components/checkout/CheckoutStep';
import { EmptyState } from '@/components/shell/EmptyState';
import { PrimaryButton } from '@/components/shell/FormField';
import { StickyFooter } from '@/components/shell/StickyFooter';

type CalcState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; result: DeliveryCalcResult }
  | { status: 'failed' };

/**
 * Checkout step 2 of 3, like the app's checkout/delivery: the delivery
 * types that have a tariff for the destination, as radio cards with the
 * transit estimate and rates; the server prices the chosen one from the
 * synced cart's weight and volume.
 */
export default function CheckoutDeliveryPage() {
  const { t, formatPrice } = useI18n();
  const router = useRouter();
  const { isAuthenticated, isReady } = useAuthStore();
  const hydrated = useCheckoutHydrated();
  const { addressId, country, deliveryType, setDeliveryType } = useCheckoutStore();
  const items = useCartStore((s) => s.items);
  const hasSynced = useCartStore((s) => s.hasSynced);
  const totalWeight = useCartStore((s) => s.totalWeight);
  const totalVolume = useCartStore((s) => s.totalVolume);
  const [tariffs, setTariffs] = useState<DeliveryTariff[] | null>(null);
  const [tariffsFailed, setTariffsFailed] = useState(false);
  const [calc, setCalc] = useState<CalcState>({ status: 'idle' });
  const [calcAttempt, setCalcAttempt] = useState(0);

  useEffect(() => {
    if (!isReady) return;
    if (!isAuthenticated) router.replace('/login');
  }, [isReady, isAuthenticated, router]);

  useEffect(() => {
    let active = true;
    deliveryApi
      .tariffs()
      .then((list) => {
        if (active) setTariffs(list);
      })
      .catch(() => {
        if (active) setTariffsFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Price the selected type once the server cart (weight / volume) is known.
  useEffect(() => {
    if (!country || !deliveryType || !hasSynced) return;
    let active = true;
    setCalc({ status: 'loading' });
    deliveryApi
      .calculate({ country, deliveryType, totalWeightKg: totalWeight, totalVolumeM3: totalVolume })
      .then((result) => {
        if (active) setCalc({ status: 'done', result });
      })
      .catch(() => {
        if (active) setCalc({ status: 'failed' });
      });
    return () => {
      active = false;
    };
  }, [country, deliveryType, hasSynced, totalWeight, totalVolume, calcAttempt]);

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

  const availableTypes = DELIVERY_ORDER.filter((type) =>
    (tariffs ?? []).some((tariff) => tariff.country === country && tariff.deliveryType === type),
  );
  const tariffFor = (type: DeliveryType) =>
    (tariffs ?? []).find((tariff) => tariff.country === country && tariff.deliveryType === type);
  const unitsTotal = items.reduce((sum, i) => sum + i.quantity, 0);
  const canContinue = deliveryType !== null && calc.status === 'done';

  const tariffLine = (type: DeliveryType) => {
    const tariff = tariffFor(type);
    if (!tariff) return '';
    const rates = interpolate(t('shell.checkoutTariffRates'), {
      kg: formatPrice(tariff.ratePerKg),
      m3: formatPrice(tariff.ratePerM3),
    });
    const fee = tariff.fixedFee > 0 ? interpolate(t('shell.checkoutTariffFee'), { fee: formatPrice(tariff.fixedFee) }) : '';
    return `${rates}${fee}`;
  };

  return (
    <CheckoutStep title={t('shell.checkoutStepDelivery')} backHref="/checkout/address">
      <SectionBand>{t('shell.checkoutShipment')}</SectionBand>
      <p className="t-body px-4 py-3 text-sm tabular-nums text-cream-dim">
        {interpolate(t('shell.checkoutShipmentLine'), {
          count: unitsTotal,
          weight: formatKg(totalWeight),
          volume: formatM3(totalVolume),
        })}
      </p>

      <SectionBand>{t('shell.checkoutDeliveryMethod')}</SectionBand>
      <div className="space-y-2.5 px-4 pb-6 pt-3" role="radiogroup" aria-label={t('shell.checkoutDeliveryMethod')}>
        {tariffs === null && !tariffsFailed ? (
          [0, 1, 2].map((i) => (
            <div key={i} className="h-[84px] rounded-xl border border-border bg-surface animate-pulse-soft" />
          ))
        ) : tariffsFailed ? (
          <p className="t-body py-6 text-center text-sm text-cream-dim">{t('shell.checkoutTariffsFailed')}</p>
        ) : availableTypes.length === 0 ? (
          <p className="t-body py-6 text-center text-sm text-cream-dim">{t('shell.checkoutNoDeliveryOptions')}</p>
        ) : (
          availableTypes.map((type) => {
            const meta = DELIVERY_META[type];
            return (
              <RadioCard
                key={type}
                selected={deliveryType === type}
                onSelect={() => setDeliveryType(type)}
                icon={meta.icon}
                title={t(meta.labelKey)}
                subtitle={`${interpolate(t('shell.coEstimated'), { days: isolateLTR(meta.days) })} · ${tariffLine(type)}`}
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
            {deliveryType === null
              ? '—'
              : calc.status === 'loading' || !hasSynced
                ? '…'
                : calc.status === 'done'
                  ? formatPrice(calc.result.cost)
                  : (
                      <button type="button" onClick={() => setCalcAttempt((n) => n + 1)} className="text-primary-light">
                        {t('shell.checkoutCalcFailed')} · {t('shell.retry')}
                      </button>
                    )}
          </span>
        </div>
        <PrimaryButton testId="checkout-continue" disabled={!canContinue} onClick={() => router.push('/checkout/confirm')}>
          {t('shell.checkoutContinueToConfirm')}
        </PrimaryButton>
      </StickyFooter>
    </CheckoutStep>
  );
}
