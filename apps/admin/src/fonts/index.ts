import type { CSSProperties } from 'react';
import localFont from 'next/font/local';
import './fallback.css';

// The admin panel's typeface (Inter, shared with the storefront and the
// mobile app), self-hosted so a build never talks to Google (next/font/google's
// build-time download failed at random and blocked CI and production deploys).
// The woff2 files are Google Fonts' own css2 files for Inter v20, the very
// bytes next/font/google used to fetch (variable wght 100–900, one file per
// Google subset); OFL-Inter.txt is the licence. The storefront keeps its own
// copy in apps/web/src/fonts.
//
// Google serves every subset as a separate @font-face with a unicode-range,
// so a page downloads only the scripts its text uses. next/font/local applies
// `declarations` to all faces of one call, hence one call per subset. The
// stack lists the subsets in the precedence Google's stylesheet gave them
// (the later @font-face wins overlapping ranges), then the metric-matched
// Arial from fallback.css. `preload` is on for exactly what the old `subsets`
// option preloaded: latin + cyrillic. The weights stay 400–700: lighter or
// heavier requests resolve to 400 / 700 as they did with Google's faces.
//
// To refresh, request
//   https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap
// with a current Chrome user agent and replace the files and ranges below.

const interLatin = localFont({
  src: './inter-latin.woff2',
  weight: '400 700',
  style: 'normal',
  display: 'swap',
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
    },
  ],
});

const interLatinExt = localFont({
  src: './inter-latin-ext.woff2',
  weight: '400 700',
  style: 'normal',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF',
    },
  ],
});

const interVietnamese = localFont({
  src: './inter-vietnamese.woff2',
  weight: '400 700',
  style: 'normal',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB',
    },
  ],
});

const interGreek = localFont({
  src: './inter-greek.woff2',
  weight: '400 700',
  style: 'normal',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value: 'U+0370-0377, U+037A-037F, U+0384-038A, U+038C, U+038E-03A1, U+03A3-03FF',
    },
  ],
});

const interGreekExt = localFont({
  src: './inter-greek-ext.woff2',
  weight: '400 700',
  style: 'normal',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+1F00-1FFF' }],
});

const interCyrillic = localFont({
  src: './inter-cyrillic.woff2',
  weight: '400 700',
  style: 'normal',
  display: 'swap',
  adjustFontFallback: false,
  declarations: [
    { prop: 'unicode-range', value: 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116' },
  ],
});

const interCyrillicExt = localFont({
  src: './inter-cyrillic-ext.woff2',
  weight: '400 700',
  style: 'normal',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value: 'U+0460-052F, U+1C80-1C8A, U+20B4, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F',
    },
  ],
});

const stack = (faces: { style: { fontFamily: string } }[], fallback: string) =>
  [...faces.map((face) => face.style.fontFamily), fallback].join(', ');

/** Declares --font-app on <html>; globals.css and the Antd theme read it. */
export const fontVariables = {
  '--font-app': stack(
    [interLatin, interLatinExt, interVietnamese, interGreek, interGreekExt, interCyrillic, interCyrillicExt],
    "'Inter Fallback'",
  ),
} as CSSProperties;
