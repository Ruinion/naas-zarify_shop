'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@zarify/ui';
import { newPasswordProblem, PASSWORD_MIN_LENGTH, type PasswordChangeProblem } from '@zarify/shared-types';
import { METRIKA_ID, grantAnalytics, revokeAnalytics, useAnalyticsConsent } from '@/lib/analytics';
import { authApi, changePasswordFailure } from '@/lib/api';
import { useI18n, LOCALES } from '@/lib/i18n';
import { useAuthStore } from '@/store/auth';
import { toast } from '@/store/toast';
import { useTheme, type Theme } from '@/components/theme/useTheme';
import { Flag, splitCurrencies } from '@/components/layout/LocaleControls';
import { currencyName } from '@/lib/currencyNames';
import { LANGUAGE_NAMES, languageNameClass } from '@/components/shell/SelectorSheets';
import { FormField, PrimaryButton } from '@/components/shell/FormField';
import { IonIcon } from '@/components/shell/IonIcon';
import { StackHeader } from '@/components/shell/StackHeader';

// What to tell the buyer for each reason a new password is refused, whether
// the API refused it or the same check ran here first.
const PASSWORD_PROBLEM_KEYS: Record<PasswordChangeProblem, string> = {
  currentWrong: 'auth.currentPasswordWrong',
  mismatch: 'auth.passwordMismatch',
  tooShort: 'auth.passwordMin',
  weak: 'auth.passwordWeak',
  unknown: 'shell.error',
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="px-[14px] pt-5">
      <h2 className="t-label mb-2 px-1 text-xs uppercase tracking-wider text-cream-dim">{title}</h2>
      <div className="overflow-hidden rounded-2xl border border-border bg-surface">{children}</div>
    </section>
  );
}

interface RadioRowProps {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  leading?: React.ReactNode;
}

function RadioRow({ active, onClick, children, leading }: RadioRowProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className="flex min-h-[52px] w-full items-center gap-3 border-b border-border px-4 py-3 text-start last:border-b-0 active:bg-surface-elevated"
    >
      {leading}
      <span className={cn('t-label min-w-0 flex-1 truncate text-base', active ? 'text-primary-light' : 'text-cream')}>
        {children}
      </span>
      <span
        className={cn(
          'flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border',
          active ? 'border-primary bg-primary' : 'border-border-strong',
        )}
      >
        {active ? <IonIcon name="checkmark" size={14} className="text-ink" /> : null}
      </span>
    </button>
  );
}

/**
 * The app's Settings screen: language radios, security (change password),
 * about — plus the storefront's currency and theme choices (D1: the toggle
 * lives here on phones, the app itself is dark-only).
 */
