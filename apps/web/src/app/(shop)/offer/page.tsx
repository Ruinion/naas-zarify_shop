import { AGENCY_OFFER } from '@zarify/shared-types';
import { LegalDocumentPage, legalMetadata } from '@/components/legal/LegalDocumentPage';

/** Agency agreement (public offer): accepted at sign-up and by placing an order. */
export const metadata = legalMetadata(AGENCY_OFFER);

export default function OfferPage() {
  return <LegalDocumentPage doc={AGENCY_OFFER} />;
}
