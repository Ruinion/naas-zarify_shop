import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Country } from '@prisma/client';
import type { AddressDto } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAddressDto } from './dto/create-address.dto';
import { UpdateAddressDto } from './dto/update-address.dto';
import { toAddressDto } from './addresses.mapper';
import { AddressSuggestService } from './address-suggest.service';

const MAX_ADDRESSES = 10;

@Injectable()
export class AddressesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly suggest: AddressSuggestService,
  ) {}

  /**
   * Fire-and-forget fallback for addresses saved without a point (manual
   * entry): look the address up in DaData and write lat/lng to DB. Addresses
   * picked from a DaData suggestion or pinned on the map arrive with their
   * coordinates and skip this. DaData only — it is the address processor the
   * privacy policy names; addresses never go to a geocoder abroad.
   */
  private geocodeAsync(addressId: string, country: Country, parts: (string | null | undefined)[]): void {
    const query = parts.filter(Boolean).join(', ');
    if (!query) return;
    this.suggest
      .resolve(country, query)
      .then(({ address }) => {
        if (address?.latitude === undefined || address.longitude === undefined) return undefined;
        return this.prisma.address.update({
          where: { id: addressId },
          data: { latitude: address.latitude, longitude: address.longitude },
        });
      })
      .catch(() => {/* coordinates are optional */});
  }

  async findAll(userId: string): Promise<AddressDto[]> {
    const addresses = await this.prisma.address.findMany({
      where: { userId },
      orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
    });
    return addresses.map(toAddressDto);
  }

  async findOne(userId: string, addressId: string): Promise<AddressDto> {
    const address = await this.findOneRaw(userId, addressId);
    return toAddressDto(address);
  }

  /**
   * Raw Prisma row for internal callers (update/remove) that need the
   * `userId`/`createdAt`/etc. fields the DTO drops.
   */
  private async findOneRaw(userId: string, addressId: string) {
    const address = await this.prisma.address.findUnique({ where: { id: addressId } });

    if (!address) {
      throw new NotFoundException('Address not found');
    }
    if (address.userId !== userId) {
      throw new ForbiddenException('Access denied');
    }

    return address;
  }

  async create(userId: string, dto: CreateAddressDto): Promise<AddressDto> {
    // Check limit
    const count = await this.prisma.address.count({ where: { userId } });
    if (count >= MAX_ADDRESSES) {
      throw new BadRequestException(`Maximum ${MAX_ADDRESSES} addresses allowed`);
    }

    // If this is the first address, make it primary
    const isPrimary = count === 0 ? true : (dto.isPrimary ?? false);

    // Unset the previous primary and create the new address atomically, so a
    // crash between the two writes can never leave two primary addresses.
    const created = await this.prisma.$transaction(async (tx) => {
      if (dto.isPrimary) {
        await tx.address.updateMany({
          where: { userId, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      return tx.address.create({
        data: {
          userId,
          country: dto.country,
          city: dto.city,
          street: dto.street,
          building: dto.building,
          apartment: dto.apartment,
          zipCode: dto.zipCode,
          label: dto.label,
          isPrimary,
          latitude: dto.latitude ?? null,
          longitude: dto.longitude ?? null,
        },
      });
    });
    if (created.latitude === null || created.longitude === null) {
      this.geocodeAsync(created.id, created.country, [created.city, created.street, created.building]);
    }
    return toAddressDto(created);
  }

  async update(userId: string, addressId: string, dto: UpdateAddressDto): Promise<AddressDto> {
    await this.findOneRaw(userId, addressId); // ownership check

    // Unset the previous primary and apply the update atomically.
    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.isPrimary) {
        await tx.address.updateMany({
          where: { userId, isPrimary: true, id: { not: addressId } },
          data: { isPrimary: false },
        });
      }

      return tx.address.update({
        where: { id: addressId },
        data: dto,
      });
    });
    if (updated.latitude === null || updated.longitude === null) {
      this.geocodeAsync(updated.id, updated.country, [updated.city, updated.street, updated.building]);
    }
    return toAddressDto(updated);
  }

  async remove(userId: string, addressId: string) {
    const address = await this.findOneRaw(userId, addressId); // ownership check

    // Delete and (if needed) promote the next address atomically, so the user
    // is never left with zero primary addresses after a mid-operation crash.
    await this.prisma.$transaction(async (tx) => {
      await tx.address.delete({ where: { id: addressId } });

      if (address.isPrimary) {
        const next = await tx.address.findFirst({
          where: { userId },
          orderBy: { createdAt: 'asc' },
        });
        if (next) {
          await tx.address.update({
            where: { id: next.id },
            data: { isPrimary: true },
          });
        }
      }
    });

    return { deleted: true };
  }
}
