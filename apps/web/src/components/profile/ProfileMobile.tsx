'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cn } from '@zarify/ui';
import { useI18n, LOCALES } from '@/lib/i18n';
import { useAuthStore } from '@/store/auth';
import { useFavoritesStore } from '@/store/favorites';
import { SocialNetworks } from '@/components/contact/SocialNetworks';
import { Flag } from '@/components/layout/LocaleControls';
import { AvatarEditor } from '@/components/profile/AvatarEditor';
import { IonIcon, type IonIconName } from '@/components/shell/IonIcon';
import { ScreenTitle } from '@/components/shell/ScreenTitle';
import { CurrencySheet, LANGUAGE_NAMES, LanguageSheet, languageNameClass } from '@/components/shell/SelectorSheets';
import { ConfirmSheet } from '@/components/shell/ConfirmSheet';

type SheetKind = 'language' | 'currency' | 'logout' | null;

interface MenuRowProps {
  icon: IonIconName;
  label: string;
  /** End-aligned secondary text (current language, favorites count). */
  value?: ReactNode;
  href?: string;
  onClick?: () => void;
  danger?: boolean;
  muted?: boolean;
}

/** One row of a grouped settings card: glyph, label, value, chevron. */
export function MenuRow({ icon, label, value, href, onClick, danger, muted }: MenuRowProps) {
  const interactive = Boolean(href || onClick);
  const tint = danger ? 'text-error' : muted ? 'text-muted' : 'text-cream';
  const content = (
    <>
      <IonIcon name={icon} size={22} className={cn('shrink-0', tint, icon === 'log-out-outline' && 'rtl:-scale-x-100')} />
      <span className={cn('t-label min-w-0 flex-1 truncate text-base', tint)}>{label}</span>
      {value !== undefined ? (
        <span className="t-body max-w-[50%] truncate text-[15px] text-cream-dim">{value}</span>
      ) : null}
      {interactive && !danger ? (
        <IonIcon name="chevron-forward" size={18} className="shrink-0 text-muted rtl:-scale-x-100" />
      ) : null}
    </>
  );
  const className =
    'flex min-h-[54px] w-full items-center gap-3.5 border-b border-border px-4 py-[15px] text-start last:border-b-0 transition-colors';
  if (href) {
    return (
      <Link href={href} className={cn(className, 'active:bg-surface-elevated')}>
        {content}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cn(className, 'active:bg-surface-elevated')}>
        {content}
      </button>
    );
  }
  return <div className={className}>{content}</div>;
}

export function MenuGroup({ children }: { children: ReactNode }) {
  return (
    <div className="mx-[14px] mt-3.5 overflow-hidden rounded-2xl border border-border bg-surface">
      {children}
    </div>
  );
}

/**
 * The app's Profile tab: big title, the user card (initial on a gold disc,
 * name, phone or email, gear), then grouped menu rows for language and
 * currency, the account links, support, version and logout. Guests see the
 * same screen with a sign-in card instead of the account rows.
 */
