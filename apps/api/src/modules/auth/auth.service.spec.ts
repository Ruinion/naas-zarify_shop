import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { ConflictException, UnauthorizedException, HttpException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { AccountType } from './dto/register.dto';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: { user: { findUnique: jest.Mock; create: jest.Mock; update: jest.Mock } };
  let redis: jest.Mocked<Partial<RedisService>>;
  let config: jest.Mocked<Partial<ConfigService>>;

  const mockUser = {
    id: 'user-1',
    email: 'test@example.com',
    password: '', // will be set in beforeEach
    role: 'BUYER',
    fullName: 'Test User',
    companyName: null,
    phone: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    mockUser.password = await bcrypt.hash('Test1234', 4); // low rounds for speed

    prisma = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };

    redis = {
      checkRateLimit: jest.fn().mockResolvedValue({ allowed: true, remaining: 4, retryAfter: 0 }),
      setRefreshToken: jest.fn().mockResolvedValue(undefined),
      getRefreshToken: jest.fn(),
      deleteRefreshToken: jest.fn().mockResolvedValue(undefined),
      deleteAllRefreshTokens: jest.fn().mockResolvedValue(undefined),
    };

    config = {
      get: jest.fn().mockImplementation((key: string, defaultVal?: string) => {
        const map: Record<string, string> = {
          JWT_ACCESS_SECRET: 'test-access-secret-1234567890',
          JWT_REFRESH_SECRET: 'test-refresh-secret-1234567890',
          JWT_ACCESS_EXPIRES_IN: '15m',
          JWT_REFRESH_EXPIRES_IN: '7d',
        };
        return map[key] ?? defaultVal;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: RedisService, useValue: redis },
        { provide: ConfigService, useValue: config },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('register', () => {
    it('should create a new user and return tokens', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
      (prisma.user.create as jest.Mock).mockResolvedValue(mockUser);

      const result = await service.register({
        email: 'new@example.com',
        password: 'Test1234',
        accountType: AccountType.LEGAL,
        consentOffer: true,
      });

      expect(result).toHaveProperty('accessToken');
      expect(result).toHaveProperty('refreshToken');
      expect(prisma.user.create).toHaveBeenCalled();
    });

    it('should throw ConflictException if email exists', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(mockUser);

      await expect(
        service.register({
          email: 'test@example.com',
          password: 'Test1234',
          accountType: AccountType.LEGAL,
          consentOffer: true,
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('login', () => {
    it('should return tokens for valid credentials', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(mockUser);

      const result = await service.login({
        email: 'test@example.com',
        password: 'Test1234',
      });

      expect(result).toHaveProperty('accessToken');
      expect(result).toHaveProperty('refreshToken');
    });

    it('should throw UnauthorizedException for wrong password', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(mockUser);

      await expect(
        service.login({ email: 'test@example.com', password: 'WrongPass1' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException for non-existent email', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(
        service.login({ email: 'none@example.com', password: 'Test1234' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw 429 HttpException when rate limited', async () => {
      (redis.checkRateLimit as jest.Mock).mockResolvedValue({
        allowed: false,
        remaining: 0,
        retryAfter: 240,
      });

      await expect(
        service.login({ email: 'test@example.com', password: 'Test1234' }),
      ).rejects.toThrow(HttpException);
    });
  });

  describe('logout', () => {
    it('should revoke all tokens when no refresh token provided', async () => {
      await service.logout('user-1');
      expect(redis.deleteAllRefreshTokens).toHaveBeenCalledWith('user-1');
    });
  });
});
