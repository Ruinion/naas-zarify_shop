import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { WarehouseDto } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { CreateWarehouseDto, UpdateWarehouseDto } from './dto/delivery.dto';
import { toWarehouseDto } from './delivery.mapper';

const WITH_COUNT = { _count: { select: { products: true } } } as const;

/**
 * Two concurrent "make this the default" saves can both clear the old flag and
 * then collide on the single-default partial index (P2002): a retryable
 * conflict, not a server error.
 */
async function onDefaultRace<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new ConflictException('Another warehouse became the default at the same time; reload and retry');
    }
    throw err;
  }
}

@Injectable()
export class WarehousesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(): Promise<WarehouseDto[]> {
    const rows = await this.prisma.warehouse.findMany({
      include: WITH_COUNT,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map(toWarehouseDto);
  }

  async create(dto: CreateWarehouseDto): Promise<WarehouseDto> {
    return onDefaultRace(() =>
      this.prisma.$transaction(async (tx) => {
        // The first warehouse is the default: until there is one, products
        // without an assignment have nowhere to ship from.
        const isFirst = (await tx.warehouse.count()) === 0;
        const isDefault = isFirst || dto.isDefault === true;
        if (isDefault && dto.isActive === false) {
          throw new BadRequestException('The default warehouse cannot be inactive');
        }
        if (isDefault) await tx.warehouse.updateMany({ where: { isDefault: true }, data: { isDefault: false } });
        const created = await tx.warehouse.create({
          data: { ...dto, address: dto.address || null, isDefault },
          include: WITH_COUNT,
        });
        return toWarehouseDto(created);
      }),
    );
  }

  async update(id: string, dto: UpdateWarehouseDto): Promise<WarehouseDto> {
    const current = await this.findRow(id);
    // The flag moves by making another warehouse the default, never by
    // switching it off: unassigned products would have nowhere to ship from.
    if (current.isDefault && dto.isDefault === false) {
      throw new BadRequestException('Make another warehouse the default instead');
    }
    if ((current.isDefault || dto.isDefault === true) && dto.isActive === false) {
      throw new BadRequestException('The default warehouse cannot be inactive');
    }
    if (dto.isDefault === true && dto.isActive === undefined && !current.isActive) {
      throw new BadRequestException('Activate the warehouse before making it the default');
    }
    return onDefaultRace(() =>
      this.prisma.$transaction(async (tx) => {
        // Moving the default flag: clear it elsewhere first (partial unique index).
        if (dto.isDefault === true) {
          await tx.warehouse.updateMany({ where: { isDefault: true, id: { not: id } }, data: { isDefault: false } });
        }
        const updated = await tx.warehouse.update({
          where: { id },
          data: { ...dto, ...(dto.address !== undefined && { address: dto.address || null }) },
          include: WITH_COUNT,
        });
        return toWarehouseDto(updated);
      }),
    );
  }

  async remove(id: string): Promise<{ deleted: true }> {
    const current = await this.findRow(id);
    // Assignments and rates cascade; past orders keep their snapshot. Removing
    // the default hands the flag to the next active warehouse so unassigned
    // products still ship from somewhere.
    await this.prisma.$transaction(async (tx) => {
      await tx.warehouse.delete({ where: { id } });
      if (current.isDefault) {
        const next = await tx.warehouse.findFirst({
          where: { isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        });
        if (next) await tx.warehouse.update({ where: { id: next.id }, data: { isDefault: true } });
      }
    });
    return { deleted: true };
  }

  /** Throws before anything is written when an id does not exist. */
  async assertExist(warehouseIds: string[]): Promise<void> {
    const unique = [...new Set(warehouseIds)];
    if (!unique.length) return;
    const found = await this.prisma.warehouse.count({ where: { id: { in: unique } } });
    if (found !== unique.length) throw new BadRequestException('Unknown warehouse');
  }

  /** Replaces a product's warehouse list; [] = ships from the default warehouse. */
  async setProductWarehouses(productId: string, warehouseIds: string[]): Promise<void> {
    const unique = [...new Set(warehouseIds)];
    await this.assertExist(unique);
    await this.prisma.$transaction([
      this.prisma.productWarehouse.deleteMany({ where: { productId } }),
      ...(unique.length
        ? [this.prisma.productWarehouse.createMany({ data: unique.map((warehouseId) => ({ productId, warehouseId })) })]
        : []),
    ]);
  }

  private async findRow(id: string): Promise<{ id: string; isDefault: boolean; isActive: boolean }> {
    const found = await this.prisma.warehouse.findUnique({
      where: { id },
      select: { id: true, isDefault: true, isActive: true },
    });
    if (!found) throw new NotFoundException('Warehouse not found');
    return found;
  }
}
