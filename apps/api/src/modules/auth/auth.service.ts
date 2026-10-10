import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import * as jwt from 'jsonwebtoken';
import * as crypto from 'crypto';
import { companySignupVerdict, isValidTaxId, normalizePhone, type RegistrationErrorCode } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { CompanyLookupService } from '../registry/company-lookup.service';
import { rateLimitClientKey } from '../../common/http/client-key';
import { RegisterDto, LoginDto, ChangePasswordDto } from './dto';
import { AccountType } from './dto/register.dto';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

/** Sign-up failures the clients translate: the body carries `code` (shared REGISTRATION_ERRORS). */
function registrationError(status: HttpStatus, code: RegistrationErrorCode, message: string): HttpException {
  const error = status === HttpStatus.CONFLICT ? 'Conflict' : 'Bad Request';
  return status === HttpStatus.CONFLICT
    ? new ConflictException({ statusCode: status, error, message, code })
    : new BadRequestException({ statusCode: status, error, message, code });
}

/** The company columns of a user row. */
interface CompanyFields {
  inn: string | null;
  companyName: string | null;
  legalName: string | null;
  kpp: string | null;
  ogrn: string | null;
  legalAddress: string | null;
  companyStatus: string | null;
  companySource: string | null;
  companyVerifiedAt: Date | null;
}

const NO_COMPANY: CompanyFields = {
  inn: null,
  companyName: null,
  legalName: null,
  kpp: null,
  ogrn: null,
  legalAddress: null,
  companyStatus: null,
  companySource: null,
  companyVerifiedAt: null,
};

interface JwtPayload {
  sub: string;
  email: string;
  role: string;
}

