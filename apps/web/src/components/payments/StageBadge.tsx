'use client';

import type { PaymentStage } from '@zarify/shared-types';
import { useI18n } from '@/lib/i18n';
import { STAGE_BADGE } from '@/lib/payments';

/** Where the order stands money-wise — same pill recipe as the status badges. */
export function StageBadge({ stage, size = 'md' }: { stage: PaymentStage; size?: 'sm' | 'md' }) {
  const { t } = useI18n();
  const sizing = size === 'sm' ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-sm';

  return (
    <span className={`inline-flex shrink-0 items-center rounded-full font-medium ${sizing} ${STAGE_BADGE[stage]}`}>
      {t(`payments.stage.${stage}`)}
    </span>
  );
}
