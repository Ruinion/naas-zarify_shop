import { useMemo } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { BottomSheet, SheetDivider, SheetRow } from '@/components/BottomSheet';
import { COLORS, FONTS, PERSIAN_FONT } from '@/lib/config';
import { currencyName } from '@/lib/currencyNames';
import { SUPPORTED_LANGUAGES, setAppLanguage, type AppLanguage } from '@/lib/i18n';
import { tracking } from '@/lib/rtl';
import {
  CURRENCY_FLAGS,
  PRIMARY_CURRENCY_ORDER,
  currencySymbol,
  useCurrencyStore,
  type CurrencyRate,
} from '@/store/currency';

interface SelectorSheetProps {
  visible: boolean;
  onClose: () => void;
}

export interface LanguageMeta {
  flag: string;
  /** Short code shown in the row's code column. */
  label: string;
  /** Native-script name — deliberately never translated. */
  name: string;
  /**
   * Face for the native-script name when the session font cannot render it:
   * Inter has no Arabic glyphs, so in en/ru/tr sessions "فارسی" would fall
   * back to the OS Arabic font and mismatch the other rows.
   */
  fontFamily?: string;
}

/** Display metadata per supported UI language (the prototype's LOCALES). */
export const LANGUAGE_META: Record<AppLanguage, LanguageMeta> = {
  en: { flag: '🇬🇧', label: 'EN', name: 'English' },
  ru: { flag: '🇷🇺', label: 'RU', name: 'Русский' },
  tr: { flag: '🇹🇷', label: 'TR', name: 'Türkçe' },
  fa: { flag: '🇮🇷', label: 'FA', name: 'فارسی', fontFamily: PERSIAN_FONT },
};

/**
 * i18next can report a regional tag ("en-US") when the device locale set
 * it; the selector only distinguishes base languages.
 */
export function resolveAppLanguage(language: string | undefined): AppLanguage {
  const base = (language ?? '').split('-')[0];
  return (SUPPORTED_LANGUAGES as readonly string[]).includes(base) ? (base as AppLanguage) : 'en';
}

/** Payable currencies in the storefront's order, then everything else A→Z. */
export function groupCurrencies(rates: CurrencyRate[]): {
  payable: CurrencyRate[];
  reference: CurrencyRate[];
} {
  const orderIndex = (code: string) => {
    const index = (PRIMARY_CURRENCY_ORDER as readonly string[]).indexOf(code);
    return index === -1 ? PRIMARY_CURRENCY_ORDER.length : index;
  };
  const byCode = (a: CurrencyRate, b: CurrencyRate) => a.code.localeCompare(b.code);
  // filter() yields fresh arrays, so sorting them never touches the store's list.
  const payable = rates
    .filter((rate) => rate.payable)
    .sort((a, b) => orderIndex(a.code) - orderIndex(b.code) || byCode(a, b));
  const reference = rates.filter((rate) => !rate.payable).sort(byCode);
  return { payable, reference };
}

/** Fixed-width flag column so rows with and without a flag stay aligned. */
function Flag({ emoji }: { emoji: string }) {
  return <Text style={styles.flag}>{emoji}</Text>;
}

export function LanguageSheet({ visible, onClose }: SelectorSheetProps) {
  const { t, i18n } = useTranslation();
  const current = resolveAppLanguage(i18n.language);

  const select = (code: AppLanguage) => {
    // Close first: a direction change (Farsi ↔ others) raises a restart
    // prompt, which must not be presented underneath the dismissing sheet.
    onClose();
    setAppLanguage(code).catch(() => {
      // Resource bundles ship inside the app, so the switch itself cannot
      // fail; only the best-effort persistence can, and that is already
      // handled inside setAppLanguage.
    });
  };

  return (
    <BottomSheet visible={visible} title={t('sheet.language')} onClose={onClose}>
      {SUPPORTED_LANGUAGES.map((code) => {
        const meta = LANGUAGE_META[code];
        return (
          <SheetRow
            key={code}
            leading={<Flag emoji={meta.flag} />}
            code={meta.label}
            name={meta.name}
            nameFontFamily={meta.fontFamily}
            selected={code === current}
            onPress={() => select(code)}
          />
        );
      })}
    </BottomSheet>
  );
}

export function CurrencySheet({ visible, onClose }: SelectorSheetProps) {
  const { t, i18n } = useTranslation();
  // Re-reads on every language change because useTranslation re-renders here.
  const language = resolveAppLanguage(i18n.language);
  const selectedCode = useCurrencyStore((s) => s.code);
  const rates = useCurrencyStore((s) => s.rates);
  const setCode = useCurrencyStore((s) => s.setCode);
  const { payable, reference } = useMemo(() => groupCurrencies(rates), [rates]);

  const select = (code: string) => {
    setCode(code);
    onClose();
  };

  const renderRow = (rate: CurrencyRate) => (
    <SheetRow
      key={rate.code}
      leading={<Flag emoji={CURRENCY_FLAGS[rate.code] ?? ''} />}
      code={rate.code}
      // The API forwards the CBR feed's Russian name; the UI language decides
      // what is shown. That name is only the fallback for a code the table
      // misses, and only in the Russian UI — elsewhere the row shows the code.
      name={currencyName(rate.code, language, rate.name)}
      // Between picking Farsi and the restart that swaps the app face, the
      // session still runs Inter, which has no Arabic glyphs. After the
      // restart this is the same Vazirmatn regular FONTS already uses.
      nameFontFamily={language === 'fa' ? PERSIAN_FONT : undefined}
      trailing={currencySymbol(rate.code)}
      selected={rate.code === selectedCode}
      onPress={() => select(rate.code)}
    />
  );

  return (
    <BottomSheet visible={visible} title={t('sheet.currency')} onClose={onClose}>
      {payable.length > 0 ? <Text style={styles.caption}>{t('sheet.payable')}</Text> : null}
      {payable.map(renderRow)}
      {reference.length > 0 ? (
        <>
          <SheetDivider />
          <Text style={styles.caption}>{t('sheet.reference')}</Text>
          {reference.map(renderRow)}
        </>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flag: { width: 26, fontSize: 20, textAlign: 'center' },
  caption: {
    fontSize: 12,
    fontFamily: FONTS.serifMedium,
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: tracking(0.6),
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 4,
  },
});
