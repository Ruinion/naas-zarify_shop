import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import {
  CreateSubSubcategoryDto,
  UpdateSubSubcategoryDto,
} from './dto/sub-subcategory.dto';

@Injectable()
export class SubSubcategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async findBySubcategory(subcategoryId: string) {
    return this.prisma.subSubcategory.findMany({
      where: { subcategoryId },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async findOne(id: string) {
    const sub = await this.prisma.subSubcategory.findUnique({ where: { id } });
    if (!sub) throw new NotFoundException('Sub-subcategory not found');
    return sub;
  }

  async create(dto: CreateSubSubcategoryDto, iconFile?: Express.Multer.File) {
    let iconUrl: string | null = null;
    if (iconFile) {
      const result = await this.storage.uploadFile(iconFile, 'icons/sub-subcategories');
      iconUrl = result.url;
    }

    return this.prisma.subSubcategory.create({
      data: {
        subcategoryId: dto.subcategoryId,
        name: dto.name,
        sortOrder: dto.sortOrder ?? 0,
        iconUrl,
      },
    });
  }

  async update(id: string, dto: UpdateSubSubcategoryDto, iconFile?: Express.Multer.File) {
    await this.findOne(id);

    let iconUrl: string | undefined;
    if (iconFile) {
      const result = await this.storage.uploadFile(iconFile, 'icons/sub-subcategories');
      iconUrl = result.url;
    }

    return this.prisma.subSubcategory.update({
      where: { id },
      data: {
        ...(dto.subcategoryId !== undefined && { subcategoryId: dto.subcategoryId }),
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
        ...(iconUrl && { iconUrl }),
      },
    });
  }

  async remove(id: string) {
    await this.findOne(id);

    // Clean up linked products (no cascade — Product.subSubcategoryId is RESTRICT).
    const productIds = (
      await this.prisma.product.findMany({
        where: { subSubcategoryId: id },
        select: { id: true },
      })
    ).map((p) => p.id);

    if (productIds.length > 0) {
      await this.prisma.cartItem.deleteMany({ where: { productId: { in: productIds } } });
      await this.prisma.orderItem.deleteMany({ where: { productId: { in: productIds } } });
      await this.prisma.product.deleteMany({ where: { id: { in: productIds } } });
    }

    await this.prisma.subSubcategory.delete({ where: { id } });
    return { deleted: true };
  }
}
