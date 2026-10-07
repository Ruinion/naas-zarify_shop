'use client';

import { Copy } from 'lucide-react';
import type { BankTransferInstructions } from '@zarify/shared-types';
import { useI18n } from '@/lib/i18n';
import { bankTransferRows, formatRub } from '@/lib/payments';
import { toast } from '@/store/toast';

/**
 * The invoice the buyer pays from their bank. Every requisite has a copy
 * button — one mistyped account digit sends the money elsewhere.
 */
export function BankTransferPanel({ instructions }: { instructions: BankTransferInstructions }) {
  const { t } = useI18n();

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t('payments.copied'));
    } catch {
      // Clipboard can be blocked (permissions, insecure origin); the text stays selectable.
    }
  };

  return (
    <section aria-labelledby="bank-transfer-title" className="rounded-xl border border-primary/10 bg-surface p-6">
      <h2 id="bank-transfer-title" className="font-display text-lg font-medium text-cream">
        {t('payments.bankTitle')}
      </h2>
      <p className="mt-1 text-sm text-cream/50">{t('payments.bankHint')}</p>

      <dl className="mt-4 divide-y divide-primary/5">
        <CopyRow
          label={t('payments.bankAmount')}
          value={formatRub(instructions.amount)}
          onCopy={() => copy(instructions.amount.toFixed(2))}
          copyLabel={t('payments.copy')}
          emphasis
        />
        {bankTransferRows(instructions).map((row) => (
          <CopyRow
            key={row.labelKey}
            label={t(row.labelKey)}
            value={row.value}
            onCopy={() => copy(row.value)}
            copyLabel={t('payments.copy')}
          />
        ))}
      </dl>
    </section>
  );
}

function CopyRow({
  label,
  value,
  onCopy,
  copyLabel,
  emphasis,
}: {
  label: string;
  value: string;
  onCopy: () => void;
  copyLabel: string;
  emphasis?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <dt className="text-xs text-cream/40">{label}</dt>
        <dd
          className={`select-all break-words ${
            emphasis ? 'font-display text-lg font-medium text-primary' : 'text-sm text-cream'
          }`}
        >
          {value}
        </dd>
      </div>
      <button
        type="button"
        onClick={onCopy}
        aria-label={`${copyLabel}: ${label}`}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition hover:bg-primary/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      >
        <Copy aria-hidden className="h-4 w-4" />
      </button>
    </div>
  );
}
