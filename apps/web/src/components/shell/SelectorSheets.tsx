'use client';

import { useI18n, LOCALES, type CurrencyCode, type Locale } from '@/lib/i18n';
import { currencyName } from '@/lib/currencyNames';
import { Flag, splitCurrencies } from '@/components/layout/LocaleControls';
import { BottomSheet, SheetCaption, SheetDivider, SheetRow } from './BottomSheet';

interface SelectorSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Native-script language names — deliberately never translated. */
export const LANGUAGE_NAMES: Record<Locale, string> = {
  en: 'English',
  ru: 'Русский',
  tr: 'Türkçe',
  fa: 'فارسی',
  es: 'Español',
};

/** Class for a language's native name: the Persian face for "فارسی", nothing otherwise. */
export function languageNameClass(code: Locale): string | undefined {
  return code === 'fa' ? 'font-fa' : undefined;
}

export function LanguageSheet({ open, onOpenChange }: SelectorSheetProps) {
  const { t, locale, setLocale } = useI18n();

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={t('shell.sheetLanguage')}>
      {LOCALES.map((l) => (
        <SheetRow
          key={l.code}
          leading={<Flag countryCode={l.countryCode} alt="" />}
          code={l.label}
          name={LANGUAGE_NAMES[l.code]}
          nameClassName={languageNameClass(l.code)}
          selected={l.code === locale}
          onSelect={() => {
            setLocale(l.code);
            onOpenChange(false);
          }}
        />
      ))}
    </BottomSheet>
  );
}

export function CurrencySheet({ open, onOpenChange }: SelectorSheetProps) {
  const { t, locale, currency, setCurrency, currencies } = useI18n();
  const { primary, decorative } = splitCurrencies(currencies);

  const select = (code: CurrencyCode) => {
    setCurrency(code);
    onOpenChange(false);
  };

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={t('shell.sheetCurrency')}>
      {primary.length > 0 ? <SheetCaption>{t('shell.sheetPayable')}</SheetCaption> : null}
      {primary.map((c) => (
        <SheetRow
          key={c.code}
          leading={<Flag countryCode={c.countryCode} alt="" />}
          code={c.code}
          name={currencyName(c.code, locale, c.name)}
          trailing={c.symbol}
          selected={c.code === currency}
          onSelect={() => select(c.code)}
        />
      ))}
      {decorative.length > 0 ? (
        <>
          <SheetDivider />
          <SheetCaption>{t('shell.sheetReference')}</SheetCaption>
          {decorative.map((c) => (
            <SheetRow
              key={c.code}
              leading={<Flag countryCode={c.countryCode} alt="" />}
              code={c.code}
              name={currencyName(c.code, locale, c.name)}
              trailing={c.symbol}
              selected={c.code === currency}
              onSelect={() => select(c.code)}
            />
          ))}
        </>
      ) : null}
    </BottomSheet>
  );
}
