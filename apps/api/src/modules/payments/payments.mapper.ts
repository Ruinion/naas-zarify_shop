import { PaymentPurpose, type Order, type Payment, type PaymentMethod } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import type {
  ContentLang,
  Country,
  Currency,
  OrderPaymentSummary,
  PaymentAccountType,
  PaymentMethodAdmin,
  PaymentMethodOption,
  PaymentProviderCode,
  PaymentView,
} from '@zarify/shared-types';
import { pickText } from '../../common/i18n/pick';
import { derivePaymentState } from './payment-state';
import type { MethodReadiness } from './providers/provider-registry';

// Prisma's generated enums are nominally distinct from the shared-types ones even
// though the string values are identical; the casts below bridge them (same
// approach as orders.mapper.ts).

export type PaymentWithMethod = Payment & { method?: { code: string } | null };

const money = (value: Decimal.Value): number => Number(new Decimal(value).toFixed(2));
const moneyOrNull = (value: Decimal.Value | null): number | null =>
  value === null ? null : money(value);

/**
 * Failure codes buyers may see. Anything else stored in `failure_reason` (a
 * provider's own wording, an internal error) is reported as `payment_failed`.
 */
const PUBLIC_FAILURE_REASONS = new Set([
  'provider_unavailable',
  'declined_by_tester',
  'canceled_by_manager',
  'superseded',
  'order_cancelled',
  'expired',
]);

const publicFailureReason = (reason: string | null): string | null =>
  reason === null ? null : PUBLIC_FAILURE_REASONS.has(reason) ? reason : 'payment_failed';

export function toPaymentView(p: PaymentWithMethod): PaymentView {
  return {
    id: p.id,
    provider: p.provider as PaymentProviderCode,
    methodCode: p.method?.code ?? null,
    purpose: p.purpose,
    status: p.status,
    amount: money(p.amount),
    currency: p.currency as Currency,
    reference: p.reference,
    failureReason: publicFailureReason(p.failureReason),
    createdAt: p.createdAt.toISOString(),
    paidAt: p.paidAt ? p.paidAt.toISOString() : null,
  };
}

export function toOrderPaymentSummary(
  o: Order & { payments: PaymentWithMethod[] },
): OrderPaymentSummary {
  const state = derivePaymentState(o);
  return {
    stage: state.stage,
    currency: o.currency as Currency,
    purpose: state.purpose,
    amountDue: money(state.amountDue),
    depositPercent: Number(o.depositPercent),
    depositAmount: money(o.depositAmount),
    finalDeliveryCost: moneyOrNull(o.finalDeliveryCost),
    priceAdjustment: moneyOrNull(o.priceAdjustment),
    adjustmentNote: o.adjustmentNote,
    finalTotal: moneyOrNull(o.finalTotal),
    confirmedAt: o.confirmedAt ? o.confirmedAt.toISOString() : null,
    paidAmount: money(o.paidAmount),
    payments: o.payments.map(toPaymentView),
  };
}

export function toMethodOption(
  m: PaymentMethod,
  flow: PaymentMethodOption['flow'],
  lang: ContentLang,
): PaymentMethodOption {
  return {
    code: m.code,
    provider: m.provider as PaymentProviderCode,
    flow,
    name: pickText(m, 'name', lang).value,
    description:
      m.description === null
        ? null
        : pickText({ ...m, description: m.description }, 'description', lang).value,
  };
}

export function toMethodAdmin(m: PaymentMethod, readiness: MethodReadiness): PaymentMethodAdmin {
  return {
    id: m.id,
    code: m.code,
    provider: m.provider as PaymentProviderCode,
    providerMethod: m.providerMethod,
    countries: m.countries as Country[],
    accountTypes: m.accountTypes as PaymentAccountType[],
    purposes: m.purposes,
    minAmount: moneyOrNull(m.minAmount),
    maxAmount: moneyOrNull(m.maxAmount),
    isEnabled: m.isEnabled,
    sortOrder: m.sortOrder,
    name: m.name,
    nameEn: m.nameEn,
    nameTr: m.nameTr,
    nameFa: m.nameFa,
    nameEs: m.nameEs,
    description: m.description,
    descriptionEn: m.descriptionEn,
    descriptionTr: m.descriptionTr,
    descriptionFa: m.descriptionFa,
    descriptionEs: m.descriptionEs,
    settings: (m.settings as Record<string, unknown> | null) ?? null,
    providerReady: readiness.providerReady,
    settingsErrors: readiness.settingsErrors,
  };
}

/**
 * What the money is for, in the words that go on a bank payment order and a
 * provider receipt. Russian, because Russian banks and YooKassa expect it.
 */
export function paymentPurposeText(
  orderNumber: string,
  purpose: PaymentPurpose,
  depositPercent: Decimal.Value,
): string {
  const stage =
    purpose === PaymentPurpose.DEPOSIT
      ? `предоплата ${new Decimal(depositPercent).toString()}%`
      : 'окончательный расчёт';
  return `Оплата по заказу ${orderNumber} (${stage})`;
}
