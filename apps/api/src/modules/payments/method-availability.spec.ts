import { Decimal } from '@prisma/client/runtime/library';
import { AccountType, Country, PaymentProvider, PaymentPurpose } from '@prisma/client';
import {
  selectAvailableMethods,
  type AvailabilityContext,
  type MethodCandidate,
} from './method-availability';

const method = (overrides: Partial<MethodCandidate> = {}): MethodCandidate => ({
  code: 'yookassa',
  provider: PaymentProvider.YOOKASSA,
  countries: [Country.RU],
  accountTypes: [],
  purposes: [],
  minAmount: null,
  maxAmount: null,
  isEnabled: true,
  sortOrder: 0,
  ...overrides,
});

const context = (overrides: Partial<AvailabilityContext> = {}): AvailabilityContext => ({
  country: Country.RU,
  accountType: AccountType.INDIVIDUAL,
  purpose: PaymentPurpose.DEPOSIT,
  amount: new Decimal('500.00'),
  isProviderReady: () => true,
  ...overrides,
});

const codes = (methods: MethodCandidate[]) => methods.map((m) => m.code);

describe('selectAvailableMethods', () => {
  test('offers an enabled, ready method for its country', () => {
    expect(codes(selectAvailableMethods([method()], context()))).toEqual(['yookassa']);
  });

  test('hides a disabled method', () => {
    expect(selectAvailableMethods([method({ isEnabled: false })], context())).toEqual([]);
  });

  test('hides a method whose provider is not ready', () => {
    const ctx = context({ isProviderReady: () => false });

    expect(selectAvailableMethods([method()], ctx)).toEqual([]);
  });

  test('hides a method that is not offered in the order country', () => {
    expect(selectAvailableMethods([method()], context({ country: Country.TR }))).toEqual([]);
  });

  test('restricts by account type only when account types are listed', () => {
    const legalOnly = method({ code: 'invoice', accountTypes: [AccountType.LEGAL] });
    const everyone = method({ code: 'card' });

    const forPerson = selectAvailableMethods([legalOnly, everyone], context());
    const forCompany = selectAvailableMethods(
      [legalOnly, everyone],
      context({ accountType: AccountType.LEGAL }),
    );

    expect(codes(forPerson)).toEqual(['card']);
    expect(codes(forCompany)).toEqual(['card', 'invoice']);
  });

  test('restricts by purpose only when purposes are listed', () => {
    const balanceOnly = method({ code: 'invoice', purposes: [PaymentPurpose.BALANCE] });

    expect(selectAvailableMethods([balanceOnly], context())).toEqual([]);
    expect(
      codes(selectAvailableMethods([balanceOnly], context({ purpose: PaymentPurpose.BALANCE }))),
    ).toEqual(['invoice']);
  });

  test('respects inclusive minimum and maximum amounts', () => {
    const bounded = method({ minAmount: new Decimal('100'), maxAmount: new Decimal('500') });

    expect(selectAvailableMethods([bounded], context({ amount: new Decimal('99.99') }))).toEqual([]);
    expect(selectAvailableMethods([bounded], context({ amount: new Decimal('100') }))).toHaveLength(1);
    expect(selectAvailableMethods([bounded], context({ amount: new Decimal('500') }))).toHaveLength(1);
    expect(selectAvailableMethods([bounded], context({ amount: new Decimal('500.01') }))).toEqual([]);
  });

  test('sorts by sort order, then by code', () => {
    const methods = [
      method({ code: 'b', sortOrder: 1 }),
      method({ code: 'c', sortOrder: 0 }),
      method({ code: 'a', sortOrder: 1 }),
    ];

    expect(codes(selectAvailableMethods(methods, context()))).toEqual(['c', 'a', 'b']);
  });

  test('does not mutate the input list', () => {
    const methods = [method({ code: 'b', sortOrder: 1 }), method({ code: 'a', sortOrder: 0 })];

    selectAvailableMethods(methods, context());

    expect(codes(methods)).toEqual(['b', 'a']);
  });
});
