/**
 * Mobile app hand-off from the web storefront (registration / resubmit).
 * Scheme matches apps/mobile/app.config.js (`scheme: 'zarify'`).
 * Store URLs are optional placeholders until listings are live.
 */

export const APP_SCHEME = (process.env.NEXT_PUBLIC_APP_SCHEME || 'zarify').replace(/:\/\/$/, '');

export const APP_PACKAGE_ANDROID = process.env.NEXT_PUBLIC_APP_ANDROID_PACKAGE || 'com.zarify.shop';

export type AppDeepLinkPath = 'register' | 'resubmit';

/** Custom-scheme URL that opens the Expo Router screen, e.g. zarify://register */
export function appDeepLink(path: AppDeepLinkPath): string {
  return `${APP_SCHEME}://${path}`;
}

/**
 * Android intent URL: opens the app if installed, otherwise the market page
 * when a Play / RuStore URL is configured (fallback below).
 */
export function appAndroidIntent(path: AppDeepLinkPath): string {
  return `intent://${path}#Intent;scheme=${APP_SCHEME};package=${APP_PACKAGE_ANDROID};end`;
}

export interface AppStoreLinks {
  playStore: string | null;
  ruStore: string | null;
  appStore: string | null;
}

function cleanUrl(value: string | undefined): string | null {
  const v = (value ?? '').trim();
  return v || null;
}

export function getAppStoreLinks(): AppStoreLinks {
  return {
    playStore: cleanUrl(process.env.NEXT_PUBLIC_PLAY_STORE_URL),
    ruStore: cleanUrl(process.env.NEXT_PUBLIC_RUSTORE_URL),
    appStore: cleanUrl(process.env.NEXT_PUBLIC_APP_STORE_URL),
  };
}

/** Public QR image for a deep link (no extra npm dep; high-contrast for scanning). */
export function appQrImageUrl(deepLink: string, size = 148): string {
  const params = new URLSearchParams({
    size: `${size}x${size}`,
    margin: '10',
    data: deepLink,
  });
  return `https://api.qrserver.com/v1/create-qr-code/?${params.toString()}`;
}
