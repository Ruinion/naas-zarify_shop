'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { trackPurchase } from '@/lib/analytics';
import { addressApi, orderFailureKey, ordersApi, type Address } from '@/lib/api';
import { optionFor, transitDays, useDeliveryQuote } from '@/lib/useDeliveryQuote';
import { useI18n } from '@/lib/i18n';
import { interpolate, isolateLTR } from '@/lib/format';
import { formatAddressLine } from '@/lib/address';
import { DELIVERY_META } from '@/lib/delivery';
import { lineTotal, roundMoney } from '@/lib/pricing';
import { useAuthStore } from '@/store/auth';
import { useCartStore } from '@/store/cart';
import { useCheckoutStore, useCheckoutHydrated } from '@/store/checkout';
import { toast } from '@/store/toast';
import { CatalogText } from '@/components/i18n/CatalogText';
import { CheckoutStep, SectionBand, TotalsRow } from '@/components/checkout/CheckoutStep';
import { EmptyState } from '@/components/shell/EmptyState';
import { PrimaryButton } from '@/components/shell/FormField';
import { IonIcon } from '@/components/shell/IonIcon';
import { StickyFooter } from '@/components/shell/StickyFooter';

/**
 * Checkout step 3 of 3, like the app's checkout/confirm: the chosen address
 * and delivery method, the order lines, totals with the delivery cost, the
 * terms line and the "Place order · total" CTA. Creating the order clears
 * the cart and opens the payment screen.
 */
