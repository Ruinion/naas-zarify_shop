import '../helpers/disable-expo-lazy-fetch';
import { CURRENCY_NAMES, currencyName } from '@/lib/currencyNames';
import { CURRENCY_FLAGS, CURRENCY_SYMBOLS } from '@/store/currency';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const CYRILLIC = /[Ѐ-ӿ]/;
const ARABIC_SCRIPT = /[؀-ۿ]/;

/** Codes visible in the reported Farsi screenshot, plus the payable four. */
const REPORTED_CODES = ['USD', 'CNY', 'TRY', 'RUB', 'AED', 'AMD', 'AUD', 'AZN', 'BDT', 'BHD'];

const ALL_CODES = Object.keys(CURRENCY_NAMES);

/** Every UI language that must never be shown the Russian CBR name. */
const NON_RUSSIAN_LANGS = ['en', 'tr', 'fa', 'es'];

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('currencyName', () => {
  it('returns the name in the requested language', () => {
    expect(currencyName('USD', 'en')).toBe('US Dollar');
    expect(currencyName('USD', 'ru')).toBe('Доллар США');
    expect(currencyName('USD', 'tr')).toBe('ABD doları');
    expect(currencyName('USD', 'fa')).toBe('دلار آمریکا');
    expect(currencyName('USD', 'es')).toBe('Dólar estadounidense');
  });

  it('returns a Persian-script name for every currency the report named', () => {
    for (const code of REPORTED_CODES) {
      const name = currencyName(code, 'fa');

      expect(ARABIC_SCRIPT.test(name)).toBe(true);
      expect(CYRILLIC.test(name)).toBe(false);
    }
  });

  it('accepts a regional tag and odd casing for the language', () => {
    expect(currencyName('TRY', 'en-US')).toBe('Turkish Lira');
    expect(currencyName('TRY', 'FA')).toBe(currencyName('TRY', 'fa'));
  });

  it('accepts a lowercase or padded currency code', () => {
    expect(currencyName(' try ', 'en')).toBe('Turkish Lira');
    expect(currencyName('try', 'en')).toBe('Turkish Lira');
  });

  it('falls back to English for a language the table does not carry', () => {
    expect(currencyName('CNY', 'de')).toBe('Chinese Yuan');
    expect(currencyName('CNY', '')).toBe('Chinese Yuan');
  });

  it('localizes RUB without any server-supplied name', () => {
    // The store's offline RUB row carries no name, so this is the path taken
    // before CBR rates load.
    expect(currencyName('RUB', 'fa')).toBe('روبل روسیه');
    expect(currencyName('RUB', 'tr')).toBe('Rus rublesi');
    expect(currencyName('RUB', 'en')).toBe('Russian Ruble');
  });

  it('ignores the server name for a currency it knows', () => {
    expect(currencyName('AED', 'fa', 'Дирхам ОАЭ')).toBe('درهم امارات');
    expect(currencyName('AED', 'en', 'Дирхам ОАЭ')).toBe('UAE Dirham');
  });

  it('returns the code for an unknown currency with no server name', () => {
    expect(currencyName('XYZ', 'fa')).toBe('XYZ');
    expect(currencyName('xyz', 'en')).toBe('XYZ');
    expect(currencyName('XYZ', 'en', '   ')).toBe('XYZ');
  });

  it('uses the server name as the last resort only in the Russian UI', () => {
    // The CBR name is Russian, so it is a sensible last resort for a Russian
    // session and never for any other one.
    expect(currencyName('XYZ', 'ru', 'Неизвестная валюта')).toBe('Неизвестная валюта');
    expect(currencyName('XYZ', 'ru-RU', 'Неизвестная валюта')).toBe('Неизвестная валюта');
  });

  it('shows the bare code, not the Russian server name, for an unknown currency', () => {
    // The reported bug: a code the bundled table misses used to print the
    // Cyrillic feed name whatever the UI language was.
    expect(currencyName('XYZ', 'fa', 'Неизвестная валюта')).toBe('XYZ');
    expect(currencyName('XYZ', 'tr', 'Неизвестная валюта')).toBe('XYZ');
    expect(currencyName('XYZ', 'en', 'Неизвестная валюта')).toBe('XYZ');
    expect(currencyName('XYZ', 'de', 'Неизвестная валюта')).toBe('XYZ');
  });

  it('returns an empty string for an empty code with no server name', () => {
    expect(currencyName('', 'en')).toBe('');
  });
});

describe('CURRENCY_NAMES table', () => {
  it('covers every currency the report named', () => {
    for (const code of REPORTED_CODES) {
      expect(CURRENCY_NAMES[code]).toBeDefined();
    }
  });

  it('carries a non-empty name per currency in each of the five UI languages', () => {
    for (const code of ALL_CODES) {
      const row = CURRENCY_NAMES[code];

      expect(row).toHaveLength(5);
      for (const name of row) {
        expect(name.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('never yields a Russian name outside the Russian UI', () => {
    for (const code of ALL_CODES) {
      for (const lang of NON_RUSSIAN_LANGS) {
        expect(CYRILLIC.test(currencyName(code, lang))).toBe(false);
      }
    }
  });

  it('holds that rule for a code the table is missing', () => {
    // The table is best-effort, so the unknown-code path has to obey the same
    // rule — including when the server hands the row a Cyrillic CBR name.
    for (const lang of NON_RUSSIAN_LANGS) {
      expect(CYRILLIC.test(currencyName('XYZ', lang, 'Неизвестная валюта'))).toBe(false);
    }
  });

  it('writes every Russian name in Cyrillic and every Persian name in Arabic script', () => {
    for (const code of ALL_CODES) {
      expect(CYRILLIC.test(currencyName(code, 'ru'))).toBe(true);
      expect(ARABIC_SCRIPT.test(currencyName(code, 'fa'))).toBe(true);
    }
  });

  it('keys every row by a three-letter uppercase ISO 4217 code', () => {
    for (const code of ALL_CODES) {
      expect(code).toMatch(/^[A-Z]{3}$/);
    }
  });

  it('covers every code the app can already show a symbol or a flag for', () => {
    // Those two maps are the app's own idea of "a currency we render"; a code
    // in either but not here would fall through to the bare ISO code.
    const known = new Set([...Object.keys(CURRENCY_SYMBOLS), ...Object.keys(CURRENCY_FLAGS)]);

    expect([...known].filter((code) => !(code in CURRENCY_NAMES))).toEqual([]);
  });

  it('keeps Latin letters out of the Persian column', () => {
    for (const code of ALL_CODES) {
      expect(currencyName(code, 'fa')).not.toMatch(/[A-Za-z]/);
    }
  });
});