export function ProfileMobile() {
  const { t, locale, currency, currencies } = useI18n();
  const router = useRouter();
  const { user, isAuthenticated, isReady, logout } = useAuthStore();
  const favoritesCount = useFavoritesStore((s) => s.items.length);
  const [sheet, setSheet] = useState<SheetKind>(null);

  const displayName = user?.fullName || user?.companyName || user?.email || t('shell.profileGuest');
  const initial = displayName.charAt(0).toUpperCase() || '?';
  const contact = user?.phone ?? user?.email ?? null;
  const subline = contact && contact !== displayName ? contact : null;
  const currentLocale = LOCALES.find((l) => l.code === locale) ?? LOCALES[0];
  const currentCurrency = currencies.find((c) => c.code === currency) ?? currencies[0];
  const version = process.env.NEXT_PUBLIC_APP_VERSION ?? 'web';

  const handleLogout = () => {
    logout();
    setSheet(null);
    router.push('/');
  };

  return (
    <div className="flex flex-1 flex-col pb-6">
      <ScreenTitle>{t('shell.tabProfile')}</ScreenTitle>

      <div className="mx-[14px] mt-2 flex items-center gap-3.5 rounded-2xl border border-border bg-surface p-4">
        <AvatarEditor
          avatarUrl={user?.avatarUrl}
          initial={isReady ? initial : '…'}
          size={50}
        />
        <div className="min-w-0 flex-1">
          <p className="t-strong truncate text-[17px] text-cream">{displayName}</p>
          {subline ? <p className="t-body mt-0.5 truncate text-[15px] text-cream-dim">{subline}</p> : null}
        </div>
        <Link
          href="/settings"
          aria-label={t('shell.profileSettings')}
          className="-me-2.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-cream active:bg-surface-elevated"
        >
          <IonIcon name="settings-outline" size={24} />
        </Link>
      </div>

      {!isAuthenticated && isReady ? (
        <div className="mx-[14px] mt-3.5 rounded-2xl border border-primary/[0.32] bg-primary/10 p-4">
          <p className="t-body text-sm text-cream">{t('shell.profileSignIn')}</p>
          <Link
            href="/login"
            className="t-strong mt-3 flex h-11 items-center justify-center rounded-xl bg-primary text-[15px] text-ink"
          >
            {t('nav.signIn')}
          </Link>
        </div>
      ) : null}

      <SocialNetworks />

      <MenuGroup>
        <MenuRow
          icon="globe-outline"
          label={t('shell.menuLanguage')}
          value={
            <span className={cn('inline-flex items-center gap-1.5', languageNameClass(currentLocale.code))}>
              <Flag countryCode={currentLocale.countryCode} alt="" /> {LANGUAGE_NAMES[currentLocale.code]}
            </span>
          }
          onClick={() => setSheet('language')}
        />
        <MenuRow
          icon="cash-outline"
          label={t('shell.menuCurrency')}
          value={
            currentCurrency ? (
              <span className="inline-flex items-center gap-1.5">
                <Flag countryCode={currentCurrency.countryCode} alt="" /> {currentCurrency.code} · {currentCurrency.symbol}
              </span>
            ) : undefined
          }
          onClick={() => setSheet('currency')}
        />
      </MenuGroup>

      <MenuGroup>
        {isAuthenticated ? (
          <MenuRow icon="notifications-outline" label={t('shell.menuNotifications')} href="/orders" />
        ) : null}
        <MenuRow icon="heart-outline" label={t('shell.menuFavorites')} value={String(favoritesCount)} href="/favorites" />
        <MenuRow icon="chatbubbles-outline" label={t('shell.menuChats')} href="/chat" />
        {isAuthenticated ? (
          <>
            <MenuRow icon="cube-outline" label={t('shell.menuOrders')} href="/orders" />
            <MenuRow icon="location-outline" label={t('shell.profileAddresses')} href="/profile/addresses" />
            <MenuRow icon="create-outline" label={t('shell.profileEditProfile')} href="/profile/edit" />
          </>
        ) : null}
      </MenuGroup>

      <MenuGroup>
        <MenuRow icon="chatbubble-ellipses-outline" label={t('shell.menuSupport')} href="/chat" />
        <MenuRow icon="information-circle-outline" label={t('shell.menuVersion')} value={version} muted />
        {isAuthenticated ? (
          <MenuRow icon="log-out-outline" label={t('shell.profileLogout')} onClick={() => setSheet('logout')} danger />
        ) : null}
      </MenuGroup>

      <LanguageSheet open={sheet === 'language'} onOpenChange={(o) => setSheet(o ? 'language' : null)} />
      <CurrencySheet open={sheet === 'currency'} onOpenChange={(o) => setSheet(o ? 'currency' : null)} />
      <ConfirmSheet
        open={sheet === 'logout'}
        onOpenChange={(o) => setSheet(o ? 'logout' : null)}
        title={t('shell.profileLogout')}
        message={t('shell.profileLogoutConfirm')}
        confirmLabel={t('shell.profileLogout')}
        cancelLabel={t('shell.cancel')}
        destructive
        onConfirm={handleLogout}
      />
    </div>
  );
}