const BCRYPT_ROUNDS = 12;
const LOGIN_RATE_LIMIT = { maxAttempts: 5, windowSeconds: 300 }; // 5 attempts per 5 min
const REGISTER_RATE_LIMIT = { maxAttempts: 10, windowSeconds: 60 * 60 }; // per client address (IPv6: /64)
const REFRESH_TOKEN_TTL = 7 * 24 * 60 * 60; // 7 days in seconds

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
    private readonly companyLookup: CompanyLookupService,
  ) {}

  // ─── Register ───

  async register(dto: RegisterDto, clientIp?: string): Promise<TokenPair> {
    // Every attempt counts, failed ones too: a business sign-up asks the state
    // register (shared daily quota), and the email/phone checks must not turn
    // into an enumeration oracle.
    const limit = await this.redis.checkRateLimit(
      `rate:register:${rateLimitClientKey(clientIp)}`,
      REGISTER_RATE_LIMIT.maxAttempts,
      REGISTER_RATE_LIMIT.windowSeconds,
    );
    if (!limit.allowed) {
      throw new HttpException(
        { statusCode: HttpStatus.TOO_MANY_REQUESTS, message: 'Too many sign-up attempts, try again later', retryAfter: limit.retryAfter },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const email = dto.email.toLowerCase();

    // The phone must match the sign-up country; stored as E.164 so the same
    // number typed two ways is still one number.
    const phone = normalizePhone(dto.country, dto.phone);
    if (!phone) {
      throw registrationError(HttpStatus.BAD_REQUEST, 'INVALID_PHONE', 'Phone number does not match the selected country');
    }

    // Check email uniqueness
    const existingByEmail = await this.prisma.user.findUnique({ where: { email } });
    if (existingByEmail) {
      throw registrationError(HttpStatus.CONFLICT, 'EMAIL_TAKEN', 'Email is already registered');
    }

    // Check phone uniqueness
    const existingByPhone = await this.prisma.user.findUnique({ where: { phone } });
    if (existingByPhone) {
      throw registrationError(HttpStatus.CONFLICT, 'PHONE_TAKEN', 'Phone number is already registered');
    }

    // Validate consents
    if (dto.accountType === AccountType.INDIVIDUAL) {
      if (!dto.consentPersonalData || !dto.consentProcessing || !dto.consentOffer) {
        throw new BadRequestException('All three consents are required for individual registration');
      }
    } else {
      if (!dto.consentOffer) {
        throw new BadRequestException('Offer consent is required');
      }
    }

    // Build fullName from parts (individual) or leave undefined (legal)
    const fullName =
      dto.accountType === AccountType.INDIVIDUAL
        ? [dto.lastName, dto.firstName, dto.middleName].filter(Boolean).join(' ') || undefined
        : undefined;

    const company = dto.accountType === AccountType.LEGAL ? await this.resolveCompany(dto) : NO_COMPANY;

    const hashedPassword = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    const user = await this.prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        accountType: dto.accountType,
        country: dto.country,
        firstName: dto.firstName,
        lastName: dto.lastName,
        middleName: dto.middleName,
        fullName,
        ...company,
        phone,
        consentPersonalData: dto.consentPersonalData ?? false,
        consentProcessing: dto.consentProcessing ?? false,
        consentOffer: dto.consentOffer,
        consentAt: new Date(),
      },
    });

    this.logger.log(
      `User registered: ${user.email} | type=${user.accountType} | country=${dto.country}` +
        `${dto.accountType === AccountType.LEGAL ? ` | company ${company.companyVerifiedAt ? 'verified' : 'UNVERIFIED'}` : ''}` +
        ` | consents logged at ${user.consentAt?.toISOString()}`,
    );

    return this.generateTokenPair(user.id, user.email, user.role);
  }

  /**
   * A business is whatever the state register says about its tax number — never
   * the company data the client sent. While the register is unavailable the
   * typed name is accepted and the account stays unverified for a manager.
   */
  private async resolveCompany(dto: RegisterDto): Promise<CompanyFields> {
    const taxId = (dto.inn ?? '').trim();
    if (!isValidTaxId(dto.country, taxId)) {
      throw registrationError(
        HttpStatus.BAD_REQUEST,
        'INVALID_TAX_ID',
        dto.country === 'RU' ? 'Invalid ИНН' : 'Invalid УНП',
      );
    }

    const result = await this.companyLookup.lookup(dto.country, taxId);

    if (result.status === 'NOT_FOUND') {
      throw registrationError(HttpStatus.BAD_REQUEST, 'COMPANY_NOT_FOUND', 'No company with this tax number in the state register');
    }

    if (result.status === 'FOUND') {
      const c = result.company;
      const verdict = companySignupVerdict(c);
      if (verdict === 'BLOCKED') {
        throw registrationError(HttpStatus.BAD_REQUEST, 'COMPANY_INACTIVE', `The company is not active (${c.status})`);
      }
      return {
        inn: c.taxId,
        companyName: c.shortName ?? c.fullName,
        legalName: c.fullName,
        kpp: c.kpp,
        ogrn: c.ogrn,
        legalAddress: c.address,
        companyStatus: c.status,
        companySource: c.source,
        // Reorganising, suspended or an unreadable status: register data, but a
        // manager confirms the company before it counts as verified.
        companyVerifiedAt: verdict === 'VERIFIED' ? new Date() : null,
      };
    }

    const companyName = dto.companyName?.trim();
    if (!companyName) {
      throw registrationError(
        HttpStatus.BAD_REQUEST,
        'COMPANY_NAME_REQUIRED',
        'The state register is unavailable: enter the company name',
      );
    }
    return { ...NO_COMPANY, inn: taxId, companyName };
  }

  // ─── Login ───

  async login(dto: LoginDto): Promise<TokenPair> {
    const email = dto.email.toLowerCase();

    // Rate limiting
    const rateLimitKey = `rate:login:${email}`;
    const rateLimit = await this.redis.checkRateLimit(
      rateLimitKey,
      LOGIN_RATE_LIMIT.maxAttempts,
      LOGIN_RATE_LIMIT.windowSeconds,
    );

    if (!rateLimit.allowed) {
      throw new HttpException(
        `Too many login attempts. Try again in ${rateLimit.retryAfter} seconds`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Find user
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(dto.password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    // Reject blocked accounts (admins can block via the users module)
    if (user.isBlocked) {
      throw new ForbiddenException('Account is blocked');
    }

    this.logger.log(`User logged in: ${user.email}`);

    return this.generateTokenPair(user.id, user.email, user.role);
  }

  // ─── Refresh token ───

  async refreshTokens(refreshToken: string): Promise<TokenPair> {
    // Verify the refresh token JWT
    let payload: JwtPayload;
    try {
      const secret = this.config.get<string>('JWT_REFRESH_SECRET')!;
      payload = jwt.verify(refreshToken, secret) as unknown as JwtPayload;
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    // Check token hash exists in Redis (rotation check)
    const tokenHash = this.hashToken(refreshToken);
    const prefix = tokenHash.slice(0, 16);
    const storedHash = await this.redis.getRefreshToken(payload.sub, prefix);

    if (!storedHash || storedHash !== tokenHash) {
      // Token reuse detected — revoke all tokens for this user
      this.logger.warn(`Refresh token reuse detected for user ${payload.sub}`);
      await this.redis.deleteAllRefreshTokens(payload.sub);
      throw new UnauthorizedException('Refresh token has been revoked');
    }

    // Delete the used refresh token (rotation)
    await this.redis.deleteRefreshToken(payload.sub, prefix);

    // Verify user still exists and is active
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    // A user blocked mid-session cannot rotate to a fresh token pair
    if (user.isBlocked) {
      await this.redis.deleteAllRefreshTokens(user.id);
      throw new ForbiddenException('Account is blocked');
    }

    // Generate new pair
    return this.generateTokenPair(user.id, user.email, user.role);
  }

  // ─── Logout ───

  async logout(userId: string, refreshToken?: string): Promise<void> {
    if (refreshToken) {
      // Revoke specific refresh token
      const tokenHash = this.hashToken(refreshToken);
      await this.redis.deleteRefreshToken(userId, tokenHash.slice(0, 16));
    } else {
      // Revoke all refresh tokens (logout everywhere)
      await this.redis.deleteAllRefreshTokens(userId);
    }

    this.logger.log(`User logged out: ${userId}`);
  }

  // ─── Change password ───

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
    if (dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException('New password and confirmation do not match');
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    // Verify current password
    const isCurrentValid = await bcrypt.compare(dto.currentPassword, user.password);
    if (!isCurrentValid) {
      throw new BadRequestException('Current password is incorrect');
    }

    // Hash and save new password
    const hashedPassword = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
    });

    // Revoke all refresh tokens (force re-login)
    await this.redis.deleteAllRefreshTokens(userId);

    this.logger.log(`Password changed for user: ${userId}`);
  }

  // ─── Token generation helpers ───

  private async generateTokenPair(userId: string, email: string, role: string): Promise<TokenPair> {
    const payload: JwtPayload = { sub: userId, email, role };

    const accessToken = jwt.sign(payload, this.config.get<string>('JWT_ACCESS_SECRET')!, {
      expiresIn: this.config.get<string>('JWT_ACCESS_EXPIRES_IN', '15m') as any,
    });

    const refreshToken = jwt.sign(payload, this.config.get<string>('JWT_REFRESH_SECRET')!, {
      expiresIn: this.config.get<string>('JWT_REFRESH_EXPIRES_IN', '7d') as any,
    });

    // Store refresh token hash in Redis for rotation tracking
    const tokenHash = this.hashToken(refreshToken);
    await this.redis.setRefreshToken(userId, tokenHash, REFRESH_TOKEN_TTL);

    return { accessToken, refreshToken };
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }
}
