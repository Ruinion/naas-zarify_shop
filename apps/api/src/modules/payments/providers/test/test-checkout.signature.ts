import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Test-checkout links are public (the buyer's browser opens them), so the
 * payment id in the URL is signed: without the signature anyone could settle
 * any pending test payment by guessing ids.
 */
export function signTestCheckout(paymentId: string, secret: string): string {
  return createHmac('sha256', secret).update(paymentId).digest('hex');
}

export function verifyTestCheckout(
  paymentId: string,
  signature: string | undefined,
  secret: string,
): boolean {
  if (!signature || !/^[0-9a-f]{64}$/.test(signature)) return false;
  const expected = Buffer.from(signTestCheckout(paymentId, secret), 'hex');
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}
