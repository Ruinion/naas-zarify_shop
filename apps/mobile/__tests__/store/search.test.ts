import '../helpers/disable-expo-lazy-fetch';
import { useSearchStore } from '@/store/search';

// Reset store state before every test so tests are fully isolated.
beforeEach(() => {
  useSearchStore.setState({ recent: [] });
});

describe('search store', () => {
  describe('addRecent', () => {
    it('adds a term to the front of the list', () => {
      useSearchStore.getState().addRecent('shoes');

      expect(useSearchStore.getState().recent).toEqual(['shoes']);
    });

    it('prepends new terms ahead of older ones', () => {
      useSearchStore.getState().addRecent('shoes');
      useSearchStore.getState().addRecent('bags');

      expect(useSearchStore.getState().recent[0]).toBe('bags');
    });

    it('deduplicates — moves an existing term to the front without repeating it', () => {
      useSearchStore.getState().addRecent('shoes');
      useSearchStore.getState().addRecent('bags');
      useSearchStore.getState().addRecent('shoes');

      expect(useSearchStore.getState().recent).toEqual(['shoes', 'bags']);
    });

    it('trims surrounding whitespace before storing', () => {
      useSearchStore.getState().addRecent('  jackets  ');

      expect(useSearchStore.getState().recent[0]).toBe('jackets');
    });

    it('ignores empty strings', () => {
      useSearchStore.getState().addRecent('');

      expect(useSearchStore.getState().recent).toHaveLength(0);
    });

    it('ignores whitespace-only strings', () => {
      useSearchStore.getState().addRecent('   ');

      expect(useSearchStore.getState().recent).toHaveLength(0);
    });

    it('caps the list at 8 entries', () => {
      for (let i = 1; i <= 10; i++) {
        useSearchStore.getState().addRecent(`term${i}`);
      }

      expect(useSearchStore.getState().recent).toHaveLength(8);
    });

    it('keeps the most recent terms when capped', () => {
      for (let i = 1; i <= 10; i++) {
        useSearchStore.getState().addRecent(`term${i}`);
      }

      // term10 was added last → should be at index 0
      expect(useSearchStore.getState().recent[0]).toBe('term10');
    });
  });

  describe('removeRecent', () => {
    it('removes a specific term from the list', () => {
      useSearchStore.getState().addRecent('shoes');
      useSearchStore.getState().addRecent('bags');

      useSearchStore.getState().removeRecent('shoes');

      expect(useSearchStore.getState().recent).toEqual(['bags']);
    });

    it('is a no-op when the term is not in the list', () => {
      useSearchStore.getState().addRecent('bags');

      useSearchStore.getState().removeRecent('shoes');

      expect(useSearchStore.getState().recent).toEqual(['bags']);
    });
  });

  describe('clearAll', () => {
    it('empties the entire recent list', () => {
      useSearchStore.getState().addRecent('shoes');
      useSearchStore.getState().addRecent('bags');

      useSearchStore.getState().clearAll();

      expect(useSearchStore.getState().recent).toEqual([]);
    });
  });

  describe('reset', () => {
    it('clears the history so it cannot leak to the next account', () => {
      useSearchStore.getState().addRecent('shoes');
      useSearchStore.getState().addRecent('bags');

      useSearchStore.getState().reset();

      expect(useSearchStore.getState().recent).toEqual([]);
    });

    it('is idempotent on an already-empty store', () => {
      useSearchStore.getState().reset();
      useSearchStore.getState().reset();

      expect(useSearchStore.getState().recent).toEqual([]);
    });
  });
});
