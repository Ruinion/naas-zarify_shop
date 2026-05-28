'use strict';
/**
 * Web shim for expo-router/build/screensFeatureFlags.
 * react-native-screens featureFlags are native-only (iOS/Android).
 * On web, initScreensFeatureFlags is a no-op.
 */
Object.defineProperty(exports, '__esModule', { value: true });
exports.initScreensFeatureFlags = initScreensFeatureFlags;

function initScreensFeatureFlags() {
  // no-op on web
}
