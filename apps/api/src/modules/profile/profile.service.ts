import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateSettingsDto } from './dto/update-settings.dto';

@Injectable()
export class ProfileService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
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
        createdAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    return this.prisma.user.update({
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
      select: {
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
      },
    });
  }

  async updateSettings(userId: string, dto: UpdateSettingsDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.language && { language: dto.language }),
        ...(dto.currency && { currency: dto.currency }),
      },
      select: {
        id: true,
        language: true,
        currency: true,
      },
    });
  }
}
