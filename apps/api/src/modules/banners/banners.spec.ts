import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { bannerLinkHref, bannerStatus, parseBannerLink, type BannerLink } from '@zarify/shared-types';
import { BannersService } from './banners.service';
import { CreateBannerDto, UpdateBannerDto } from './dto/banner.dto';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

const CDN = 'https://cdn.example/zarify';

function picture(name: string): Express.Multer.File {
  return { originalname: name, mimetype: 'image/png', size: 1000, buffer: Buffer.alloc(0) } as Express.Multer.File;
}

describe('banner links (shared-types/banner.ts)', () => {
  test('store paths the website and the app both route are accepted', () => {
    expect(parseBannerLink('/product/3f1c-9a')).toEqual({ kind: 'product', productId: '3f1c-9a' });
    expect(parseBannerLink('/catalog/list?categoryId=c1&subcategoryId=s2')).toEqual({
      kind: 'category', categoryId: 'c1', subcategoryId: 's2',
    });
    expect(parseBannerLink('/catalog/list?search=%D0%B1%D1%83%D0%BC%D0%B0%D0%B3%D0%B0+A4')).toEqual({
      kind: 'search', query: 'бумага A4',
    });
    expect(parseBannerLink(' https://naas-zarify.shop/offer ')).toEqual({
      kind: 'url', url: 'https://naas-zarify.shop/offer',
    });
    expect(parseBannerLink('https://пример.рф/акция')).toEqual({ kind: 'url', url: 'https://пример.рф/акция' });
  });

  test('anything else is refused, scripts and other sites in disguise first', () => {
    for (const bad of [
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      'data:text/html,<script>',
      '//evil.example/x',
      'https://',
      'https://evil.example/"onmouseover="x',
      '/checkout',
      '/product/../admin',
      '/catalog/list',
      '/catalog/list?search=',
      '/catalog/list?search=a&categoryId=c1',
      '/catalog/list?categoryId=c1&categoryId=c2',
      '/catalog/list?categoryId=c1&sort=price',
      '/catalog/list?categoryId=%E0%A4%A',
      '',
    ]) {
      expect(parseBannerLink(bad)).toBeNull();
    }
  });

  test('every target the admin can build reads back as itself', () => {
    const links: BannerLink[] = [
      { kind: 'product', productId: 'p1' },
      { kind: 'category', categoryId: 'c1' },
      { kind: 'category', categoryId: 'c1', subcategoryId: 's1', subSubcategoryId: 'ss1' },
      { kind: 'search', query: 'обои & клей' },
      { kind: 'url', url: 'https://example.com/a?b=c#d' },
    ];
    for (const link of links) expect(parseBannerLink(bannerLinkHref(link))).toEqual(link);
  });

  test('status follows the switch, then the date window', () => {
    const now = new Date('2026-11-05T12:00:00Z');
    const banner = (isActive: boolean, startsAt: string | null, endsAt: string | null) =>
      bannerStatus({ isActive, startsAt, endsAt }, now);
    expect(banner(false, null, null)).toBe('off');
    expect(banner(true, null, null)).toBe('live');
    expect(banner(true, '2026-11-01T00:00:00Z', '2026-11-12T00:00:00Z')).toBe('live');
    expect(banner(true, '2026-11-06T00:00:00Z', null)).toBe('scheduled');
    expect(banner(true, null, '2026-11-05T12:00:00Z')).toBe('ended');
    expect(banner(false, '2026-11-06T00:00:00Z', null)).toBe('off');
  });
});