export default function SettingsPage() {
  const { t, locale, setLocale, currency, setCurrency, currencies } = useI18n();
  const [theme, setTheme] = useTheme();
  const router = useRouter();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const logout = useAuthStore((s) => s.logout);
  const [showPassword, setShowPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const analyticsConsent = useAnalyticsConsent();
  const { primary } = splitCurrencies(currencies);

  const updatePassword = async () => {
    const problem = newPasswordProblem(newPassword, confirmPassword);
    if (problem) {
      toast.warning(t(PASSWORD_PROBLEM_KEYS[problem]));
      return;
    }
    setBusy(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword, confirmPassword });
    } catch (err) {
      toast.error(t(PASSWORD_PROBLEM_KEYS[changePasswordFailure(err)]));
      setBusy(false);
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setBusy(false);
    // The API has ended every session, this one included: sign out now and
    // let the buyer sign back in with the new password.
    logout();
    toast.success(t('auth.passwordChanged'));
    router.replace('/login');
  };

  const themeOptions: { value: Theme; label: string; icon: 'moon-outline' | 'sunny-outline' }[] = [
    { value: 'dark', label: t('nav.themeDark'), icon: 'moon-outline' },
    { value: 'light', label: t('nav.themeLight'), icon: 'sunny-outline' },
  ];

  return (
    <div className="flex flex-1 flex-col pb-8 md:mx-auto md:w-full md:max-w-2xl md:px-6 md:py-8">
      <StackHeader title={t('shell.profileSettings')} backHref="/profile" />
      <h1 className="t-hero hidden text-cream md:block">{t('shell.profileSettings')}</h1>

      <Section title={t('shell.menuLanguage')}>
        {LOCALES.map((l) => (
          <RadioRow
            key={l.code}
            active={l.code === locale}
            onClick={() => setLocale(l.code)}
            leading={<Flag countryCode={l.countryCode} alt="" />}
          >
            <span className={languageNameClass(l.code)}>{LANGUAGE_NAMES[l.code]}</span>
          </RadioRow>
        ))}
      </Section>

      <Section title={t('shell.menuCurrency')}>
        {primary.map((c) => (
          <RadioRow
            key={c.code}
            active={c.code === currency}
            onClick={() => setCurrency(c.code)}
            leading={<Flag countryCode={c.countryCode} alt="" />}
          >
            {c.code} · {currencyName(c.code, locale, c.name)}
          </RadioRow>
        ))}
      </Section>

      <Section title={t('shell.menuTheme')}>
        {themeOptions.map((o) => (
          <RadioRow
            key={o.value}
            active={theme === o.value}
            onClick={() => setTheme(o.value)}
            leading={<IonIcon name={o.icon} size={20} className="text-cream-dim" />}
          >
            {o.label}
          </RadioRow>
        ))}
      </Section>

      {METRIKA_ID ? (
        // Where the cookie banner's answer can be changed (privacy policy §10).
        <Section title={t('cookies.settingsTitle')}>
          <RadioRow
            active={analyticsConsent === 'granted'}
            onClick={grantAnalytics}
            leading={<IonIcon name="eye-outline" size={20} className="text-cream-dim" />}
          >
            {t('cookies.settingsAllow')}
          </RadioRow>
          <RadioRow
            active={analyticsConsent === 'denied'}
            onClick={revokeAnalytics}
            leading={<IonIcon name="eye-off-outline" size={20} className="text-cream-dim" />}
          >
            {t('cookies.settingsDeny')}
          </RadioRow>
        </Section>
      ) : null}

      {isAuthenticated ? (
        <Section title={t('shell.settingsSecurity')}>
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-expanded={showPassword}
            className="flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-start active:bg-surface-elevated"
          >
            <IonIcon name="lock-closed-outline" size={20} className="text-cream-dim" />
            <span className="t-label min-w-0 flex-1 text-base text-cream">{t('auth.password')}</span>
            <IonIcon
              name={showPassword ? 'chevron-down' : 'chevron-forward'}
              size={18}
              className="text-muted rtl:-scale-x-100"
            />
          </button>
          {showPassword ? (
            <form
              className="space-y-3 border-t border-border px-4 pb-4 pt-3"
              onSubmit={(e) => {
                e.preventDefault();
                void updatePassword();
              }}
            >
              <FormField
                type="password"
                autoComplete="current-password"
                label={t('auth.currentPassword')}
                placeholder="••••••••"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
              <FormField
                type="password"
                autoComplete="new-password"
                label={t('auth.newPassword')}
                placeholder={`${PASSWORD_MIN_LENGTH}+`}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <FormField
                type="password"
                autoComplete="new-password"
                label={t('auth.confirmPassword')}
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
              <PrimaryButton
                type="submit"
                busy={busy}
                disabled={!currentPassword || !newPassword || !confirmPassword}
              >
                {t('shell.save')}
              </PrimaryButton>
            </form>
          ) : null}
        </Section>
      ) : null}

      {isAuthenticated ? (
        <Section title={t('deleteAccount.section')}>
          <Link
            href="/account/delete"
            className="flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-start active:bg-surface-elevated"
          >
            <IonIcon name="trash-outline" size={20} className="text-error" />
            <span className="t-label min-w-0 flex-1 text-base text-error">{t('deleteAccount.title')}</span>
            <IonIcon name="chevron-forward" size={18} className="text-muted rtl:-scale-x-100" />
          </Link>
        </Section>
      ) : null}

      <Section title={t('shell.settingsAbout')}>
        <Link
          href="/legal"
          className="flex min-h-[52px] w-full items-center gap-3 border-b border-border px-4 py-3 text-start active:bg-surface-elevated"
        >
          <IonIcon name="shield-checkmark-outline" size={20} className="text-cream-dim" />
          <span className="t-label min-w-0 flex-1 text-base text-cream">{t('legal.title')}</span>
          <IonIcon name="chevron-forward" size={18} className="text-muted rtl:-scale-x-100" />
        </Link>
        <div className="flex min-h-[52px] items-center gap-3 px-4 py-3">
          <IonIcon name="information-circle-outline" size={20} className="text-cream-dim" />
          <span className="t-label min-w-0 flex-1 text-base text-cream">{t('shell.settingsVersion')}</span>
          <span className="t-body text-[15px] text-cream-dim">{process.env.NEXT_PUBLIC_APP_VERSION ?? 'web'}</span>
        </div>
      </Section>
    </div>
  );
}
