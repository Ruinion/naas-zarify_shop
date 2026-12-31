// Guessing a password costs the same everywhere it can be tried without a
// session: login and cancelling a registration share one counter per email, so
// the second endpoint gives nobody extra attempts.

export const LOGIN_RATE_LIMIT = { maxAttempts: 5, windowSeconds: 300 }; // 5 attempts per 5 min

/** `email` in the lower case the accounts are stored in. */
export function loginRateLimitKey(email: string): string {
  return `rate:login:${email}`;
}
