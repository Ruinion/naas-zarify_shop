module.exports = {
  preset: 'jest-expo',
  setupFilesAfterFramework: ['@testing-library/jest-native/extend-expect'],
  setupFiles: ['./jest.setup.ts'],
  moduleNameMapper: {
    // Path alias matching tsconfig "@/*" → "src/*"
    '^@/(.*)$': '<rootDir>/src/$1',
    // Use the official in-memory AsyncStorage mock
    '^@react-native-async-storage/async-storage$':
      '@react-native-async-storage/async-storage/jest/async-storage-mock',
  },
  testPathPattern: '__tests__',
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.d.ts',
  ],
  coverageThreshold: {
    global: { lines: 80 },
  },
};
