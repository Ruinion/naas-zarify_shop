'use client';

import { cn } from '@zarify/ui';
import { useI18n } from '@/lib/i18n';
import type { SortOption } from '@/lib/api';
import { IonIcon, type IonIconName } from './IonIcon';

interface SortPillsProps {
  value: SortOption;
  onChange: (sort: SortOption) => void;
  className?: string;
}

interface Option {
  key: SortOption;
  labelKey: string;
  a11yKey: string;
  icon?: IonIconName;
}

const OPTIONS: readonly Option[] = [
  { key: 'newest', labelKey: 'shell.sortNewest', a11yKey: 'shell.sortNewest' },
  { key: 'price_asc', labelKey: 'shell.sortPriceLow', a11yKey: 'shell.sortPriceLowA11y', icon: 'arrow-up' },
  { key: 'price_desc', labelKey: 'shell.sortPriceHigh', a11yKey: 'shell.sortPriceHighA11y', icon: 'arrow-down' },
];

/**
 * Horizontal sort selector (newest · price ↑ · price ↓) shared by the Home
 * search results and the catalog product lists.
 */
export function SortPills({ value, onChange, className }: SortPillsProps) {
  const { t } = useI18n();
  return (
    <div
      role="group"
      className={cn('no-scrollbar flex gap-2 overflow-x-auto px-4 pb-2 pt-1 md:px-0', className)}
    >
      {OPTIONS.map((opt) => {
        const active = value === opt.key;
        return (
          <button
            key={opt.key}
            type="button"
            onClick={() => onChange(opt.key)}
            aria-label={t(opt.a11yKey)}
            aria-pressed={active}
            // 28 px pills; the vertical padding lifts the hit area to 44 px.
            className="-my-2 shrink-0 py-2"
          >
            <span
              className={cn(
                't-label flex h-7 items-center gap-1 rounded-full px-3 text-xs transition-colors',
                active ? 'bg-primary text-ink' : 'bg-surface-elevated text-cream-dim',
              )}
            >
              {opt.icon ? <IonIcon name={opt.icon} size={12} /> : null}
              {t(opt.labelKey)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
