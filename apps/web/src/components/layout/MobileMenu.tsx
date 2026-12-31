'use client';

import { useEffect, useId, useRef, useState, type ElementType, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ChevronDown,
  ChevronRight,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  Package,
  Sun,
  User,
  X,
} from 'lucide-react';
import { Button } from '@zarify/ui';
import { useAuthStore } from '@/store/auth';
import { useI18n, LOCALES, type CurrencyOption, type Locale } from '@/lib/i18n';
import { useTheme, type Theme } from '@/components/theme/useTheme';
import { Flag, splitCurrencies } from './LocaleControls';

// Tailwind's `lg` breakpoint: from here up the full header shows these
// controls inline and this menu is hidden.
const LG_QUERY = '(min-width: 1024px)';

interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon: ReactNode;
}

interface SegmentedProps<T extends string> {
  labelledBy: string;
  value: T;
  options: SegmentOption<T>[];
  onChange: (value: T) => void;
}

function Segmented<T extends string>({ labelledBy, value, options, onChange }: SegmentedProps<T>) {
  return (
    <div role="group" aria-labelledby={labelledBy} className="flex gap-1 rounded-lg border border-primary/15 p-1">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={`flex h-9 min-w-0 flex-1 items-center justify-center gap-2 rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
              active ? 'bg-primary/15 text-primary' : 'text-cream/60 hover:bg-cream/5 hover:text-cream'
            }`}
          >
            {o.icon}
            <span className="truncate">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function currencyText(c: CurrencyOption): string {
  return c.symbol === c.code ? c.code : `${c.code}  ${c.symbol}`;
}

/**
 * Native picker: on phones it opens the OS wheel / sheet, which suits a long
 * list. 16 px text, or iOS Safari zooms the page when it takes focus.
 */
function CurrencySelect({ labelledBy }: { labelledBy: string }) {
  const { currency, setCurrency, currencies, t } = useI18n();
  const current = currencies.find((c) => c.code === currency) ?? currencies[0];
  const { primary, decorative } = splitCurrencies(currencies);

  return (
    <div className="relative">
      {current && (
        <span className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2">
          <Flag countryCode={current.countryCode} alt="" />
        </span>
      )}
      <select
        aria-labelledby={labelledBy}
        value={currency}
        onChange={(e) => setCurrency(e.target.value)}
        className="h-11 w-full appearance-none rounded-lg border border-primary/15 bg-surface-deep pe-10 ps-11 text-base font-medium tabular-nums text-cream transition-colors hover:border-primary/30 focus-visible:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
      >
        <optgroup label={t('nav.currencyPayable')}>
          {primary.map((c) => (
            <option key={c.code} value={c.code}>{currencyText(c)}</option>
          ))}
        </optgroup>
        {decorative.length > 0 && (
          <optgroup label={t('nav.currencyReference')}>
            {decorative.map((c) => (
              <option key={c.code} value={c.code}>{currencyText(c)}</option>
            ))}
          </optgroup>
        )}
      </select>
      <ChevronDown className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cream/40" />
    </div>
  );
}

interface MenuLinkProps {
  href: string;
  icon: ElementType;
  label: string;
  hint?: string;
  active?: boolean;
  onNavigate: () => void;
}

function MenuLink({ href, icon: Icon, label, hint, active, onNavigate }: MenuLinkProps) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={`flex min-h-12 items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-cream/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
        active ? 'text-primary' : 'text-cream'
      }`}
    >
      <Icon className={`h-5 w-5 shrink-0 ${active ? 'text-primary' : 'text-primary/70'}`} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium leading-tight">{label}</span>
        {/* The only hint is the buyer's name or email: hidden from Metrica's session recordings. */}
        {hint && <span className="ym-hide-content mt-0.5 block truncate text-xs text-cream/40">{hint}</span>}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-cream/30 rtl:rotate-180" />
    </Link>
  );
}

/**
 * Compact header menu (below `lg`): the catalog and account links plus the
 * currency, language and theme settings that sit inline in the desktop header.
 * A disclosure panel under the sticky header — a full-width sheet on phones,
 * a card at the end edge on tablets — so the cart and the account button stay
 * reachable while it is open.
 */
