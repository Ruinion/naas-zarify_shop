'use client';

import { CatalogBrowser } from '@/components/catalog/CatalogBrowser';
import { CategoriesMobile } from '@/components/catalog/CategoriesMobile';
import { CategoryTileSkeleton } from '@/components/catalog/CategoryTile';
import { useShell } from '@/components/shell/ShellProvider';

const SKELETON_TILES = Array.from({ length: 9 }, (_, i) => i);

/** Categories tab on phones; the breadcrumb browser on desktop. */
export default function CatalogPage() {
  const { isMobile, ready } = useShell();

  if (!ready) {
    return (
      <div className="grid grid-cols-3 gap-2.5 px-[14px] pt-20 md:grid-cols-5 md:px-8">
        {SKELETON_TILES.map((i) => (
          <CategoryTileSkeleton key={i} />
        ))}
      </div>
    );
  }

  return isMobile ? <CategoriesMobile /> : <CatalogBrowser />;
}