describe('banner form fields (multipart strings)', () => {
  // As the global ValidationPipe in main.ts converts them.
  const parse = <T extends object>(cls: new () => T, body: Record<string, unknown>) => {
    const dto = plainToInstance(cls, body, { enableImplicitConversion: true });
    return { dto, errors: validateSync(dto, { whitelist: true, forbidNonWhitelisted: true }) };
  };

  test('"false" switches a banner off', () => {
    // Implicit conversion alone would read Boolean('false') as true.
    const { dto, errors } = parse(UpdateBannerDto, { isActive: 'false', removeMobileImage: 'false' });
    expect(errors).toHaveLength(0);
    expect(dto.isActive).toBe(false);
    expect(dto.removeMobileImage).toBe(false);
    expect(parse(UpdateBannerDto, { isActive: 'true' }).dto.isActive).toBe(true);
  });

  test('languages arrive comma-separated; empty means everyone', () => {
    expect(parse(CreateBannerDto, { languages: 'ru, fa' }).dto.languages).toEqual(['ru', 'fa']);
    expect(parse(CreateBannerDto, { languages: '' }).dto.languages).toEqual([]);
    expect(parse(CreateBannerDto, { languages: 'ru,de' }).errors).not.toHaveLength(0);
    expect(parse(CreateBannerDto, { languages: 'ru,ru' }).errors).not.toHaveLength(0);
  });

  test('an empty field clears it; a bad link or date is refused', () => {
    const cleared = parse(UpdateBannerDto, { title: '  ', linkUrl: '', startsAt: '', endsAt: '' });
    expect(cleared.errors).toHaveLength(0);
    expect(cleared.dto).toMatchObject({ title: null, linkUrl: null, startsAt: null, endsAt: null });

    expect(parse(CreateBannerDto, { linkUrl: 'javascript:alert(1)' }).errors).not.toHaveLength(0);
    expect(parse(CreateBannerDto, { startsAt: 'next friday' }).errors).not.toHaveLength(0);
    expect(parse(CreateBannerDto, { sortOrder: '3', linkUrl: '/product/p1' })).toMatchObject({
      dto: { sortOrder: 3, linkUrl: '/product/p1' },
      errors: [],
    });
  });
});

