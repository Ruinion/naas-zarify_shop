import type { CSSProperties } from 'react';
import localFont from 'next/font/local';
import './fallback.css';

// The storefront's typefaces, self-hosted so a build never talks to Google
// (next/font/google's build-time download failed at random and blocked CI and
// production deploys). The woff2 files are Google Fonts' own css2 files for
// Inter v20 and Vazirmatn v16, the very bytes next/font/google used to fetch
// (variable wght 100–900, one file per Google subset). OFL-*.txt are their
// licences.
//
// Google serves every subset as a separate @font-face with a unicode-range,
// so a page downloads only the scripts its text uses. next/font/local applies
// `declarations` to all faces of one call, hence one call per subset. Each
// stack lists the subsets in the precedence Google's stylesheet gave them
// (the later @font-face wins overlapping ranges), then the metric-matched
// Arial from fallback.css. `preload` is on for exactly what the old `subsets`
// option preloaded: Inter latin + cyrillic and Vazirmatn arabic.
//
// To refresh, request e.g.
//   https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap
// with a current Chrome user agent and replace the files and ranges below.

// Inter: the single app-wide typeface (body, headings, prices). The 800 / 900
// cuts are the app's section titles, totals and screen headings (the .t-*
// classes in globals.css).
const interLatin = localFont({
  src: './inter-latin.woff2',
  weight: '400 900',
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
  weight: '400 900',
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
  weight: '400 900',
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
  weight: '400 900',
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
  weight: '400 900',
  style: 'normal',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+1F00-1FFF' }],
});

const interCyrillic = localFont({
  src: './inter-cyrillic.woff2',
  weight: '400 900',
  style: 'normal',
  display: 'swap',
  adjustFontFallback: false,
  declarations: [
    { prop: 'unicode-range', value: 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116' },
  ],
});

const interCyrillicExt = localFont({
  src: './inter-cyrillic-ext.woff2',
  weight: '400 900',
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

// Vazirmatn: the Persian face, a neutral grotesk with Inter's weights and
// Latin digits, so the type scale maps weight for weight (Inter has no
// Arabic-script glyphs). Applied through html[lang="fa"] in globals.css and to
// the "فارسی" rows of the language pickers.
const vazirmatnLatin = localFont({
  src: './vazirmatn-latin.woff2',
  weight: '400 900',
  style: 'normal',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
    },
  ],
});

const vazirmatnLatinExt = localFont({
  src: './vazirmatn-latin-ext.woff2',
  weight: '400 900',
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

const vazirmatnArabic = localFont({
  src: './vazirmatn-arabic.woff2',
  weight: '400 900',
  style: 'normal',
  display: 'swap',
  adjustFontFallback: false,
  declarations: [
    {
      prop: 'unicode-range',
      value:
        'U+0600-06FF, U+0750-077F, U+0870-0891, U+0897-08E1, U+08E3-08FF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FE74, U+FE76-FEFC, U+102E0-102FB, U+10E60-10E7E, U+10EC2-10EC7, U+10EC9-10EEE, U+10EF0-10EFF, U+1EE00-1EE03, U+1EE05-1EE1F, U+1EE21-1EE22, U+1EE24, U+1EE27, U+1EE29-1EE32, U+1EE34-1EE37, U+1EE39, U+1EE3B, U+1EE42, U+1EE47, U+1EE49, U+1EE4B, U+1EE4D-1EE4F, U+1EE51-1EE52, U+1EE54, U+1EE57, U+1EE59, U+1EE5B, U+1EE5D, U+1EE5F, U+1EE61-1EE62, U+1EE64, U+1EE67-1EE6A, U+1EE6C-1EE72, U+1EE74-1EE77, U+1EE79-1EE7C, U+1EE7E, U+1EE80-1EE89, U+1EE8B-1EE9B, U+1EEA1-1EEA3, U+1EEA5-1EEA9, U+1EEAB-1EEBB, U+1EEF0-1EEF1',
    },
  ],
});

const stack = (faces: { style: { fontFamily: string } }[], fallback: string) =>
  [...faces.map((face) => face.style.fontFamily), fallback].join(', ');

/**
 * Declares --font-app (Inter) and --font-fa (Vazirmatn) on <html>; globals.css
 * and tailwind.config.ts read them.
 */
export const fontVariables = {
  '--font-app': stack(
    [interLatin, interLatinExt, interVietnamese, interGreek, interGreekExt, interCyrillic, interCyrillicExt],
    "'Inter Fallback'",
  ),
  '--font-fa': stack([vazirmatnLatin, vazirmatnLatinExt, vazirmatnArabic], "'Vazirmatn Fallback'"),
} as CSSProperties;
