import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { Role } from '@prisma/client';
import {
  facebookUrl,
  instagramUrl,
  normalizeFacebook,
  normalizeInstagram,
  normalizeIntlPhone,
  normalizeTelegram,
  normalizeTelegramChannel,
  normalizeVkontakte,
  normalizeWechatId,
  socialNetworkLinks,
  telegramChannelUrl,
  telegramUrl,
  vkontakteUrl,
  whatsappUrl,
} from '@zarify/shared-types';

const EMPTY_CHANNELS = {
  telegram: null,
  whatsapp: null,
  wechatId: null,
  wechatQrUrl: null,
  instagram: null,
  facebook: null,
  telegramChannel: null,
  vkontakte: null,
};
import { ContactsController } from './contacts.controller';
import { ContactsService } from './contacts.service';
import { UpdateContactsDto } from './dto/contacts.dto';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { IS_PUBLIC_KEY } from '../auth/decorators/public.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

const CDN = 'https://cdn.example/zarify';

describe('contact rules (shared-types/contacts.ts)', () => {
  test('phones keep their country code and lose the punctuation', () => {
    expect(normalizeIntlPhone('+7 (999) 123-45-67')).toBe('+79991234567');
    expect(normalizeIntlPhone(' +86 138 1234 5678 ')).toBe('+8613812345678');
    // Without "+", 8 999… (Russia) and 86… (China) cannot be told apart.
    expect(normalizeIntlPhone('89991234567')).toBeNull();
    expect(normalizeIntlPhone('+12345')).toBeNull();
    expect(normalizeIntlPhone('+7999abc4567')).toBeNull();
    // A Persian keyboard types Persian digits.
    expect(normalizeIntlPhone('+۹۸ ۹۱۲ ۳۴۵ ۶۷۸۹')).toBe('+989123456789');
    expect(normalizeIntlPhone('+٩٨٩١٢٣٤٥٦٧٨٩')).toBe('+989123456789');
  });

  test('Telegram takes a username in any common spelling, or a phone', () => {
    expect(normalizeTelegram('@naas_zarify')).toBe('naas_zarify');
    expect(normalizeTelegram('https://t.me/naas_zarify/')).toBe('naas_zarify');
    expect(normalizeTelegram('telegram.me/NaasZarify')).toBe('NaasZarify');
    expect(normalizeTelegram('+7 999 123 45 67')).toBe('+79991234567');
    expect(normalizeTelegram('abc')).toBeNull();
    expect(normalizeTelegram('1naas')).toBeNull();
    expect(normalizeTelegram('naas zarify')).toBeNull();
    expect(normalizeTelegram('t.me/joinchat/xyz/../evil')).toBeNull();
  });

  test('WeChat takes an ID or a phone', () => {
    expect(normalizeWechatId('naas-zarify')).toBe('naas-zarify');
    expect(normalizeWechatId('+86 138 1234 5678')).toBe('+8613812345678');
    expect(normalizeWechatId('short')).toBeNull();
    expect(normalizeWechatId('9starts_with_digit')).toBeNull();
  });

  test('links open the chat; WhatsApp can carry the first message', () => {
    expect(telegramUrl('naas_zarify')).toBe('https://t.me/naas_zarify');
    expect(telegramUrl('+79991234567')).toBe('https://t.me/+79991234567');
    expect(whatsappUrl('+79991234567')).toBe('https://wa.me/79991234567');
    expect(whatsappUrl('+79991234567', 'Здравствуйте! & ?')).toBe(
      'https://wa.me/79991234567?text=%D0%97%D0%B4%D1%80%D0%B0%D0%B2%D1%81%D1%82%D0%B2%D1%83%D0%B9%D1%82%D0%B5!%20%26%20%3F',
    );
  });

  test('public social handles accept usernames or profile URLs', () => {
    expect(normalizeInstagram('@naas.zarify')).toBe('naas.zarify');
    expect(normalizeInstagram('https://www.instagram.com/naas.zarify/')).toBe('naas.zarify');
    expect(normalizeInstagram('bad..user')).toBeNull();
    expect(normalizeFacebook('https://facebook.com/NaasZarify')).toBe('NaasZarify');
    expect(normalizeFacebook('profile.php?id=1')).toBeNull();
    expect(normalizeTelegramChannel('@naas_news')).toBe('naas_news');
    expect(normalizeTelegramChannel('+79991234567')).toBeNull();
    expect(normalizeVkontakte('https://vk.com/club123')).toBe('club123');
    expect(normalizeVkontakte('naas_zarify')).toBe('naas_zarify');
    expect(instagramUrl('naas.zarify')).toBe('https://instagram.com/naas.zarify');
    expect(facebookUrl('NaasZarify')).toBe('https://facebook.com/NaasZarify');
    expect(telegramChannelUrl('naas_news')).toBe('https://t.me/naas_news');
    expect(vkontakteUrl('club123')).toBe('https://vk.com/club123');
  });

  test('social badges list only filled public networks, chat messengers excluded', () => {
    expect(socialNetworkLinks(null)).toEqual([]);
    expect(
      socialNetworkLinks({
        ...EMPTY_CHANNELS,
        telegram: 'dm_handle',
        instagram: 'shop',
        telegramChannel: 'news',
        vkontakte: 'club1',
      }).map((l) => l.kind),
    ).toEqual(['instagram', 'telegramChannel', 'vkontakte']);
  });
});

