import '../helpers/disable-expo-lazy-fetch';
import i18n from 'i18next';
import {
  SUPPORTED_LANGUAGES,
  currentAppLanguage,
  isSupportedLanguage,
  resolveAppLanguage,
} from '@/lib/language';

describe('SUPPORTED_LANGUAGES', () => {
  it('matches the five languages the catalog API resolves', () => {
    expect(SUPPORTED_LANGUAGES).toEqual(['en', 'ru', 'tr', 'fa', 'es']);
  });
});

describe('isSupportedLanguage', () => {
  it('accepts exactly the supported base codes', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      expect(isSupportedLanguage(lang)).toBe(true);
    }
  });

  it('rejects regional tags, unknown codes and empty input', () => {
    for (const code of ['en-US', 'de', '', null, undefined]) {
      expect(isSupportedLanguage(code)).toBe(false);
    }
  });
});

describe('resolveAppLanguage', () => {
  it('drops the region from a regional tag', () => {
    expect(resolveAppLanguage('en-US')).toBe('en');
    expect(resolveAppLanguage('fa-IR')).toBe('fa');
  });

  it('passes a bare supported code through', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      expect(resolveAppLanguage(lang)).toBe(lang);
    }
  });

  it('falls back to English for an unsupported or missing language', () => {
    expect(resolveAppLanguage('de')).toBe('en');
    expect(resolveAppLanguage(undefined)).toBe('en');
    expect(resolveAppLanguage(null)).toBe('en');
  });
});

describe('currentAppLanguage', () => {
  // The module reads the i18next singleton on every call rather than caching:
  // the Accept-Language header and the catalog query keys have to follow a
  // mid-session switch, which is exactly what this asserts.
  it('follows i18next when the language changes', async () => {
    await i18n.init({ lng: 'en', resources: {} });
    expect(currentAppLanguage()).toBe('en');

    await i18n.changeLanguage('tr');
    expect(currentAppLanguage()).toBe('tr');

    await i18n.changeLanguage('fa-IR');
    expect(currentAppLanguage()).toBe('fa');
  });
});
