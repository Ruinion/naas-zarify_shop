import { Injectable, NotFoundException } from '@nestjs/common';
import type { SubcategoryItem } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { ProductCascadeService } from '../../common/cascade/product-cascade.service';
import { toSubcategoryItem } from '../../common/catalog/catalog.mapper';
import { CreateSubcategoryDto, UpdateSubcategoryDto } from './dto/subcategory.dto';

@Injectable()
export class SubcategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly cascade: ProductCascadeService,
  ) {}

  async findByCategory(categoryId: string): Promise<SubcategoryItem[]> {
    const subs = await this.prisma.subcategory.findMany({
      where: { categoryId },
      orderBy: { sortOrder: 'asc' },
    });
    return subs.map(toSubcategoryItem);
  }

  async findOne(id: string): Promise<SubcategoryItem> {
    const sub = await this.prisma.subcategory.findUnique({ where: { id } });
    if (!sub) throw new NotFoundException('Subcategory not found');
    return toSubcategoryItem(sub);
  }

  async create(dto: CreateSubcategoryDto, iconFile?: Express.Multer.File): Promise<SubcategoryItem> {
    let iconUrl: string | null = null;
    if (iconFile) {
      const result = await this.storage.uploadFile(iconFile, 'icons/subcategories');
      iconUrl = result.url;
    }

    const created = await this.prisma.subcategory.create({
      data: {
        categoryId: dto.categoryId,
        name: dto.name,
        sortOrder: dto.sortOrder ?? 0,
        iconUrl,
      },
    });
    return toSubcategoryItem(created);
  }

  async update(id: string, dto: UpdateSubcategoryDto, iconFile?: Express.Multer.File): Promise<SubcategoryItem> {
    await this.findOne(id);

    let iconUrl: string | undefined;
    if (iconFile) {
      const result = await this.storage.uploadFile(iconFile, 'icons/subcategories');
      iconUrl = result.url;
    }

    const updated = await this.prisma.subcategory.update({
      where: { id },
      data: {
        ...(dto.categoryId !== undefined && { categoryId: dto.categoryId }),
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
        ...(iconUrl && { iconUrl }),
      },
    });
    return toSubcategoryItem(updated);
  }

  async remove(id: string) {
    await this.findOne(id);

    // Products hang off the 2-level chain: subcategory → sub-subcategories → products.
    await this.cascade.deleteProductsWhere({ subSubcategory: { subcategoryId: id } });

    // Sub-subcategories cascade automatically when the subcategory is deleted.
    await this.prisma.subcategory.delete({ where: { id } });
    return { deleted: true };
  }
}
