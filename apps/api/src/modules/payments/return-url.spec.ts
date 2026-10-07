import {
  isAllowedReturnUrl,
  parseReturnUrlPrefixes,
  validateReturnUrlPrefixes,
  withPaymentId,
} from './return-url';

describe('validateReturnUrlPrefixes', () => {
  test('accepts app schemes and https web paths', () => {
    expect(
      validateReturnUrlPrefixes(['zarify://', 'https://shop.example.com/', 'exp://10.0.0.5:8081/']),
    ).toEqual([]);
  });

  test('accepts plain http only for local development hosts', () => {
    expect(
      validateReturnUrlPrefixes(['http://localhost:3002/', 'http://127.0.0.1:3002/', 'http://10.0.2.2:3002/']),
    ).toEqual([]);
    expect(validateReturnUrlPrefixes(['http://shop.example.com/'])).toEqual([
      '"http://shop.example.com/": web prefixes must use https (http only for local hosts)',
    ]);
  });

  test('rejects scheme-only prefixes that would admit any web or script URL', () => {
    expect(validateReturnUrlPrefixes(['https://', 'javascript://', 'data://'])).toEqual([
      '"https://": scheme-only prefixes must be an app scheme, not https',
      '"javascript://": scheme-only prefixes must be an app scheme, not javascript',
      '"data://": scheme-only prefixes must be an app scheme, not data',
    ]);
  });

  test('requires a web prefix to name a path that ends in a slash', () => {
    expect(validateReturnUrlPrefixes(['https://shop.example.com/orders'])).toEqual([
      '"https://shop.example.com/orders": must end with "/"',
    ]);
  });

  test('rejects garbage', () => {
    expect(validateReturnUrlPrefixes(['not a url'])).toEqual(['"not a url": not a URL']);
  });
});

describe('isAllowedReturnUrl with an app scheme that names a host', () => {
  test('compares the host too, not just the scheme', () => {
    const prefixes = ['exp://10.0.0.5:8081/'];

    expect(isAllowedReturnUrl('exp://10.0.0.5:8081/--/orders/x/pay', prefixes)).toBe(true);
    expect(isAllowedReturnUrl('exp://evil.example:8081/--/orders/x/pay', prefixes)).toBe(false);
  });
});

describe('withPaymentId', () => {
  test('adds the payment id to an app deep link', () => {
    expect(withPaymentId('zarify://orders/abc/pay', 'p-1')).toBe('zarify://orders/abc/pay?paymentId=p-1');
  });

  test('keeps existing query parameters', () => {
    expect(withPaymentId('https://shop.example.com/orders/abc/pay?from=checkout', 'p-1')).toBe(
      'https://shop.example.com/orders/abc/pay?from=checkout&paymentId=p-1',
    );
  });

  test('replaces a payment id the client already put there', () => {
    expect(withPaymentId('https://shop.example.com/orders/abc/pay?paymentId=old', 'p-1')).toBe(
      'https://shop.example.com/orders/abc/pay?paymentId=p-1',
    );
  });

  test('works with Expo development links', () => {
    expect(withPaymentId('exp://192.168.1.5:8081/--/orders/abc/pay', 'p-1')).toBe(
      'exp://192.168.1.5:8081/--/orders/abc/pay?paymentId=p-1',
    );
  });
});

describe('parseReturnUrlPrefixes', () => {
  test('splits a comma list and drops blanks', () => {
    expect(parseReturnUrlPrefixes(' zarify://, https://shop.example.com/ ,,')).toEqual([
      'zarify://',
      'https://shop.example.com/',
    ]);
  });

  test('is empty when unset', () => {
    expect(parseReturnUrlPrefixes(undefined)).toEqual([]);
  });
});

describe('isAllowedReturnUrl', () => {
  const prefixes = ['zarify://', 'exp://', 'https://shop.example.com/orders/'];

  test('accepts any URL in an allowed app scheme', () => {
    expect(isAllowedReturnUrl('zarify://orders/abc/pay?paymentId=1', prefixes)).toBe(true);
    expect(isAllowedReturnUrl('exp://192.168.1.5:8081/--/orders/abc/pay', prefixes)).toBe(true);
  });

  test('accepts a web URL under an allowed origin and path', () => {
    expect(
      isAllowedReturnUrl('https://shop.example.com/orders/abc/pay?paymentId=1', prefixes),
    ).toBe(true);
  });

  test('rejects a look-alike host that merely starts with the allowed host', () => {
    expect(isAllowedReturnUrl('https://shop.example.com.evil.io/orders/x', prefixes)).toBe(false);
  });

  test('rejects a different path on the allowed host', () => {
    expect(isAllowedReturnUrl('https://shop.example.com/admin', prefixes)).toBe(false);
  });

  test('rejects plain http when https is allowed', () => {
    expect(isAllowedReturnUrl('http://shop.example.com/orders/abc', prefixes)).toBe(false);
  });

  test('rejects URLs carrying credentials', () => {
    expect(isAllowedReturnUrl('https://a:b@shop.example.com/orders/abc', prefixes)).toBe(false);
  });

  test('rejects schemes that are not allowed', () => {
    expect(isAllowedReturnUrl('javascript:alert(1)', prefixes)).toBe(false);
    expect(isAllowedReturnUrl('other://orders', prefixes)).toBe(false);
  });

  test('rejects unparseable and oversized input', () => {
    expect(isAllowedReturnUrl('not a url', prefixes)).toBe(false);
    expect(isAllowedReturnUrl(`zarify://${'a'.repeat(2048)}`, prefixes)).toBe(false);
  });

  test('rejects everything when nothing is allowed', () => {
    expect(isAllowedReturnUrl('zarify://orders', [])).toBe(false);
  });
});
