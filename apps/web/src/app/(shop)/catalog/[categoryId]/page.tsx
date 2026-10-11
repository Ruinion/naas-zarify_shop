'use client';

import { Suspense, useMemo } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import type { ContentLang } from '@zarify/shared-types';
import { cn } from '@zarify/ui';
import { useI18n } from '@/lib/i18n';
import { listHref, opensTypeList } from '@/lib/catalogTree';
import { useCategories } from '@/hooks/useCategories';
import type { Category, Subcategory } from '@/lib/api';
import { TranslatedText } from '@/components/i18n/TranslatedText';
import { EmptyState } from '@/components/shell/EmptyState';
import { IonIcon, type IonIconName } from '@/components/shell/IonIcon';
import { StackHeader } from '@/components/shell/StackHeader';

const SKELETON_ROWS = Array.from({ length: 6 }, (_, i) => i);

// Decorative tile glyphs cycled by row; the leading "all items" row always
// gets the grid glyph.
const ALL_ITEMS_ICON: IonIconName = 'grid-outline';
const ROW_ICONS: readonly IonIconName[] = [
  'shirt-outline',
  'layers-outline',
  'cube-outline',
  'pricetags-outline',
  'sparkles-outline',
  'ribbon-outline',
];

interface Row {
  id: string;
  label: string;
  labelLang?: ContentLang;
  /** The "all items" row is set in bold. */
  emphasized: boolean;
  /** True when the row opens another level instead of the product list. */
  drillsDown: boolean;
  href: string;
}

function buildRows(
  category: Category | undefined,
  subcategory: Subcategory | undefined,
  allItemsLabel: string,
): Row[] {
  if (!category) return [];

  if (subcategory) {
    const all: Row = {
      id: `all-${subcategory.id}`,
      label: allItemsLabel,
      emphasized: true,
      drillsDown: false,
      href: listHref({ subcategoryId: subcategory.id }),
    };
    const children = (subcategory.subSubcategories ?? []).map<Row>((leaf) => ({
      id: leaf.id,
      label: leaf.name,
      labelLang: leaf.nameLang,
      emphasized: false,
      drillsDown: false,
      href: listHref({ subSubcategoryId: leaf.id }),
    }));
    return [all, ...children];
  }

  const all: Row = {
    id: `all-${category.id}`,
    label: allItemsLabel,
    emphasized: true,
    drillsDown: false,
    href: listHref({ categoryId: category.id }),
  };
  const children = (category.subcategories ?? []).map<Row>((sub) => {
    const drillsDown = opensTypeList(sub);
    return {
      id: sub.id,
      label: sub.name,
      labelLang: sub.nameLang,
      emphasized: false,
      drillsDown,
      href: drillsDown
        ? `/catalog/${category.id}?subcategoryId=${sub.id}`
        : listHref({ subcategoryId: sub.id }),
    };
  });
  return [all, ...children];
}

function rowIcon(index: number): IonIconName {
  if (index === 0) return ALL_ITEMS_ICON;
  return ROW_ICONS[(index - 1) % ROW_ICONS.length];
}

/**
 * Category drill-down, like the app's catalog/[categoryId]: a plain list of
 * rows with a 56 px tinted icon tile and a 17 px name, the first one being
 * "all items". Without `subcategoryId` it lists a category's subcategories;
 * with it, that subcategory's types. Reads the shared tree — no request per
 * level.
 */
function CategoryScreen() {
  const { categoryId } = useParams<{ categoryId: string }>();
  const subcategoryId = useSearchParams().get('subcategoryId') ?? undefined;
  const { t } = useI18n();
  const router = useRouter();
  const { categories, isLoading, isError, refetch } = useCategories();

  const category = categories?.find((c) => c.id === categoryId);
  const subcategory = subcategoryId
    ? category?.subcategories?.find((s) => s.id === subcategoryId)
    : undefined;
  const level = subcategory ?? category;
  const allItemsLabel = t('shell.catalogAllItems');
  const rows = useMemo(
    () => buildRows(category, subcategory, allItemsLabel),
    [category, subcategory, allItemsLabel],
  );

  const title = level ? (
    <TranslatedText text={level.name} textLang={level.nameLang} />
  ) : (
    t('shell.catalogTitle')
  );

  let body: React.ReactNode;
  if (isLoading && !categories) {
    body = (
      <ul>
        {SKELETON_ROWS.map((i) => (
          <li key={i} className="flex min-h-20 items-center gap-4 border-b border-border px-4 py-3">
            <span className="h-14 w-14 rounded-[10px] bg-surface-elevated animate-pulse-soft" />
            <span className="h-[18px] w-[55%] rounded-lg bg-surface-elevated animate-pulse-soft" />
          </li>
        ))}
      </ul>
    );
  } else if (isError && !categories) {
    body = (
      <EmptyState
        icon="alert-circle-outline"
        title={t('shell.error')}
        action={
          <button type="button" onClick={refetch} className="t-strong h-11 rounded-xl bg-primary px-6 text-[15px] text-ink">
            {t('shell.retry')}
          </button>
        }
      />
    );
  } else if (!category || (subcategoryId && !subcategory)) {
    // Stale deep link or a category removed since the tree was cached.
    body = (
      <EmptyState
        icon="grid-outline"
        title={t('shell.catalogEmpty')}
        action={
          <button type="button" onClick={() => router.push('/catalog')} className="t-strong h-11 rounded-xl bg-primary px-6 text-[15px] text-ink">
            {t('shell.back')}
          </button>
        }
      />
    );
  } else {
    body = (
      <ul className="pb-4">
        {rows.map((row, index) => (
          <li key={row.id}>
            <Link
              href={row.href}
              className="flex min-h-20 items-center gap-4 border-b border-border px-4 py-3 transition-colors active:bg-surface md:px-0"
            >
              {/* Alternating tile tints: warm elevated on even rows, neutral surface on odd. */}
              <span
                className={cn(
                  'flex h-14 w-14 shrink-0 items-center justify-center rounded-[10px] border border-border',
                  index % 2 === 1 ? 'bg-surface' : 'bg-surface-elevated',
                )}
              >
                <IonIcon name={rowIcon(index)} size={26} className="text-primary-light" />
              </span>
              <span
                className={cn(
                  'line-clamp-2 min-w-0 flex-1 text-[17px] leading-[22px] text-cream',
                  row.emphasized ? 't-strong' : 't-label',
                )}
              >
                {row.labelLang !== undefined || !row.emphasized ? (
                  <TranslatedText text={row.label} textLang={row.labelLang} />
                ) : (
                  row.label
                )}
              </span>
              {row.drillsDown ? (
                <IonIcon name="chevron-forward" size={18} className="text-muted rtl:-scale-x-100" />
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="flex flex-1 flex-col md:mx-auto md:w-full md:max-w-3xl md:px-6 md:py-8">
      <StackHeader title={title} backHref="/catalog" />
      <h1 className="t-hero hidden pb-4 text-cream md:block">{title}</h1>
      {body}
    </div>
  );
}

export default function CategoryPage() {
  return (
    <Suspense fallback={null}>
      <CategoryScreen />
    </Suspense>
  );
}
