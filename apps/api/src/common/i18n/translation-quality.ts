import type { ContentLang } from './lang';

/**
 * Tells a machine translation that is plainly not one, so a bulk job can
 * leave the column empty for a person instead of writing it.
 *
 * These are how the self-hosted translator fails: it has no direct ru→tr/fa
 * models and goes through English, so it sometimes passes the English word on
 * ("Черный" → tr "Black"), stutters on single words ("Размер" → tr "Boyut
 * Boyutu"), or hands back the source. A false rejection only leaves a gap a
 * person fills; a false acceptance puts nonsense in front of buyers, so the
 * rules lean towards rejecting.
 */

/** Russian is the source and is never a target. */
type TargetLang = Exclude<ContentLang, 'ru'>;

export type TranslationRejection =
  | 'blank'
  | 'unchanged'
  | 'cyrillic'
  | 'doubled-word'
  | 'not-persian'
  | 'english-echo';

const CYRILLIC = /[Ѐ-ӿ]/;
const PERSIAN_SCRIPT = /[؀-ۿ]/;

/**
 * Same word twice in a row, give or take a suffix: "Boyut Boyutu", "siyah
 * siyah", "رنگ رنگی". The shorter word must cover two thirds of the longer,
 * so a short word that merely starts the next ("for formwork") is not one.
 */
function hasDoubledWord(text: string): boolean {
  const words = text.toLowerCase().split(/\s+/).map((w) => w.replace(/[^\p{L}]/gu, ''));
  return words.some((word, i) => {
    const next = words[i + 1];
    if (next === undefined) return false;
    const shorter = Math.min(word.length, next.length);
    const longer = Math.max(word.length, next.length);
    return shorter >= 3 && shorter * 3 >= longer * 2 && word.slice(0, shorter) === next.slice(0, shorter);
  });
}

/**
 * Why `translated` is not a usable `lang` translation of `source`, or null
 * when it is. `english` is the row's English text, when there is one: a
 * Turkish answer equal to it is the pivot passed through.
 */
export function translationRejection(
  lang: TargetLang,
  translated: string | null | undefined,
  source: string,
  english: string | null,
): TranslationRejection | null {
  const text = (translated ?? '').trim();
  if (text === '') return 'blank';
  if (text === source.trim()) return 'unchanged';
  if (CYRILLIC.test(text)) return 'cyrillic';
  if (hasDoubledWord(text)) return 'doubled-word';
  if (lang === 'fa' && !PERSIAN_SCRIPT.test(text)) return 'not-persian';
  if (lang === 'tr' && english !== null && text.toLowerCase() === english.trim().toLowerCase()) {
    return 'english-echo';
  }
  return null;
}

export function isUsableTranslation(
  lang: TargetLang,
  translated: string | null | undefined,
  source: string,
  english: string | null,
): translated is string {
  return translationRejection(lang, translated, source, english) === null;
}
