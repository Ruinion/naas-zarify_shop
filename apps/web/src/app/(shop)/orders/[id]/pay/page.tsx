'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@zarify/ui';
import {
  ordersApi,
  paymentsApi,
  type BankTransferInstructions,
  type OrderDetail,
  type PaymentMethodOption,
} from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { toast } from '@/store/toast';
import { useI18n } from '@/lib/i18n';
import {
  POLL_BUDGET_MS,
  POLL_INTERVAL_MS,
  attemptOutcome,
  fill,
  formatRub,
  isPayable,
  isPermanentFailure,
  payErrorKey,
  type AttemptOutcome,
} from '@/lib/payments';
import { StageBadge } from '@/components/payments/StageBadge';
import { MethodPicker } from '@/components/payments/MethodPicker';
import { BankTransferPanel } from '@/components/payments/BankTransferPanel';
import {
  PaymentResultPanel,
  type PaymentResultState,
} from '@/components/payments/PaymentResultPanel';
import { StackHeader } from '@/components/shell/StackHeader';

export default function PayPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PayContent />
    </Suspense>
  );
}

/**
 * Pays what the order is waiting for: the deposit, or the balance once a
 * manager fixed the price. Hosted methods leave the site and come back here
 * with `?paymentId=`; bank transfers show the invoice in place.
 */
function PayContent() {
  const { t } = useI18n();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isAuthReady = useAuthStore((s) => s.isReady);

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [methods, setMethods] = useState<PaymentMethodOption[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [instructions, setInstructions] = useState<BankTransferInstructions | null>(null);
  const [result, setResult] = useState<PaymentResultState | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const trackedPaymentId = searchParams.get('paymentId');

  const loadOrder = useCallback(async () => {
    try {
      const fresh = await ordersApi.get(id);
      setOrder(fresh);
      if (isPayable(fresh.payment.stage, fresh.payment.amountDue)) {
        const options = await paymentsApi.methods(id);
        setMethods(options);
        setSelected((current) =>
          current && options.some((m) => m.code === current) ? current : options[0]?.code ?? null,
        );
      } else {
        setMethods([]);
      }
      setLoadFailed(false);
    } catch (error) {
      // Not this buyer's order: back to the list. Anything else is likely a
      // blip — offer a retry instead of throwing them off the page.
      if (isPermanentFailure(error)) {
        router.replace('/orders');
        return;
      }
      setLoadFailed(true);
    }
  }, [id, router]);

  useEffect(() => {
    if (!isAuthReady) return;
    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }
    void loadOrder();
  }, [isAuthReady, isAuthenticated, loadOrder, router]);

  // The back button from a hosted checkout can restore this page from the
  // back-forward cache, pay button still busy and the order as it was.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setSubmitting(false);
      void loadOrder();
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, [loadOrder]);

  // Back from a hosted checkout: ask the server, not the URL, how it went.
  // Transient read errors are retried until the budget runs out.
  useEffect(() => {
    if (!trackedPaymentId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = Date.now() + POLL_BUDGET_MS;
    setResult('checking');

    const settle = (state: PaymentResultState) => {
      setResult(state);
      void loadOrder();
    };
    const poll = async () => {
      let outcome: AttemptOutcome | null = null;
      try {
        outcome = attemptOutcome((await paymentsApi.get(id, trackedPaymentId)).status);
      } catch (error) {
        if (cancelled) return;
        // A missing or foreign attempt will not appear by waiting.
        if (isPermanentFailure(error)) return settle('pending');
      }
      if (cancelled) return;
      if (outcome === 'succeeded' || outcome === 'failed') return settle(outcome);
      if (Date.now() >= deadline) return settle('pending');
      timer = setTimeout(poll, POLL_INTERVAL_MS);
    };
    void poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id, trackedPaymentId, loadOrder]);

  const pay = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      const created = await paymentsApi.create(id, {
        methodCode: selected,
        returnUrl: `${window.location.origin}/orders/${id}/pay`,
      });
      if (created.action.type === 'redirect') {
        window.location.assign(created.action.url);
        return; // keep the button busy while the browser leaves
      }
      if (created.action.type === 'bank_transfer') setInstructions(created.action.instructions);
    } catch (error) {
      toast.error(t(payErrorKey(error)));
      void loadOrder();
    }
    setSubmitting(false);
  };

  const tryAgain = () => {
    setResult(null);
    router.replace(`/orders/${id}/pay`);
  };

  if (!order) {
    return loadFailed ? (
      <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        <LoadError onRetry={() => void loadOrder()} />
      </div>
    ) : (
      <PageSkeleton />
    );
  }

  const p = order.payment;
  const payable = isPayable(p.stage, p.amountDue);
  const choosing = !result && !instructions && payable;

  return (
    <div className="mx-auto w-full max-w-2xl md:px-6 md:py-8">
      {/* Phones: the app's stack header; desktop: the back link below. */}
      <StackHeader title={t('payments.title')} backHref={`/orders/${id}`} />
      <div className="px-4 pb-8 pt-4 md:p-0">
      <Link
        href={`/orders/${id}`}
        className="mb-6 hidden items-center gap-1.5 text-sm text-cream/40 transition-colors hover:text-primary md:inline-flex"
      >
        <ArrowLeft aria-hidden className="h-4 w-4" />
        {t('payments.toOrder')}
      </Link>

      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="t-strong text-xl text-cream md:font-display md:text-2xl md:font-medium">
          <span className="hidden md:inline">{t('payments.title')} · </span>
          {order.orderNumber}
        </h1>
        <StageBadge stage={p.stage} />
      </header>

      <Intro order={order} />

      <div className="mt-6 space-y-6">
        {loadFailed ? <LoadError onRetry={() => void loadOrder()} /> : null}
        {result ? <PaymentResultPanel state={result} /> : null}
        {instructions && !result ? <BankTransferPanel instructions={instructions} /> : null}

        {choosing && methods !== null && methods.length === 0 ? (
          <p className="rounded-xl border border-primary/10 bg-surface p-6 text-sm text-cream/60">
            {t('payments.noMethods')}
          </p>
        ) : null}

        {choosing && methods && methods.length > 0 ? (
          <div className="rounded-xl border border-primary/10 bg-surface p-6">
            <MethodPicker
              legend={t('payments.chooseMethod')}
              methods={methods}
              selected={selected}
              onSelect={setSelected}
              disabled={submitting}
            />
            <p className="mt-5 text-center text-xs text-cream/40">
              {fill(t('payments.chargedInRub'), { amount: formatRub(p.amountDue) })}
            </p>
            <Button className="mt-3 w-full" size="lg" disabled={!selected || submitting} onClick={pay}>
              {fill(t('payments.payAmount'), { amount: formatRub(p.amountDue) })}
            </Button>
            <Link
              href={`/orders/${id}`}
              className="mt-3 block text-center text-sm text-cream/50 transition-colors hover:text-primary"
            >
              {t('payments.payLater')}
            </Link>
          </div>
        ) : null}

        {!choosing ? (
          <div className="flex flex-wrap gap-3">
            {result === 'failed' && payable ? <Button onClick={tryAgain}>{t('payments.tryAgain')}</Button> : null}
            <Button variant="outline" onClick={() => router.push(`/orders/${id}`)}>
              {t('payments.toOrder')}
            </Button>
          </div>
        ) : null}
      </div>
      </div>
    </div>
  );
}

