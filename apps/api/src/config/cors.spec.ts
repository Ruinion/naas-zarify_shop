import { allowedOrigins, corsOriginErrors, DEV_ORIGINS, parseOriginList } from './cors';

describe('parseOriginList', () => {
  test('splits a comma list and drops blanks and stray spaces', () => {
    expect(parseOriginList(' https://a.example.com, ,https://b.example.com ')).toEqual([
      'https://a.example.com',
      'https://b.example.com',
    ]);
  });

  test('is empty for a missing value', () => {
    expect(parseOriginList(undefined)).toEqual([]);
  });
});

describe('allowedOrigins', () => {
  test('uses CORS_ORIGINS when set', () => {
    expect(allowedOrigins({ CORS_ORIGINS: 'https://shop.example.com', NODE_ENV: 'production' })).toEqual([
      'https://shop.example.com',
    ]);
  });

  test('falls back to the local dev servers in development only', () => {
    expect(allowedOrigins({ NODE_ENV: 'development' })).toEqual(DEV_ORIGINS);
    expect(allowedOrigins({ NODE_ENV: 'production' })).toEqual([]);
  });
});

describe('corsOriginErrors', () => {
  test('accepts bare https origins, and http only for local hosts', () => {
    expect(corsOriginErrors(['https://shop.example.com', 'http://localhost:3002', 'http://127.0.0.1:3001'])).toEqual([]);
  });

  test('rejects wildcards, paths, plain http on public hosts and junk', () => {
    expect(corsOriginErrors(['*'])).toHaveLength(1);
    expect(corsOriginErrors(['https://shop.example.com/'])).toHaveLength(1);
    expect(corsOriginErrors(['https://shop.example.com/app'])).toHaveLength(1);
    expect(corsOriginErrors(['http://shop.example.com'])).toHaveLength(1);
    expect(corsOriginErrors(['not a url'])).toHaveLength(1);
  });
});