export default function CheckoutConfirmPage() {
  const { t, formatPrice, formatCatalogPrice } = useI18n();
  const router = useRouter();
  const { isAuthenticated, isReady } = useAuthStore();
  const hydrated = useCheckoutHydrated();
  const { addressId, country, deliveryType, reset } = useCheckoutStore();
  const items = useCartStore((s) => s.items);
  const settlement = useCartStore((s) => s.settlement);
  const hasSynced = useCartStore((s) => s.hasSynced);
  const clearCart = useCartStore((s) => s.clearCart);
  const [address, setAddress] = useState<Address | null>(null);
  const { state: quote, retry: retryQuote } = useDeliveryQuote(addressId);
  const option = optionFor(quote, deliveryType);
  // The order is priced by the same calculation on the server.
  const deliveryCost = option?.available && option.cost !== null ? option.cost : null;
  const calcFailed = quote.status === 'failed' || (quote.status === 'done' && !option?.available);
  const [isPlacing, setIsPlacing] = useState(false);
  const [placed, setPlaced] = useState(false);

  useEffect(() => {
    if (!isReady) return;
    if (!isAuthenticated) router.replace('/login');
  }, [isReady, isAuthenticated, router]);

  useEffect(() => {
    if (!addressId) return;
    let active = true;
    addressApi
      .list()
      .then((list) => {
        if (active) setAddress(list.find((a) => a.id === addressId) ?? null);
      })
      .catch(() => {
        // The summary falls back to the country alone.
      });
    return () => {
      active = false;
    };
  }, [addressId]);

  // An emptied cart (another tab, a server-side clear) ends the flow — unless
  // we emptied it ourselves after placing the order.
  useEffect(() => {
    if (!isReady || !isAuthenticated || !hasSynced || placed) return;
    if (items.length === 0) router.replace('/cart');
  }, [isReady, isAuthenticated, hasSynced, items.length, placed, router]);

  if (!hydrated) return <CheckoutStep title={t('shell.checkoutStepConfirm')} backHref="/checkout/delivery">{null}</CheckoutStep>;

  if (!addressId || !country || !deliveryType) {
    return (
      <CheckoutStep title={t('shell.checkoutStepConfirm')} backHref="/cart">
        <EmptyState
          icon="alert-circle-outline"
          title={t('shell.coChooseFirst')}
          action={
            <Link href="/checkout/address" className="t-strong inline-flex h-11 items-center rounded-xl bg-primary px-6 text-[15px] text-ink">
              {t('shell.checkoutChooseAddress')}
            </Link>
          }
        />
      </CheckoutStep>
    );
  }

  const meta = DELIVERY_META[deliveryType];
  // Lines are catalog prices (yuan); delivery and the order are roubles. The
  // goods enter the total as the server's rouble settlement — exactly what the
  // order will charge — so a total exists only once that and the delivery do.
  const subtotal = roundMoney(
    items.reduce((sum, i) => sum + (i.unitPrice !== undefined && i.variantId ? i.unitPrice * i.quantity : lineTotal(i.product, i.quantity)), 0),
  );
  const goodsRub = settlement?.subtotal ?? null;
  const total = goodsRub === null || deliveryCost === null ? null : roundMoney(goodsRub + deliveryCost);
  const canPlace = deliveryCost !== null && !isPlacing && items.length > 0;

  const placeOrder = async () => {
    setIsPlacing(true);
    try {
      const order = await ordersApi.create({ addressId, deliveryType });
      trackPurchase(order);
      setPlaced(true);
      reset();
      await clearCart();
      router.replace(`/orders/${order.id}/pay`);
    } catch (err) {
      toast.error(t(orderFailureKey(err, 'shell.checkoutOrderFailed')));
      setIsPlacing(false);
    }
  };

  return (
    <CheckoutStep title={t('shell.checkoutStepConfirm')} backHref="/checkout/delivery">
      <SectionBand>{t('shell.coAddress')}</SectionBand>
      <Link href="/checkout/address" className="flex items-center gap-3.5 px-4 py-3.5 active:bg-surface">
        <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[10px] border border-border bg-surface-elevated">
          <IonIcon name="location-outline" size={24} className="text-primary-light" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="t-title block truncate text-base text-cream">
            {address ? address.label || address.city : t(`orders.country${country}`)}
          </span>
          {address ? (
            <span className="t-body mt-0.5 block text-[13px] leading-[18px] text-cream-dim">{formatAddressLine(address, t)}</span>
          ) : null}
        </span>
        <IonIcon name="chevron-forward" size={18} className="shrink-0 text-muted rtl:-scale-x-100" />
      </Link>

      <SectionBand>{t('shell.coDeliveryMethod')}</SectionBand>
      <Link href="/checkout/delivery" className="flex items-center gap-3.5 px-4 py-3.5 active:bg-surface">
        <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[10px] border border-border bg-surface-elevated">
          <IonIcon name={meta.icon} size={24} className="text-primary-light" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="t-title block truncate text-base text-cream">{t(meta.labelKey)}</span>
          <span className="t-body mt-0.5 block text-[13px] leading-[18px] text-cream-dim">
            {interpolate(t('shell.coEstimated'), { days: isolateLTR(transitDays(option, deliveryType)) })}
            {' · '}
            {calcFailed ? (
              <button type="button" onClick={retryQuote} className="text-primary-light">
                {t('shell.checkoutCalcFailed')} · {t('shell.retry')}
              </button>
            ) : deliveryCost === null ? '…' : formatPrice(deliveryCost)}
          </span>
        </span>
        <IonIcon name="chevron-forward" size={18} className="shrink-0 text-muted rtl:-scale-x-100" />
      </Link>

      <SectionBand>{t('shell.checkoutOrderSummary')}</SectionBand>
      <ul className="px-4">
        {items.map((item) => {
          const unit = item.unitPrice !== undefined && item.variantId ? item.unitPrice : undefined;
          const line = unit !== undefined ? roundMoney(unit * item.quantity) : lineTotal(item.product, item.quantity);
          const imageUrl = item.product.thumbnailUrl ?? undefined;
          return (
            <li key={item.id} className="flex items-center gap-3 border-b border-border py-3 last:border-b-0">
              <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-[10px] bg-surface-elevated">
                {imageUrl ? <Image src={imageUrl} alt="" fill sizes="64px" className="object-cover" /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className="t-label line-clamp-2 text-sm leading-[19px] text-cream">
                  <CatalogText text={item.product.name} textLang={item.product.nameLang} />
                  {item.variantLabel ? <span className="text-cream-dim"> · {item.variantLabel}</span> : null}
                </span>
                <span className="t-body mt-0.5 block text-[13px] tabular-nums text-cream-dim">
                  {interpolate(t('shell.productPerUnitLine'), {
                    qty: item.quantity,
                    price: formatCatalogPrice(unit ?? line / item.quantity),
                  })}
                </span>
              </span>
              <span className="t-price shrink-0 text-[15px]">{formatCatalogPrice(line)}</span>
            </li>
          );
        })}
      </ul>

      <div className="px-4 pb-4 pt-3">
        <TotalsRow
          label={t('shell.checkoutSubtotal')}
          value={goodsRub !== null ? formatPrice(goodsRub) : formatCatalogPrice(subtotal)}
        />
        <TotalsRow
          label={t('shell.checkoutDeliveryCost')}
          value={deliveryCost === null ? '…' : formatPrice(deliveryCost)}
        />
        <div className="my-1 border-t border-border" />
        <TotalsRow label={t('shell.coToPay')} value={total === null ? '…' : formatPrice(total)} strong />
        {/* Placing the order is the acceptance of the agency agreement (offer, clause 1.2). */}
        <p className="t-body pt-3 text-xs leading-[18px] text-cream-dim">
          {t('shell.coAgree1')}{' '}
          <Link href="/offer" target="_blank" className="text-primary underline underline-offset-2">
            {t('shell.coAgree2')}
          </Link>
          .
        </p>
      </div>

      <StickyFooter className="md:px-4">
        <PrimaryButton testId="place-order" disabled={!canPlace} busy={isPlacing} onClick={placeOrder}>
          {total === null
            ? t('shell.checkoutPlaceOrder')
            : interpolate(t('shell.coPay'), { total: formatPrice(total) })}
        </PrimaryButton>
      </StickyFooter>
    </CheckoutStep>
  );
}
