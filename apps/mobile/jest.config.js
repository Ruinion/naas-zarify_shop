module.exports = {
  preset: 'jest-expo',
  setupFiles: ['./jest.setup.ts'],
  moduleNameMapper: {
    // Path alias matching tsconfig "@/*" → "src/*"
    '^@/(.*)$': '<rootDir>/src/$1',
    // Shared contract from source, as metro.config.js bundles it.
    '^@zarify/shared-types$': '<rootDir>/../../packages/shared-types/src/index.ts',
    // The app's own React: the renderer at the monorepo root needs exactly this
    // version, while the root's own copy (for the websites) is newer.
    '^react$': '<rootDir>/node_modules/react',
    '^react/(.*)$': '<rootDir>/node_modules/react/$1',
    // Use the official in-memory AsyncStorage mock
    '^@react-native-async-storage/async-storage$':
      '@react-native-async-storage/async-storage/jest/async-storage-mock',
    // npm nests @react-native/assets-registry under react-native at the
    // monorepo root; jest-expo's preset setup jest.mock()s it by name and
    // cannot resolve it without this mapping.
    '^@react-native/assets-registry/(.*)$':
      '<rootDir>/../../node_modules/react-native/node_modules/@react-native/assets-registry/$1',
  },
  // No <rootDir> prefix: jest's glob translation mis-escapes dots in paths
  // containing dot-directories (e.g. git worktrees under .claude/), matching
  // zero files. The bare pattern is still scoped to rootDir.
  testMatch: ['**/__tests__/**/*.test.{ts,tsx}'],
  // Coverage gate covers the logic layer (stores + lib). UI components/screens
  // are exercised via RNTL/E2E, not line-coverage-gated here.
  collectCoverageFrom: [
    'src/lib/**/*.ts',
    'src/store/**/*.ts',
    '!src/**/*.d.ts',
  ],
  coverageThreshold: {
    global: { lines: 80 },
  },
};
