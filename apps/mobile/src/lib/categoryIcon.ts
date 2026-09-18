import type Ionicons from '@expo/vector-icons/Ionicons';

type IoniconName = keyof typeof Ionicons.glyphMap;

/**
 * Glyphs for category tiles whose `iconUrl` is empty.
 *
 * They are decoration, not meaning: the previous map matched Russian (and
 * later English/Turkish/Persian) words in the category name, which stopped
 * working the moment the API began serving translated names — every tile
 * quietly fell back to one default glyph, and adding a language meant adding
 * another column of patterns. Nothing here reads the name.
 */
const CATEGORY_GLYPHS: readonly IoniconName[] = [
  'shirt-outline',
  'bag-handle-outline',
  'footsteps-outline',
  'sparkles-outline',
  'cube-outline',
  'color-palette-outline',
  'layers-outline',
  'ribbon-outline',
  'pricetags-outline',
  'diamond-outline',
];

/**
 * A stable glyph for a category id.
 *
 * Derived from the id rather than the row index so a tile keeps its glyph
 * when the catalog is reordered or a category is inserted above it — the grid
 * would otherwise reshuffle every glyph on an unrelated edit.
 */
export function categoryGlyph(id: string): IoniconName {
  let sum = 0;
  for (let i = 0; i < id.length; i += 1) {
    sum = (sum + id.charCodeAt(i)) % CATEGORY_GLYPHS.length;
  }
  return CATEGORY_GLYPHS[sum];
}
