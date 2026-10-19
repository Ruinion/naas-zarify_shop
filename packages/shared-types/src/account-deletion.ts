// Deleting one's own account (POST /profile/delete-account), shared by the web
// shop and the app. App Store guideline 5.1.1(v) and Google Play require that a
// buyer can delete the account from inside the app; 152-ФЗ requires erasing the
// personal data once consent is withdrawn, except what accounting law keeps.

/** Body of POST /profile/delete-account; the API refuses any other field. */
export interface DeleteAccountDto {
  /** The current password: a stolen session alone cannot delete the account. */
  password: string;
}

/** The `code` of each refusal in the API's error body. */
export const ACCOUNT_DELETION_CODES = {
  WRONG_PASSWORD: 'WRONG_PASSWORD',
  /** Orders still in progress: they need the buyer's contacts until they end. */
  ACTIVE_ORDERS: 'ACTIVE_ORDERS',
  /** Staff accounts are removed by the owner, not by themselves. */
  STAFF_ACCOUNT: 'STAFF_ACCOUNT',
} as const;

export type AccountDeletionCode = (typeof ACCOUNT_DELETION_CODES)[keyof typeof ACCOUNT_DELETION_CODES];

/** Why the deletion was refused, as the clients word it. */
export type AccountDeletionProblem =
  | 'wrongPassword'
  | 'activeOrders'
  | 'staffAccount'
  | 'tooManyAttempts'
  | 'unknown';

export interface AccountDeletionFailure {
  problem: AccountDeletionProblem;
  /** ACTIVE_ORDERS: the numbers of the orders still in progress. */
  orders: string[];
}

/** Order statuses after which an order no longer needs the buyer: anything else blocks deletion. */
export const FINAL_ORDER_STATUSES = ['DELIVERED', 'CANCELLED'] as const;

const PROBLEM_BY_CODE: Record<AccountDeletionCode, AccountDeletionProblem> = {
  WRONG_PASSWORD: 'wrongPassword',
  ACTIVE_ORDERS: 'activeOrders',
  STAFF_ACCOUNT: 'staffAccount',
};

/** Reads the reason out of a refused POST /profile/delete-account. */
export function accountDeletionFailure(status: number | undefined, body: unknown): AccountDeletionFailure {
  if (status === 429) return { problem: 'tooManyAttempts', orders: [] };
  if (typeof body !== 'object' || body === null) return { problem: 'unknown', orders: [] };
  const { code, orders } = body as { code?: unknown; orders?: unknown };
  const problem = typeof code === 'string' && code in PROBLEM_BY_CODE
    ? PROBLEM_BY_CODE[code as AccountDeletionCode]
    : 'unknown';
  const numbers = Array.isArray(orders) ? orders.filter((o): o is string => typeof o === 'string') : [];
  return { problem, orders: problem === 'activeOrders' ? numbers : [] };
}
