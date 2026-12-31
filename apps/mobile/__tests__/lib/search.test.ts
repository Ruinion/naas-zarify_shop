import '../helpers/disable-expo-lazy-fetch';
import { normalizeSearchQuery } from '@/lib/search';

describe('normalizeSearchQuery', () => {
  test('returns the string unchanged when already normalized', () => {
    expect(normalizeSearchQuery('кроссовки')).toBe('кроссовки');
  });

  test('strips leading whitespace', () => {
    expect(normalizeSearchQuery('   кроссовки')).toBe('кроссовки');
  });

  test('strips trailing whitespace', () => {
    expect(normalizeSearchQuery('кроссовки   ')).toBe('кроссовки');
  });

  test('strips whitespace on both sides', () => {
    expect(normalizeSearchQuery('  paper  ')).toBe('paper');
  });

  test('collapses runs of inner whitespace to a single space', () => {
    expect(normalizeSearchQuery('кроссовки    тип   B')).toBe('кроссовки тип B');
  });

  test('normalizes tabs and newlines like spaces', () => {
    expect(normalizeSearchQuery('\tкроссовки\n тип\t')).toBe('кроссовки тип');
  });

  test('returns empty string for empty input', () => {
    expect(normalizeSearchQuery('')).toBe('');
  });

  test('returns empty string for whitespace-only input', () => {
    expect(normalizeSearchQuery('    ')).toBe('');
    expect(normalizeSearchQuery('\t\n')).toBe('');
  });

  test('preserves case — matching is the backend responsibility', () => {
    expect(normalizeSearchQuery('  КроССовки ')).toBe('КроССовки');
  });

  test('preserves punctuation and symbols inside the query', () => {
    expect(normalizeSearchQuery(' (тип B) ')).toBe('(тип B)');
    expect(normalizeSearchQuery(' SKU-123_45 ')).toBe('SKU-123_45');
  });

  test('preserves non-breaking content but trims regular edges', () => {
    expect(normalizeSearchQuery(' 100% хлопок ')).toBe('100% хлопок');
  });
});
