const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// Monorepo: watch the workspace root so Metro can find hoisted packages
config.watchFolders = [workspaceRoot];

// Resolve packages from both the app and the workspace root node_modules
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

// Note: @/* alias is handled automatically by getDefaultConfig reading tsconfig.json paths

// The shared contract is bundled from its TypeScript source: runtime helpers
// (phone masks, tax-number checks) work without building packages/shared-types.
const sharedTypesSource = path.resolve(workspaceRoot, 'packages/shared-types/src/index.ts');

// Web shim: expo-router's screensFeatureFlags accesses react-native-screens
// featureFlags.experiment at module load time, which is undefined on web.
// Redirect it to a no-op shim when bundling for web.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === '@zarify/shared-types') {
    return { filePath: sharedTypesSource, type: 'sourceFile' };
  }
  if (
    platform === 'web' &&
    moduleName === './screensFeatureFlags' &&
    context.originModulePath.includes('expo-router')
  ) {
    return {
      filePath: path.resolve(__dirname, 'shims/screensFeatureFlags.web.js'),
      type: 'sourceFile',
    };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
