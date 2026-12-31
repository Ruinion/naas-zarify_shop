'use client';

import { useState } from 'react';
import { LEGAL_OPERATOR, type CancelRegistrationDto, type RegistrationCancelProblem } from '@zarify/shared-types';
import { authApi, cancelRegistrationFailure } from '@/lib/api';
import { interpolate } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { toast } from '@/store/toast';

const PROBLEM_KEYS: Record<RegistrationCancelProblem, string> = {
  wrongCredentials: 'auth.loginError',
  alreadyApproved: 'auth.cancelNotAllowed',
  activeOrders: 'auth.cancelActiveOrders',
  tooManyAttempts: 'auth.cancelTooMany',
  unknown: 'deleteAccount.error',
};

interface CancelRegistrationProps {
  /** The email and password the refused login has just proved. */
  credentials: CancelRegistrationDto;
  /** A rejected applicant has nothing left to cancel, only data to delete. */
  rejected: boolean;
  onCancelled: () => void;
}

/**
 * Lets an applicant who is not approved withdraw the registration, which
 * deletes the account: they cannot sign in, so /account/delete is out of their
 * reach.
 */
export function CancelRegistration({ credentials, rejected, onCancelled }: CancelRegistrationProps) {
  const { t } = useI18n();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const cancel = async () => {
    setBusy(true);
    try {
      await authApi.cancelRegistration(credentials);
    } catch (err) {
      const { problem, orders } = cancelRegistrationFailure(err);
      toast.error(interpolate(t(PROBLEM_KEYS[problem]), { orders: orders.join(', '), email: LEGAL_OPERATOR.email }));
      setBusy(false);
      setConfirming(false);
      return;
    }
    toast.success(t('auth.cancelDone'));
    onCancelled();
  };

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="font-semibold underline underline-offset-2 hover:text-primary"
      >
        {t(rejected ? 'auth.deleteMyData' : 'auth.cancelRegistration')}
      </button>
    );
  }

  return (
    <div role="alertdialog" aria-labelledby="cancel-title" aria-describedby="cancel-body" className="space-y-3 pt-1">
      <p id="cancel-title" className="font-semibold text-cream">{t('auth.cancelTitle')}</p>
      <p id="cancel-body" className="text-cream-dim">{t('auth.cancelBody')}</p>
      <div className="flex gap-2.5">
        <button
          type="button"
          onClick={() => setConfirming(false)}
          disabled={busy}
          className="min-h-11 flex-1 rounded-xl border border-border px-3 text-cream"
        >
          {t('auth.cancelKeep')}
        </button>
        <button
          type="button"
          onClick={() => void cancel()}
          disabled={busy}
          aria-busy={busy}
          className="min-h-11 flex-1 rounded-xl bg-error px-3 font-semibold text-cream disabled:opacity-60"
        >
          {t('auth.cancelConfirm')}
        </button>
      </div>
    </div>
  );
}
