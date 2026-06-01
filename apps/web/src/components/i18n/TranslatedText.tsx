'use client';

import { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { translateText } from '@/lib/translate';

/**
 * Returns `text` auto-translated into the active locale. Russian (the source
 * language of catalog data) is returned as-is. While a translation is in
 * flight the original text is shown, then swapped in when it resolves.
 */
export function useAutoTranslate(text?: string): string {
  const { locale } = useI18n();
  const [value, setValue] = useState(text ?? '');

  useEffect(() => {
    if (!text) {
      setValue('');
      return;
    }
    setValue(text); // show source immediately
    if (locale === 'ru') return;

    let active = true;
    translateText(text, locale).then((t) => {
      if (active) setValue(t);
    });
    return () => {
      active = false;
    };
  }, [text, locale]);

  return value;
}

export function TranslatedText({ text }: { text?: string }) {
  return <>{useAutoTranslate(text)}</>;
}
