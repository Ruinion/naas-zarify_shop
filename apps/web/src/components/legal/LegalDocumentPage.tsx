import Link from 'next/link';
import type { Metadata } from 'next';
import {
  LEGAL_DOCUMENTS,
  LEGAL_DOCUMENT_SLUGS,
  type LegalBlock,
  type LegalDocument,
} from '@zarify/shared-types';
import { LegalHeader } from './LegalHeader';
import { LegalText } from './LegalText';

const PARAGRAPH = 't-body mt-2.5 text-[15px] leading-relaxed text-cream-dim';

/** Russian title and description: the page is the governing Russian text. */
export function legalMetadata(doc: LegalDocument): Metadata {
  return {
    title: `${doc.title} — Naas-Zarify`,
    description: `${doc.title}. ${doc.edition}`,
  };
}

function Block({ block }: { block: LegalBlock }) {
  switch (block.type) {
    case 'p':
      return <p className={PARAGRAPH}><LegalText text={block.text} /></p>;
    case 'subheading':
      return <h3 className="t-label mt-5 text-[15px] text-cream">{block.text}</h3>;
    case 'list':
      return (
        <ul className="mt-2.5 list-disc space-y-1.5 ps-5">
          {block.items.map((item) => (
            <li key={item} className="t-body text-[15px] leading-relaxed text-cream-dim"><LegalText text={item} /></li>
          ))}
        </ul>
      );
    case 'fields':
      return (
        <dl className="mt-2.5 space-y-2 rounded-xl border border-border bg-surface p-3">
          {block.rows.map((row) => (
            <div key={row.label}>
              <dt className="t-label text-[13px] uppercase tracking-wider text-cream">{row.label}</dt>
              <dd className="t-body text-[15px] leading-relaxed text-cream-dim"><LegalText text={row.text} /></dd>
            </div>
          ))}
        </dl>
      );
  }
}

/** Links to the other documents, under each one. */
function OtherDocuments({ current }: { current: LegalDocument['slug'] }) {
  return (
    <nav aria-label="Другие документы" className="mt-10 border-t border-border pt-5">
      <h2 className="t-label text-xs uppercase tracking-wider text-cream-dim">Другие документы</h2>
      <ul className="mt-2 space-y-1.5">
        {LEGAL_DOCUMENT_SLUGS.filter((slug) => slug !== current).map((slug) => (
          <li key={slug}>
            <Link href={`/${slug}`} className="t-body text-[15px] text-primary underline underline-offset-2">
              {LEGAL_DOCUMENTS[slug].title}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * One legal document, rendered on the server in Russian whatever the UI
 * language: the stores and Roskomnadzor read the Russian text, and the
 * moderators' browsers may ask for English.
 */
export function LegalDocumentPage({ doc }: { doc: LegalDocument }) {
  return (
    <div className="flex flex-1 flex-col pb-10 md:mx-auto md:w-full md:max-w-3xl md:px-6 md:py-8">
      <LegalHeader slug={doc.slug} />
      <article className="px-4 pt-2 md:px-0" lang="ru" dir="ltr">
        {/* Phones show the title in the stack header instead. */}
        <h1 className="t-hero hidden text-cream md:block">{doc.title}</h1>
        <p className="t-body mt-2 text-[13px] text-cream-dim">{doc.edition}</p>
        {doc.sections.map((section) => (
          <section key={section.heading} className="mt-7">
            <h2 className="t-title text-[17px] text-cream">{section.heading}</h2>
            {section.blocks.map((block, i) => <Block key={i} block={block} />)}
          </section>
        ))}
        <OtherDocuments current={doc.slug} />
      </article>
    </div>
  );
}
