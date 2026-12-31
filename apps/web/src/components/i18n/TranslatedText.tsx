'use client';

import { useEffect, useState } from 'react';
import type { ContentLang } from '@zarify/shared-types';
import { useI18n } from '@/lib/i18n';
import { translateText } from '@/lib/translate';

/**
 * Returns `text` in the active locale, machine-translating it on the fly only
 * when nothing better is available.
 *
 * The API now resolves catalog text server-side and reports which language it
 * actually served in `nameLang` / `descriptionLang`. Pass that as `textLang`:
 *
 *   - `textLang` matches the locale → the server had a stored translation,
 *     which a manager has seen. Show it untouched. Sending it to MyMemory
 *     would post an already-English string for a ru→en round trip.
 *   - `textLang` is `'ru'` in a non-Russian locale → nobody has translated
 *     this row yet, so the on-the-fly pass is still the best on offer.
 *   - `textLang` absent → an older response with no marker; behave as before.
 *
 * So this layer shrinks by itself as the catalogue gets translated, and
 * disappears once coverage is complete.
 */
export function useAutoTranslate(text?: string, textLang?: ContentLang): string {
  const { locale } = useI18n();
  const [value, setValue] = useState(text ?? '');

  useEffect(() => {
    if (!text) {
      setValue('');
      return;
    }
    setValue(text); // show what the server sent immediately
    if (locale === 'ru') return;
    if (textLang !== undefined && textLang !== 'ru') return;

    let active = true;
    translateText(text, locale).then((t) => {
      if (active) setValue(t);
    });
    return () => {
      active = false;
    };
  }, [text, textLang, locale]);

  return value;
}

export function TranslatedText({ text, textLang }: { text?: string; textLang?: ContentLang }) {
  return <>{useAutoTranslate(text, textLang)}</>;
}
