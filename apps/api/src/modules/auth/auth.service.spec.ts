import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { BadRequestException, ConflictException, UnauthorizedException, HttpException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { changePasswordProblem, type CompanyInfo } from '@zarify/shared-types';
import { AuthService } from './auth.service';
import { AccountType, type RegisterDto } from './dto/register.dto';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { CompanyLookupService } from '../registry/company-lookup.service';
import { MailService } from '../mail/mail.service';
import { StorageService } from '../storage/storage.service';

const SHOP_PHOTOS = [
  'https://cdn.example/shop-photos/pending/a.webp',
  'https://cdn.example/shop-photos/pending/b.webp',
];

/** The `code` an HttpException carries for the clients, or the thrown value. */
async function errorOf(promise: Promise<unknown>): Promise<{ status: number; code?: string } | unknown> {
  try {
    await promise;
  } catch (err) {
    if (!(err instanceof HttpException)) return err;
    const body = err.getResponse() as { code?: string };
    return { status: err.getStatus(), code: body.code };
  }
  throw new Error('expected the promise to reject');
}

const sber: CompanyInfo = {
  country: 'RU',
  taxId: '7707083893',
  kind: 'LEGAL',
  fullName: 'ПУБЛИЧНОЕ АКЦИОНЕРНОЕ ОБЩЕСТВО "СБЕРБАНК РОССИИ"',
  shortName: 'ПАО СБЕРБАНК',
  kpp: '773601001',
  ogrn: '1027700132195',
  address: '117312, г Москва, ул Вавилова, д 19',
  directorName: 'Греф Герман Оскарович',
  status: 'ACTIVE',
  registeredAt: '1991-06-20',
  source: 'DADATA',
};

describe('AuthService', () => {
  let service: AuthService;
  let prisma: { user: { findUnique: jest.Mock; create: jest.Mock; update: jest.Mock } };
  let redis: jest.Mocked<Partial<RedisService>>;
  let config: jest.Mocked<Partial<ConfigService>>;
  let companyLookup: { lookup: jest.Mock };

  const mockUser = {
    id: 'user-1',
    email: 'test@example.com',
    password: '', // will be set in beforeEach
    role: 'BUYER',
    registrationStatus: 'APPROVED',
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
      set: jest.fn().mockResolvedValue(undefined),
      get: jest.fn().mockResolvedValue(null),
      del: jest.fn().mockResolvedValue(undefined),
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

    companyLookup = { lookup: jest.fn().mockResolvedValue({ status: 'FOUND', company: sber }) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: RedisService, useValue: redis },
        { provide: ConfigService, useValue: config },
        { provide: CompanyLookupService, useValue: companyLookup },
        {
          provide: MailService,
          useValue: {
            sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
            sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: StorageService,
          useValue: {
            uploadPicture: jest.fn(async () => ({
              url: 'https://cdn.example/shop-photos/pending/x.webp',
              key: 'shop-photos/pending/x.webp',
            })),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('register', () => {
    const legal = (over: Partial<RegisterDto> = {}): RegisterDto => ({
      accountType: AccountType.LEGAL,
      country: 'RU',
      email: 'buyer@company.ru',
      password: 'Test1234',
      phone: '+7 (999) 123-45-67',
      inn: '7707083893',
      shopPhotoUrls: SHOP_PHOTOS,
      consentPersonalData: true,
      consentProcessing: true,
      consentOffer: true,
      ...over,
    });

    const created = () => prisma.user.create.mock.calls[0][0].data;

    beforeEach(() => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockResolvedValue(mockUser);
    });

    it('stores a lower-case email, an E.164 phone and the three consents; returns PENDING (no tokens)', async () => {
      const result = await service.register(legal({ email: 'New@Example.com', phone: '8 (999) 123-45-67' }));

      expect(result).toEqual({ status: 'PENDING', userId: mockUser.id });
      expect(created()).toMatchObject({
        email: 'new@example.com',
        country: 'RU',
        phone: '+79991234567',
        registrationStatus: 'PENDING',
        consentPersonalData: true,
        consentProcessing: true,
        consentOffer: true,
        consentAt: expect.any(Date),
      });
      expect(created().shopPhotos.create).toHaveLength(2);
    });

    it('allows a personal account without company lookup', async () => {
      const result = await service.register(
        legal({
          accountType: AccountType.INDIVIDUAL,
          inn: undefined,
          fullName: 'Иван Иванов',
        }),
      );

      expect(result).toEqual({ status: 'PENDING', userId: mockUser.id });
      expect(companyLookup.lookup).not.toHaveBeenCalled();
      expect(created()).toMatchObject({
        accountType: AccountType.INDIVIDUAL,
        fullName: 'Иван Иванов',
        inn: null,
        registrationStatus: 'PENDING',
      });
    });

    it('rejects the wrong number of shop photos', async () => {
      await expect(errorOf(service.register(legal({ shopPhotoUrls: [SHOP_PHOTOS[0]] })))).resolves.toEqual({
        status: 400,
        code: 'SHOP_PHOTOS_COUNT',
      });
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it.each(['consentPersonalData', 'consentProcessing', 'consentOffer'] as const)(
      'requires %s before anything else is checked',
      async (consent) => {
        await expect(errorOf(service.register(legal({ [consent]: false })))).resolves.toEqual({
          status: 400,
          code: 'CONSENT_REQUIRED',
        });
        await expect(errorOf(service.register(legal({ [consent]: undefined })))).resolves.toEqual({
          status: 400,
          code: 'CONSENT_REQUIRED',
        });
        expect(prisma.user.findUnique).not.toHaveBeenCalled();
        expect(prisma.user.create).not.toHaveBeenCalled();
      },
    );

    it('rejects a phone that does not belong to the chosen country', async () => {
      await expect(errorOf(service.register(legal({ phone: '+375 (29) 123-45-67' })))).resolves.toEqual({
        status: 400,
        code: 'INVALID_PHONE',
      });
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('checks phone uniqueness on the normalised number', async () => {
      prisma.user.findUnique.mockImplementation(({ where }: { where: { phone?: string } }) =>
        Promise.resolve(where.phone === '+79991234567' ? mockUser : null),
      );

      await expect(errorOf(service.register(legal()))).resolves.toEqual({ status: 409, code: 'PHONE_TAKEN' });
    });

    it('rejects a registered email', async () => {
      prisma.user.findUnique.mockImplementation(({ where }: { where: { email?: string } }) =>
        Promise.resolve(where.email ? mockUser : null),
      );

      await expect(service.register(legal())).rejects.toThrow(ConflictException);
    });

    it('fills a business from the state register and marks it verified', async () => {
      await service.register(legal());

      expect(companyLookup.lookup).toHaveBeenCalledWith('RU', '7707083893');
      expect(created()).toMatchObject({
        accountType: AccountType.LEGAL,
        country: 'RU',
        inn: '7707083893',
        companyName: 'ПАО СБЕРБАНК',
        legalName: 'ПУБЛИЧНОЕ АКЦИОНЕРНОЕ ОБЩЕСТВО "СБЕРБАНК РОССИИ"',
        kpp: '773601001',
        ogrn: '1027700132195',
        legalAddress: '117312, г Москва, ул Вавилова, д 19',
        companyStatus: 'ACTIVE',
        companySource: 'DADATA',
        companyVerifiedAt: expect.any(Date),
      });
    });

    it('ignores a company name typed by the client when the register answered', async () => {
      await service.register(legal({ companyName: 'ООО «Подделка»' }));

      expect(created().companyName).toBe('ПАО СБЕРБАНК');
    });

    it('refuses a company that is not active', async () => {
      companyLookup.lookup.mockResolvedValue({ status: 'FOUND', company: { ...sber, status: 'LIQUIDATED' } });

      await expect(errorOf(service.register(legal()))).resolves.toEqual({ status: 400, code: 'COMPANY_INACTIVE' });
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('signs up a reorganising company with register data but unverified', async () => {
      companyLookup.lookup.mockResolvedValue({ status: 'FOUND', company: { ...sber, status: 'REORGANIZING' } });

      await service.register(legal());

      expect(created()).toMatchObject({
        companyName: 'ПАО СБЕРБАНК',
        companyStatus: 'REORGANIZING',
        companySource: 'DADATA',
        companyVerifiedAt: null,
      });
    });

    it('refuses a tax number the register does not know', async () => {
      companyLookup.lookup.mockResolvedValue({ status: 'NOT_FOUND' });

      await expect(errorOf(service.register(legal()))).resolves.toEqual({ status: 400, code: 'COMPANY_NOT_FOUND' });
    });

    it('accepts typed company data, unverified, while the register is unavailable', async () => {
      companyLookup.lookup.mockResolvedValue({ status: 'UNAVAILABLE' });

      await service.register(legal({ companyName: '  ООО «Оптторг»  ' }));

      expect(created()).toMatchObject({
        inn: '7707083893',
        companyName: 'ООО «Оптторг»',
        legalName: null,
        companySource: null,
        companyVerifiedAt: null,
      });
    });

    it('needs a company name while the register is unavailable', async () => {
      companyLookup.lookup.mockResolvedValue({ status: 'UNAVAILABLE' });

      await expect(errorOf(service.register(legal()))).resolves.toEqual({ status: 400, code: 'COMPANY_NAME_REQUIRED' });
    });

    it('rejects an ИНН with wrong check digits before asking the register', async () => {
      await expect(errorOf(service.register(legal({ inn: '7707083894' })))).resolves.toEqual({
        status: 400,
        code: 'INVALID_TAX_ID',
      });
      expect(companyLookup.lookup).not.toHaveBeenCalled();
    });

    it('registers a Belarusian ИП by УНП', async () => {
      companyLookup.lookup.mockResolvedValue({
        status: 'FOUND',
        company: {
          ...sber,
          country: 'BY',
          taxId: '190657494',
          kind: 'INDIVIDUAL',
          fullName: 'Индивидуальный предприниматель Иванов Иван Иванович',
          shortName: null,
          kpp: null,
          ogrn: null,
          source: 'BY_MNS',
        },
      });

      await service.register(legal({ country: 'BY', inn: '190657494', phone: '+375 (29) 123-45-67' }));

      expect(companyLookup.lookup).toHaveBeenCalledWith('BY', '190657494');
      expect(created()).toMatchObject({
        country: 'BY',
        phone: '+375291234567',
        inn: '190657494',
        companyName: 'Индивидуальный предприниматель Иванов Иван Иванович',
        companySource: 'BY_MNS',
      });
    });

    it('limits sign-up attempts per client address (IPv6 by /64)', async () => {
      (redis.checkRateLimit as jest.Mock).mockResolvedValue({ allowed: false, remaining: 0, retryAfter: 1200 });

      await expect(errorOf(service.register(legal(), '2001:db8:1:2::abcd'))).resolves.toEqual({ status: 429, code: undefined });
      expect(redis.checkRateLimit).toHaveBeenCalledWith('rate:register:2001:db8:1:2::/64', 10, 3600);
      expect(companyLookup.lookup).not.toHaveBeenCalled();
      expect(prisma.user.create).not.toHaveBeenCalled();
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

    it('refuses a pending buyer with REGISTRATION_PENDING', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        ...mockUser,
        registrationStatus: 'PENDING',
      });

      await expect(errorOf(service.login({ email: 'test@example.com', password: 'Test1234' }))).resolves.toEqual({
        status: 403,
        code: 'REGISTRATION_PENDING',
      });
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

  // The web shop and the app tell these refusals apart by their message
  // (changePasswordProblem in shared-types), so the wording is contract.
  describe('changePassword', () => {
    async function refusalOf(promise: Promise<unknown>): Promise<{ status: number; body: unknown }> {
      try {
        await promise;
      } catch (err) {
        if (err instanceof HttpException) return { status: err.getStatus(), body: err.getResponse() };
        throw err;
      }
      throw new Error('expected the promise to reject');
    }

    it('refuses a wrong current password in words the clients recognise', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);

      const { status, body } = await refusalOf(
        service.changePassword('user-1', {
          currentPassword: 'Wrong1234',
          newPassword: 'NewPass456',
          confirmPassword: 'NewPass456',
        }),
      );

      expect(changePasswordProblem(status, body)).toBe('currentWrong');
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('refuses a confirmation that differs in words the clients recognise', async () => {
      const { status, body } = await refusalOf(
        service.changePassword('user-1', {
          currentPassword: 'Test1234',
          newPassword: 'NewPass456',
          confirmPassword: 'NewPass457',
        }),
      );

      expect(changePasswordProblem(status, body)).toBe('mismatch');
    });

    it('saves the new password and ends every session', async () => {
      prisma.user.findUnique.mockResolvedValue(mockUser);

      await service.changePassword('user-1', {
        currentPassword: 'Test1234',
        newPassword: 'NewPass456',
        confirmPassword: 'NewPass456',
      });

      const saved = prisma.user.update.mock.calls[0][0].data.password as string;
      expect(await bcrypt.compare('NewPass456', saved)).toBe(true);
      expect(redis.deleteAllRefreshTokens).toHaveBeenCalledWith('user-1');
    });
  });
});
