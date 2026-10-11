'use client';

import { useState } from 'react';
import { cn } from '@zarify/ui';
import api from '@/lib/api';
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

const MIN_PASSWORD_LENGTH = 8;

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
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [showPassword, setShowPassword] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const { primary } = splitCurrencies(currencies);

  const updatePassword = async () => {
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      toast.warning(t('auth.passwordTooShort') === 'auth.passwordTooShort' ? `${MIN_PASSWORD_LENGTH}+` : t('auth.passwordTooShort'));
      return;
    }
    setBusy(true);
    try {
      await api.post('/auth/change-password', { oldPassword, newPassword });
      setOldPassword('');
      setNewPassword('');
      setShowPassword(false);
      toast.success(t('shell.save'));
    } catch {
      toast.error(t('shell.error'));
    } finally {
      setBusy(false);
    }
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
                placeholder="••••••••"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
              />
              <FormField
                type="password"
                autoComplete="new-password"
                placeholder={`${MIN_PASSWORD_LENGTH}+`}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <PrimaryButton type="submit" busy={busy} disabled={!oldPassword || !newPassword}>
                {t('shell.save')}
              </PrimaryButton>
            </form>
          ) : null}
        </Section>
      ) : null}

      <Section title={t('shell.settingsAbout')}>
        <div className="flex min-h-[52px] items-center gap-3 px-4 py-3">
          <IonIcon name="information-circle-outline" size={20} className="text-cream-dim" />
          <span className="t-label min-w-0 flex-1 text-base text-cream">{t('shell.settingsVersion')}</span>
          <span className="t-body text-[15px] text-cream-dim">{process.env.NEXT_PUBLIC_APP_VERSION ?? 'web'}</span>
        </div>
      </Section>
    </div>
  );
}