describe('BannersService', () => {
  let service: BannersService;
  let prisma: {
    banner: { findMany: jest.Mock; findUnique: jest.Mock; create: jest.Mock; update: jest.Mock; delete: jest.Mock };
  };
  let storage: { uploadBannerImage: jest.Mock; deleteFile: jest.Mock; keyFromUrl: jest.Mock };

  const existing = {
    id: 'b1',
    title: 'Old',
    imageUrl: `${CDN}/banners/old-wide.webp`,
    mobileImageUrl: `${CDN}/banners/old-phone.webp`,
    linkUrl: null,
    languages: [],
    startsAt: new Date('2026-11-01T00:00:00Z'),
    endsAt: null,
    sortOrder: 0,
    isActive: true,
  };

  beforeEach(async () => {
    prisma = {
      banner: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue(existing),
        create: jest.fn(async ({ data }) => ({ id: 'new', ...data })),
        update: jest.fn(async ({ data }) => ({ ...existing, ...data })),
        delete: jest.fn().mockResolvedValue(existing),
      },
    };
    storage = {
      uploadBannerImage: jest.fn(async (f: Express.Multer.File) => ({
        key: `banners/${f.originalname}`,
        url: `${CDN}/banners/${f.originalname}`,
      })),
      deleteFile: jest.fn().mockResolvedValue(undefined),
      keyFromUrl: jest.fn((url: string) => (url.startsWith(`${CDN}/`) ? url.slice(CDN.length + 1) : null)),
    };
    const module = await Test.createTestingModule({
      providers: [
        BannersService,
        { provide: PrismaService, useValue: prisma },
        { provide: StorageService, useValue: storage },
      ],
    }).compile();
    service = module.get(BannersService);
  });

  test('shoppers get banners that are on, in their window and meant for their language', async () => {
    const now = new Date('2026-11-05T12:00:00Z');
    await service.findLive('fa', now);
    const { where, select } = prisma.banner.findMany.mock.calls[0][0];
    expect(where).toEqual({
      isActive: true,
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        { OR: [{ languages: { isEmpty: true } }, { languages: { has: 'fa' } }] },
      ],
    });
    // The schedule and language list stay in the admin.
    expect(Object.keys(select).sort()).toEqual(['id', 'imageUrl', 'linkUrl', 'mobileImageUrl', 'title']);
  });

  test('a banner needs its desktop picture; the phone one is optional', async () => {
    await expect(service.create({}, {})).rejects.toThrow(BadRequestException);

    const banner = await service.create(
      { languages: ['ru'], linkUrl: '/product/p1' },
      { image: [picture('wide.png')], mobileImage: [picture('phone.png')] },
    );
    expect(banner).toMatchObject({
      imageUrl: `${CDN}/banners/wide.png`,
      mobileImageUrl: `${CDN}/banners/phone.png`,
      languages: ['ru'],
      linkUrl: '/product/p1',
      isActive: true,
      startsAt: null,
      endsAt: null,
    });
  });

  test('when the row cannot be written, the stored pictures are deleted again', async () => {
    prisma.banner.create.mockRejectedValueOnce(new Error('db down'));
    await expect(
      service.create({}, { image: [picture('wide.png')], mobileImage: [picture('phone.png')] }),
    ).rejects.toThrow('db down');
    expect(storage.deleteFile.mock.calls.map(([key]) => key).sort()).toEqual(['banners/phone.png', 'banners/wide.png']);
  });

  test('a phone picture that fails to store takes the desktop one with it', async () => {
    storage.uploadBannerImage
      .mockImplementationOnce(async () => ({ key: 'banners/wide.webp', url: `${CDN}/banners/wide.webp` }))
      .mockRejectedValueOnce(new BadRequestException('not an image'));
    await expect(
      service.create({}, { image: [picture('wide.png')], mobileImage: [picture('bad.png')] }),
    ).rejects.toThrow('not an image');
    expect(storage.deleteFile).toHaveBeenCalledWith('banners/wide.webp');
    expect(prisma.banner.create).not.toHaveBeenCalled();
  });

  test('the end date must come after the start, counting the saved start', async () => {
    await expect(
      service.create({ startsAt: '2026-11-10T00:00:00Z', endsAt: '2026-11-01T00:00:00Z' }, { image: [picture('w.png')] }),
    ).rejects.toThrow(BadRequestException);
    // The saved banner starts on 1 November.
    await expect(service.update('b1', { endsAt: '2026-10-31T00:00:00Z' }, {})).rejects.toThrow(BadRequestException);
    expect(storage.uploadBannerImage).not.toHaveBeenCalled();
  });

  test('a replaced picture is deleted once the row points at the new one', async () => {
    await service.update('b1', { title: null }, { image: [picture('new-wide.png')] });
    expect(prisma.banner.update.mock.calls[0][0].data).toEqual({
      title: null,
      imageUrl: `${CDN}/banners/new-wide.png`,
    });
    expect(storage.deleteFile.mock.calls).toEqual([['banners/old-wide.webp']]);
  });

  test('removing the phone picture clears it; a new one wins over the removal', async () => {
    await service.update('b1', { removeMobileImage: true }, {});
    expect(prisma.banner.update.mock.calls[0][0].data).toEqual({ mobileImageUrl: null });
    expect(storage.deleteFile.mock.calls).toEqual([['banners/old-phone.webp']]);

    await service.update('b1', { removeMobileImage: true }, { mobileImage: [picture('p2.png')] });
    expect(prisma.banner.update.mock.calls[1][0].data).toEqual({ mobileImageUrl: `${CDN}/banners/p2.png` });
  });

  test('deleting a banner deletes its pictures, but never another site\'s, and a storage hiccup is not an error', async () => {
    prisma.banner.findUnique.mockResolvedValueOnce({ ...existing, mobileImageUrl: 'https://elsewhere.example/x.png' });
    storage.deleteFile.mockRejectedValueOnce(new Error('S3 timeout'));
    await expect(service.remove('b1')).resolves.toEqual({ deleted: true });
    expect(storage.deleteFile.mock.calls).toEqual([['banners/old-wide.webp']]);
  });
});
