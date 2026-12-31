import { TERMS_OF_USE } from '@zarify/shared-types';
import { LegalDocumentPage, legalMetadata } from '@/components/legal/LegalDocumentPage';

/** Terms of use of the shop and the app, accepted at sign-up. */
export const metadata = legalMetadata(TERMS_OF_USE);

export default function TermsPage() {
  return <LegalDocumentPage doc={TERMS_OF_USE} />;
}
