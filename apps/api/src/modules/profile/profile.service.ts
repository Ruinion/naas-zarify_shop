import { Injectable, NotFoundException } from '@nestjs/common';
import type { UserProfile } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { toUserProfile } from './user.mapper';

// Single source of truth for the profile column set — every endpoint that
// returns a UserProfile selects exactly these columns.
const PROFILE_SELECT = {
  id: true,
  email: true,
  role: true,
  fullName: true,
  companyName: true,
  phone: true,
  inn: true,
  kpp: true,
  legalName: true,
  language: true,
  currency: true,
} as const;

@Injectable()
export class ProfileService {
  constructor(private readonly prisma: PrismaService) {}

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
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        fullName: dto.fullName,
        companyName: dto.companyName,
        phone: dto.phone,
        inn: dto.inn,
        kpp: dto.kpp,
        legalName: dto.legalName,
        ...(dto.email && { email: dto.email.toLowerCase() }),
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
}
