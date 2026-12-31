// Expo config plugin: compiles every Expo module of the iOS app from source.
//
// Some Expo packages (expo-video, expo-font…) ship ready-made iOS frameworks.
// Each fits only the expo-modules-core it was built with, and nothing checks
// that: expo-video 56.1.4 with expo-modules-core 56.0.13 built without a word,
// then crashed at launch ("Symbol not found"). From source, such a mismatch
// fails the build instead. React Native itself still comes ready-made.
const { withPodfileProperties } = require('expo/config-plugins');

module.exports = function withIosModulesFromSource(config) {
  return withPodfileProperties(config, (mod) => {
    // The Podfile of the Expo template reads it; anything but 'false' means yes.
    mod.modResults.EXPO_USE_PRECOMPILED_MODULES = 'false';
    return mod;
  });
};
