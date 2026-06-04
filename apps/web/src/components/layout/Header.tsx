'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useAuthStore } from '@/store/auth';
import { useCartStore } from '@/store/cart';
import { useI18n, LOCALES, type Locale, type CurrencyCode } from '@/lib/i18n';
import { ShoppingCart, User, LogOut, Package } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/theme/ThemeToggle';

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
  const { user, isAuthenticated, logout } = useAuthStore();
  const cartCount = useCartStore((s) => s.itemCount());
  const { t } = useI18n();

  return (
    <header className="sticky top-0 z-50 border-b border-primary/10 bg-surface-deep/95 backdrop-blur supports-[backdrop-filter]:bg-surface-deep/80">
      <div className="mx-auto flex h-16 max-w-[95rem] items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-3">
          <span className="font-display text-2xl font-medium tracking-wider text-cream">
            Zarify
          </span>
        </Link>

        <nav className="flex items-center gap-2">
          <Link href="/catalog">
            <Button variant="ghost" size="sm">{t('nav.catalog')}</Button>
          </Link>

          {isAuthenticated ? (
            <>
              <Link href="/cart" className="relative">
                <Button variant="ghost" size="icon">
                  <ShoppingCart className="h-5 w-5" />
                  {cartCount > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-ink">
                      {cartCount > 9 ? '9+' : cartCount}
                    </span>
                  )}
                </Button>
              </Link>
              <Link href="/orders">
                <Button variant="ghost" size="icon">
                  <Package className="h-5 w-5" />
                </Button>
              </Link>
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
              <Link href="/cart" className="relative">
                <Button variant="ghost" size="icon">
                  <ShoppingCart className="h-5 w-5" />
                  {cartCount > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-ink">
                      {cartCount > 9 ? '9+' : cartCount}
                    </span>
                  )}
                </Button>
              </Link>
              <Link href="/login">
                <Button size="sm">{t('nav.signIn')}</Button>
              </Link>
            </>
          )}

          <div className="ml-1 hidden h-5 w-px bg-primary/10 sm:block" />
          <ThemeToggle />
          <CurrencySelector />
          <LanguageSelector />
        </nav>
      </div>
    </header>
  );
}
