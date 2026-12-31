import { Injectable, NotFoundException } from '@nestjs/common';
import { SOURCE_LANG, type ContentLang, type SubSubcategoryItem } from '@zarify/shared-types';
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

  async findBySubcategory(subcategoryId: string, lang: ContentLang): Promise<SubSubcategoryItem[]> {
    const items = await this.prisma.subSubcategory.findMany({
      where: { subcategoryId },
      orderBy: { sortOrder: 'asc' },
    });
    return items.map((s) => toSubSubcategoryItem(s, lang));
  }

  async findOne(id: string, lang: ContentLang): Promise<SubSubcategoryItem> {
    const sub = await this.prisma.subSubcategory.findUnique({ where: { id } });
    if (!sub) throw new NotFoundException('Sub-subcategory not found');
    return toSubSubcategoryItem(sub, lang);
  }

  async create(
    dto: CreateSubSubcategoryDto,
    lang: ContentLang,
    iconFile?: Express.Multer.File,
  ): Promise<SubSubcategoryItem> {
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
    return toSubSubcategoryItem(created, lang);
  }

  async update(
    id: string,
    dto: UpdateSubSubcategoryDto,
    lang: ContentLang,
    iconFile?: Express.Multer.File,
  ): Promise<SubSubcategoryItem> {
    await this.findOne(id, lang);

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
    return toSubSubcategoryItem(updated, lang);
  }

  async remove(id: string) {
    // Existence check only — the mapped result is discarded.
    await this.findOne(id, SOURCE_LANG);

    // Clean up linked products (no cascade — Product.subSubcategoryId is RESTRICT).
    await this.cascade.deleteProductsWhere({ subSubcategoryId: id });

    // Translation provenance has no FK to cascade through.
    await this.cascade.forgetTranslations('sub_subcategory', [id]);

    await this.prisma.subSubcategory.delete({ where: { id } });
    return { deleted: true };
  }
}
