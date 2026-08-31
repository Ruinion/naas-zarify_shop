import { Platform } from 'react-native';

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
  QUERY_STALE_TIME: 5 * 60 * 1000,
  /** Store currency — the backend prices everything in RUB. */
  CURRENCY_SYMBOL: '₽',
} as const;

// Unified app-wide font: Inter, matching the storefront + admin panel.
// Keys are kept stable so existing call sites need no changes.
export const FONTS = {
  serif:          'Inter_400Regular',
  serifMedium:    'Inter_500Medium',
  serifSemiBold:  'Inter_600SemiBold',
  serifBold:      'Inter_700Bold',
  serifExtraBold: 'Inter_800ExtraBold',
} as const;

export const COLORS = {
  primary: '#D4AF37',       // 22k gold
  primaryLight: '#E8C84D',
  primaryDark: '#B8952A',
  obsidian: '#0A0A0A',      // obsidian black
  cream: '#F5F2E8',         // warm cream
  white: '#FFFFFF',
  black: '#000000',
  gray100: '#FAFAF8',       // warm off-white background
  gray200: '#EDE8DC',       // warm divider
  gray400: '#BDBDBD',
  gray600: '#757575',
  gray800: '#1A1A1A',       // near-black text
  error: '#D32F2F',
  errorSoft: '#FDECEA',     // error banner background
  success: '#388E3C',
  warning: '#F59E0B',       // order status: new
  info: '#3B82F6',          // order status: paid / processing
  accent: '#8B5CF6',        // order status: shipped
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
