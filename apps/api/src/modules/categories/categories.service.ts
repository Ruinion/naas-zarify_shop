import { Injectable, NotFoundException } from '@nestjs/common';
import type { CategoryItem } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { ProductCascadeService } from '../../common/cascade/product-cascade.service';
import { toCategoryItem } from '../../common/catalog/catalog.mapper';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly cascade: ProductCascadeService,
  ) {}

  async findAll(): Promise<CategoryItem[]> {
    const categories = await this.prisma.category.findMany({
      orderBy: { sortOrder: 'asc' },
      include: {
        subcategories: {
          orderBy: { sortOrder: 'asc' },
          include: {
            subSubcategories: {
              orderBy: { sortOrder: 'asc' },
              include: { _count: { select: { products: true } } },
            },
          },
        },
      },
    });
    return categories.map(toCategoryItem);
  }

  async findOne(id: string): Promise<CategoryItem> {
    const category = await this.prisma.category.findUnique({
      where: { id },
      include: {
        subcategories: {
          orderBy: { sortOrder: 'asc' },
          include: {
            subSubcategories: { orderBy: { sortOrder: 'asc' } },
          },
        },
      },
    });
    if (!category) throw new NotFoundException('Category not found');
    return toCategoryItem(category);
  }

  async create(dto: CreateCategoryDto, iconFile?: Express.Multer.File): Promise<CategoryItem> {
    let iconUrl: string | null = null;

    if (iconFile) {
      const result = await this.storage.uploadFile(iconFile, 'icons/categories');
      iconUrl = result.url;
    }

    const created = await this.prisma.category.create({
      data: {
        name: dto.name,
        sortOrder: dto.sortOrder ?? 0,
        iconUrl,
      },
    });
    return toCategoryItem(created);
  }

  async update(id: string, dto: UpdateCategoryDto, iconFile?: Express.Multer.File): Promise<CategoryItem> {
    await this.findOne(id);

    let iconUrl: string | undefined;
    if (iconFile) {
      const result = await this.storage.uploadFile(iconFile, 'icons/categories');
      iconUrl = result.url;
    }

    const updated = await this.prisma.category.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
        ...(iconUrl && { iconUrl }),
      },
    });
    return toCategoryItem(updated);
  }

  async remove(id: string) {
    await this.findOne(id);

    // Products hang off the 3-level chain: category → subcategories → sub-subcategories → products.
    await this.cascade.deleteProductsWhere({
      subSubcategory: { subcategory: { categoryId: id } },
    });

    // Subcategories + sub-subcategories cascade from category, so just delete the category.
    await this.prisma.category.delete({ where: { id } });
    return { deleted: true };
  }
}
