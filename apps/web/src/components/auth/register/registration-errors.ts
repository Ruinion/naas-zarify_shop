import { REGISTRATION_ERRORS, type RegistrationErrorField } from '@zarify/shared-types';

/** Where a sign-up error from the API belongs, and which text explains it. */
export interface RegistrationErrorView {
  field?: RegistrationErrorField;
  key: string;
}

/** Maps the API's `code` (shared REGISTRATION_ERRORS) to the form. */
export function registrationErrorView(code: string | undefined): RegistrationErrorView {
  const known = code ? REGISTRATION_ERRORS[code] : undefined;
  return known ? { field: known.field, key: `auth.${known.textKey}` } : { key: 'auth.registerError' };
}
