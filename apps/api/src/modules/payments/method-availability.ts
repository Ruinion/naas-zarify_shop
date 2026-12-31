import type { AccountType, Country, PaymentProvider, PaymentPurpose } from '@prisma/client';
import type { Decimal } from '@prisma/client/runtime/library';

/** The fields of a `PaymentMethod` row that decide whether it is offered. */
export interface MethodCandidate {
  code: string;
  provider: PaymentProvider;
  countries: Country[];
  accountTypes: AccountType[];
  purposes: PaymentPurpose[];
  minAmount: Decimal | null;
  maxAmount: Decimal | null;
  isEnabled: boolean;
  sortOrder: number;
}

export interface AvailabilityContext {
  /** The order's destination country — the buyer's payment region. */
  country: Country;
  accountType: AccountType;
  purpose: PaymentPurpose;
  amount: Decimal;
  /** Adapter registered, credentials present and the row's settings valid. */
  isProviderReady: (method: MethodCandidate) => boolean;
}

/**
 * The methods a buyer may use to pay `ctx.amount` for `ctx.purpose`, in display
 * order. Empty `accountTypes` / `purposes` lists mean "no restriction".
 */
export function selectAvailableMethods<T extends MethodCandidate>(
  methods: readonly T[],
  ctx: AvailabilityContext,
): T[] {
  return methods
    .filter(
      (m) =>
        m.isEnabled &&
        m.countries.includes(ctx.country) &&
        (m.accountTypes.length === 0 || m.accountTypes.includes(ctx.accountType)) &&
        (m.purposes.length === 0 || m.purposes.includes(ctx.purpose)) &&
        (m.minAmount === null || ctx.amount.gte(m.minAmount)) &&
        (m.maxAmount === null || ctx.amount.lte(m.maxAmount)) &&
        ctx.isProviderReady(m),
    )
    .sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code));
}
