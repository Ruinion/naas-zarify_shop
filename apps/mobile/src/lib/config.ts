import { Platform } from 'react-native';
import { isRTL } from './rtl';

// API base URL resolution:
//  - EXPO_PUBLIC_API_URL is inlined at build time (EAS env / .env). Always wins.
//  - In dev without it, fall back to the local API: the Android emulator reaches
//    the host machine via 10.0.2.2, everything else via localhost.
//  - A release build without an explicit URL is a misconfiguration — fail fast
//    with a descriptive error instead of silently talking to localhost.
const envApiUrl = process.env.EXPO_PUBLIC_API_URL;

const devFallbackApiUrl = Platform.select({
  android: 'http://10.0.2.2:3000',
  default: 'http://localhost:3000',
});

function resolveApiUrl(): string {
  if (envApiUrl) return envApiUrl.replace(/\/+$/, '');
  if (__DEV__) return devFallbackApiUrl as string;
  throw new Error(
    'EXPO_PUBLIC_API_URL is not set. Production builds must define the API base URL at build time.'
  );
}

export const CONFIG = {
  API_URL: resolveApiUrl(),
  BRAND_COLOR: '#0A0A0A',
  TOKEN_KEY: 'zarify_access_token',
  REFRESH_TOKEN_KEY: 'zarify_refresh_token',
  LANGUAGE_KEY: 'zarify_language',
  /** Language for which a "restart to apply RTL" prompt was already issued at launch. */
  RTL_PROMPTED_KEY: 'zarify_rtl_prompted',
  QUERY_STALE_TIME: 5 * 60 * 1000,
  /** Store currency — the backend prices everything in RUB. */
  CURRENCY_SYMBOL: '₽',
  /** Published on the storefront; the RuStore listing points at the same page. */
  PRIVACY_POLICY_URL: 'https://naas-zarify.shop/privacy',
} as const;

// Unified app-wide font: Inter, matching the storefront + admin panel.
// Keys are kept stable so existing call sites need no changes.
//
// The scale is deliberately one step heavier than the alias names suggest:
// on near-black surfaces Inter reads a weight lighter than on white, so
// labels/titles/prices are set one notch up. Body copy stays Regular.
//   serif           400  body text, inputs
//   serifMedium     600  labels, chips, tab labels, secondary emphasis
//   serifSemiBold   700  titles, card names, header titles
//   serifBold       800  prices, totals, CTA labels, section headings
//   serifExtraBold  900  hero numbers, brand mark
export interface FontScale {
  serif: string;
  serifMedium: string;
  serifSemiBold: string;
  serifBold: string;
  serifExtraBold: string;
  /** Prices, totals and amounts: one step lighter than titles so numbers
      read as data, not shouting — pair with fontVariant tabular-nums. */
  price: string;
}

const INTER: FontScale = {
  serif:          'Inter_400Regular',
  serifMedium:    'Inter_600SemiBold',
  serifSemiBold:  'Inter_700Bold',
  serifBold:      'Inter_800ExtraBold',
  serifExtraBold: 'Inter_900Black',
  price:          'Inter_600SemiBold',
};

// Persian face: Vazirmatn — the prototype's choice, a neutral grotesk cut for
// Persian with the same nine-weight range as Inter, so the scale above maps
// weight for weight. Inter has no Arabic-script glyphs at all; without this
// Persian would fall back to whatever Arabic font the OS ships.
const VAZIRMATN: FontScale = {
  serif:          'Vazirmatn_400Regular',
  serifMedium:    'Vazirmatn_600SemiBold',
  serifSemiBold:  'Vazirmatn_700Bold',
  serifBold:      'Vazirmatn_800ExtraBold',
  serifExtraBold: 'Vazirmatn_900Black',
  price:          'Vazirmatn_600SemiBold',
};

// Farsi is the only right-to-left UI language, and the reading direction is a
// boot-time snapshot (see src/lib/rtl.ts), so the typeface is a boot-time
// choice too: switching languages already restarts the app, and the restart
// swaps the whole scale. StyleSheets keep using FONTS.* unchanged.
export const FONTS: FontScale = isRTL() ? VAZIRMATN : INTER;

/**
 * Persian regular face, loaded in every session (app/_layout.tsx) so the
 * native-script name "فارسی" in the language pickers never falls back to the
 * OS Arabic font while the UI runs in Inter.
 */
export const PERSIAN_FONT = VAZIRMATN.serif;

// Zarify dark theme — mirrors apps/web/src/app/globals.css [data-theme=dark]
// token for token (surface / surface-deep / surface-elevated, cream /
// cream-dim, gold / gold-light, ink). Tokens are named by ROLE, never by
// shade, so a screen reads as "text on surface" rather than "gray on white".
export const COLORS = {
  // Brand gold
  primary: '#D4AF37',        // gold fills: CTAs, active chips, badges
  primaryLight: '#F0D060',   // gold text/icons on dark surfaces (links, labels, prices)
  primaryDark: '#B8952A',    // pressed gold, secondary gold fills
  ink: '#0A0A0A',            // text/icons ON gold
  obsidian: '#0A0A0A',       // alias of ink — kept for existing call sites

  // Surfaces, darkest to lightest
  surfaceDeep: '#080808',    // screen background, headers, tab bar
  surface: '#1F1F1F',        // cards, sheets, sticky footers, dropdowns
  surfaceElevated: '#2C2C24', // warm raised: chips, pills, skeleton, bubbles, toast
  field: '#141414',          // inputs recessed inside cards
  border: '#2E2E2A',         // hairlines, card/input borders
  borderStrong: '#3D3D38',   // focused/selected outlines that are not gold

  // Text on dark surfaces
  cream: '#F5F2E8',          // primary text
  creamDim: '#AAAAAA',       // secondary text, inactive labels
  textMuted: '#6B6B65',      // placeholders, disabled text, muted icons

  white: '#FFFFFF',
  black: '#000000',

  // Status — lifted for contrast against near-black
  error: '#E5484D',
  errorSoft: '#3B1D1F',      // error banner background
  success: '#4CAF50',
  warning: '#F59E0B',        // order status: new
  info: '#60A5FA',           // order status: paid / processing
  accent: '#A78BFA',         // order status: shipped

  // Translucent layers. Gold washes for selected / pressed / tinted surfaces,
  // dark overlays for badges on imagery and sheet scrims — defined once here
  // so screens never hand-roll rgba() values.
  primaryTint: 'rgba(212,175,55,0.10)',       // tinted card/row background
  primaryTintStrong: 'rgba(212,175,55,0.20)', // selected chip / active tile
  primaryTintBorder: 'rgba(212,175,55,0.32)', // outline of a tinted control
  overlay: 'rgba(8,8,8,0.65)',                // qty badges over thumbnails
  scrim: 'rgba(0,0,0,0.60)',                  // modal / sheet backdrop
} as const;

// One radius scale for the whole app: cards and buttons sit on 12, inputs and
// nested controls on 10, chips are full pills, chat bubbles keep their own
// softer shape.
export const RADIUS = {
  card: 12,
  button: 12,
  input: 10,
  bubble: 18,
  pill: 999,
} as const;
