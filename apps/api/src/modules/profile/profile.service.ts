import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  isSignupCountry,
  normalizeAnyPhone,
  normalizePhone,
  type UserProfile,
} from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { toUserProfile } from './user.mapper';

const AVATAR_FOLDER = 'avatars';

// Single source of truth for the profile column set — every endpoint that
// returns a UserProfile selects exactly these columns.
const PROFILE_SELECT = {
  id: true,
  email: true,
  role: true,
  fullName: true,
  companyName: true,
  phone: true,
  avatarUrl: true,
  emailVerifiedAt: true,
  inn: true,
  kpp: true,
  legalName: true,
  language: true,
  currency: true,
  managedCountries: true,
} as const;

/** Company columns the state register owns once it has confirmed the company. */
const REGISTER_OWNED = ['inn', 'kpp', 'legalName', 'companyName'] as const;

interface ProfileOwner {
  id: string;
  email: string;
  phone: string | null;
  country: string | null;
  inn: string | null;
  kpp: string | null;
  legalName: string | null;
  companyName: string | null;
  companyVerifiedAt: Date | null;
}

@Injectable()
export class ProfileService {
  private readonly logger = new Logger(ProfileService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async getProfile(userId: string): Promise<UserProfile> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: PROFILE_SELECT,
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return toUserProfile(user);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<UserProfile> {
    const user = (await this.prisma.user.findUnique({ where: { id: userId } })) as ProfileOwner | null;
    if (!user) {
      throw new NotFoundException('User not found');
    }

    this.assertCompanyEditable(user, dto);
    const phone = await this.checkedPhone(user, dto.phone);
    const email = await this.checkedEmail(user, dto.email);

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        fullName: dto.fullName,
        companyName: dto.companyName,
        phone,
        inn: dto.inn,
        kpp: dto.kpp,
        legalName: dto.legalName,
        ...(email && { email }),
      },
      select: PROFILE_SELECT,
    });
    return toUserProfile(updated);
  }

  async updateSettings(userId: string, dto: UpdateSettingsDto): Promise<UserProfile> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Return the full UserProfile (previously only {id, language, currency}) so
    // the wire shape matches the rest of the profile endpoints.
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.language && { language: dto.language }),
        ...(dto.currency && { currency: dto.currency }),
      },
      select: PROFILE_SELECT,
    });
    return toUserProfile(updated);
  }

  /** Upload or replace the profile picture for any signed-in role. */
  async setAvatar(userId: string, file?: Express.Multer.File): Promise<UserProfile> {
    if (!file) throw new BadRequestException('Avatar picture is required');
    const before = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, avatarUrl: true },
    });
    if (!before) throw new NotFoundException('User not found');

    const stored = await this.storage.uploadPicture(file, AVATAR_FOLDER);
    let updated;
    try {
      updated = await this.prisma.user.update({
        where: { id: userId },
        data: { avatarUrl: stored.url },
        select: PROFILE_SELECT,
      });
    } catch (err) {
      await this.discard(stored.url);
      throw err;
    }
    await this.discard(before.avatarUrl);
    return toUserProfile(updated);
  }

  async removeAvatar(userId: string): Promise<UserProfile> {
    const before = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, avatarUrl: true },
    });
    if (!before) throw new NotFoundException('User not found');
    if (!before.avatarUrl) {
      return this.getProfile(userId);
    }
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: null },
      select: PROFILE_SELECT,
    });
    await this.discard(before.avatarUrl);
    return toUserProfile(updated);
  }

  private async discard(url: string | null | undefined) {
    const key = url ? this.storage.keyFromUrl(url) : null;
    if (!key) return;
    try {
      await this.storage.deleteFile(key);
    } catch (err) {
      this.logger.warn(`Could not delete avatar ${key}: ${(err as Error).message}`);
    }
  }

  /**
   * A company the state register confirmed keeps the register's data: changing
   * it here would leave forged data under the admin's "verified" badge. Forms
   * that send the unchanged values back are fine.
   */
  private assertCompanyEditable(user: ProfileOwner, dto: UpdateProfileDto): void {
    if (!user.companyVerifiedAt) return;
    const changed = REGISTER_OWNED.filter((key) => dto[key] !== undefined && (dto[key] ?? null) !== (user[key] ?? null));
    if (changed.length > 0) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: `Company data confirmed by the state register cannot be changed: ${changed.join(', ')}`,
        code: 'COMPANY_DATA_LOCKED',
      });
    }
  }

  /** E.164 for the account's country (any sign-up country for older accounts); undefined = keep. */
  private async checkedPhone(user: ProfileOwner, raw: string | undefined): Promise<string | undefined> {
    if (raw === undefined || raw.trim() === '') return undefined;
    const phone = isSignupCountry(user.country) ? normalizePhone(user.country, raw) : normalizeAnyPhone(raw);
    if (!phone) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Phone number does not match the account country',
        code: 'INVALID_PHONE',
      });
    }
    if (phone !== user.phone) {
      const owner = await this.prisma.user.findUnique({ where: { phone } });
      if (owner && owner.id !== user.id) {
        throw new ConflictException({ statusCode: 409, error: 'Conflict', message: 'Phone number is already registered', code: 'PHONE_TAKEN' });
      }
    }
    return phone;
  }

  private async checkedEmail(user: ProfileOwner, raw: string | undefined): Promise<string | undefined> {
    const email = raw?.trim().toLowerCase();
    if (!email || email === user.email) return undefined;
    const owner = await this.prisma.user.findUnique({ where: { email } });
    if (owner && owner.id !== user.id) {
      throw new ConflictException({ statusCode: 409, error: 'Conflict', message: 'Email is already registered', code: 'EMAIL_TAKEN' });
    }
    return email;
  }
}
