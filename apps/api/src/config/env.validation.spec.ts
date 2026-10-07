import 'reflect-metadata'; // class-transformer needs it; Nest loads it at boot
import { validate } from './env.validation';

const base = {
  NODE_ENV: 'development',
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  S3_ENDPOINT: 'http://localhost:9000',
  S3_ACCESS_KEY: 'key',
  S3_SECRET_KEY: 'secret',
  S3_BUCKET: 'bucket',
  JWT_ACCESS_SECRET: 'access-secret-0123456789',
  JWT_REFRESH_SECRET: 'refresh-secret-0123456789',
};

const testCheckout = {
  PAYMENTS_TEST_PROVIDER_ENABLED: 'true',
  PAYMENTS_TEST_SIGNING_SECRET: 'a-staging-test-checkout-secret-0123456789',
  API_PUBLIC_URL: 'https://api.staging.example.com',
};

describe('env validation — payments', () => {
  test('a minimal config boots with the test checkout off', () => {
    expect(validate(base).PAYMENTS_TEST_PROVIDER_ENABLED).toBe('false');
  });

  test('the test checkout needs a signing secret and a public URL', () => {
    expect(() => validate({ ...base, PAYMENTS_TEST_PROVIDER_ENABLED: 'true' })).toThrow(
      /PAYMENTS_TEST_SIGNING_SECRET|API_PUBLIC_URL/,
    );
    expect(() => validate({ ...base, ...testCheckout })).not.toThrow();
  });

  test('production refuses to boot with the fake test checkout on', () => {
    expect(() => validate({ ...base, ...testCheckout, NODE_ENV: 'production' })).toThrow(
      'PAYMENTS_TEST_PROVIDER_ENABLED must be false in production',
    );
  });

  test('outside development the well-known dev signing secret is refused', () => {
    expect(() =>
      validate({
        ...base,
        ...testCheckout,
        NODE_ENV: 'staging',
        PAYMENTS_TEST_SIGNING_SECRET: 'dev-test-checkout-signing-secret-change-me',
      }),
    ).toThrow('PAYMENTS_TEST_SIGNING_SECRET is the public development value');
  });

  test('unsafe return URL prefixes stop the boot', () => {
    expect(() => validate({ ...base, PAYMENT_RETURN_URL_PREFIXES: 'zarify://,https://' })).toThrow(
      /scheme-only prefixes must be an app scheme, not https/,
    );
  });
});
