import { existsSync, readFileSync } from 'fs';
import path from 'path';
import { SUPPORTED_LANGUAGES } from '@/lib/language';

// What App Review sees before the app even opens: the permission prompts and
// the declared languages (app.config.js, ios-locales/*.json).
const MOBILE_DIR = path.resolve(__dirname, '../..');
const { expo } = require('../../app.config.js');

const PROMPT_KEYS = [
  'NSCameraUsageDescription',
  'NSFaceIDUsageDescription',
  'NSPhotoLibraryUsageDescription',
];

function pluginOptions(name: string): Record<string, unknown> {
  const entry = expo.plugins.find((p: unknown) => Array.isArray(p) && p[0] === name);
  return entry[1];
}

function prompts(lang: string): Record<string, string> {
  return JSON.parse(readFileSync(path.join(MOBILE_DIR, expo.locales[lang]), 'utf8')).ios;
}

describe('iOS app config', () => {
  it('declares exactly the languages the app speaks', () => {
    expect(pluginOptions('expo-localization').supportedLocales).toEqual({ ios: [...SUPPORTED_LANGUAGES] });
    expect(Object.keys(expo.locales)).toEqual([...SUPPORTED_LANGUAGES]);
  });

  it.each([...SUPPORTED_LANGUAGES])('has every permission prompt in %s', (lang) => {
    const texts = prompts(lang);
    expect(Object.keys(texts).sort()).toEqual(PROMPT_KEYS);
    for (const text of Object.values(texts)) {
      expect(text.trim().length).toBeGreaterThan(20);
      // Expo writes them unescaped into InfoPlist.strings as key = "text";
      expect(text).not.toMatch(/["\\\n]/);
    }
  });

  it('asks for no microphone: the app records neither sound nor video', () => {
    expect(pluginOptions('expo-image-picker').microphonePermission).toBe(false);
  });

  it('ships a 1024 px icon', () => {
    const icon = path.join(MOBILE_DIR, expo.icon);
    expect(existsSync(icon)).toBe(true);
    const png = readFileSync(icon);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1024, 1024]);
  });
});
