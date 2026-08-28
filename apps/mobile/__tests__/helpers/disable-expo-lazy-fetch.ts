// jest-expo's preset replaces `globalThis.fetch` with a lazy getter that, on
// first access, requires the ExpoFetchModule native module via a stack-trace
// file lookup (jest-expo/src/preset/setup.js attemptLookup). Under this repo's
// worktree path the source-mapped stack frames resolve to a non-existent
// directory, so that lookup crashes with "path argument must be of type
// string. Received null" the moment anything touches global fetch.
//
// The lazy descriptor is configurable, so redefining the property here (this
// module must be the FIRST import of every test file) removes the getter
// before react-native or axios can trigger it. Unit tests never perform real
// network I/O — axios is exercised through a mock adapter — so an inert
// rejecting fetch is the correct stand-in.
const inertFetch: typeof fetch = () =>
  Promise.reject(new Error('Network calls are disabled in unit tests'));

Object.defineProperty(globalThis, 'fetch', {
  value: inertFetch,
  configurable: true,
  enumerable: true,
  writable: true,
});

export {};
