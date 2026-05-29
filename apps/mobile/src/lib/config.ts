export const CONFIG = {
  API_URL: 'http://localhost:3000',
  BRAND_COLOR: '#0A0A0A',
  TOKEN_KEY: 'zarify_access_token',
  REFRESH_TOKEN_KEY: 'zarify_refresh_token',
  QUERY_STALE_TIME: 5 * 60 * 1000,
} as const;

export const FONTS = {
  serif:          'EBGaramond_400Regular',
  serifMedium:    'EBGaramond_500Medium',
  serifSemiBold:  'EBGaramond_600SemiBold',
  serifBold:      'EBGaramond_700Bold',
  serifExtraBold: 'EBGaramond_800ExtraBold',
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
  success: '#388E3C',
} as const;
