import { isAxiosError } from 'axios';
import { NOT_WHOLE_LOTS, NO_EXCHANGE_RATE } from '@zarify/shared-types';

/**
 * Extracts the raw message from an API/JS error. Server messages are English
 * NestJS strings, so they are never shown to users directly — see
 * getUserErrorMessage.
 */
export function getRawErrorMessage(error: unknown): string | null {
  if (isAxiosError(error)) {
    const data = error.response?.data as { message?: string | string[] } | undefined;
    const message = data?.message;
    if (Array.isArray(message)) return message.join('\n');
    if (typeof message === 'string' && message) return message;
    return error.message || null;
  }
  if (error instanceof Error && error.message) return error.message;
  return null;
}

/** HTTP status and the API's machine-readable `code` (e.g. sign-up errors). */
export function getApiErrorInfo(error: unknown): { status?: number; code?: string } {
  if (!isAxiosError(error)) return {};
  const data = error.response?.data as { code?: unknown } | undefined;
  return { status: error.response?.status, code: typeof data?.code === 'string' ? data.code : undefined };
}

/**
 * The i18n key for a failed checkout step (cart sync or order creation): the
 * API's own reason when the buyer can act on it — a line between lots, or no
 * exchange rate yet — else `fallbackKey`.
 */
export function checkoutErrorKey(error: unknown, fallbackKey: string): string {
  const { code } = getApiErrorInfo(error);
  if (code === NOT_WHOLE_LOTS) return 'checkout.lotsError';
  if (code === NO_EXCHANGE_RATE) return 'checkout.noRate';
  return fallbackKey;
}

/**
 * User-facing error text: always the translated `fallback` passed by the
 * caller (e.g. t('common.genericError')). In development builds the raw
 * server/JS message is appended so the cause stays visible while testing.
 */
export function getUserErrorMessage(error: unknown, fallback: string): string {
  if (!__DEV__) return fallback;
  const raw = getRawErrorMessage(error);
  return raw ? `${fallback}\n\n[dev] ${raw}` : fallback;
}
