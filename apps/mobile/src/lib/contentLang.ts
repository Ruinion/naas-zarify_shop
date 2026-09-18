import { PERSIAN_FONT } from './config';
import { isRTL, isRTLLanguage, isolateLTR } from './rtl';
import type { ContentLang } from '@/types';

/**
 * Rendering rules for catalog text whose language is not the session's.
 *
 * The API answers in the requested language when it can and falls back to the
 * Russian source when it cannot, reporting which it did (`nameLang`). Either
 * side of that fallback can disagree with the session: a Russian name inside
 * a Persian screen, or a Persian name inside an English one.
 */

/**
 * Keeps a left-to-right string intact inside a right-to-left paragraph.
 *
 * Without the isolate, the bidi algorithm pulls the trailing punctuation and
 * brackets of a Russian fallback name to the wrong end of the line. A no-op
 * in LTR sessions and for Persian text, which already reads with the session.
 */
export function isolateContent(text: string, lang: ContentLang | undefined): string {
  return lang && !isRTLLanguage(lang) ? isolateLTR(text) : text;
}

/**
 * Typeface override for a string the session font cannot draw.
 *
 * The app picks one face at boot (config.ts): Vazirmatn in a Persian session,
 * Inter everywhere else. Inter carries no Arabic glyphs, so a Persian product
 * name in an English session would render in whatever Arabic font the OS
 * ships and clash with every line around it. Undefined means "keep the
 * style's own family", including in Persian sessions, where the scale is
 * already Vazirmatn at the right weight.
 */
export function contentFontFamily(lang: ContentLang | undefined): string | undefined {
  return lang === 'fa' && !isRTL() ? PERSIAN_FONT : undefined;
}
