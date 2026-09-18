import { CONTENT_LANGS, SOURCE_LANG, type ContentLang } from '@zarify/shared-types';

export { CONTENT_LANGS, SOURCE_LANG, type ContentLang };

/**
 * Resolves the language a catalog response should be rendered in.
 *
 * The query parameter wins so a client can override a browser-supplied header
 * (the admin always sends `?lang=ru` to stay source-first, and it is what makes
 * a URL shareable in one language). Otherwise the `Accept-Language` header is
 * used.
 *
 * Only the first tag is read and its region is dropped: `fa-IR` is `fa`. No
 * q-value weighting — every client of this API sends exactly one tag, and
 * honouring weights would mean picking a language no screen asked for. Anything
 * unrecognised resolves to the source language, so a malformed header degrades
 * to today's behaviour rather than to an error.
 */
export function parseLang(header?: string, query?: string): ContentLang {
  return normalize(query) ?? normalize(header) ?? SOURCE_LANG;
}

function normalize(value?: string): ContentLang | undefined {
  const tag = (value ?? '').split(',')[0].split('-')[0].trim().toLowerCase();
  return (CONTENT_LANGS as readonly string[]).includes(tag) ? (tag as ContentLang) : undefined;
}
