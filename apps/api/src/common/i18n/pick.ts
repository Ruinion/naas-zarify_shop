import { SOURCE_LANG, type ContentLang } from '@zarify/shared-types';

/**
 * A catalog row as far as translation is concerned: the source column `F` holds
 * Russian and is never null, and the siblings are nullable translations.
 * `Product` with `F = 'name'` satisfies this, as do the category levels.
 */
export type Translatable<F extends string> = Record<F, string> &
  Partial<Record<`${F}En` | `${F}Tr` | `${F}Fa` | `${F}Es`, string | null>>;

/** Same shape for the keyword arrays, where the source column is a list. */
export type TranslatableList<F extends string> = Record<F, string[]> &
  Partial<Record<`${F}En` | `${F}Tr` | `${F}Fa` | `${F}Es`, string[] | null>>;

export interface PickedText {
  value: string;
  /** The language `value` is actually in — `'ru'` when it fell back. */
  lang: ContentLang;
}

/**
 * Returns the row's text in `lang`, falling back to the Russian source when
 * that language has no translation yet.
 *
 * Exactly two steps: the requested column, then the source. There is no
 * English pivot and no tr→en chain, because a Turkish shopper shown English is
 * no better served than one shown Russian, and a chain makes the language a
 * string actually came back in unpredictable — which is the one thing the
 * caller needs in order to pick a typeface and a text direction.
 */
export function pickText<F extends string>(
  row: Translatable<F>,
  field: F,
  lang: ContentLang,
): PickedText {
  const source = (row as Record<string, unknown>)[field] as string;

  if (lang !== SOURCE_LANG) {
    const translated = (row as Record<string, unknown>)[columnFor(field, lang)];
    if (typeof translated === 'string' && translated.trim() !== '') {
      return { value: translated, lang };
    }
  }

  return { value: source, lang: SOURCE_LANG };
}

/**
 * List counterpart of `pickText` for the keyword arrays. An empty array counts
 * as untranslated, so a product with no translated keywords stays searchable
 * by its Russian ones rather than becoming unreachable.
 */
export function pickList<F extends string>(
  row: TranslatableList<F>,
  field: F,
  lang: ContentLang,
): string[] {
  const source = (row as Record<string, unknown>)[field] as string[];

  if (lang !== SOURCE_LANG) {
    const translated = (row as Record<string, unknown>)[columnFor(field, lang)];
    if (Array.isArray(translated) && translated.length > 0) {
      return translated as string[];
    }
  }

  return source ?? [];
}

/** `('name', 'fa')` → `'nameFa'`. Mirrors the schema's column naming. */
export function columnFor(field: string, lang: ContentLang): string {
  return lang === SOURCE_LANG ? field : `${field}${lang.charAt(0).toUpperCase()}${lang.slice(1)}`;
}
