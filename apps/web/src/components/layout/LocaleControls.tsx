'use client';

import { useState, useRef, useEffect } from 'react';
import { useI18n, LOCALES, type Locale, type CurrencyCode, type CurrencyOption } from '@/lib/i18n';

/** A small country flag; a globe when the country is unknown (e.g. XDR). */
export function Flag({ countryCode, alt, width = 20 }: { countryCode: string; alt: string; width?: number }) {
  const height = Math.round(width * 0.75);
  if (!countryCode) {
    return <span className="w-5 shrink-0 text-center text-sm leading-none">🌐</span>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://flagcdn.com/24x18/${countryCode}.png`}
      srcSet={`https://flagcdn.com/48x36/${countryCode}.png 2x`}
      width={width}
      height={height}
      alt={alt}
      loading="lazy"
      className="block shrink-0 rounded-[2px] object-cover"
    />
  );
}

// Primary currencies (base RUB + payable) shown at the top of the selector.
const PRIMARY_CURRENCY_ORDER = ['RUB', 'USD', 'CNY', 'TRY'];

/** Payable currencies in a fixed order, then the reference-only ones A–Z. */
export function splitCurrencies(currencies: CurrencyOption[]): {
  primary: CurrencyOption[];
  decorative: CurrencyOption[];
} {
  const primary = PRIMARY_CURRENCY_ORDER
    .map((code) => currencies.find((c) => c.code === code))
    .filter((c): c is CurrencyOption => Boolean(c));
  const decorative = currencies
    .filter((c) => !PRIMARY_CURRENCY_ORDER.includes(c.code))
    .sort((a, b) => a.code.localeCompare(b.code));
  return { primary, decorative };
}

export function LanguageSelector() {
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
        <Flag countryCode={current.countryCode} alt={current.label} />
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
              <Flag countryCode={l.countryCode} alt={l.label} />
              <span>{l.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function CurrencySelector() {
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
  const { primary, decorative } = splitCurrencies(currencies);

  const renderOption = (c: CurrencyOption) => (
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
      <Flag countryCode={c.countryCode} alt={c.code} />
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
          {current ? <Flag countryCode={current.countryCode} alt={current.code} /> : null}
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
