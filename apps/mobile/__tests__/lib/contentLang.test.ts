import '../helpers/disable-expo-lazy-fetch';
import { I18nManager } from 'react-native';
import { PERSIAN_FONT } from '@/lib/config';
import { contentFontFamily, isolateContent } from '@/lib/contentLang';

// Both helpers branch on the session's reading direction, which react-native
// exposes through I18nManager.getConstants(). contentLang.ts reads it per
// call, so a spy is enough — no isolated module registry needed.
function bootWith(isRTL: boolean): void {
  jest.spyOn(I18nManager, 'getConstants').mockReturnValue({ isRTL, doLeftAndRightSwapInRTL: true });
}

afterEach(() => {
  jest.restoreAllMocks();
});

const ISOLATE_START = '⁦';
const ISOLATE_END = '⁩';

describe('isolateContent', () => {
  it('isolates an untranslated Russian name inside a Persian session', () => {
    bootWith(true);

    expect(isolateContent('Платье (44)', 'ru')).toBe(`${ISOLATE_START}Платье (44)${ISOLATE_END}`);
  });

  it('isolates any left-to-right fallback, not just Russian', () => {
    bootWith(true);

    expect(isolateContent('Dress (44)', 'en')).toContain(ISOLATE_START);
    expect(isolateContent('Elbise (44)', 'tr')).toContain(ISOLATE_START);
  });

  it('leaves Persian text alone in a Persian session', () => {
    bootWith(true);

    expect(isolateContent('پیراهن', 'fa')).toBe('پیراهن');
  });

  it('leaves every language alone in a left-to-right session', () => {
    bootWith(false);

    for (const lang of ['ru', 'en', 'tr', 'fa', 'es'] as const) {
      expect(isolateContent('Dress', lang)).toBe('Dress');
    }
  });

  it('leaves text untouched when the API reported no language', () => {
    bootWith(true);

    expect(isolateContent('Платье', undefined)).toBe('Платье');
  });
});

describe('contentFontFamily', () => {
  it('lends the Persian face to a Persian string in a Latin session', () => {
    bootWith(false);

    expect(contentFontFamily('fa')).toBe(PERSIAN_FONT);
  });

  it('keeps the style-s own family for Latin and Cyrillic strings', () => {
    bootWith(false);

    for (const lang of ['ru', 'en', 'tr'] as const) {
      expect(contentFontFamily(lang)).toBeUndefined();
    }
  });

  it('adds nothing in a Persian session, where the whole scale is already Persian', () => {
    bootWith(true);

    expect(contentFontFamily('fa')).toBeUndefined();
  });

  it('adds nothing when the API reported no language', () => {
    bootWith(false);

    expect(contentFontFamily(undefined)).toBeUndefined();
  });
});
