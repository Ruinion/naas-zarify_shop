import { formatStoredPhone } from '@zarify/shared-types';

/** Display form of a stored E.164 (or legacy) phone for admin tables. */
export function formatPhone(raw: string | null): string | null {
  if (!raw) return null;
  const formatted = formatStoredPhone(raw);
  return formatted || raw;
}
