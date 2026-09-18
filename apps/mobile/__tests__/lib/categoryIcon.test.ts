import '../helpers/disable-expo-lazy-fetch';
import { categoryGlyph } from '@/lib/categoryIcon';

// Ids shaped like the API's (cuid/uuid) plus the degenerate cases.
const IDS = [
  'ckv1a2b3c4d5e6f7g8h9',
  'ckv1a2b3c4d5e6f7g8h0',
  '0f8b6d2e-1c3a-4f5b-9e7d-2a1b3c4d5e6f',
  '1',
  '',
];

describe('categoryGlyph', () => {
  it('returns the same glyph every time for the same id', () => {
    for (const id of IDS) {
      expect(categoryGlyph(id)).toBe(categoryGlyph(id));
    }
  });

  it('never returns an empty glyph, even for an empty id', () => {
    for (const id of IDS) {
      expect(typeof categoryGlyph(id)).toBe('string');
      expect(categoryGlyph(id).length).toBeGreaterThan(0);
    }
  });

  it('keeps a tile on its glyph when the catalog is reordered', () => {
    // The glyph follows the id, not the row: inserting a category above must
    // not reshuffle the glyph of every tile below it.
    const ids = ['cat-a', 'cat-b', 'cat-c'];
    const inserted = ['cat-new', ...ids];

    expect(inserted.slice(1).map((id) => categoryGlyph(id))).toEqual(
      ids.map((id) => categoryGlyph(id))
    );
  });

  it('spreads ids across more than one glyph', () => {
    const ids = Array.from({ length: 40 }, (_, i) => `category-${i}`);
    const glyphs = new Set(ids.map((id) => categoryGlyph(id)));

    expect(glyphs.size).toBeGreaterThan(1);
  });
});
