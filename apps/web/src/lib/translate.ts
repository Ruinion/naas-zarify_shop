/**
 * On-the-fly translation for dynamic catalog text (category and product names
 * are authored in Russian in the database). Uses the free, key-less MyMemory
 * API with in-memory + localStorage caching, so each phrase is fetched at most
 * once per target language. Falls back to the original text on any failure.
 */

const SOURCE_LANG = 'ru';
const LS_PREFIX = 'zt:';

const memoryCache = new Map<string, string>();

export function isTranslatable(target: string): boolean {
  return Boolean(target) && target !== SOURCE_LANG;
}

export async function translateText(text: string, target: string): Promise<string> {
  const trimmed = text?.trim();
  if (!trimmed || !isTranslatable(target)) return text;

  const key = `${target}:${trimmed}`;

  const inMemory = memoryCache.get(key);
  if (inMemory) return inMemory;

  try {
    const stored = localStorage.getItem(LS_PREFIX + key);
    if (stored) {
      memoryCache.set(key, stored);
      return stored;
    }
  } catch {
    // localStorage unavailable — fall through to network
  }

  try {
    const url =
      'https://api.mymemory.translated.net/get?q=' +
      encodeURIComponent(trimmed) +
      `&langpair=${SOURCE_LANG}|${target}`;
    const res = await fetch(url);
    const data = await res.json();
    const translated: string = data?.responseData?.translatedText || text;

    memoryCache.set(key, translated);
    try {
      localStorage.setItem(LS_PREFIX + key, translated);
    } catch {
      // ignore storage write failures
    }
    return translated;
  } catch {
    return text;
  }
}
