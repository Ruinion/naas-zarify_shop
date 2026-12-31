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

const production = {
  ...base,
  NODE_ENV: 'production',
  JWT_ACCESS_SECRET: 'prod-access-secret-0123456789abcdef',
  JWT_REFRESH_SECRET: 'prod-refresh-secret-0123456789abcdef',
  CORS_ORIGINS: 'https://shop.example.com,https://admin.example.com',
};

describe('env validation — production basics', () => {
  test('a production config with its web origins boots', () => {
    expect(() => validate(production)).not.toThrow();
  });

  test('production refuses to boot without CORS_ORIGINS', () => {
    const { CORS_ORIGINS: _omit, ...withoutCors } = production;
    expect(() => validate(withoutCors)).toThrow('CORS_ORIGINS is required in production');
  });

  test('a CORS origin must be a bare https origin', () => {
    expect(() => validate({ ...production, CORS_ORIGINS: 'https://shop.example.com/path' })).toThrow(
      /CORS_ORIGINS/,
    );
    expect(() => validate({ ...production, CORS_ORIGINS: 'http://shop.example.com' })).toThrow(/CORS_ORIGINS/);
    expect(() => validate({ ...production, CORS_ORIGINS: '*' })).toThrow(/CORS_ORIGINS/);
  });

  test('outside development the public example JWT secrets are refused', () => {
    expect(() =>
      validate({ ...production, JWT_ACCESS_SECRET: 'dev-access-secret-change-me-in-production' }),
    ).toThrow('JWT_ACCESS_SECRET is a public example value');
    expect(() =>
      validate({ ...production, JWT_REFRESH_SECRET: 'dev-refresh-secret-change-me' }),
    ).toThrow('JWT_REFRESH_SECRET is a public example value');
  });

  test('the two JWT secrets must differ', () => {
    expect(() =>
      validate({ ...production, JWT_REFRESH_SECRET: production.JWT_ACCESS_SECRET }),
    ).toThrow('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must differ');
  });

  test('development keeps working with no CORS_ORIGINS', () => {
    expect(() => validate(base)).not.toThrow();
  });
});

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
