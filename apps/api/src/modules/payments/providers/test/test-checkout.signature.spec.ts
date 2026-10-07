import { signTestCheckout, verifyTestCheckout } from './test-checkout.signature';

describe('test checkout link signature', () => {
  const secret = 'a-test-signing-secret-that-is-long-enough';

  test('a link signed with the secret verifies', () => {
    const sig = signTestCheckout('payment-1', secret);

    expect(verifyTestCheckout('payment-1', sig, secret)).toBe(true);
  });

  test('a signature does not verify for another payment', () => {
    const sig = signTestCheckout('payment-1', secret);

    expect(verifyTestCheckout('payment-2', sig, secret)).toBe(false);
  });

  test('a signature made with another secret does not verify', () => {
    const sig = signTestCheckout('payment-1', 'some-other-secret-of-sufficient-length');

    expect(verifyTestCheckout('payment-1', sig, secret)).toBe(false);
  });

  test('malformed signatures are rejected without throwing', () => {
    expect(verifyTestCheckout('payment-1', '', secret)).toBe(false);
    expect(verifyTestCheckout('payment-1', 'zz', secret)).toBe(false);
    expect(verifyTestCheckout('payment-1', undefined, secret)).toBe(false);
  });
});
