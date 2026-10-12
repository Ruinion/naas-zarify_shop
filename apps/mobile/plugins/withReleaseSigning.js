// Expo config plugin: signs release builds with our own upload key.
//
// `expo prebuild` generates android/app/build.gradle with the release build
// type signed by the debug keystore. This plugin adds a `release` signing
// config that reads the keystore from the environment the release workflow
// sets (.github/workflows/mobile-release.yml) and uses it whenever
// ANDROID_KEYSTORE_PATH is defined. A plain local `expo run:android` keeps
// the debug key. RuStore rejects an update whose signature differs from the
// published version's, so the keystore itself lives in the team vault and in
// the GitHub `production` environment, never in the repo.
const { withAppBuildGradle } = require('expo/config-plugins');

const RELEASE_SIGNING_CONFIG = `        release {
            // Set by .github/workflows/mobile-release.yml; absent locally.
            def keystorePath = System.getenv('ANDROID_KEYSTORE_PATH')
            if (keystorePath) {
                storeFile file(keystorePath)
                storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')
                keyAlias System.getenv('ANDROID_KEY_ALIAS')
                keyPassword System.getenv('ANDROID_KEY_PASSWORD')
            }
        }
`;

const DEBUG_CONFIG_END = /(\n(\s*)debug \{\n[\s\S]*?keyPassword 'android'\n\2\}\n)/;
const RELEASE_BUILD_TYPE_SIGNING = /(release \{[^}]*?)signingConfig signingConfigs\.debug/;

function withReleaseSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    const gradle = mod.modResults.contents;
    if (gradle.includes("System.getenv('ANDROID_KEYSTORE_PATH')")) return mod; // already applied

    if (!DEBUG_CONFIG_END.test(gradle) || !RELEASE_BUILD_TYPE_SIGNING.test(gradle)) {
      throw new Error(
        'withReleaseSigning: android/app/build.gradle no longer matches the Expo template; update apps/mobile/plugins/withReleaseSigning.js',
      );
    }

    mod.modResults.contents = gradle
      .replace(DEBUG_CONFIG_END, `$1${RELEASE_SIGNING_CONFIG}`)
      .replace(
        RELEASE_BUILD_TYPE_SIGNING,
        "$1signingConfig System.getenv('ANDROID_KEYSTORE_PATH') ? signingConfigs.release : signingConfigs.debug",
      );
    return mod;
  });
}

module.exports = withReleaseSigning;
