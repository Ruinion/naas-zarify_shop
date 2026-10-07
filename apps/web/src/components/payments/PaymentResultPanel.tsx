'use client';

import { CheckCircle, Clock, Loader2, XCircle } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

export type PaymentResultState = 'checking' | 'succeeded' | 'failed' | 'pending';

const LOOK = {
  checking: { Icon: Loader2, tone: 'text-primary animate-spin', title: 'payments.checking', hint: null },
  succeeded: { Icon: CheckCircle, tone: 'text-success', title: 'payments.success', hint: 'payments.successHint' },
  failed: { Icon: XCircle, tone: 'text-error', title: 'payments.failed', hint: 'payments.failedHint' },
  pending: { Icon: Clock, tone: 'text-primary', title: 'payments.pending', hint: 'payments.pendingHint' },
} as const;

/** What happened after the hosted checkout; announced to screen readers. */
export function PaymentResultPanel({ state }: { state: PaymentResultState }) {
  const { t } = useI18n();
  const { Icon, tone, title, hint } = LOOK[state];

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center rounded-xl border border-primary/10 bg-surface px-6 py-10 text-center"
    >
      <Icon aria-hidden className={`mb-3 h-12 w-12 ${tone}`} />
      <h2 className="font-display text-xl font-medium text-cream">{t(title)}</h2>
      {hint ? <p className="mt-2 max-w-md text-sm text-cream/50">{t(hint)}</p> : null}
    </div>
  );
}
