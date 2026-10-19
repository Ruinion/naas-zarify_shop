import { accountDeletionFailure, ACCOUNT_DELETION_CODES } from '@zarify/shared-types';

// The refusal reader lives in packages/shared-types so the web shop and the app
// word the same refusal the same way; that package has no test runner, so it
// is tested here (as password.test.ts does for the password rules).

describe('accountDeletionFailure', () => {
  it('reads a wrong password', () => {
    expect(accountDeletionFailure(400, { statusCode: 400, code: ACCOUNT_DELETION_CODES.WRONG_PASSWORD })).toEqual({
      problem: 'wrongPassword',
      orders: [],
    });
  });

  it('reads the orders still in progress, keeping only order numbers', () => {
    expect(accountDeletionFailure(409, { code: 'ACTIVE_ORDERS', orders: ['ZS-1', 42, 'ZS-2'] })).toEqual({
      problem: 'activeOrders',
      orders: ['ZS-1', 'ZS-2'],
    });
  });

  it('reads a staff account', () => {
    expect(accountDeletionFailure(403, { code: 'STAFF_ACCOUNT' }).problem).toBe('staffAccount');
  });

  it('reads the rate limit from the status alone', () => {
    expect(accountDeletionFailure(429, { message: 'Too many attempts' })).toEqual({ problem: 'tooManyAttempts', orders: [] });
  });

  it('falls back to unknown for anything else', () => {
    expect(accountDeletionFailure(500, { message: 'boom' }).problem).toBe('unknown');
    expect(accountDeletionFailure(undefined, undefined).problem).toBe('unknown');
    expect(accountDeletionFailure(400, { code: 'SOMETHING_NEW' }).problem).toBe('unknown');
  });

  it('never lists orders for another refusal', () => {
    expect(accountDeletionFailure(400, { code: 'WRONG_PASSWORD', orders: ['ZS-1'] }).orders).toEqual([]);
  });
});
