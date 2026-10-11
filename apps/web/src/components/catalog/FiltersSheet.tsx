'use client';

import { useEffect, useState } from 'react';
import { cn } from '@zarify/ui';
import { productsApi, type FilterOption, type ProductFilterOptions } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import type { CatalogLevel } from '@/lib/catalogTree';
import { BottomSheet, SheetCaption } from '@/components/shell/BottomSheet';
import { IonIcon } from '@/components/shell/IonIcon';

interface FiltersSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  level: CatalogLevel;
  selectedIds: string[];
  onApply: (ids: string[]) => void;
}

/** The characteristic / value name in the active locale. */
export function optionName(o: FilterOption, locale: string): string {
  if (locale === 'ru') return o.nameRu ?? o.name;
  if (locale === 'tr') return o.nameTr ?? o.nameRu ?? o.name;
  return o.name;
}
export function valueName(v: FilterOption['values'][number], locale: string): string {
  if (locale === 'ru') return v.valueRu ?? v.value;
  if (locale === 'tr') return v.valueTr ?? v.valueRu ?? v.value;
  return v.value;
}

/**
 * Faceted filters (variants + attributes) for a product list, in a bottom
 * sheet: chip groups with Reset / Apply. The storefront's facets keep
 * working on phones; the app has no equivalent yet, so the sheet follows the
 * app's selector-sheet look.
 */
export function FiltersSheet({ open, onOpenChange, level, selectedIds, onApply }: FiltersSheetProps) {
  const { t, locale } = useI18n();
  const [options, setOptions] = useState<ProductFilterOptions | null>(null);
  const [draft, setDraft] = useState<string[]>(selectedIds);

  useEffect(() => {
    if (open) setDraft(selectedIds);
  }, [open, selectedIds]);

  useEffect(() => {
    let active = true;
    productsApi
      .filterOptions({
        categoryId: level.categoryId,
        subcategoryId: level.subcategoryId,
        subSubcategoryId: level.subSubcategoryId,
      })
      .then((opts) => {
        if (active) setOptions(opts);
      })
      .catch(() => {
        if (active) setOptions({ attributes: [], variants: [] });
      });
    return () => {
      active = false;
    };
  }, [level.categoryId, level.subcategoryId, level.subSubcategoryId]);

  const toggle = (id: string) =>
    setDraft((prev) => (prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id]));

  const groups = [
    ...(options?.variants ?? []),
    ...(options?.attributes ?? []),
  ].filter((o) => o.values.length > 0);

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title={t('shell.filters')}>
      {options === null ? (
        <div className="space-y-3 px-5 py-2">
          {[0, 1].map((i) => (
            <div key={i} className="space-y-2">
              <span className="block h-3 w-24 rounded bg-surface-elevated animate-pulse-soft" />
              <span className="block h-7 w-full rounded-full bg-surface-elevated animate-pulse-soft" />
            </div>
          ))}
        </div>
      ) : groups.length === 0 ? (
        <p className="t-body px-5 py-6 text-center text-sm text-cream-dim">{t('shell.noProducts')}</p>
      ) : (
        groups.map((group) => (
          <div key={group.id} className="pb-2">
            <SheetCaption>{optionName(group, locale)}</SheetCaption>
            <div className="flex flex-wrap gap-2 px-5 pb-1">
              {group.values.map((v) => {
                const checked = draft.includes(v.id);
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => toggle(v.id)}
                    aria-pressed={checked}
                    className={cn(
                      't-label flex h-9 items-center gap-1 rounded-full border px-3 text-[13px] transition-colors',
                      checked
                        ? 'border-primary bg-primary/10 text-primary-light'
                        : 'border-border bg-surface text-cream',
                    )}
                  >
                    {checked ? <IonIcon name="checkmark" size={14} /> : null}
                    {valueName(v, locale)}
                  </button>
                );
              })}
            </div>
          </div>
        ))
      )}

      <div className="flex gap-3 px-5 pt-3">
        <button
          type="button"
          onClick={() => setDraft([])}
          className="t-strong h-12 flex-1 rounded-xl border border-border bg-surface-elevated text-[15px] text-cream"
        >
          {t('shell.reset')}
        </button>
        <button
          type="button"
          onClick={() => {
            onApply(draft);
            onOpenChange(false);
          }}
          className="t-strong h-12 flex-1 rounded-xl bg-primary text-[15px] text-ink"
        >
          {t('shell.apply')}
        </button>
      </div>
    </BottomSheet>
  );
}
