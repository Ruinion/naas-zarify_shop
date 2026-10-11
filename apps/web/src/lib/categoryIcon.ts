import type { IonIconName } from '@/components/shell/IonIcon';

/**
 * Glyphs for category tiles whose `iconUrl` is empty. They are decoration,
 * not meaning: nothing here reads the (translated) name. Same list and hash
 * as the app's src/lib/categoryIcon.ts, so a category shows the same glyph
 * on both surfaces.
 */
const CATEGORY_GLYPHS: readonly IonIconName[] = [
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
 * A stable glyph for a category id — derived from the id rather than the row
 * index so a tile keeps its glyph when the catalog is reordered.
 */
export function categoryGlyph(id: string): IonIconName {
  let sum = 0;
  for (let i = 0; i < id.length; i += 1) {
    sum = (sum + id.charCodeAt(i)) % CATEGORY_GLYPHS.length;
  }
  return CATEGORY_GLYPHS[sum];
}
