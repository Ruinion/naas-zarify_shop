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
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { RegisterDto, LoginDto, ChangePasswordDto } from './dto';
import { AccountType } from './dto/register.dto';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

interface JwtPayload {
  sub: string;
  email: string;
  role: string;
}

const BCRYPT_ROUNDS = 12;
const LOGIN_RATE_LIMIT = { maxAttempts: 5, windowSeconds: 300 }; // 5 attempts per 5 min
const REFRESH_TOKEN_TTL = 7 * 24 * 60 * 60; // 7 days in seconds

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {}

  // ─── Register ───

  async register(dto: RegisterDto): Promise<TokenPair> {
    const email = dto.email.toLowerCase();

    // Check email uniqueness
    const existingByEmail = await this.prisma.user.findUnique({ where: { email } });
    if (existingByEmail) {
      throw new ConflictException('Email is already registered');
    }

    // Check phone uniqueness
    if (dto.phone) {
      const existingByPhone = await this.prisma.user.findUnique({ where: { phone: dto.phone } });
      if (existingByPhone) {
        throw new ConflictException('Phone number is already registered');
      }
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

    const hashedPassword = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    const user = await this.prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        accountType: dto.accountType,
        firstName: dto.firstName,
        lastName: dto.lastName,
        middleName: dto.middleName,
        fullName,
        companyName: dto.companyName,
        inn: dto.inn,
        phone: dto.phone,
        consentPersonalData: dto.consentPersonalData ?? false,
        consentProcessing: dto.consentProcessing ?? false,
        consentOffer: dto.consentOffer,
        consentAt: new Date(),
      },
    });

    this.logger.log(
      `User registered: ${user.email} | type=${user.accountType} | consents logged at ${user.consentAt?.toISOString()}`,
    );

    return this.generateTokenPair(user.id, user.email, user.role);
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
