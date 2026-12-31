// Deleting one's own account (POST /profile/delete-account), shared by the web
// shop and the app. App Store guideline 5.1.1(v) and Google Play require that a
// buyer can delete the account from inside the app; 152-ФЗ requires erasing the
// personal data once consent is withdrawn, except what accounting law keeps.
// A buyer who is not approved yet cannot sign in; they do the same by
// cancelling the registration (POST /auth/cancel-registration).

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

/** Login refusals after which the buyer can cancel the registration instead of waiting. */
const CANCELLABLE_LOGIN_CODES: readonly string[] = [
  'REGISTRATION_PENDING',
  'REGISTRATION_REJECTED',
  'REGISTRATION_RESUBMIT',
];

/** True when a failed login proves the password and the account is not approved. */
export function canCancelRegistration(loginErrorCode: string | undefined): boolean {
  return loginErrorCode !== undefined && CANCELLABLE_LOGIN_CODES.includes(loginErrorCode);
}

/** Why cancelling was refused, as the clients word it. */
export type RegistrationCancelProblem =
  | 'wrongCredentials'
  /** Approved in the meantime: the account is deleted after signing in. */
  | 'alreadyApproved'
  | 'activeOrders'
  | 'tooManyAttempts'
  | 'unknown';

export interface RegistrationCancelFailure {
  problem: RegistrationCancelProblem;
  /** activeOrders: the numbers of the orders still in progress. */
  orders: string[];
}

/** Reads the reason out of a refused POST /auth/cancel-registration. */
export function registrationCancelFailure(status: number | undefined, body: unknown): RegistrationCancelFailure {
  if (status === 401) return { problem: 'wrongCredentials', orders: [] };
  if (typeof body === 'object' && body !== null && (body as { code?: unknown }).code === 'CANCEL_NOT_ALLOWED') {
    return { problem: 'alreadyApproved', orders: [] };
  }
  const { problem, orders } = accountDeletionFailure(status, body);
  return problem === 'activeOrders' || problem === 'tooManyAttempts'
    ? { problem, orders }
    : { problem: 'unknown', orders: [] };
}
