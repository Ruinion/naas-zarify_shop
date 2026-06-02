import { Injectable, NotFoundException } from '@nestjs/common';
import type { SubSubcategoryItem } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { ProductCascadeService } from '../../common/cascade/product-cascade.service';
import { toSubSubcategoryItem } from '../../common/catalog/catalog.mapper';
import {
  CreateSubSubcategoryDto,
  UpdateSubSubcategoryDto,
} from './dto/sub-subcategory.dto';

@Injectable()
export class SubSubcategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly cascade: ProductCascadeService,
  ) {}

  async findBySubcategory(subcategoryId: string): Promise<SubSubcategoryItem[]> {
    const items = await this.prisma.subSubcategory.findMany({
      where: { subcategoryId },
      orderBy: { sortOrder: 'asc' },
    });
    return items.map(toSubSubcategoryItem);
  }

  async findOne(id: string): Promise<SubSubcategoryItem> {
    const sub = await this.prisma.subSubcategory.findUnique({ where: { id } });
    if (!sub) throw new NotFoundException('Sub-subcategory not found');
    return toSubSubcategoryItem(sub);
  }

  async create(dto: CreateSubSubcategoryDto, iconFile?: Express.Multer.File): Promise<SubSubcategoryItem> {
    let iconUrl: string | null = null;
    if (iconFile) {
      const result = await this.storage.uploadFile(iconFile, 'icons/sub-subcategories');
      iconUrl = result.url;
    }

    const created = await this.prisma.subSubcategory.create({
      data: {
        subcategoryId: dto.subcategoryId,
        name: dto.name,
        sortOrder: dto.sortOrder ?? 0,
        iconUrl,
      },
    });
    return toSubSubcategoryItem(created);
  }

  async update(id: string, dto: UpdateSubSubcategoryDto, iconFile?: Express.Multer.File): Promise<SubSubcategoryItem> {
    await this.findOne(id);

    let iconUrl: string | undefined;
    if (iconFile) {
      const result = await this.storage.uploadFile(iconFile, 'icons/sub-subcategories');
      iconUrl = result.url;
    }

    const updated = await this.prisma.subSubcategory.update({
      where: { id },
      data: {
        ...(dto.subcategoryId !== undefined && { subcategoryId: dto.subcategoryId }),
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
        ...(iconUrl && { iconUrl }),
      },
    });
    return toSubSubcategoryItem(updated);
  }

  async remove(id: string) {
    await this.findOne(id);

    // Clean up linked products (no cascade — Product.subSubcategoryId is RESTRICT).
    await this.cascade.deleteProductsWhere({ subSubcategoryId: id });

    await this.prisma.subSubcategory.delete({ where: { id } });
    return { deleted: true };
  }
}
