'use client';

import { useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/store/auth';
import { useCartStore } from '@/store/cart';
import { useI18n } from '@/lib/i18n';
import { ShoppingCart, User, LogOut, Package } from 'lucide-react';
import { Button } from '@zarify/ui';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { NotificationBell } from '@/components/ui/NotificationBell';
import { CurrencySelector, LanguageSelector } from './LocaleControls';
import { MobileMenu } from './MobileMenu';

// Below `lg` the bar keeps only the brand, cart, notifications (signed in),
// the account button and MobileMenu; the catalog link, orders, sign-out and
// the currency / language / theme controls move into the menu. The full row
// needs ~800 px for a guest and more once signed in, so it starts at `lg`.
// Below `sm` the account button turns into an icon and the `max-sm:`
// overrides squeeze the buttons to 36 px so the row fits a 360 px phone.

export function Header() {
  const pathname = usePathname();
  const { user, isAuthenticated, logout, loadUser } = useAuthStore();
  const cartCount = useCartStore((s) => s.itemCount());
  const syncWithServer = useCartStore((s) => s.syncWithServer);
  const { t, locale } = useI18n();

  // Hydrate auth state from localStorage tokens on every page/tab load.
  // Tokens are stored in localStorage (shared across same-origin tabs),
  // but the Zustand store is in-memory — so new tabs always start blank
  // until loadUser() re-validates the saved token and restores the session.
  useEffect(() => {
    loadUser();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Once auth is confirmed, sync the server-side cart into the local store.
  // Cart lines carry product names the API resolves per request, so a locale
  // switch re-syncs them too.
  useEffect(() => {
    if (isAuthenticated) {
      syncWithServer();
    }
  }, [isAuthenticated, syncWithServer, locale]);

  return (
    <header className="sticky top-0 z-50 border-b border-primary/10 bg-surface-deep/95 backdrop-blur supports-[backdrop-filter]:bg-surface-deep/80">
      <div className="mx-auto flex h-16 max-w-[95rem] items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Below 360 px the wordmark truncates instead of pushing the page sideways. */}
        <div className="flex items-center gap-3 max-sm:min-w-0">
          <Link href="/" className="flex items-center gap-2.5 max-sm:min-w-0">
            <span className="relative block h-9 w-9 shrink-0 overflow-hidden rounded-full ring-1 ring-primary/30">
              <Image
                src="/logo.png"
                alt="Naas-Zarify"
                fill
                sizes="36px"
                priority
                className="object-cover"
              />
            </span>
            <span className="whitespace-nowrap font-display text-xl font-medium tracking-wider text-cream max-sm:truncate sm:text-2xl">
              Naas-Zarify
            </span>
          </Link>
          <div className="hidden h-5 w-px bg-primary/10 lg:block" />
          <Link
            href="/catalog"
            className={`hidden rounded-md border px-3 py-1 text-sm font-medium transition-colors lg:block ${
              pathname?.startsWith('/catalog')
                ? 'border-primary/40 bg-primary/10 text-primary'
                : 'border-primary/15 text-cream/60 hover:border-primary/30 hover:bg-primary/5 hover:text-cream'
            }`}
          >
            {t('nav.catalog')}
          </Link>
        </div>

        <nav className="flex shrink-0 items-center sm:gap-2">
          {/* Cart + Orders */}
          <Button
            asChild
            variant="ghost"
            size={cartCount > 0 ? 'sm' : 'icon'}
            className="relative gap-1.5 max-sm:h-9 max-sm:w-9 max-sm:px-0"
          >
            <Link
              href="/cart"
              aria-label={cartCount > 0 ? `${t('cart.title')} (${cartCount})` : t('cart.title')}
            >
              {cartCount > 0 && (
                // Inline before the icon from sm up; a corner badge on phones.
                <span className="flex h-5 min-w-[1.25rem] items-center justify-center rounded-full border border-primary/50 px-1 text-[10px] font-bold text-primary max-sm:absolute max-sm:-end-1 max-sm:-top-1 max-sm:h-4 max-sm:min-w-4 max-sm:bg-surface-deep">
                  {cartCount}
                </span>
              )}
              <ShoppingCart className="h-5 w-5" />
            </Link>
          </Button>
          {isAuthenticated && (
            <Button asChild variant="ghost" size="icon" className="hidden lg:inline-flex">
              <Link href="/orders" aria-label={t('orders.title')}>
                <Package className="h-5 w-5" />
              </Link>
            </Button>
          )}
          <div className="ml-1 hidden h-5 w-px bg-primary/10 lg:block" />
          <div className="hidden items-center gap-2 lg:flex">
            <CurrencySelector />
            <LanguageSelector />
            <ThemeToggle />
          </div>

          <div className="hidden h-5 w-px bg-primary/10 lg:block" />
          {/* A guest's bell is always empty, so the compact bar shows it only when signed in. */}
          <NotificationBell
            authenticated={isAuthenticated}
            className={isAuthenticated ? undefined : 'hidden lg:block'}
          />
          <div className="hidden h-5 w-px bg-primary/10 lg:block" />

          {/* Account — far right */}
          {isAuthenticated ? (
            <>
              {/* ym-hide-content: the buyer's name never reaches Metrica's session recordings. */}
              <Button asChild variant="ghost" size="sm" className="ym-hide-content gap-1.5 max-sm:w-9 max-sm:px-0">
                <Link href="/profile" title={user?.fullName || user?.email}>
                  <User className="h-4 w-4 max-sm:h-5 max-sm:w-5" />
                  {/* Capped so a long name can't push the row past the viewport;
                      tightest at lg, where the full row first appears. */}
                  <span className="hidden max-w-[8rem] truncate sm:block lg:max-w-[6rem] xl:max-w-[16rem]">
                    {user?.fullName || user?.email}
                  </span>
                  <span className="sr-only sm:hidden">{t('profile.title')}</span>
                </Link>
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={logout}
                aria-label={t('profile.signOut')}
                className="hidden lg:inline-flex"
              >
                <LogOut className="h-5 w-5 text-cream/30" />
              </Button>
            </>
          ) : (
            <>
              <Button asChild size="sm" className="hidden sm:inline-flex">
                <Link href="/login">{t('nav.signIn')}</Link>
              </Button>
              <Button asChild variant="ghost" size="icon" className="h-9 w-9 sm:hidden">
                <Link href="/login" aria-label={t('nav.signIn')}>
                  <User className="h-5 w-5" />
                </Link>
              </Button>
            </>
          )}

          <MobileMenu />
        </nav>
      </div>
    </header>
  );
}
