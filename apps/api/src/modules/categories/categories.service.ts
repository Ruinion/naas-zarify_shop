import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async findAll() {
    return this.prisma.category.findMany({
      orderBy: { sortOrder: 'asc' },
      include: {
        subcategories: {
          orderBy: { sortOrder: 'asc' },
          include: {
            subSubcategories: { orderBy: { sortOrder: 'asc' } },
          },
        },
      },
    });
  }

  async findOne(id: string) {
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
    return category;
  }

  async create(dto: CreateCategoryDto, iconFile?: Express.Multer.File) {
    let iconUrl: string | null = null;

    if (iconFile) {
      const result = await this.storage.uploadFile(iconFile, 'icons/categories');
      iconUrl = result.url;
    }

    return this.prisma.category.create({
      data: {
        name: dto.name,
        sortOrder: dto.sortOrder ?? 0,
        iconUrl,
      },
    });
  }

  async update(id: string, dto: UpdateCategoryDto, iconFile?: Express.Multer.File) {
    await this.findOne(id);

    let iconUrl: string | undefined;
    if (iconFile) {
      const result = await this.storage.uploadFile(iconFile, 'icons/categories');
      iconUrl = result.url;
    }

    return this.prisma.category.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
        ...(iconUrl && { iconUrl }),
      },
    });
  }

  async remove(id: string) {
    await this.findOne(id);

    // Find products through 3-level chain: category → subcategories → sub-subcategories → products
    const productIds = (
      await this.prisma.product.findMany({
        where: { subSubcategory: { subcategory: { categoryId: id } } },
        select: { id: true },
      })
    ).map((p) => p.id);

    if (productIds.length > 0) {
      await this.prisma.cartItem.deleteMany({ where: { productId: { in: productIds } } });
      await this.prisma.orderItem.deleteMany({ where: { productId: { in: productIds } } });
      await this.prisma.product.deleteMany({ where: { id: { in: productIds } } });
    }

    // Subcategories + sub-subcategories cascade from category, so just delete the category.
    await this.prisma.category.delete({ where: { id } });
    return { deleted: true };
  }
}
