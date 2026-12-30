'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LEGAL_OPERATOR, type AccountDeletionFailure, type AccountDeletionProblem } from '@zarify/shared-types';
import { authApi, deleteAccountFailure } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useAuthStore } from '@/store/auth';
import { useFavoritesStore } from '@/store/favorites';
import { toast } from '@/store/toast';
import { FormField } from '@/components/shell/FormField';
import { IonIcon } from '@/components/shell/IonIcon';
import { StackHeader } from '@/components/shell/StackHeader';

const PRIVACY_CONTACT_EMAIL = LEGAL_OPERATOR.email;

const PROBLEM_KEYS: Record<AccountDeletionProblem, string> = {
  wrongPassword: 'deleteAccount.wrongPassword',
  activeOrders: 'deleteAccount.activeOrders',
  staffAccount: 'deleteAccount.staffAccount',
  tooManyAttempts: 'deleteAccount.tooManyAttempts',
  unknown: 'deleteAccount.error',
};

const DELETED_ITEMS = ['deleteAccount.item1', 'deleteAccount.item2', 'deleteAccount.item3'];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="px-[14px] pt-5">
      <h2 className="t-label mb-2 px-1 text-xs uppercase tracking-wider text-cream-dim">{title}</h2>
      <div className="overflow-hidden rounded-2xl border border-border bg-surface">{children}</div>
    </section>
  );
}

/**
 * Deleting one's own account. Also the public "delete your account" address
 * the stores ask for (naas-zarify.shop/account/delete): signed out, it explains
 * what deletion does and how to get it — sign in, or write from the
 * registered email.
 */
export default function DeleteAccountPage() {
  const { t } = useI18n();
  const router = useRouter();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isReady = useAuthStore((s) => s.isReady);
  const logout = useAuthStore((s) => s.logout);
  const [password, setPassword] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [blockingOrders, setBlockingOrders] = useState<string[]>([]);

  const showFailure = ({ problem, orders }: AccountDeletionFailure) => {
    setBlockingOrders(problem === 'activeOrders' ? orders : []);
    toast.error(t(PROBLEM_KEYS[problem]).replace('{{orders}}', orders.join(', ')));
  };

  const deleteAccount = async () => {
    setBusy(true);
    try {
      await authApi.deleteAccount(password);
    } catch (err) {
      showFailure(deleteAccountFailure(err));
      setConfirming(false);
      setBusy(false);
      return;
    }
    setPassword('');
    // Device-only data goes too; the server side is already erased and every
    // session has ended.
    useFavoritesStore.getState().clear();
    logout();
    toast.success(t('deleteAccount.done'));
    router.replace('/login');
  };

  return (
    <div className="flex flex-1 flex-col pb-8 md:mx-auto md:w-full md:max-w-2xl md:px-6 md:py-8">
      <StackHeader title={t('deleteAccount.title')} backHref="/settings" />
      <h1 className="t-hero hidden text-cream md:block">{t('deleteAccount.title')}</h1>

      <div className="mx-[14px] mt-4 flex items-start gap-3 rounded-2xl border border-border bg-error-soft p-4">
        <IonIcon name="warning-outline" size={22} className="shrink-0 text-error" />
        <p className="t-label text-[15px] leading-[21px] text-cream">{t('deleteAccount.intro')}</p>
      </div>

      <Section title={t('deleteAccount.deletedTitle')}>
        <ul>
          {DELETED_ITEMS.map((key) => (
            <li key={key} className="flex min-h-[48px] items-center gap-3 border-b border-border px-4 py-3 last:border-b-0">
              <IonIcon name="trash-outline" size={18} className="shrink-0 text-cream-dim" />
              <span className="t-body text-[15px] text-cream">{t(key)}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t('deleteAccount.keptTitle')}>
        <div className="space-y-2.5 p-4">
          <p className="t-body text-sm leading-5 text-cream-dim">{t('deleteAccount.kept')}</p>
          <p className="t-body text-sm leading-5 text-cream-dim">{t('deleteAccount.ordersNote')}</p>
        </div>
      </Section>

      {!isReady ? null : isAuthenticated ? (
        <form
          className="space-y-3 px-[14px] pt-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (password) setConfirming(true);
          }}
        >
          <FormField
            type="password"
            autoComplete="current-password"
            label={t('deleteAccount.passwordLabel')}
            placeholder="••••••••"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setConfirming(false);
            }}
          />

          {blockingOrders.length > 0 ? (
            <Link
              href="/chat"
              className="t-label inline-flex h-11 items-center gap-2 rounded-xl border border-border px-4 text-[15px] text-primary"
            >
              <IonIcon name="chatbubble-ellipses-outline" size={18} />
              {t('deleteAccount.openChat')}
            </Link>
          ) : null}

          {confirming ? (
            <div role="alertdialog" aria-labelledby="delete-confirm" className="space-y-3 rounded-2xl border border-error/40 bg-surface p-4">
              <p id="delete-confirm" className="t-label text-[15px] text-cream">{t('deleteAccount.confirmTitle')}</p>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  disabled={busy}
                  className="t-label h-12 flex-1 rounded-xl border border-border text-[15px] text-cream"
                >
                  {t('deleteAccount.cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => void deleteAccount()}
                  disabled={busy}
                  aria-busy={busy}
                  className="t-strong flex h-12 flex-1 items-center justify-center rounded-xl bg-error text-[15px] text-cream disabled:opacity-60"
                >
                  {busy
                    ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-cream/30 border-t-cream" />
                    : t('deleteAccount.confirmOk')}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="submit"
              disabled={!password}
              className="t-strong h-[52px] w-full rounded-xl bg-error text-base text-cream disabled:opacity-50"
            >
              {t('deleteAccount.confirmButton')}
            </button>
          )}
        </form>
      ) : (
        <div className="space-y-3 px-[14px] pt-5">
          <p className="t-body text-[15px] text-cream">{t('deleteAccount.signInFirst')}</p>
          <Link
            href="/login"
            className="t-strong inline-flex h-11 items-center rounded-xl bg-primary px-6 text-[15px] text-ink"
          >
            {t('deleteAccount.signIn')}
          </Link>
          <p className="t-body text-sm leading-5 text-cream-dim">{t('deleteAccount.pendingHint')}</p>
          <p className="t-body text-sm leading-5 text-cream-dim">
            {t('deleteAccount.noAccess').split('{{email}}').map((part, i) =>
              i === 0 ? part : (
                <span key={i}>
                  <a href={`mailto:${PRIVACY_CONTACT_EMAIL}`} className="text-primary underline">{PRIVACY_CONTACT_EMAIL}</a>
                  {part}
                </span>
              ),
            )}
          </p>
        </div>
      )}
    </div>
  );
}
