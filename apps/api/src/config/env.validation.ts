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
}

/** The value shipped in docker-compose.yml / .env.example for local development. */
const DEV_TEST_SIGNING_SECRET = 'dev-test-checkout-signing-secret-change-me';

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

  const paymentErrors = paymentsConfigErrors(validatedConfig);
  if (paymentErrors.length > 0) {
    throw new Error(`Config validation failed:\n${paymentErrors.join('\n')}`);
  }
  return validatedConfig;
}
