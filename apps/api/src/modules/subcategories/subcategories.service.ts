import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { CreateSubcategoryDto, UpdateSubcategoryDto } from './dto/subcategory.dto';

@Injectable()
export class SubcategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async findByCategory(categoryId: string) {
    return this.prisma.subcategory.findMany({
      where: { categoryId },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async findOne(id: string) {
    const sub = await this.prisma.subcategory.findUnique({ where: { id } });
    if (!sub) throw new NotFoundException('Subcategory not found');
    return sub;
  }

  async create(dto: CreateSubcategoryDto, iconFile?: Express.Multer.File) {
    let iconUrl: string | null = null;
    if (iconFile) {
      const result = await this.storage.uploadFile(iconFile, 'icons/subcategories');
      iconUrl = result.url;
    }

    return this.prisma.subcategory.create({
      data: {
        categoryId: dto.categoryId,
        name: dto.name,
        sortOrder: dto.sortOrder ?? 0,
        iconUrl,
      },
    });
  }

  async update(id: string, dto: UpdateSubcategoryDto, iconFile?: Express.Multer.File) {
    await this.findOne(id);

    let iconUrl: string | undefined;
    if (iconFile) {
      const result = await this.storage.uploadFile(iconFile, 'icons/subcategories');
      iconUrl = result.url;
    }

    return this.prisma.subcategory.update({
      where: { id },
      data: {
        ...(dto.categoryId !== undefined && { categoryId: dto.categoryId }),
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
        ...(iconUrl && { iconUrl }),
      },
    });
  }

  async remove(id: string) {
    await this.findOne(id);

    // Find products via the 3-level chain: subcategory → sub-subcategories → products
    const productIds = (
      await this.prisma.product.findMany({
        where: { subSubcategory: { subcategoryId: id } },
        select: { id: true },
      })
    ).map((p) => p.id);

    if (productIds.length > 0) {
      // Remove FK dependents that have no cascade
      await this.prisma.cartItem.deleteMany({ where: { productId: { in: productIds } } });
      await this.prisma.orderItem.deleteMany({ where: { productId: { in: productIds } } });
      await this.prisma.product.deleteMany({ where: { id: { in: productIds } } });
    }

    // Sub-subcategories cascade automatically when the subcategory is deleted.
    await this.prisma.subcategory.delete({ where: { id } });
    return { deleted: true };
  }
}