describe('ContactsController access', () => {
  const meta = (key: string, method: keyof ContactsController) =>
    Reflect.getMetadata(key, ContactsController.prototype[method]);

  test('anyone may read the contacts; only the owner may change them', () => {
    expect(meta(IS_PUBLIC_KEY, 'get')).toBe(true);
    for (const method of ['update', 'setWechatQr', 'removeWechatQr'] as const) {
      expect(meta(ROLES_KEY, method)).toEqual([Role.OWNER]);
      expect(meta(IS_PUBLIC_KEY, method)).toBeUndefined();
    }
  });
});

describe('contacts form fields', () => {
  const parse = (body: Record<string, unknown>) => {
    const dto = plainToInstance(UpdateContactsDto, body, { enableImplicitConversion: true });
    return { dto, errors: validateSync(dto, { whitelist: true, forbidNonWhitelisted: true }) };
  };

  test('valid values pass as typed; the service stores them canonical', () => {
    const { dto, errors } = parse({ telegram: ' @naas_zarify ', whatsapp: '+7 999 123-45-67', wechatId: 'naas-zarify' });
    expect(errors).toHaveLength(0);
    expect(dto).toMatchObject({ telegram: '@naas_zarify', whatsapp: '+7 999 123-45-67' });
  });

  test('empty or null switches a messenger off', () => {
    const { dto, errors } = parse({ telegram: '', whatsapp: null });
    expect(errors).toHaveLength(0);
    expect(dto).toMatchObject({ telegram: null, whatsapp: null });
  });

  test('a phone without a country code, or a bad username, is refused with the reason', () => {
    const { errors } = parse({ whatsapp: '89991234567', telegram: 'ab' });
    expect(errors.map((e) => e.property).sort()).toEqual(['telegram', 'whatsapp']);
    expect(JSON.stringify(errors)).toContain('country code');
  });
});

describe('ContactsService', () => {
  let service: ContactsService;
  let row: Record<string, unknown> | null;
  let prisma: { contactSettings: { findUnique: jest.Mock; upsert: jest.Mock } };
  let storage: { uploadPicture: jest.Mock; deleteFile: jest.Mock; keyFromUrl: jest.Mock };

  beforeEach(async () => {
    row = null;
    prisma = {
      contactSettings: {
        findUnique: jest.fn(async () => row),
        upsert: jest.fn(async ({ create, update }) => {
          row = row ? { ...row, ...update } : { ...create };
          return row;
        }),
      },
    };
    storage = {
      uploadPicture: jest.fn(async (f: Express.Multer.File) => ({
        key: `contacts/${f.originalname}`,
        url: `${CDN}/contacts/${f.originalname}`,
      })),
      deleteFile: jest.fn().mockResolvedValue(undefined),
      keyFromUrl: jest.fn((url: string) => (url.startsWith(`${CDN}/`) ? url.slice(CDN.length + 1) : null)),
    };
    const module = await Test.createTestingModule({
      providers: [
        ContactsService,
        { provide: PrismaService, useValue: prisma },
        { provide: StorageService, useValue: storage },
      ],
    }).compile();
    service = module.get(ContactsService);
  });

  const qr = (name: string) =>
    ({ originalname: name, mimetype: 'image/png', size: 100, buffer: Buffer.alloc(0) }) as Express.Multer.File;

  test('nothing saved yet: every channel is off', async () => {
    await expect(service.get()).resolves.toEqual(EMPTY_CHANNELS);
  });

  test('values are stored canonical; a field left out keeps its value', async () => {
    await service.update({ telegram: '@naas_zarify', whatsapp: '+7 (999) 123-45-67' });
    expect(await service.update({ wechatId: 'naas-zarify', instagram: '@naas.shop' })).toEqual({
      ...EMPTY_CHANNELS,
      telegram: 'naas_zarify',
      whatsapp: '+79991234567',
      wechatId: 'naas-zarify',
      instagram: 'naas.shop',
    });
    expect(await service.update({ telegram: null, telegramChannel: 't.me/naas_news' })).toMatchObject({
      telegram: null,
      whatsapp: '+79991234567',
      telegramChannel: 'naas_news',
    });
  });

  test('a value that slips past the form is still refused', async () => {
    await expect(service.update({ whatsapp: '8 999 123 45 67' })).rejects.toThrow(BadRequestException);
    expect(prisma.contactSettings.upsert).not.toHaveBeenCalled();
  });

  test('a new QR picture replaces the old one, which is then deleted', async () => {
    await service.setWechatQr(qr('first.png'));
    const after = await service.setWechatQr(qr('second.png'));
    expect(after.wechatQrUrl).toBe(`${CDN}/contacts/second.png`);
    // Stored lossless: compression can blur a QR code past scanning.
    expect(storage.uploadPicture).toHaveBeenCalledWith(expect.anything(), 'contacts', { lossless: true });
    expect(storage.deleteFile.mock.calls).toEqual([['contacts/first.png']]);
    await expect(service.setWechatQr(undefined)).rejects.toThrow(BadRequestException);
  });

  test('when the row cannot be written, the new QR picture is deleted again', async () => {
    prisma.contactSettings.upsert.mockRejectedValueOnce(new Error('db down'));
    await expect(service.setWechatQr(qr('qr.png'))).rejects.toThrow('db down');
    expect(storage.deleteFile).toHaveBeenCalledWith('contacts/qr.png');
  });

  test('removing the QR clears it and deletes the picture; with none there is nothing to do', async () => {
    await service.setWechatQr(qr('qr.png'));
    expect((await service.removeWechatQr()).wechatQrUrl).toBeNull();
    expect(storage.deleteFile).toHaveBeenCalledWith('contacts/qr.png');

    prisma.contactSettings.upsert.mockClear();
    await service.removeWechatQr();
    expect(prisma.contactSettings.upsert).not.toHaveBeenCalled();
  });
});
