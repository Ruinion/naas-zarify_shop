import i18n from 'i18next';

/**
 * The app's language identity, kept apart from `i18n.ts`.
 *
 * `i18n.ts` carries the 1300-line resource bundles and boots i18next on
 * import (device locale, AsyncStorage, native direction flags). The API
 * client and the query-key builders need nothing but "which language is
 * active right now", so they read it from here instead and stay free of that
 * startup weight. Both modules talk to the same i18next singleton, so the
 * answer is identical either way.
 */

/** UI languages with a full bundle — and exactly the catalog languages the API resolves. */
export const SUPPORTED_LANGUAGES = ['en', 'ru', 'tr', 'fa', 'es'] as const;
export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export function isSupportedLanguage(code: string | null | undefined): code is AppLanguage {
  return !!code && (SUPPORTED_LANGUAGES as readonly string[]).includes(code);
}

/**
 * i18next can report a regional tag ("en-US") when the device locale set it;
 * the app only ever distinguishes base languages.
 */
export function resolveAppLanguage(language: string | null | undefined): AppLanguage {
  const base = (language ?? '').split('-')[0];
  return isSupportedLanguage(base) ? base : 'en';
}

/**
 * Base language i18next is serving at this instant. Call it per use — never
 * hoist the result to module scope — because the user can switch language
 * mid-session and everything derived from it (the `Accept-Language` header,
 * the catalog query keys) has to follow.
 */
export function currentAppLanguage(): AppLanguage {
  return resolveAppLanguage(i18n.language);
}
