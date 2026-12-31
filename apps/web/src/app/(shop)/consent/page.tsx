import { PERSONAL_DATA_CONSENT } from '@zarify/shared-types';
import { LegalDocumentPage, legalMetadata } from '@/components/legal/LegalDocumentPage';

/** Consent to personal-data processing (152-ФЗ art. 9), ticked separately at sign-up. */
export const metadata = legalMetadata(PERSONAL_DATA_CONSENT);

export default function ConsentPage() {
  return <LegalDocumentPage doc={PERSONAL_DATA_CONSENT} />;
}
