import Link from 'next/link';
import type { Metadata } from 'next';
import { LEGAL_DOCUMENTS, LEGAL_DOCUMENT_SLUGS, LEGAL_REQUISITES } from '@zarify/shared-types';
import { LegalHeader } from '@/components/legal/LegalHeader';
import { IonIcon } from '@/components/shell/IonIcon';

export const metadata: Metadata = {
  title: 'Правовая информация — Naas-Zarify',
  description: 'Политика конфиденциальности, согласие на обработку персональных данных, пользовательское соглашение и агентский договор Naas-Zarify.',
};

/** Every legal document and the operator's requisites, in one place (Settings → Legal information). */
export default function LegalPage() {
  return (
    <div className="flex flex-1 flex-col pb-10 md:mx-auto md:w-full md:max-w-3xl md:px-6 md:py-8">
      <LegalHeader slug={null} />
      <div lang="ru" dir="ltr">
        <h1 className="t-hero hidden text-cream md:block">Правовая информация</h1>
        <ul className="mx-[14px] mt-4 overflow-hidden rounded-2xl border border-border bg-surface md:mx-0">
          {LEGAL_DOCUMENT_SLUGS.map((slug) => (
            <li key={slug} className="border-b border-border last:border-b-0">
              <Link
                href={`/${slug}`}
                className="flex min-h-[52px] items-center gap-3 px-4 py-3 active:bg-surface-elevated hover:bg-surface-elevated"
              >
                <IonIcon name="document-text-outline" size={20} className="shrink-0 text-cream-dim" />
                <span className="min-w-0 flex-1">
                  <span className="t-label block text-base text-cream">{LEGAL_DOCUMENTS[slug].title}</span>
                  <span className="t-body block text-[13px] text-cream-dim">{LEGAL_DOCUMENTS[slug].edition}</span>
                </span>
                <IonIcon name="chevron-forward" size={18} className="text-muted" />
              </Link>
            </li>
          ))}
        </ul>
        <section className="mx-[14px] mt-6 md:mx-0">
          <h2 className="t-label px-1 text-xs uppercase tracking-wider text-cream-dim">Реквизиты</h2>
          <ul className="mt-2 space-y-1 rounded-2xl border border-border bg-surface p-4">
            {LEGAL_REQUISITES.map((line) => (
              <li key={line} className="t-body text-[15px] text-cream-dim">{line}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
