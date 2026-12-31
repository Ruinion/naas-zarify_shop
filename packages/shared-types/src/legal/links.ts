import type { LegalDocumentSlug } from './types';
import { LEGAL_SITE_URL } from './operator';

/** A run of document text; `href` makes it a link (https URL or mailto:). */
export interface LegalTextSegment {
  text: string;
  href?: string;
}

// Full https URLs and e-mail addresses. Bare host names (flagcdn.com) stay text.
const LINK_RE = /https:\/\/[^\s,;«»()]+|[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
// A clause may end right after a link: the full stop is not part of it.
const TRAILING_PUNCTUATION_RE = /[.:]+$/;

/** Splits a paragraph into plain text and links, so both clients can render them tappable. */
export function splitLegalLinks(text: string): LegalTextSegment[] {
  const segments: LegalTextSegment[] = [];
  const re = new RegExp(LINK_RE.source, 'g');
  let last = 0;
  let match = re.exec(text);
  while (match) {
    const link = match[0].replace(TRAILING_PUNCTUATION_RE, '');
    if (match.index > last) segments.push({ text: text.slice(last, match.index) });
    segments.push({ text: link, href: link.startsWith('https://') ? link : `mailto:${link}` });
    last = match.index + link.length;
    match = re.exec(text);
  }
  if (last < text.length) segments.push({ text: text.slice(last) });
  return segments;
}

/** The document a link points at when it is one of ours (`https://…/privacy` → 'privacy'). */
export function legalSlugForHref(href: string): LegalDocumentSlug | null {
  const prefix = `${LEGAL_SITE_URL}/`;
  if (!href.startsWith(prefix)) return null;
  const path = href.slice(prefix.length);
  return path === 'privacy' || path === 'consent' || path === 'terms' || path === 'offer' ? path : null;
}
