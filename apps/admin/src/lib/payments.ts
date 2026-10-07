import { isAxiosError } from 'axios';
import type {
  ConfirmOrderDto,
  OrderDetail,
  PaymentMethodAdmin,
  PaymentSettingsView,
  PaymentStage,
  RecordManualPaymentDto,
} from '@zarify/shared-types';
import { apiGet, apiPatch, apiPost } from './api';

// ─── API (docs/plans/2026-10-06-multi-provider-payments.md §4) ───

export const paymentsAdminApi = {
  confirmOrder: (orderId: string, dto: ConfirmOrderDto) =>
    apiPost<OrderDetail>(`/orders/${orderId}/confirm`, dto),
  recordPayment: (orderId: string, dto: RecordManualPaymentDto) =>
    apiPost<OrderDetail>(`/orders/${orderId}/payments/manual`, dto),
  markReceived: (paymentId: string, dto: { reference: string; receivedAt?: string }) =>
    apiPost<OrderDetail>(`/payments/${paymentId}/mark-received`, dto),
  cancelAttempt: (paymentId: string) => apiPost<OrderDetail>(`/payments/${paymentId}/cancel`),

  listMethods: () => apiGet<PaymentMethodAdmin[]>('/payment-methods'),
  createMethod: (dto: NewPaymentMethod) => apiPost<PaymentMethodAdmin>('/payment-methods', dto),
  updateMethod: (id: string, dto: PaymentMethodChanges) =>
    apiPatch<PaymentMethodAdmin>(`/payment-methods/${id}`, dto),

  getSettings: () => apiGet<PaymentSettingsView>('/payment-settings'),
  updateSettings: (depositPercent: number) =>
    apiPatch<PaymentSettingsView>('/payment-settings', { depositPercent }),
};

/** Writable fields of a method; `null` clears an optional one. */
export type PaymentMethodChanges = Partial<
  Omit<PaymentMethodAdmin, 'id' | 'code' | 'provider' | 'providerReady' | 'settingsErrors'>
>;

export type NewPaymentMethod = PaymentMethodChanges & {
  code: string;
  provider: PaymentMethodAdmin['provider'];
  name: string;
};

/**
 * The API's own words for a failed request (Nest sends `message` as a string
 * or, for validation, a list), else the fallback. Axios's "Request failed with
 * status code 400" tells a manager nothing.
 */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (isAxiosError(error)) {
    const message = (error.response?.data as { message?: unknown } | undefined)?.message;
    if (Array.isArray(message) && message.length > 0) return message.join('; ');
    if (typeof message === 'string' && message.trim() !== '') return message;
  }
  return fallback;
}

// ─── Presentation ───

/** antd Tag colours per stage. */
export const STAGE_COLORS: Record<PaymentStage, string> = {
  AWAITING_DEPOSIT: 'gold',
  AWAITING_CONFIRMATION: 'blue',
  AWAITING_BALANCE: 'orange',
  PAID: 'green',
  OVERPAID: 'red',
  REFUND_REVIEW: 'red',
  NONE: 'default',
};

export const ATTEMPT_STATUS_COLORS: Record<string, string> = {
  PENDING: 'gold',
  SUCCEEDED: 'green',
  FAILED: 'red',
  CANCELED: 'default',
};

export const PAYMENT_STAGES: readonly PaymentStage[] = [
  'AWAITING_DEPOSIT',
  'AWAITING_CONFIRMATION',
  'AWAITING_BALANCE',
  'PAID',
  'OVERPAID',
  'REFUND_REVIEW',
  'NONE',
];

/** Exact roubles with kopecks: payments must not be rounded for display. */
export function formatRubExact(value: number): string {
  const sign = value < 0 ? '−' : '';
  const [whole, dec] = Math.abs(value).toFixed(2).split('.');
  return `${sign}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}.${dec} ₽`;
}

/**
 * "YYYY-MM-DD" from a native date input → ISO noon (UTC), so no timezone shifts
 * the day — but never later than now: the API refuses a future receipt date,
 * and noon UTC of today is still ahead until 15:00 in Moscow.
 */
export function dateToIso(day: string | undefined, now: Date = new Date()): string | undefined {
  if (!day) return undefined;
  const noon = Date.parse(`${day}T12:00:00.000Z`);
  if (Number.isNaN(noon)) return undefined;
  return new Date(Math.min(noon, now.getTime())).toISOString();
}

/** The manager's calendar day as "YYYY-MM-DD" — default and upper bound of "received on" inputs. */
export function todayIsoDate(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Final total as the API will compute it: subtotal + final delivery + adjustment. */
export function previewFinalTotal(subtotal: number, finalDelivery: number, adjustment: number): number {
  return Math.round((subtotal + finalDelivery + adjustment) * 100) / 100;
}
