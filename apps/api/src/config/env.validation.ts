import { plainToInstance } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  MinLength,
  ValidateIf,
  validateSync,
} from 'class-validator';
import {
  parseReturnUrlPrefixes,
  validateReturnUrlPrefixes,
} from '../modules/payments/return-url';
import { corsOriginErrors, parseOriginList } from './cors';

enum Environment {
  Development = 'development',
  Staging = 'staging',
  Production = 'production',
}

const testProviderEnabled = (env: EnvironmentVariables) =>
  env.PAYMENTS_TEST_PROVIDER_ENABLED === 'true';

class EnvironmentVariables {
  @IsEnum(Environment)
  NODE_ENV: Environment = Environment.Development;

  @IsNumber()
  PORT: number = 3000;

  @IsString()
  DATABASE_URL: string;

  @IsString()
  REDIS_URL: string;

  @IsString()
  S3_ENDPOINT: string;

  @IsString()
  S3_ACCESS_KEY: string;

  @IsString()
  S3_SECRET_KEY: string;

  @IsString()
  S3_BUCKET: string;

  /**
   * Base URL public objects are served from, e.g. a Selectel bucket's public
   * domain. Unset = `${S3_ENDPOINT}/${S3_BUCKET}`, the path-style URL MinIO serves.
   */
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false })
  S3_PUBLIC_URL?: string;

  /** 'false' for virtual-hosted buckets (Selectel); MinIO needs path style (the default). */
  @IsOptional()
  @IsIn(['true', 'false'])
  S3_FORCE_PATH_STYLE?: 'true' | 'false';

  /**
   * Hours before an unreferenced pre-auth shop photo under shop-photos/pending/
   * may be deleted by the orphan cleanup cron. Default 48 when unset.
   */
  @IsOptional()
  @IsString()
  SHOP_PHOTOS_PENDING_TTL_HOURS?: string;

  @IsString()
  @MinLength(16)
  JWT_ACCESS_SECRET: string;

  @IsString()
  @MinLength(16)
  JWT_REFRESH_SECRET: string;

  // ─── Payments ───

  /** Fake hosted checkout for dev/staging. Must stay off in production. */
  @IsIn(['true', 'false'])
  PAYMENTS_TEST_PROVIDER_ENABLED: 'true' | 'false' = 'false';

  @ValidateIf(testProviderEnabled)
  @IsString()
  @MinLength(32)
  PAYMENTS_TEST_SIGNING_SECRET?: string;

  /** Public base URL of this API, as a buyer's browser reaches it. */
  @ValidateIf(testProviderEnabled)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false })
  API_PUBLIC_URL?: string;

  /** Comma list of allowed hosted-checkout return URL prefixes. */
  @IsOptional()
  @IsString()
  PAYMENT_RETURN_URL_PREFIXES?: string;

  /** Alfa-Bank Russia RBS merchant login. Both username + password required to offer. */
  @IsOptional()
  @IsString()
  ALFA_BANK_RU_USERNAME?: string;

  @IsOptional()
  @IsString()
  ALFA_BANK_RU_PASSWORD?: string;

  /** Override gateway base (default production RU REST). Use the UAT host in staging. */
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false })
  ALFA_BANK_RU_GATEWAY_URL?: string;

  /** Alfa-Bank Belarus RBS merchant login. */
  @IsOptional()
  @IsString()
  ALFA_BANK_BY_USERNAME?: string;

  @IsOptional()
  @IsString()
  ALFA_BANK_BY_PASSWORD?: string;

  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false })
  ALFA_BANK_BY_GATEWAY_URL?: string;

  // ─── HTTP ───

  /** Comma list of browser origins (web storefront, admin). Required in production. */
  @IsOptional()
  @IsString()
  CORS_ORIGINS?: string;

  /** Serve the OpenAPI UI at /docs. Defaults to on in development only. */
  @IsOptional()
  @IsIn(['true', 'false'])
  SWAGGER_ENABLED?: 'true' | 'false';

  // ─── Company registers ───

  /**
   * DaData API key: Russian company lookup by ИНН (and Belarus fallback).
   * Unset = business sign-up in Russia falls back to manual, unverified entry.
   */
  @IsOptional()
  @IsString()
  DADATA_API_KEY?: string;

  /**
   * Shared secret for Next.js server-side catalog reads (sitemap, OG metadata).
   * Sent as `x-catalog-ssr-key`. Unset = those reads need a buyer JWT (or fail).
   */
  @IsOptional()
  @IsString()
  @MinLength(16)
  CATALOG_SSR_KEY?: string;
}

/** The value shipped in docker-compose.yml / .env.example for local development. */
const DEV_TEST_SIGNING_SECRET = 'dev-test-checkout-signing-secret-change-me';

/** JWT secrets that are published in this repo (compose file, .env.example). */
const PUBLIC_JWT_SECRETS = new Set([
  'dev-access-secret-change-me',
  'dev-refresh-secret-change-me',
  'dev-access-secret-change-me-in-production',
  'dev-refresh-secret-change-me-in-production',
]);

/** Production must name its browser origins and must not run on example secrets. */
function deploymentConfigErrors(env: EnvironmentVariables): string[] {
  const errors: string[] = [];
  const origins = parseOriginList(env.CORS_ORIGINS);
  if (env.NODE_ENV === Environment.Production && origins.length === 0) {
    errors.push('CORS_ORIGINS is required in production (the web storefront and admin origins)');
  }
  errors.push(...corsOriginErrors(origins).map((e) => `CORS_ORIGINS: ${e}`));

  if (env.NODE_ENV !== Environment.Development) {
    if (PUBLIC_JWT_SECRETS.has(env.JWT_ACCESS_SECRET)) {
      errors.push('JWT_ACCESS_SECRET is a public example value');
    }
    if (PUBLIC_JWT_SECRETS.has(env.JWT_REFRESH_SECRET)) {
      errors.push('JWT_REFRESH_SECRET is a public example value');
    }
  }
  if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
    errors.push('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must differ');
  }
  return errors;
}

/** Rules that span several variables, which decorators cannot express. */
function paymentsConfigErrors(env: EnvironmentVariables): string[] {
  const errors: string[] = [];
  if (testProviderEnabled(env) && env.NODE_ENV === Environment.Production) {
    errors.push('PAYMENTS_TEST_PROVIDER_ENABLED must be false in production');
  }
  if (
    testProviderEnabled(env) &&
    env.NODE_ENV !== Environment.Development &&
    env.PAYMENTS_TEST_SIGNING_SECRET === DEV_TEST_SIGNING_SECRET
  ) {
    errors.push('PAYMENTS_TEST_SIGNING_SECRET is the public development value');
  }
  const prefixErrors = validateReturnUrlPrefixes(
    parseReturnUrlPrefixes(env.PAYMENT_RETURN_URL_PREFIXES),
  );
  return [...errors, ...prefixErrors.map((e) => `PAYMENT_RETURN_URL_PREFIXES ${e}`)];
}

export function validate(config: Record<string, unknown>) {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validatedConfig, { skipMissingProperties: false });

  if (errors.length > 0) {
    throw new Error(`Config validation failed:\n${errors.toString()}`);
  }

  const crossFieldErrors = [
    ...deploymentConfigErrors(validatedConfig),
    ...paymentsConfigErrors(validatedConfig),
  ];
  if (crossFieldErrors.length > 0) {
    throw new Error(`Config validation failed:\n${crossFieldErrors.join('\n')}`);
  }
  return validatedConfig;
}
