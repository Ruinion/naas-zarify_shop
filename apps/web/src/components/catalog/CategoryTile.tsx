'use client';

import { useState } from 'react';
import Link from 'next/link';
import { categoryGlyph } from '@/lib/categoryIcon';
import { IonIcon } from '@/components/shell/IonIcon';
import { TranslatedText } from '@/components/i18n/TranslatedText';
import type { ContentLang } from '@zarify/shared-types';

interface CategoryTileProps {
  id: string;
  name: string;
  nameLang?: ContentLang;
  iconUrl?: string | null;
  href: string;
}

/**
 * Category tile from the app's Categories tab: name top-start, mark
 * bottom-end — the category's own artwork when it has any, otherwise a glyph
 * derived from its id. A failed image load falls back to the glyph rather
 * than leaving a hole in the grid.
 */
export function CategoryTile({ id, name, nameLang, iconUrl, href }: CategoryTileProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = Boolean(iconUrl) && !imageFailed;

  return (
    <Link
      href={href}
      data-testid="category-tile"
      className="relative flex aspect-[0.92] flex-col overflow-hidden rounded-[14px] border border-border bg-surface-elevated p-3 transition-opacity active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
    >
      <span className="t-label line-clamp-2 text-[13px] leading-[17px] text-cream">
        <TranslatedText text={name} textLang={nameLang} />
      </span>
      <span className="absolute bottom-2.5 end-2.5 flex h-11 w-11 items-center justify-center">
        {showImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={iconUrl ?? ''}
            alt=""
            className="h-11 w-11 rounded-xl object-cover"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <IonIcon name={categoryGlyph(id)} size={30} className="text-primary-light" />
        )}
      </span>
    </Link>
  );
}

export function CategoryTileSkeleton() {
  return (
    <div aria-hidden className="aspect-[0.92] rounded-[14px] border border-border bg-surface-elevated animate-pulse-soft" />
  );
}
