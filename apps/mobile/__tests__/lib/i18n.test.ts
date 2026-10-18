import '../helpers/disable-expo-lazy-fetch';
import { CONFIG } from '@/lib/config';

// i18n.ts initializes i18next and kicks off the async saved-language load the
// moment it is imported, so every scenario loads a fresh copy of the module
// (and a fresh i18next instance) inside an isolated registry.

type I18nModule = typeof import('@/lib/i18n');

interface AsyncStorageMock {
  getItem: jest.Mock;
  setItem: jest.Mock;
}

interface LoadedI18n {
  mod: I18nModule;
  storage: AsyncStorageMock;
}

const flushPromises = () => new Promise<void>((resolve) => setImmediate(resolve));

function loadI18n(
  options: {
    deviceLanguages?: Array<string | null>;
    savedLanguage?: string | null;
    storageFails?: boolean;
  } = {}
): LoadedI18n {
  const { deviceLanguages = ['en'], savedLanguage = null, storageFails = false } = options;
  let mod!: I18nModule;
  let storage!: AsyncStorageMock;

  jest.isolateModules(() => {
    const localization = require('expo-localization') as { getLocales: jest.Mock };
    localization.getLocales.mockReturnValue(
      deviceLanguages.map((languageCode) => ({ languageCode }))
    );

    storage = require('@react-native-async-storage/async-storage') as AsyncStorageMock;
    if (storageFails) {
      storage.getItem.mockRejectedValueOnce(new Error('storage unavailable'));
    } else {
      storage.getItem.mockResolvedValueOnce(savedLanguage);
    }

    mod = require('@/lib/i18n');
  });

  return { mod, storage };
}

describe('SUPPORTED_LANGUAGES', () => {
  it('lists exactly en, ru, tr, fa and es', () => {
    const { mod } = loadI18n();

    expect(mod.SUPPORTED_LANGUAGES).toEqual(['en', 'ru', 'tr', 'fa', 'es']);
  });
});

describe('bundles', () => {
  /** Every dotted key of a nested bundle, e.g. "auth.login". */
  const keysOf = (node: unknown, prefix = ''): string[] =>
    typeof node === 'object' && node !== null
      ? Object.entries(node).flatMap(([key, value]) => keysOf(value, prefix ? `${prefix}.${key}` : key))
      : [prefix];

  it('gives every language exactly the keys of the English bundle', () => {
    const { mod } = loadI18n();
    const bundle = (lng: string) => mod.default.getResourceBundle(lng, 'translation');
    const english = keysOf(bundle('en')).sort();

    for (const lng of mod.SUPPORTED_LANGUAGES) {
      expect(keysOf(bundle(lng)).sort()).toEqual(english);
    }
  });
});

describe('i18n initialization', () => {
  it('starts with the device language when it is supported', async () => {
    const { mod } = loadI18n({ deviceLanguages: ['ru'] });
    await flushPromises();

    expect(mod.default.language).toBe('ru');
    expect(mod.default.t('auth.login')).toBe('Войти');
  });

  it('starts in Farsi on a Farsi device and serves the Farsi bundle', async () => {
    const { mod } = loadI18n({ deviceLanguages: ['fa'] });
    await flushPromises();

    expect(mod.default.language).toBe('fa');
    expect(mod.default.t('auth.login')).toBe('ورود');
  });

  it('starts in Spanish on a Spanish device and serves the Spanish bundle', async () => {
    const { mod } = loadI18n({ deviceLanguages: ['es'] });
    await flushPromises();

    expect(mod.default.language).toBe('es');
    expect(mod.default.t('auth.login')).toBe('Iniciar sesión');
  });

  it('falls back to English when the device language is unsupported', async () => {
    const { mod } = loadI18n({ deviceLanguages: ['de'] });
    await flushPromises();

    expect(mod.default.language).toBe('en');
    expect(mod.default.t('auth.login')).toBe('Login');
  });

  it('falls back to English when no device locale is available', async () => {
    const { mod } = loadI18n({ deviceLanguages: [] });
    await flushPromises();

    expect(mod.default.language).toBe('en');
  });

  it('applies a persisted language choice over the device default', async () => {
    const { mod, storage } = loadI18n({ deviceLanguages: ['en'], savedLanguage: 'tr' });
    await flushPromises();

    expect(storage.getItem).toHaveBeenCalledWith(CONFIG.LANGUAGE_KEY);
    expect(mod.default.language).toBe('tr');
    expect(mod.default.t('auth.login')).toBe('Giriş Yap');
  });

  it('ignores an unsupported persisted language', async () => {
    const { mod } = loadI18n({ deviceLanguages: ['ru'], savedLanguage: 'fr' });
    await flushPromises();

    expect(mod.default.language).toBe('ru');
  });

  it('keeps the device default when reading storage fails', async () => {
    const { mod } = loadI18n({ deviceLanguages: ['tr'], storageFails: true });
    await flushPromises();

    expect(mod.default.language).toBe('tr');
  });
});

describe('setAppLanguage', () => {
  it('switches the active language immediately', async () => {
    const { mod } = loadI18n({ deviceLanguages: ['en'] });
    await flushPromises();

    await mod.setAppLanguage('ru');

    expect(mod.default.language).toBe('ru');
    expect(mod.default.t('common.cancel')).toBe('Отмена');
  });

  it('persists the chosen language for future launches', async () => {
    const { mod, storage } = loadI18n({ deviceLanguages: ['en'] });
    await flushPromises();

    await mod.setAppLanguage('tr');
    await flushPromises();

    expect(storage.setItem).toHaveBeenCalledWith(CONFIG.LANGUAGE_KEY, 'tr');
  });

  it('still switches the language when persisting fails', async () => {
    const { mod, storage } = loadI18n({ deviceLanguages: ['en'] });
    await flushPromises();
    storage.setItem.mockRejectedValueOnce(new Error('disk full'));

    await mod.setAppLanguage('ru');
    await flushPromises();

    expect(mod.default.language).toBe('ru');
  });
});
