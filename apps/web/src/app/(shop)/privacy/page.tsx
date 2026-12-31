import { PRIVACY_POLICY } from '@zarify/shared-types';
import { LegalDocumentPage, legalMetadata } from '@/components/legal/LegalDocumentPage';

/**
 * Privacy policy (152-ФЗ art. 18.1), linked from the footer, sign-up, the
 * app's login screen and Profile; the RuStore and Play listings point here.
 */
export const metadata = legalMetadata(PRIVACY_POLICY);

export default function PrivacyPage() {
  return <LegalDocumentPage doc={PRIVACY_POLICY} />;
}
