'use client';

import Link from 'next/link';
import { cn } from '@zarify/ui';
import { IonIcon, type IonIconName } from './IonIcon';

interface SelectorPillProps {
  /** A flag image or emoji in front of the code. */
  leading?: React.ReactNode;
  label: string;
  /** Currency symbol, muted, after the code. */
  suffix?: string;
  ariaLabel: string;
  onClick: () => void;
}

/** 28 px pill with a gold-tinted hairline: flag + code, as on the app's Home. */
export function SelectorPill({ leading, label, suffix, ariaLabel, onClick }: SelectorPillProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      // 28 px tall; the negative margin keeps the 44 px hit area without
      // growing the row.
      className="-my-2 flex h-11 items-center py-2"
    >
      <span className="flex h-7 items-center gap-1.5 rounded-[10px] border border-primary/[0.32] px-2 transition-colors active:bg-primary/10">
        {leading}
        <span className="t-label text-xs text-cream">{label}</span>
        {suffix ? <span className="text-xs text-cream-dim">{suffix}</span> : null}
      </span>
    </button>
  );
}

interface QuickTileProps {
  href: string;
  icon: IonIconName;
  label: string;
  /** Shown top-end; omitted for tiles without a count (Categories). */
  count?: number;
  /** Gold count: unseen order updates. */
  highlight?: boolean;
}

/** Home quick tile: icon, label and a tabular count in the corner. */
export function QuickTile({ href, icon, label, count, highlight }: QuickTileProps) {
  return (
    <Link
      href={href}
      aria-label={count === undefined ? label : `${label}: ${count}`}
      className="relative flex min-w-0 flex-1 flex-col gap-2 rounded-[14px] bg-surface-elevated px-3 py-3.5 transition-opacity active:opacity-80"
    >
      <IonIcon name={icon} size={22} className="text-cream" />
      <span className="t-label truncate text-[13px] text-cream">{label}</span>
      {count !== undefined ? (
        <span
          className={cn(
            't-price absolute end-3.5 top-3.5 text-[15px]',
            highlight ? 'text-primary-light' : 'text-cream-dim',
          )}
        >
          {count}
        </span>
      ) : null}
    </Link>
  );
}
