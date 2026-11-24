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
import { RegistrationStatus, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as jwt from 'jsonwebtoken';
import * as crypto from 'crypto';
import {
  companySignupVerdict,
  isSignupCountry,
  isValidTaxId,
  normalizePhone,
  SHOP_PHOTOS_MAX,
  SHOP_PHOTOS_MIN,
  type RegisterPendingResponse,
  type RegistrationErrorCode,
  type RegistrationMetaResponse,
  type SignupCountry,
} from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { MailService } from '../mail/mail.service';
import { CompanyLookupService } from '../registry/company-lookup.service';
import { StorageService } from '../storage/storage.service';
import { rateLimitClientKey } from '../../common/http/client-key';
import { RegisterDto, LoginDto, ChangePasswordDto, ResetPasswordDto, ResubmitRegistrationDto } from './dto';
import { AccountType } from './dto/register.dto';
import { SHOP_PHOTOS_PENDING_FOLDER } from './shop-photos-pending';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

/** Sign-up failures the clients translate: the body carries `code` (shared REGISTRATION_ERRORS). */
function registrationError(status: HttpStatus, code: RegistrationErrorCode, message: string): HttpException {
  const error =
    status === HttpStatus.CONFLICT
      ? 'Conflict'
      : status === HttpStatus.FORBIDDEN
        ? 'Forbidden'
        : 'Bad Request';
  if (status === HttpStatus.CONFLICT) {
    return new ConflictException({ statusCode: status, error, message, code });
  }
  if (status === HttpStatus.FORBIDDEN) {
    return new ForbiddenException({ statusCode: status, error, message, code });
  }
  return new BadRequestException({ statusCode: status, error, message, code });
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
const EMAIL_TOKEN_TTL = 60 * 60; // 1 hour
const FORGOT_RATE_LIMIT = { maxAttempts: 5, windowSeconds: 60 * 60 };

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
    private readonly companyLookup: CompanyLookupService,
    private readonly mail: MailService,
    private readonly storage: StorageService,
  ) {}

  // ─── Register ───

  /**
   * Creates a PENDING buyer (personal or company). No tokens — login works
   * only after a country manager or owner approves the registration.
   */
  async register(dto: RegisterDto, clientIp?: string): Promise<RegisterPendingResponse> {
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

    // All three boxes: the privacy policy, the consent to processing (a
    // separate document, 152-ФЗ art. 9) and the terms with the agency agreement.
    if (!dto.consentPersonalData || !dto.consentProcessing || !dto.consentOffer) {
      throw registrationError(HttpStatus.BAD_REQUEST, 'CONSENT_REQUIRED', 'All three consents are required');
    }

    this.assertShopPhotoCount(dto.shopPhotoUrls);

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

    const isLegal = dto.accountType === AccountType.LEGAL;
    const company = isLegal ? await this.resolveCompany(dto) : NO_COMPANY;
    const fullName = dto.fullName?.trim() || null;

    const hashedPassword = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    const user = await this.prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        accountType: isLegal ? AccountType.LEGAL : AccountType.INDIVIDUAL,
        fullName,
        country: dto.country,
        ...company,
        phone,
        registrationStatus: RegistrationStatus.PENDING,
        consentPersonalData: true,
        consentProcessing: true,
        consentOffer: true,
        consentAt: new Date(),
        shopPhotos: {
          create: dto.shopPhotoUrls.map((url, index) => ({
            url,
            sortOrder: index,
          })),
        },
      },
    });

    // Logs carry the account id, not the e-mail (privacy policy, purpose 4.5).
    this.logger.log(
      `User registered (PENDING): ${user.id} | type=${user.accountType} | country=${dto.country}` +
        (isLegal ? ` | company ${company.companyVerifiedAt ? 'verified' : 'UNVERIFIED'}` : '') +
        ` | photos=${dto.shopPhotoUrls.length}` +
        ` | consents logged at ${user.consentAt?.toISOString()}`,
    );

    // Soft verify: mail is a stub until SMTP is wired; login still waits on approval.
    await this.issueVerificationEmail(user.id, user.email).catch((err) => {
      this.logger.warn(`Verification mail not queued for ${user.id}: ${(err as Error).message}`);
    });

    return { status: 'PENDING', userId: user.id };
  }

  /** Pre-account shop photos for the mobile camera flow (public, rate-limited by caller). */
  async uploadRegisterPhotos(files: Express.Multer.File[]): Promise<{ urls: string[] }> {
    if (!files?.length || files.length > SHOP_PHOTOS_MAX) {
      throw registrationError(
        HttpStatus.BAD_REQUEST,
        'SHOP_PHOTOS_COUNT',
        `Upload between 1 and ${SHOP_PHOTOS_MAX} shop photos`,
      );
    }
    const urls: string[] = [];
    for (const file of files) {
      const stored = await this.storage.uploadPicture(file, SHOP_PHOTOS_PENDING_FOLDER);
      urls.push(stored.url);
    }
    return { urls };
  }

  /** Whether a country has at least one manager with that country in managedCountries. */
  async registrationMeta(countryRaw: string): Promise<RegistrationMetaResponse> {
    if (!isSignupCountry(countryRaw)) {
      throw new BadRequestException('Unknown sign-up country');
    }
    const country = countryRaw as SignupCountry;
    const managers = await this.prisma.user.count({
      where: {
        role: Role.MANAGER,
        isBlocked: false,
        deletedAt: null,
        managedCountries: { has: country },
      },
    });
    return { country, hasLocalManager: managers > 0 };
  }

  /**
   * Buyer with RESUBMIT_REQUIRED replaces shop photos and returns to PENDING.
   * Authenticated by email+password (no shop JWT until approved again).
   */
  async resubmit(dto: ResubmitRegistrationDto): Promise<RegisterPendingResponse> {
    this.assertShopPhotoCount(dto.shopPhotoUrls);

    const email = dto.email.toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        password: true,
        role: true,
        registrationStatus: true,
        deletedAt: true,
        isBlocked: true,
      },
    });
    if (!user || user.deletedAt || user.role !== Role.BUYER) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const ok = await bcrypt.compare(dto.password, user.password);
    if (!ok) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (user.isBlocked) {
      throw new ForbiddenException('Account is blocked');
    }
    if (user.registrationStatus !== RegistrationStatus.RESUBMIT_REQUIRED) {
      throw registrationError(
        HttpStatus.BAD_REQUEST,
        'RESUBMIT_NOT_ALLOWED',
        'This account is not waiting for a resubmission',
      );
    }

    const fullName = dto.fullName?.trim();
    await this.prisma.$transaction(async (tx) => {
      await tx.shopPhoto.deleteMany({ where: { userId: user.id } });
      await tx.user.update({
        where: { id: user.id },
        data: {
          registrationStatus: RegistrationStatus.PENDING,
          registrationNote: null,
          registrationReviewedAt: null,
          registrationReviewedById: null,
          ...(fullName ? { fullName } : {}),
          shopPhotos: {
            create: dto.shopPhotoUrls.map((url, index) => ({
              url,
              sortOrder: index,
            })),
          },
        },
      });
    });

    this.logger.log(`Registration resubmitted (PENDING): ${user.id}`);
    return { status: 'PENDING', userId: user.id };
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
        `Invalid tax id for ${dto.country}`,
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

  private assertShopPhotoCount(urls: string[] | undefined): void {
    const n = urls?.length ?? 0;
    if (n < SHOP_PHOTOS_MIN || n > SHOP_PHOTOS_MAX) {
      throw registrationError(
        HttpStatus.BAD_REQUEST,
        'SHOP_PHOTOS_COUNT',
        `Provide between ${SHOP_PHOTOS_MIN} and ${SHOP_PHOTOS_MAX} shop photos`,
      );
    }
  }

  /** Buyers must be APPROVED before tokens are issued; staff skip this gate. */
  private assertBuyerMayAuthenticate(user: {
    role: string;
    registrationStatus: RegistrationStatus;
  }): void {
    if (user.role !== Role.BUYER) return;
    if (user.registrationStatus === RegistrationStatus.APPROVED) return;
    if (user.registrationStatus === RegistrationStatus.PENDING) {
      throw registrationError(HttpStatus.FORBIDDEN, 'REGISTRATION_PENDING', 'Registration is awaiting approval');
    }
    if (user.registrationStatus === RegistrationStatus.REJECTED) {
      throw registrationError(HttpStatus.FORBIDDEN, 'REGISTRATION_REJECTED', 'Registration was rejected');
    }
    throw registrationError(
      HttpStatus.FORBIDDEN,
      'REGISTRATION_RESUBMIT',
      'Registration needs to be resubmitted',
    );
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

    this.assertBuyerMayAuthenticate(user);

    this.logger.log(`User logged in: ${user.id}`);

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

    try {
      this.assertBuyerMayAuthenticate(user);
    } catch (err) {
      await this.redis.deleteAllRefreshTokens(user.id);
      throw err;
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

  // ─── Soft email verify + password recover (mail hooks) ───

  /**
   * Always returns the same shape so callers cannot enumerate accounts.
   * Mail is stubbed in MailService until a provider is configured.
   */
  async requestPasswordReset(email: string): Promise<{ ok: true }> {
    const normalized = email.trim().toLowerCase();
    const limit = await this.redis.checkRateLimit(
      `rate:forgot:${normalized}`,
      FORGOT_RATE_LIMIT.maxAttempts,
      FORGOT_RATE_LIMIT.windowSeconds,
    );
    if (!limit.allowed) {
      throw new HttpException(
        { statusCode: HttpStatus.TOO_MANY_REQUESTS, message: 'Too many reset requests, try again later' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { email: normalized },
      select: { id: true, email: true, deletedAt: true, isBlocked: true },
    });
    if (user && !user.deletedAt && !user.isBlocked) {
      const token = crypto.randomBytes(32).toString('hex');
      await this.redis.set(`auth:reset:${token}`, user.id, EMAIL_TOKEN_TTL);
      const url = `${this.webOrigin()}/reset-password?token=${token}`;
      await this.mail.sendPasswordResetEmail(user.email, url);
    }
    return { ok: true };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ ok: true }> {
    const userId = await this.redis.get(`auth:reset:${dto.token}`);
    if (!userId) {
      throw new BadRequestException('Reset link is invalid or expired');
    }
    const hashedPassword = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hashedPassword },
    });
    await this.redis.del(`auth:reset:${dto.token}`);
    await this.redis.deleteAllRefreshTokens(userId);
    this.logger.log(`Password reset via email for user: ${userId}`);
    return { ok: true };
  }

  /** Resend verification for the signed-in account (soft: never required). */
  async requestEmailVerification(userId: string): Promise<{ ok: true }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, emailVerifiedAt: true, deletedAt: true },
    });
    if (!user || user.deletedAt) throw new UnauthorizedException('User not found');
    if (user.emailVerifiedAt) return { ok: true };
    await this.issueVerificationEmail(user.id, user.email);
    return { ok: true };
  }

  async confirmEmailVerification(token: string): Promise<{ ok: true }> {
    const userId = await this.redis.get(`auth:verify:${token}`);
    if (!userId) {
      throw new BadRequestException('Verification link is invalid or expired');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { emailVerifiedAt: new Date() },
    });
    await this.redis.del(`auth:verify:${token}`);
    this.logger.log(`Email verified for user: ${userId}`);
    return { ok: true };
  }

  private async issueVerificationEmail(userId: string, email: string): Promise<void> {
    const token = crypto.randomBytes(32).toString('hex');
    await this.redis.set(`auth:verify:${token}`, userId, EMAIL_TOKEN_TTL);
    const url = `${this.webOrigin()}/verify-email?token=${token}`;
    await this.mail.sendVerificationEmail(email, url);
  }

  /** First CORS origin, or localhost web in development. */
  private webOrigin(): string {
    const raw = this.config.get<string>('CORS_ORIGINS') ?? '';
    const first = raw.split(',').map((s) => s.trim()).find(Boolean);
    return first || 'http://localhost:3000';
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
