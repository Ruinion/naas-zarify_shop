import { blankToNull } from '../../common/i18n/blank';
import type { TargetLang } from '../translations/dto/translation.dto';

/**
 * Machine-fills the missing English, Turkish and Persian names of
 * characteristics and their values from the Russian one.
 *
 * Characteristics keep their translations inline (name / nameRu / nameTr /
 * nameFa, the bare column being English), so the catalog translations module
 * does not cover them. The rules:
 *   - Russian is the source; a row without it is left alone.
 *   - Turkish and Persian are filled only when blank.
 *   - English is filled when blank, or when it is a copy of the Russian
 *     (the fallback the API stores when a manager saves with English empty).
 *   - Every write is conditional on the column still holding what was read,
 *     so an edit made while the job runs is never overwritten.
 *   - A translation that is plainly not one is not written: blank, still
 *     Cyrillic, a word doubled, Persian without Persian script, or Turkish
 *     identical to the English. These are how the self-hosted translator
 *     fails — it goes through English, sometimes passes the English word on
 *     ("Черный" → tr "Black") and stutters on single words ("Размер" → tr
 *     "Boyut Boyutu"). Such a name stays empty for a person to fill.
 */

export type CharacteristicKind = 'characteristic' | 'value';

/** One row as the job sees it, whatever the column names. */
export interface TranslatableRow {
  id: string;
  en: string;
  ru: string | null;
  tr: string | null;
  fa: string | null;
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

const LANGS: readonly TargetLang[] = ['en', 'tr', 'fa'];
const DEFAULT_BATCH_SIZE = 50;
const CYRILLIC = /[Ѐ-ӿ]/;
const PERSIAN_SCRIPT = /[؀-ۿ]/;

export function planRowFills(row: TranslatableRow): PlannedFill[] {
  const source = blankToNull(row.ru);
  if (source === null) return [];

  const en = blankToNull(row.en);
  const enIsCopy = en === source && CYRILLIC.test(en);
  const needs: Record<TargetLang, boolean> = {
    en: en === null || enIsCopy,
    tr: blankToNull(row.tr) === null,
    fa: blankToNull(row.fa) === null,
  };
  return LANGS.filter((lang) => needs[lang]).map((lang) => ({
    id: row.id,
    lang,
    source,
    current: row[lang],
    english: enIsCopy ? null : en,
  }));
}

/** Same word twice in a row, give or take a suffix: "Boyut Boyutu", "siyah siyah", "رنگ رنگی". */
function hasDoubledWord(text: string): boolean {
  const words = text.toLowerCase().split(/\s+/).map((w) => w.replace(/[^\p{L}]/gu, ''));
  return words.some((word, i) => {
    const next = words[i + 1];
    if (next === undefined) return false;
    const n = Math.min(word.length, next.length);
    return n >= 3 && word.slice(0, n) === next.slice(0, n);
  });
}

export function isUsableTranslation(
  lang: TargetLang,
  translated: string | undefined,
  source: string,
  english: string | null,
): translated is string {
  const text = (translated ?? '').trim();
  if (text === '' || text === source || CYRILLIC.test(text) || hasDoubledWord(text)) return false;
  if (lang === 'fa') return PERSIAN_SCRIPT.test(text);
  if (lang === 'tr' && english !== null) return text.toLowerCase() !== english.trim().toLowerCase();
  return true;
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
    planned: { en: 0, tr: 0, fa: 0 },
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