export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const { user, isAuthenticated, logout } = useAuthStore();
  const { t, locale, setLocale } = useI18n();
  const [theme, setTheme] = useTheme();
  const baseId = useId();
  const panelId = `${baseId}-panel`;

  const close = () => setOpen(false);
  // For closes that unmount the focused control without navigating away.
  const closeAndRefocus = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  // Back/forward navigation closes the menu too.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    // Taps on the rest of the header (logo, cart, bell) close the menu and
    // still do their own thing. Taps on the dimmed page are handled by the
    // backdrop's onClick, so they don't fall through to the page.
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    // Rotating to a width where the full header shows hides this menu, so
    // it must not stay open (and keep the page scroll-locked) unseen.
    const wide = window.matchMedia(LG_QUERY);
    const onWide = () => {
      if (wide.matches) setOpen(false);
    };

    // The page behind the backdrop is out of reach for taps; make it out of
    // reach for Tab and screen readers too. The header itself stays live, and
    // so do toasts and Next's route announcer (siblings outside main/footer).
    const page = rootRef.current?.closest('header')?.parentElement;
    const behind = page
      ? Array.from(page.querySelectorAll<HTMLElement>(':scope > main, :scope > footer')).filter(
          (el) => !el.inert,
        )
      : [];

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    behind.forEach((el) => { el.inert = true; });
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    wide.addEventListener('change', onWide);
    return () => {
      document.body.style.overflow = prevOverflow;
      behind.forEach((el) => { el.inert = false; });
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      wide.removeEventListener('change', onWide);
    };
  }, [open]);

  const themeOptions: SegmentOption<Theme>[] = [
    { value: 'dark', label: t('nav.themeDark'), icon: <Moon className="h-4 w-4 shrink-0" /> },
    { value: 'light', label: t('nav.themeLight'), icon: <Sun className="h-4 w-4 shrink-0" /> },
  ];
  const localeOptions: SegmentOption<Locale>[] = LOCALES.map((l) => ({
    value: l.code,
    label: l.label,
    icon: <Flag countryCode={l.countryCode} alt="" />,
  }));
  const captionClass = 'mb-2 block text-[11px] font-semibold uppercase tracking-wider text-cream/40';

  return (
    <div ref={rootRef} className="lg:hidden">
      <Button
        ref={buttonRef}
        variant="ghost"
        size="icon"
        className="h-9 w-9"
        aria-label={t('nav.menu')}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </Button>

      {open && (
        <>
          <div
            aria-hidden
            onClick={closeAndRefocus}
            className="absolute inset-x-0 top-full h-[calc(100dvh-4rem)] bg-black/60"
          />
          <div
            id={panelId}
            className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-b border-primary/15 bg-surface-deep px-4 pb-6 pt-3 shadow-xl shadow-black/40 sm:inset-x-auto sm:end-6 sm:mt-2 sm:max-h-[calc(100dvh-5rem)] sm:w-[22rem] sm:rounded-xl sm:border sm:pb-4"
          >
            <ul className="space-y-0.5">
              <li>
                <MenuLink
                  href="/catalog"
                  icon={LayoutGrid}
                  label={t('nav.catalog')}
                  active={pathname?.startsWith('/catalog')}
                  onNavigate={close}
                />
              </li>
              {isAuthenticated && (
                <>
                  <li>
                    <MenuLink
                      href="/orders"
                      icon={Package}
                      label={t('orders.title')}
                      active={pathname?.startsWith('/orders')}
                      onNavigate={close}
                    />
                  </li>
                  <li>
                    <MenuLink
                      href="/profile"
                      icon={User}
                      label={t('profile.title')}
                      hint={user?.fullName || user?.email}
                      active={pathname?.startsWith('/profile')}
                      onNavigate={close}
                    />
                  </li>
                </>
              )}
            </ul>

            <div className="mt-4 space-y-4 rounded-xl border border-primary/10 bg-surface/50 p-4">
              <div>
                <span id={`${baseId}-currency`} className={captionClass}>{t('nav.currency')}</span>
                <CurrencySelect labelledBy={`${baseId}-currency`} />
              </div>
              <div>
                <span id={`${baseId}-language`} className={captionClass}>{t('nav.language')}</span>
                <Segmented
                  labelledBy={`${baseId}-language`}
                  value={locale}
                  options={localeOptions}
                  onChange={setLocale}
                />
              </div>
              <div>
                <span id={`${baseId}-theme`} className={captionClass}>{t('nav.theme')}</span>
                <Segmented
                  labelledBy={`${baseId}-theme`}
                  value={theme}
                  options={themeOptions}
                  onChange={setTheme}
                />
              </div>
            </div>

            <div className="mt-4">
              {isAuthenticated ? (
                <Button
                  variant="ghost"
                  className="w-full gap-2 border border-primary/10"
                  onClick={() => {
                    closeAndRefocus();
                    logout();
                  }}
                >
                  <LogOut className="h-4 w-4" />
                  {t('profile.signOut')}
                </Button>
              ) : (
                <Button asChild className="w-full">
                  <Link href="/login" onClick={close}>{t('nav.signIn')}</Link>
                </Button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
