'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useAuthStore } from '@/store/auth';
import { useCartStore } from '@/store/cart';
import { useI18n, LOCALES, CURRENCIES, type Locale, type CurrencyCode } from '@/lib/i18n';
import { ShoppingCart, User, LogOut, Package } from 'lucide-react';
import { Button } from '@/components/ui/button';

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
        className="flex items-center gap-1.5 rounded-lg border border-primary/15 px-2 py-1.5 text-xs font-medium text-cream/70 transition-colors hover:border-primary/30 hover:text-cream"
      >
        <span className="text-sm leading-none">{current.flag}</span>
        <span>{current.label}</span>
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-1.5 min-w-[7rem] overflow-hidden rounded-lg border border-primary/15 bg-surface shadow-lg shadow-black/30">
          {LOCALES.map((l) => (
            <button
              key={l.code}
              onClick={() => { setLocale(l.code as Locale); setOpen(false); }}
              className={`flex w-full items-center gap-2 px-3 py-2 text-xs font-medium transition-colors ${
                locale === l.code
                  ? 'bg-primary/10 text-primary'
                  : 'text-cream/60 hover:bg-cream/5 hover:text-cream'
              }`}
            >
              <span className="text-sm leading-none">{l.flag}</span>
              <span>{l.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function CurrencySelector() {
  const { currency, setCurrency } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const current = CURRENCIES.find((c) => c.code === currency)!;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 rounded-lg border border-primary/15 px-2 py-1.5 text-xs font-medium text-cream/70 transition-colors hover:border-primary/30 hover:text-cream"
      >
        <span className="text-sm leading-none">{current.symbol}</span>
        <span>{current.label}</span>
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-1.5 min-w-[7rem] overflow-hidden rounded-lg border border-primary/15 bg-surface shadow-lg shadow-black/30">
          {CURRENCIES.map((c) => (
            <button
              key={c.code}
              onClick={() => { setCurrency(c.code as CurrencyCode); setOpen(false); }}
              className={`flex w-full items-center gap-2 px-3 py-2 text-xs font-medium transition-colors ${
                currency === c.code
                  ? 'bg-primary/10 text-primary'
                  : 'text-cream/60 hover:bg-cream/5 hover:text-cream'
              }`}
            >
              <span className="text-sm leading-none">{c.symbol}</span>
              <span>{c.label}</span>
            </button>
          ))}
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
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-3">
          <span className="font-display text-2xl font-medium tracking-wider text-cream">
            Zarify
          </span>
          <div className="hidden h-4 w-px bg-primary/25 sm:block" />
          <span className="hidden text-[9px] font-light uppercase tracking-[0.38em] text-primary sm:block">
            {t('nav.tagline')}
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
                    <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-surface-deep">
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
                    <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-surface-deep">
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
          <CurrencySelector />
          <LanguageSelector />
        </nav>
      </div>
    </header>
  );
}
