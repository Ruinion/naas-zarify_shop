'use client';

import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { EmptyState } from '@/components/shell/EmptyState';

/** Any unknown URL, and a product the API no longer has: a real 404 with a way back. */
export default function NotFound() {
  const { t } = useI18n();
  return (
    <div className="flex flex-1 flex-col md:py-16">
      <EmptyState
        icon="search-outline"
        title={t('notFound.title')}
        hint={t('notFound.hint')}
        action={
          <Link href="/catalog" className="t-strong inline-flex h-11 items-center rounded-xl bg-primary px-6 text-[15px] text-ink">
            {t('product.backToCatalog')}
          </Link>
        }
      />
    </div>
  );
}
