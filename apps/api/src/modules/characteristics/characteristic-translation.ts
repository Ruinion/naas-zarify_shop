import { blankToNull } from '../../common/i18n/blank';
import { hasRussianText, isUsableTranslation } from '../../common/i18n/translation-quality';
import type { TargetLang } from '../translations/dto/translation.dto';

/**
 * Machine-fills the missing English, Turkish, Persian and Spanish names of
 * characteristics and their values from the Russian one.
 *
 * Characteristics keep their translations inline (name / nameRu / nameTr /
 * nameFa / nameEs, the bare column being English), so the catalog
 * translations module does not cover them. The rules:
 *   - Russian is the source; a row without it is left alone.
 *   - Turkish, Persian and Spanish are filled only when blank.
 *   - English is filled when blank, or when it is a copy of the Russian
 *     (the fallback the API stores when a manager saves with English empty).
 *   - Every write is conditional on the column still holding what was read,
 *     so an edit made while the job runs is never overwritten.
 *   - A translation that is plainly not one (common/i18n/translation-quality)
 *     is not written; such a name stays empty for a person to fill.
 */

export type CharacteristicKind = 'characteristic' | 'value';

/** One row as the job sees it, whatever the column names. */
export interface TranslatableRow {
  id: string;
  en: string;
  ru: string | null;
  tr: string | null;
  fa: string | null;
  es: string | null;
}

export interface PlannedFill {
  id: string;
  lang: TargetLang;
  source: string;
  /** The column's current raw value; the write only lands if it is unchanged. */
  current: string | null;
  /** The row's English name when it is a real one (not a copy of the Russian). */
  english: string | null;
}

export interface CharacteristicTranslationStore {
  list(kind: CharacteristicKind): Promise<TranslatableRow[]>;
  /** Writes `text` if the column still holds `expected`; false when it moved on. */
  write(
    kind: CharacteristicKind,
    id: string,
    lang: TargetLang,
    expected: string | null,
    text: string,
  ): Promise<boolean>;
}

export interface Translator {
  translate(texts: string[], targetLang: TargetLang): Promise<string[]>;
}

export interface KindReport {
  rows: number;
  planned: Record<TargetLang, number>;
  written: number;
  /** The translator's answer was rejected as not a translation (see the rules above). */
  untranslated: number;
  /** Someone edited the column after it was read. */
  changedMeanwhile: number;
}

export interface FillOptions {
  dryRun: boolean;
  /** Texts per translator call. */
  batchSize?: number;
  log?: (line: string) => void;
}

const LANGS: readonly TargetLang[] = ['en', 'tr', 'fa', 'es'];
const DEFAULT_BATCH_SIZE = 50;
const CYRILLIC = /[Ѐ-ӿ]/;

export function planRowFills(row: TranslatableRow): PlannedFill[] {
  const source = blankToNull(row.ru);
  // A size, number or brand: the English base column already carries it,
  // and every language falls back to that.
  if (source === null || !hasRussianText(source)) return [];

  const en = blankToNull(row.en);
  const enIsCopy = en === source && CYRILLIC.test(en);
  const needs: Record<TargetLang, boolean> = {
    en: en === null || enIsCopy,
    tr: blankToNull(row.tr) === null,
    fa: blankToNull(row.fa) === null,
    es: blankToNull(row.es) === null,
  };
  return LANGS.filter((lang) => needs[lang]).map((lang) => ({
    id: row.id,
    lang,
    source,
    current: row[lang],
    english: enIsCopy ? null : en,
  }));
}

async function fillKind(
  kind: CharacteristicKind,
  store: CharacteristicTranslationStore,
  translator: Translator,
  options: FillOptions,
): Promise<KindReport> {
  const rows = await store.list(kind);
  const fills = rows.flatMap(planRowFills);
  const report: KindReport = {
    rows: rows.length,
    planned: { en: 0, tr: 0, fa: 0, es: 0 },
    written: 0,
    untranslated: 0,
    changedMeanwhile: 0,
  };
  for (const fill of fills) report.planned[fill.lang] += 1;
  if (options.dryRun) {
    for (const f of fills) options.log?.(`  ${kind} ${f.id} ${f.lang} ← ${f.source}`);
    return report;
  }

  const batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE;
  // English goes first (LANGS order): what it produces is what a Turkish
  // answer must differ from for rows whose English is being filled now.
  const englishOf = new Map<string, string>();
  for (const lang of LANGS) {
    const forLang = fills.filter((f) => f.lang === lang);
    for (let start = 0; start < forLang.length; start += batchSize) {
      const batch = forLang.slice(start, start + batchSize);
      const translated = await translator.translate(batch.map((f) => f.source), lang);
      for (const [i, fill] of batch.entries()) {
        const text = translated[i];
        const english = fill.english ?? englishOf.get(fill.id) ?? null;
        if (!isUsableTranslation(lang, text, fill.source, english)) {
          report.untranslated += 1;
          continue;
        }
        if (lang === 'en') englishOf.set(fill.id, text.trim());
        const written = await store.write(kind, fill.id, lang, fill.current, text.trim());
        if (written) report.written += 1;
        else report.changedMeanwhile += 1;
      }
    }
  }
  return report;
}

export async function fillCharacteristicTranslations(
  store: CharacteristicTranslationStore,
  translator: Translator,
  options: FillOptions,
): Promise<Record<CharacteristicKind, KindReport>> {
  return {
    characteristic: await fillKind('characteristic', store, translator, options),
    value: await fillKind('value', store, translator, options),
  };
}
