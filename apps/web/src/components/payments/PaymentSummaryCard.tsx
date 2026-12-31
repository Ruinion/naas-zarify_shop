'use client';

import Link from 'next/link';
import { CheckCircle } from 'lucide-react';
import type { OrderDetail } from '@zarify/shared-types';
import { useI18n } from '@/lib/i18n';
import { fill, formatRub, isPayable, payCtaKey } from '@/lib/payments';
import { StageBadge } from './StageBadge';

/**
 * The order's money: estimate or final price, the deposit, what arrived and
 * what is due, plus the one action the buyer can take. Amounts are exact RUB —
 * that is what gets charged, whatever display currency the buyer chose.
 */
export function PaymentSummaryCard({ order }: { order: OrderDetail }) {
  const { t } = useI18n();
  const p = order.payment;
  const payable = isPayable(p.stage, p.amountDue);
  const ctaKey = payCtaKey(p.stage);

  return (
    <section
      aria-labelledby="payment-summary-title"
      className="rounded-xl border border-primary/10 bg-surface p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="payment-summary-title" className="font-display text-lg font-medium text-cream">
          {t('payments.title')}
        </h2>
        <StageBadge stage={p.stage} size="sm" />
      </div>

      <dl className="mt-4 space-y-2 text-sm">
        {p.finalTotal !== null ? (
          <>
            <Row label={t('payments.finalDelivery')} value={formatRub(p.finalDeliveryCost ?? 0)} />
            {p.priceAdjustment ? (
              <Row label={t('payments.adjustment')} value={formatRub(p.priceAdjustment)} note={p.adjustmentNote} />
            ) : null}
            <Row label={t('payments.finalTotal')} value={formatRub(p.finalTotal)} strong />
          </>
        ) : (
          <Row label={t('payments.estimatedTotal')} value={formatRub(order.total)} />
        )}
        {p.depositAmount > 0 ? (
          <Row
            label={fill(t('payments.deposit'), { percent: p.depositPercent })}
            value={formatRub(p.depositAmount)}
            done={p.paidAmount >= p.depositAmount}
          />
        ) : null}
        <Row label={t('payments.paid')} value={formatRub(p.paidAmount)} />
        {payable ? <Row label={t('payments.due')} value={formatRub(p.amountDue)} highlight /> : null}
      </dl>

      {p.stage === 'AWAITING_CONFIRMATION' ? (
        <p className="mt-4 text-sm text-cream/50">{t('payments.awaitingConfirmation')}</p>
      ) : null}

      {payable && ctaKey ? (
        <Link
          href={`/orders/${order.id}/pay`}
          className="mt-5 flex h-11 w-full items-center justify-center rounded-lg bg-gradient-to-br from-primary to-gold-light px-5 text-xs font-semibold uppercase tracking-wider text-ink transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {t(ctaKey)} · {formatRub(p.amountDue)}
        </Link>
      ) : null}
    </section>
  );
}

function Row({
  label,
  value,
  note,
  strong,
  highlight,
  done,
}: {
  label: string;
  value: string;
  note?: string | null;
  strong?: boolean;
  highlight?: boolean;
  done?: boolean;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <dt className={`flex items-center gap-1.5 ${strong ? 'font-medium text-cream' : 'text-cream/40'}`}>
          {label}
          {done ? <CheckCircle aria-hidden className="h-3.5 w-3.5 text-success" /> : null}
        </dt>
        <dd
          className={`tabular-nums ${
            highlight ? 'font-semibold text-primary' : strong ? 'font-semibold text-cream' : 'font-medium text-cream'
          }`}
        >
          {value}
        </dd>
      </div>
      {note ? <p className="mt-0.5 text-xs text-cream/50">{note}</p> : null}
    </div>
  );
}
