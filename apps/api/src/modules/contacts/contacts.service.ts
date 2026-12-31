import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import type { ContactSettings } from '@prisma/client';
import {
  MESSENGER_FIELDS,
  SOCIAL_FIELDS,
  normalizeContact,
  type ContactChannels,
  type ContactField,
} from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { UpdateContactsDto } from './dto/contacts.dto';

const SETTINGS_ID = 1;
const FOLDER = 'contacts';
const FIELDS: ContactField[] = [...MESSENGER_FIELDS, ...SOCIAL_FIELDS];

const toView = (row: ContactSettings | null): ContactChannels => ({
  telegram: row?.telegram ?? null,
  whatsapp: row?.whatsapp ?? null,
  wechatId: row?.wechatId ?? null,
  wechatQrUrl: row?.wechatQrUrl ?? null,
  instagram: row?.instagram ?? null,
  facebook: row?.facebook ?? null,
  telegramChannel: row?.telegramChannel ?? null,
  vkontakte: row?.vkontakte ?? null,
});

/** Chat messengers + public social badges (shared-types/contacts.ts). */
@Injectable()
export class ContactsService {
  private readonly logger = new Logger(ContactsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async get(): Promise<ContactChannels> {
    return toView(await this.prisma.contactSettings.findUnique({ where: { id: SETTINGS_ID } }));
  }

  /** Stores each given field in canonical form ("@Name" → "Name", "+7 (999)…" → "+7999…"). */
  async update(dto: UpdateContactsDto): Promise<ContactChannels> {
    const data: Partial<Record<ContactField, string | null>> = {};
    for (const field of FIELDS) {
      const value = dto[field];
      if (value === undefined) continue;
      if (value === null) {
        data[field] = null;
        continue;
      }
      const canonical = normalizeContact(field, value);
      if (canonical === null) throw new BadRequestException(`${field} is not valid`);
      data[field] = canonical;
    }
    return toView(await this.upsert(data));
  }

  async setWechatQr(file?: Express.Multer.File): Promise<ContactChannels> {
    if (!file) throw new BadRequestException('QR picture is required');
    const before = await this.prisma.contactSettings.findUnique({ where: { id: SETTINGS_ID } });
    const stored = await this.storage.uploadPicture(file, FOLDER, { lossless: true });
    let row: ContactSettings;
    try {
      row = await this.upsert({ wechatQrUrl: stored.url });
    } catch (err) {
      await this.discard(stored.url);
      throw err;
    }
    // The old picture goes only once the row no longer points at it.
    await this.discard(before?.wechatQrUrl);
    return toView(row);
  }

  async removeWechatQr(): Promise<ContactChannels> {
    const before = await this.prisma.contactSettings.findUnique({ where: { id: SETTINGS_ID } });
    if (!before?.wechatQrUrl) return toView(before);
    const row = await this.upsert({ wechatQrUrl: null });
    await this.discard(before.wechatQrUrl);
    return toView(row);
  }

  private upsert(data: Partial<Omit<ContactSettings, 'id' | 'updatedAt'>>) {
    return this.prisma.contactSettings.upsert({
      where: { id: SETTINGS_ID },
      create: { id: SETTINGS_ID, ...data },
      update: data,
    });
  }

  /** Deletes a picture this bucket holds; a failure is logged, the row is already right. */
  private async discard(url: string | null | undefined) {
    const key = url ? this.storage.keyFromUrl(url) : null;
    if (!key) return;
    try {
      await this.storage.deleteFile(key);
    } catch (err) {
      this.logger.warn(`Could not delete contact picture ${key}: ${(err as Error).message}`);
    }
  }
}
