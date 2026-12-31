import Link from 'next/link';
import { legalSlugForHref, splitLegalLinks } from '@zarify/shared-types';

const LINK_CLASS = 'text-primary underline underline-offset-2 break-words hover:text-primary-light';

/**
 * A run of document text with its URLs and e-mail addresses made clickable.
 * Links to our own documents stay inside the shop (client-side navigation).
 */
export function LegalText({ text }: { text: string }) {
  return (
    <>
      {splitLegalLinks(text).map((segment, i) => {
        if (!segment.href) return segment.text;
        const slug = legalSlugForHref(segment.href);
        if (slug) {
          return <Link key={i} href={`/${slug}`} className={LINK_CLASS}>{segment.text}</Link>;
        }
        const external = segment.href.startsWith('https://');
        return (
          <a
            key={i}
            href={segment.href}
            className={LINK_CLASS}
            {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          >
            {segment.text}
          </a>
        );
      })}
    </>
  );
}
