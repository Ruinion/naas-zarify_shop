'use client';

import type { LegalDocumentSlug } from '@zarify/shared-types';
import { useI18n } from '@/lib/i18n';
import { StackHeader } from '@/components/shell/StackHeader';

/**
 * The phone stack header of a legal page, titled in the UI language, plus a
 * note that the text itself is Russian (the governing language) for buyers
 * who read the shop in another language.
 */
export function LegalHeader({ slug }: { slug: LegalDocumentSlug | null }) {
  const { t, locale } = useI18n();
  return (
    <>
      <StackHeader title={slug ? t(`legal.docs.${slug}`) : t('legal.title')} backHref={slug ? '/legal' : '/settings'} />
      {locale !== 'ru' ? (
        <p className="t-body mx-4 mt-2 rounded-xl border border-border bg-surface px-3 py-2 text-[13px] text-cream-dim md:mx-0">
          {t('legal.russianOnly')}
        </p>
      ) : null}
    </>
  );
}
