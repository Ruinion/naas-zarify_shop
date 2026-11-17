import { BadRequestException, HttpException, NotFoundException } from '@nestjs/common';
import { ProfileService } from './profile.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { StorageService } from '../storage/storage.service';

/** Status and API `code` of a rejected call. */
async function errorOf(promise: Promise<unknown>): Promise<{ status: number; code?: string }> {
  try {
    await promise;
  } catch (err) {
    if (!(err instanceof HttpException)) throw err;
    return { status: err.getStatus(), code: (err.getResponse() as { code?: string }).code };
  }
  throw new Error('expected the promise to reject');
}

const verifiedCompany = {
  id: 'u1',
  email: 'buyer@company.ru',
  role: 'BUYER',
  country: 'RU',
  phone: '+79991234567',
  companyName: 'ПАО СБЕРБАНК',
  legalName: 'ПУБЛИЧНОЕ АКЦИОНЕРНОЕ ОБЩЕСТВО "СБЕРБАНК РОССИИ"',
  inn: '7707083893',
  kpp: '773601001',
  companyVerifiedAt: new Date('2026-10-10T10:00:00Z'),
};

const profileRow = {
  ...verifiedCompany,
  fullName: 'Иван',
  avatarUrl: null as string | null,
  emailVerifiedAt: null as Date | null,
  language: 'RU',
  currency: 'RUB',
  managedCountries: [],
};

describe('ProfileService.updateProfile', () => {
  let prisma: { user: { findUnique: jest.Mock; update: jest.Mock } };
  let storage: { uploadPicture: jest.Mock; deleteFile: jest.Mock; keyFromUrl: jest.Mock };
  let service: ProfileService;

  const lookups = (others: Record<string, unknown> = {}) =>
    prisma.user.findUnique.mockImplementation(({ where }: { where: Record<string, string> }) => {
      if (where.id) return Promise.resolve(where.id === 'u1' ? verifiedCompany : null);
      const key = where.phone ?? where.email;
      return Promise.resolve(others[key] ?? null);
    });

  beforeEach(() => {
    prisma = { user: { findUnique: jest.fn(), update: jest.fn().mockResolvedValue(profileRow) } };
    storage = {
      uploadPicture: jest.fn(async () => ({ url: 'https://cdn.example/avatars/new.webp', key: 'avatars/new.webp' })),
      deleteFile: jest.fn(async () => undefined),
      keyFromUrl: jest.fn((url: string) => (url.includes('cdn.example') ? url.split('.com/')[1] : null)),
    };
    service = new ProfileService(
      prisma as unknown as PrismaService,
      storage as unknown as StorageService,
    );
    lookups();
  });

  const updated = () => prisma.user.update.mock.calls[0][0].data;

  it('404s for an unknown user', async () => {
    await expect(service.updateProfile('nope', { fullName: 'X' })).rejects.toThrow(NotFoundException);
  });

  it('refuses to change company data the state register confirmed', async () => {
    await expect(errorOf(service.updateProfile('u1', { inn: '7736207543' }))).resolves.toEqual({
      status: 400,
      code: 'COMPANY_DATA_LOCKED',
    });
    await expect(errorOf(service.updateProfile('u1', { legalName: 'ООО «Другое»' }))).resolves.toEqual({
      status: 400,
      code: 'COMPANY_DATA_LOCKED',
    });
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('accepts the unchanged company data a form sends back', async () => {
    await service.updateProfile('u1', { companyName: 'ПАО СБЕРБАНК', inn: '7707083893', fullName: 'Иван' });

    expect(updated()).toMatchObject({ fullName: 'Иван' });
  });

  it('lets an unverified business edit its company data', async () => {
    lookups();
    prisma.user.findUnique.mockImplementationOnce(() => Promise.resolve({ ...verifiedCompany, companyVerifiedAt: null }));

    await service.updateProfile('u1', { inn: '7736207543' });

    expect(updated()).toMatchObject({ inn: '7736207543' });
  });

  it('stores a new phone in E.164 for the account country', async () => {
    await service.updateProfile('u1', { phone: '8 (912) 000-11-22' });

    expect(updated()).toMatchObject({ phone: '+79120001122' });
  });

  it('rejects a phone of another country', async () => {
    await expect(errorOf(service.updateProfile('u1', { phone: '+375 29 123 45 67' }))).resolves.toEqual({
      status: 400,
      code: 'INVALID_PHONE',
    });
  });

  it('rejects a phone another account owns, whatever way it is typed', async () => {
    lookups({ '+79120001122': { id: 'u2' } });

    await expect(errorOf(service.updateProfile('u1', { phone: '+7 912 000 11 22' }))).resolves.toEqual({
      status: 409,
      code: 'PHONE_TAKEN',
    });
  });

  it('keeps the phone when the field comes back empty', async () => {
    await service.updateProfile('u1', { phone: '  ' });

    expect(updated().phone).toBeUndefined();
  });

  it('rejects an email another account owns instead of failing on the unique index', async () => {
    lookups({ 'taken@example.com': { id: 'u2' } });

    await expect(errorOf(service.updateProfile('u1', { email: 'Taken@Example.com' }))).resolves.toEqual({
      status: 409,
      code: 'EMAIL_TAKEN',
    });
  });
});

describe('ProfileService.setAvatar / removeAvatar', () => {
  let prisma: { user: { findUnique: jest.Mock; update: jest.Mock } };
  let storage: { uploadPicture: jest.Mock; deleteFile: jest.Mock; keyFromUrl: jest.Mock };
  let service: ProfileService;

  const file = {
    originalname: 'me.jpg',
    mimetype: 'image/jpeg',
    size: 1000,
    buffer: Buffer.alloc(0),
  } as Express.Multer.File;

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({ id: 'u1', avatarUrl: 'https://cdn.example/avatars/old.webp' }),
        update: jest.fn().mockResolvedValue({ ...profileRow, avatarUrl: 'https://cdn.example/avatars/new.webp' }),
      },
    };
    storage = {
      uploadPicture: jest.fn(async () => ({ url: 'https://cdn.example/avatars/new.webp', key: 'avatars/new.webp' })),
      deleteFile: jest.fn(async () => undefined),
      keyFromUrl: jest.fn((url: string) => url.replace('https://cdn.example/', '')),
    };
    service = new ProfileService(
      prisma as unknown as PrismaService,
      storage as unknown as StorageService,
    );
  });

  it('refuses an empty upload', async () => {
    await expect(service.setAvatar('u1', undefined)).rejects.toThrow(BadRequestException);
    expect(storage.uploadPicture).not.toHaveBeenCalled();
  });

  it('stores the new picture and deletes the previous one', async () => {
    const result = await service.setAvatar('u1', file);

    expect(storage.uploadPicture).toHaveBeenCalledWith(file, 'avatars');
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { avatarUrl: 'https://cdn.example/avatars/new.webp' } }),
    );
    expect(storage.deleteFile).toHaveBeenCalledWith('avatars/old.webp');
    expect(result.avatarUrl).toBe('https://cdn.example/avatars/new.webp');
  });

  it('clears avatarUrl and deletes the stored file', async () => {
    prisma.user.update.mockResolvedValue({ ...profileRow, avatarUrl: null });

    const result = await service.removeAvatar('u1');

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { avatarUrl: null } }),
    );
    expect(storage.deleteFile).toHaveBeenCalledWith('avatars/old.webp');
    expect(result.avatarUrl).toBeNull();
  });
});
