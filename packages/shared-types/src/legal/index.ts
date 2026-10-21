import type { LegalDocument, LegalDocumentSlug } from './types';
import { PRIVACY_POLICY } from './privacy-policy';
import { PERSONAL_DATA_CONSENT } from './personal-data-consent';
import { TERMS_OF_USE } from './terms-of-use';
import { AGENCY_OFFER } from './agency-offer';

export * from './types';
export * from './operator';
export * from './links';
export { PRIVACY_POLICY, PERSONAL_DATA_CONSENT, TERMS_OF_USE, AGENCY_OFFER };

/** Every document, in the order the "Legal information" lists show them. */
export const LEGAL_DOCUMENTS: Readonly<Record<LegalDocumentSlug, LegalDocument>> = {
  privacy: PRIVACY_POLICY,
  consent: PERSONAL_DATA_CONSENT,
  terms: TERMS_OF_USE,
  offer: AGENCY_OFFER,
};

export const LEGAL_DOCUMENT_SLUGS: readonly LegalDocumentSlug[] = ['privacy', 'consent', 'terms', 'offer'];

export function isLegalDocumentSlug(value: unknown): value is LegalDocumentSlug {
  return typeof value === 'string' && (LEGAL_DOCUMENT_SLUGS as readonly string[]).includes(value);
}
