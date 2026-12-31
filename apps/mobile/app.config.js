// Expo app config. A JS file (not app.json) so the release workflows can set
// the user-facing version and the build numbers from their environment:
//   APP_VERSION          versionName, e.g. 1.0.0 (default 1.0.0)
//   ANDROID_VERSION_CODE integer, must grow with every RuStore upload
//   IOS_BUILD_NUMBER     integer, must grow with every App Store Connect upload
// Technical ids stay `zarify` / com.zarify.shop (permanent after the first
// store upload); the brand shown to buyers is "Naas-Zarify".
const BRAND_BLACK = '#0A0A0A'; // surface-deep in src/lib/config.ts
const BRAND_GOLD = '#D4AF37';

function positiveInteger(name) {
  const value = Number(process.env[name] || 1);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${name} must be a positive integer, got "${process.env[name]}"`);
  }
  return value;
}

const versionCode = positiveInteger('ANDROID_VERSION_CODE');
const buildNumber = positiveInteger('IOS_BUILD_NUMBER');

// iOS shows these in its permission prompts and App Review reads them
// (guideline 5.1.1(ii): say what the data is for). ios-locales/<lang>.json
// holds them per language; English is the base text. Android has no such texts.
const IOS_LANGUAGES = ['en', 'ru', 'tr', 'fa', 'es']; // SUPPORTED_LANGUAGES in src/lib/language.ts
const IOS_PROMPTS = require('./ios-locales/en.json').ios;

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
    // Translated iOS permission prompts (each file holds an `ios` block only).
    locales: Object.fromEntries(IOS_LANGUAGES.map((lang) => [lang, `./ios-locales/${lang}.json`])),
    ios: {
      supportsTablet: false,
      bundleIdentifier: 'com.zarify.shop',
      buildNumber: String(buildNumber),
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        // Lets libraries' own translations through next to ios-locales/.
        CFBundleAllowMixedLocalizations: true,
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
      ['expo-local-authentication', { faceIDPermission: IOS_PROMPTS.NSFaceIDUsageDescription }],
      [
        'expo-localization',
        {
          // iOS only: the App Store lists these languages, system sheets
          // (camera, photo picker) follow them, and a Persian phone boots
          // right to left on the first launch. Android keeps its behaviour.
          supportedLocales: { ios: IOS_LANGUAGES },
        },
      ],
      [
        'expo-image-picker',
        {
          // Gallery for profile avatar; camera for shop photos at sign-up.
          photosPermission: IOS_PROMPTS.NSPhotoLibraryUsageDescription,
          cameraPermission: IOS_PROMPTS.NSCameraUsageDescription,
          // The app records no sound or video. Without this the plugin adds a
          // microphone prompt text on iOS and RECORD_AUDIO on Android.
          microphonePermission: false,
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
          // iOS push environment; TestFlight and the App Store use production.
          mode: 'production',
        },
      ],
      './plugins/withReleaseSigning',
      './plugins/withIosReleaseSigning',
      './plugins/withIosModulesFromSource',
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