function Intro({ order }: { order: OrderDetail }) {
  const { t } = useI18n();
  const { stage, depositPercent, adjustmentNote } = order.payment;
  const text =
    stage === 'AWAITING_DEPOSIT'
      ? fill(t('payments.depositIntro'), { percent: depositPercent })
      : stage === 'AWAITING_BALANCE'
        ? t('payments.balanceIntro')
        : stage === 'AWAITING_CONFIRMATION'
          ? t('payments.awaitingConfirmation')
          : t('payments.nothingDue');

  return (
    <div className="rounded-xl border border-primary/10 bg-surface p-5">
      <p className="text-sm text-cream/70">{text}</p>
      {stage === 'AWAITING_BALANCE' && adjustmentNote ? (
        <p className="mt-2 text-sm text-cream">{adjustmentNote}</p>
      ) : null}
    </div>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div role="alert" className="rounded-xl border border-error/30 bg-error/5 p-5">
      <p className="text-sm text-cream/80">{t('payments.loadError')}</p>
      <Button className="mt-3" variant="outline" onClick={onRetry}>
        {t('payments.tryAgain')}
      </Button>
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <div className="animate-pulse space-y-6">
        <div className="h-6 w-48 rounded bg-surface-elevated" />
        <div className="h-20 rounded-xl bg-surface-elevated" />
        <div className="h-56 rounded-xl bg-surface-elevated" />
      </div>
    </div>
  );
}
