'use client';

import { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/store/auth';
import { useCartStore } from '@/store/cart';
import { useI18n, LOCALES, type Locale, type CurrencyCode } from '@/lib/i18n';
import { ShoppingCart, User, LogOut, Package } from 'lucide-react';
import { Button } from '@zarify/ui';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { NotificationBell } from '@/components/ui/NotificationBell';

function LangFlag({ countryCode, alt }: { countryCode: string; alt: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://flagcdn.com/24x18/${countryCode}.png`}
      srcSet={`https://flagcdn.com/48x36/${countryCode}.png 2x`}
      width={20}
      height={15}
      alt={alt}
      loading="lazy"
      className="block shrink-0 rounded-[2px] object-cover"
    />
  );
}

function LanguageSelector() {
  const { locale, setLocale } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const current = LOCALES.find((l) => l.code === locale)!;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex min-w-[5rem] items-center gap-2 rounded-lg border border-primary/15 px-3 py-1.5 text-xs font-medium text-cream/70 transition-colors hover:border-primary/30 hover:text-cream"
      >
        <LangFlag countryCode={current.countryCode} alt={current.label} />
        <span>{current.label}</span>
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-1.5 min-w-[7rem] overflow-hidden rounded-lg border border-primary/15 bg-surface shadow-lg shadow-black/30">
          {LOCALES.map((l) => (
            <button
              key={l.code}
              onClick={() => { setLocale(l.code as Locale); setOpen(false); }}
              className={`flex w-full items-center gap-2.5 px-3 py-2 text-xs font-medium transition-colors ${
                locale === l.code
                  ? 'bg-primary/10 text-primary'
                  : 'text-cream/60 hover:bg-cream/5 hover:text-cream'
              }`}
            >
              <LangFlag countryCode={l.countryCode} alt={l.label} />
              <span>{l.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Primary currencies (base RUB + payable) shown at the top of the selector.
const PRIMARY_CURRENCY_ORDER = ['RUB', 'USD', 'CNY', 'TRY'];

function CurrencySelector() {
  const { currency, setCurrency, currencies } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const current = currencies.find((c) => c.code === currency) ?? currencies[0];

  const primary = PRIMARY_CURRENCY_ORDER
    .map((code) => currencies.find((c) => c.code === code))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));
  const decorative = currencies
    .filter((c) => !PRIMARY_CURRENCY_ORDER.includes(c.code))
    .sort((a, b) => a.code.localeCompare(b.code));

  const renderFlag = (countryCode: string, alt: string) => {
    if (!countryCode) {
      return <span className="w-5 shrink-0 text-center text-sm leading-none">🌐</span>;
    }
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`https://flagcdn.com/24x18/${countryCode}.png`}
        srcSet={`https://flagcdn.com/48x36/${countryCode}.png 2x`}
        width={20}
        height={15}
        alt={alt}
        loading="lazy"
        className="block shrink-0 rounded-[2px] object-cover"
      />
    );
  };

  const renderOption = (c: (typeof currencies)[number]) => (
    <button
      key={c.code}
      onClick={() => { setCurrency(c.code as CurrencyCode); setOpen(false); }}
      title={c.name}
      className={`flex w-full items-center gap-2.5 px-3.5 py-2 text-xs font-medium transition-colors ${
        currency === c.code
          ? 'bg-primary/10 text-primary'
          : 'text-cream/60 hover:bg-cream/5 hover:text-cream'
      }`}
    >
      {renderFlag(c.countryCode, c.code)}
      <span className="flex-1 text-left tabular-nums">{c.label}</span>
      <span className="text-sm leading-none text-cream/40">{c.symbol}</span>
    </button>
  );

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex min-w-[7rem] items-center justify-between gap-2 rounded-lg border border-primary/15 px-3 py-1.5 text-xs font-medium text-cream/70 transition-colors hover:border-primary/30 hover:text-cream"
      >
        <span className="flex items-center gap-2">
          {current ? renderFlag(current.countryCode, current.code) : null}
          <span className="tabular-nums">{current?.label}</span>
        </span>
        <span className="text-sm leading-none text-cream/40">{current?.symbol}</span>
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-1.5 max-h-80 min-w-[11rem] overflow-y-auto rounded-lg border border-primary/15 bg-surface shadow-lg shadow-black/30">
          {primary.map(renderOption)}
          {decorative.length > 0 && (
            <div className="my-1 border-t border-primary/10" aria-hidden />
          )}
          {decorative.map(renderOption)}
        </div>
      )}
    </div>
  );
}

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
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="relative block h-9 w-9 overflow-hidden rounded-full ring-1 ring-primary/30">
              <Image
                src="/logo.png"
                alt="Naas-Zarify"
                fill
                sizes="36px"
                priority
                className="object-cover"
              />
            </span>
            <span className="whitespace-nowrap font-display text-xl font-medium tracking-wider text-cream sm:text-2xl">
              Naas-Zarify
            </span>
          </Link>
          <div className="hidden h-5 w-px bg-primary/10 sm:block" />
          <Link
            href="/catalog"
            className={`rounded-md border px-3 py-1 text-sm font-medium transition-colors ${
              pathname?.startsWith('/catalog')
                ? 'border-primary/40 bg-primary/10 text-primary'
                : 'border-primary/15 text-cream/60 hover:border-primary/30 hover:bg-primary/5 hover:text-cream'
            }`}
          >
            {t('nav.catalog')}
          </Link>
        </div>

        <nav className="flex items-center gap-2">
          {/* Cart + Orders */}
          <Link href="/cart">
            <Button variant="ghost" size={cartCount > 0 ? 'sm' : 'icon'} className="gap-1.5">
              {cartCount > 0 && (
                <span className="flex h-5 min-w-[1.25rem] items-center justify-center rounded-full border border-primary/50 px-1 text-[10px] font-bold text-primary">
                  {cartCount}
                </span>
              )}
              <ShoppingCart className="h-5 w-5" />
            </Button>
          </Link>
          {isAuthenticated && (
            <Link href="/orders">
              <Button variant="ghost" size="icon">
                <Package className="h-5 w-5" />
              </Button>
            </Link>
          )}
          <div className="ml-1 hidden h-5 w-px bg-primary/10 sm:block" />
          <CurrencySelector />
          <LanguageSelector />
          <ThemeToggle />

          <div className="hidden h-5 w-px bg-primary/10 sm:block" />
          <NotificationBell authenticated={isAuthenticated} />
          <div className="hidden h-5 w-px bg-primary/10 sm:block" />

          {/* Account — far right */}
          {isAuthenticated ? (
            <>
              <Link href="/profile">
                <Button variant="ghost" size="sm" className="gap-1.5">
                  <User className="h-4 w-4" />
                  <span className="hidden sm:inline">{user?.fullName || user?.email}</span>
                </Button>
              </Link>
              <Button variant="ghost" size="icon" onClick={logout}>
                <LogOut className="h-5 w-5 text-cream/30" />
              </Button>
            </>
          ) : (
            <>
              <Link href="/login">
                <Button size="sm">{t('nav.signIn')}</Button>
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
