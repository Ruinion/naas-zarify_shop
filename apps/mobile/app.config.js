// Expo app config. A JS file (not app.json) so the release workflow can set
// the user-facing version and the Android versionCode from its environment:
//   APP_VERSION          versionName, e.g. 1.0.0 (default 1.0.0)
//   ANDROID_VERSION_CODE integer, must grow with every RuStore upload
// Technical ids stay `zarify` / com.zarify.shop (permanent after the first
// store upload); the brand shown to buyers is "Naas-Zarify".
const BRAND_BLACK = '#0A0A0A'; // surface-deep in src/lib/config.ts
const BRAND_GOLD = '#D4AF37';

const versionCode = Number(process.env.ANDROID_VERSION_CODE || 1);
if (!Number.isInteger(versionCode) || versionCode < 1) {
  throw new Error(`ANDROID_VERSION_CODE must be a positive integer, got "${process.env.ANDROID_VERSION_CODE}"`);
}

module.exports = {
  expo: {
    name: 'Naas-Zarify',
    slug: 'zarify-shop',
    version: process.env.APP_VERSION || '1.0.0',
    orientation: 'portrait',
    icon: './assets/icon.png',
    scheme: 'zarify',
    // The UI is dark-only (src/lib/config.ts COLORS), so system sheets,
    // keyboards and the splash follow suit.
    userInterfaceStyle: 'dark',
    ios: {
      supportsTablet: false,
      bundleIdentifier: 'com.zarify.shop',
      buildNumber: String(versionCode),
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
      },
    },
    android: {
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: BRAND_BLACK,
      },
      package: 'com.zarify.shop',
      versionCode,
      // Expo's Android template declares these, but the app draws no overlays
      // and keeps no files outside its sandbox; RuStore moderation asks to
      // justify every "sensitive" permission, so they are dropped from the
      // manifest. mobile-release.yml fails the build if they come back.
      blockedPermissions: [
        'android.permission.SYSTEM_ALERT_WINDOW',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
      ],
    },
    plugins: [
      'expo-router',
      'expo-secure-store',
      'expo-localization',
      [
        'expo-image-picker',
        {
          // Gallery for profile avatar; camera for shop photos at sign-up.
          photosPermission: 'Allow Naas-Zarify to use a photo for your profile picture.',
          cameraPermission: 'Allow Naas-Zarify to take shop photos for registration.',
        },
      ],
      [
        'expo-splash-screen',
        {
          image: './assets/splash-icon.png',
          imageWidth: 200,
          resizeMode: 'contain',
          backgroundColor: BRAND_BLACK,
        },
      ],
      [
        'expo-notifications',
        {
          // Android paints the status-bar glyph in `color`: it has to be white on transparent.
          icon: './assets/notification-icon.png',
          color: BRAND_GOLD,
          defaultChannel: 'orders',
        },
      ],
      './plugins/withReleaseSigning',
    ],
    web: {
      bundler: 'metro',
      output: 'single',
      favicon: './assets/favicon.png',
    },
    experiments: {
      typedRoutes: true,
    },
  },
};
