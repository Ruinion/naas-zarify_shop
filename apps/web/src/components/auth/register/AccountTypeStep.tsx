'use client';

import { useI18n } from '@/lib/i18n';
import { IonIcon } from '@/components/shell/IonIcon';

export type SignupAccountType = 'INDIVIDUAL' | 'LEGAL';

interface AccountTypeStepProps {
  onSelect: (type: SignupAccountType) => void;
}

/** Personal vs company — same catalog after approval. */
export function AccountTypeStep({ onSelect }: AccountTypeStepProps) {
  const { t } = useI18n();

  return (
    <div className="space-y-3">
      <p className="text-center text-sm text-cream/60">{t('auth.stepTypeTitle')}</p>
      <button
        type="button"
        onClick={() => onSelect('INDIVIDUAL')}
        className="flex w-full items-center gap-3 rounded-lg border border-cream/10 bg-surface-deep px-4 py-3.5 text-start transition hover:border-primary/40"
      >
        <IonIcon name="person-outline" size={22} className="text-primary" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-cream">{t('auth.individual')}</span>
          <span className="block text-xs text-cream/50">{t('auth.individualDesc')}</span>
        </span>
        <IonIcon name="chevron-forward" size={16} className="text-cream/40" />
      </button>
      <button
        type="button"
        onClick={() => onSelect('LEGAL')}
        className="flex w-full items-center gap-3 rounded-lg border border-cream/10 bg-surface-deep px-4 py-3.5 text-start transition hover:border-primary/40"
      >
        <IonIcon name="business-outline" size={22} className="text-primary" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-cream">{t('auth.legal')}</span>
          <span className="block text-xs text-cream/50">{t('auth.legalDesc')}</span>
        </span>
        <IonIcon name="chevron-forward" size={16} className="text-cream/40" />
      </button>
    </div>
  );
}
