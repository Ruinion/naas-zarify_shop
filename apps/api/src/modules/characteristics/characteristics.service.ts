import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CharacteristicType as SharedCharacteristicType, type CharacteristicItem } from '@zarify/shared-types';
import { CharacteristicType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { blankToNull, englishOrRu } from '../../common/i18n/blank';
import {
  CreateCharacteristicDto,
  CreateCharacteristicValueDto,
  UpdateCharacteristicDto,
  UpdateCharacteristicValueDto,
} from './dto/characteristic.dto';

function toCharacteristicItem(c: {
  id: string;
  name: string;
  nameRu: string | null;
  nameTr: string | null;
  nameFa: string | null;
  nameEs: string | null;
  unit: string | null;
  type: CharacteristicType;
  sortOrder: number;
  values: {
    id: string;
    value: string;
    valueRu: string | null;
    valueTr: string | null;
    valueFa: string | null;
    valueEs: string | null;
    sortOrder: number;
  }[];
}): CharacteristicItem {
  return {
    id: c.id,
    name: c.name,
    nameRu: c.nameRu,
    nameTr: c.nameTr,
    nameFa: c.nameFa,
    nameEs: c.nameEs,
    unit: c.unit,
    type: c.type as SharedCharacteristicType,
    sortOrder: c.sortOrder,
    values: c.values.map((v) => ({
      id: v.id,
      value: v.value,
      valueRu: v.valueRu,
      valueTr: v.valueTr,
      valueFa: v.valueFa,
      valueEs: v.valueEs,
      sortOrder: v.sortOrder,
    })),
  };
}

@Injectable()
export class CharacteristicsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(type?: CharacteristicType): Promise<CharacteristicItem[]> {
    const items = await this.prisma.characteristic.findMany({
      where: type !== undefined ? { type } : undefined,
      orderBy: { sortOrder: 'asc' },
      include: {
        values: { orderBy: { sortOrder: 'asc' } },
      },
    });
    return items.map(toCharacteristicItem);
  }

  async findOne(id: string): Promise<CharacteristicItem> {
    const item = await this.prisma.characteristic.findUnique({
      where: { id },
      include: { values: { orderBy: { sortOrder: 'asc' } } },
    });
    if (!item) throw new NotFoundException('Characteristic not found');
    return toCharacteristicItem(item);
  }

  async create(dto: CreateCharacteristicDto): Promise<CharacteristicItem> {
    const name = englishOrRu(dto.name, dto.nameRu);
    if (name === null) throw new BadRequestException('name or nameRu is required');
    const item = await this.prisma.characteristic.create({
      data: {
        name,
        nameRu: dto.nameRu ?? null,
        nameTr: dto.nameTr ?? null,
        nameFa: blankToNull(dto.nameFa),
        nameEs: blankToNull(dto.nameEs),
        unit: dto.unit ?? null,
        type: dto.type ?? CharacteristicType.STATIC,
        sortOrder: dto.sortOrder ?? 0,
      },
      include: { values: true },
    });
    return toCharacteristicItem(item);
  }

  async update(id: string, dto: UpdateCharacteristicDto): Promise<CharacteristicItem> {
    const current = await this.findOne(id);
    if (dto.type !== undefined && dto.type !== (current.type as string)) {
      await this.assertUnusedByProducts(id);
    }
    const item = await this.prisma.characteristic.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && {
          name: englishOrRu(dto.name, dto.nameRu ?? current.nameRu) ?? current.name,
        }),
        ...(dto.nameRu !== undefined && { nameRu: dto.nameRu }),
        ...(dto.nameTr !== undefined && { nameTr: dto.nameTr }),
        ...(dto.nameFa !== undefined && { nameFa: blankToNull(dto.nameFa) }),
        ...(dto.nameEs !== undefined && { nameEs: blankToNull(dto.nameEs) }),
        ...(dto.unit !== undefined && { unit: dto.unit }),
        ...(dto.type !== undefined && { type: dto.type }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
      },
      include: { values: { orderBy: { sortOrder: 'asc' } } },
    });
    return toCharacteristicItem(item);
  }

  /**
   * An attribute lives in product_characteristics, a variant axis in
   * product_variant_axes and its variants' values. Switching the type of one
   * that products already use would strand those rows: the storefront would
   * filter and display them by the wrong table. So the switch is allowed only
   * before any product uses the characteristic.
   */
  private async assertUnusedByProducts(id: string): Promise<void> {
    const products = await this.prisma.product.count({
      where: {
        OR: [
          { characteristics: { some: { characteristicId: id } } },
          { variantAxes: { some: { characteristicId: id } } },
          { variants: { some: { values: { some: { characteristicId: id } } } } },
        ],
      },
    });
    if (products > 0) {
      throw new ConflictException(
        `Used by ${products} product(s): remove it from them before switching between attribute and variant`,
      );
    }
  }

  async remove(id: string): Promise<{ deleted: boolean }> {
    await this.findOne(id);
    await this.prisma.characteristic.delete({ where: { id } });
    return { deleted: true };
  }

  async createValue(
    characteristicId: string,
    dto: CreateCharacteristicValueDto,
  ): Promise<CharacteristicItem> {
    await this.findOne(characteristicId);
    const value = englishOrRu(dto.value, dto.valueRu);
    if (value === null) throw new BadRequestException('value or valueRu is required');
    await this.prisma.characteristicValue.create({
      data: {
        characteristicId,
        value,
        valueRu: dto.valueRu ?? null,
        valueTr: dto.valueTr ?? null,
        valueFa: blankToNull(dto.valueFa),
        valueEs: blankToNull(dto.valueEs),
        sortOrder: dto.sortOrder ?? 0,
      },
    });
    return this.findOne(characteristicId);
  }

  async updateValue(
    characteristicId: string,
    valueId: string,
    dto: UpdateCharacteristicValueDto,
  ): Promise<CharacteristicItem> {
    await this.findOne(characteristicId);
    const existing = await this.prisma.characteristicValue.findFirst({
      where: { id: valueId, characteristicId },
    });
    if (!existing) throw new NotFoundException('Characteristic value not found');
    await this.prisma.characteristicValue.update({
      where: { id: valueId },
      data: {
        ...(dto.value !== undefined && {
          value: englishOrRu(dto.value, dto.valueRu ?? existing.valueRu) ?? existing.value,
        }),
        ...(dto.valueRu !== undefined && { valueRu: dto.valueRu }),
        ...(dto.valueTr !== undefined && { valueTr: dto.valueTr }),
        ...(dto.valueFa !== undefined && { valueFa: blankToNull(dto.valueFa) }),
        ...(dto.valueEs !== undefined && { valueEs: blankToNull(dto.valueEs) }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
      },
    });
    return this.findOne(characteristicId);
  }

  async removeValue(
    characteristicId: string,
    valueId: string,
  ): Promise<CharacteristicItem> {
    await this.findOne(characteristicId);
    const existing = await this.prisma.characteristicValue.findFirst({
      where: { id: valueId, characteristicId },
    });
    if (!existing) throw new NotFoundException('Characteristic value not found');
    await this.prisma.characteristicValue.delete({ where: { id: valueId } });
    return this.findOne(characteristicId);
  }
}
