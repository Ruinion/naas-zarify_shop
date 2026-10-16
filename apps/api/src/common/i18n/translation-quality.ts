import type { ContentLang } from './lang';

/**
 * Tells a machine translation that is plainly not one, so a bulk job can
 * leave the column empty for a person instead of writing it.
 *
 * These are how the self-hosted translator fails: it has no direct ru→tr/fa
 * models and goes through English, so it sometimes passes the English on,
 * whole or in part ("Черный" → tr "Black", "Блузки и рубашки" → tr "Blouse ve
 * gömlekler"), stutters on single words ("Размер" → tr "Boyut Boyutu"), hands
 * back the source, or makes Persian up around English words ("Худи и
 * кардиганы" → fa "download the game Hoody and Cardigans"). A false
 * rejection only leaves a gap a person fills; a false acceptance puts
 * nonsense in front of buyers, so the rules lean towards rejecting.
 */

/** Russian is the source and is never a target. */
type TargetLang = Exclude<ContentLang, 'ru'>;

export type TranslationRejection =
  | 'blank'
  | 'unchanged'
  | 'cyrillic'
  | 'doubled-word'
  | 'not-persian'
  | 'latin-in-persian'
  | 'english-echo';

const CYRILLIC = /[Ѐ-ӿ]/;
const PERSIAN_SCRIPT = /[؀-ۿ]/;
const LATIN = /[A-Za-z]/;
/** Shorter words ("ve", "for") are shared by chance; a 4+ letter one is the English carried over. */
const ECHO_WORD_LENGTH = 4;

function longWords(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((w) => w.length >= ECHO_WORD_LENGTH);
}

/** The English, whole or a word of it: "Black", "Blouse ve gömlekler". */
function echoesEnglish(text: string, english: string): boolean {
  if (text.toLowerCase() === english.trim().toLowerCase()) return true;
  const englishWords = new Set(longWords(english));
  return longWords(text).some((w) => englishWords.has(w));
}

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
 * A short name, or running text such as a description. Running text shares
 * words like "modern" or "metal" with its English and carries "LED" or "USB"
 * into Persian, so the word-level rules (Latin in Persian, a word of the
 * English in Turkish) hold only for names.
 */
export type TextKind = 'name' | 'text';

/**
 * Why `translated` is not a usable `lang` translation of `source`, or null
 * when it is. `english` is the row's English text, when there is one: a
 * Turkish answer equal to it, or for a name sharing a word with it, is the
 * pivot passed through.
 */
export function translationRejection(
  lang: TargetLang,
  translated: string | null | undefined,
  source: string,
  english: string | null,
  kind: TextKind = 'name',
): TranslationRejection | null {
  const text = (translated ?? '').trim();
  if (text === '') return 'blank';
  if (text === source.trim()) return 'unchanged';
  if (CYRILLIC.test(text)) return 'cyrillic';
  if (hasDoubledWord(text)) return 'doubled-word';
  if (lang === 'fa' && !PERSIAN_SCRIPT.test(text)) return 'not-persian';
  if (lang === 'fa' && kind === 'name' && LATIN.test(text)) return 'latin-in-persian';
  if (lang === 'tr' && english !== null) {
    const echo =
      kind === 'name'
        ? echoesEnglish(text, english)
        : text.toLowerCase() === english.trim().toLowerCase();
    if (echo) return 'english-echo';
  }
  return null;
}

export function isUsableTranslation(
  lang: TargetLang,
  translated: string | null | undefined,
  source: string,
  english: string | null,
  kind: TextKind = 'name',
): translated is string {
  return translationRejection(lang, translated, source, english, kind) === null;
}
