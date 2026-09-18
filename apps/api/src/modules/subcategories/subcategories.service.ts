import { Injectable, NotFoundException } from '@nestjs/common';
import { SOURCE_LANG, type ContentLang, type SubcategoryItem } from '@zarify/shared-types';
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

  async findByCategory(categoryId: string, lang: ContentLang): Promise<SubcategoryItem[]> {
    const subs = await this.prisma.subcategory.findMany({
      where: { categoryId },
      orderBy: { sortOrder: 'asc' },
    });
    return subs.map((s) => toSubcategoryItem(s, lang));
  }

  async findOne(id: string, lang: ContentLang): Promise<SubcategoryItem> {
    const sub = await this.prisma.subcategory.findUnique({ where: { id } });
    if (!sub) throw new NotFoundException('Subcategory not found');
    return toSubcategoryItem(sub, lang);
  }

  async create(
    dto: CreateSubcategoryDto,
    lang: ContentLang,
    iconFile?: Express.Multer.File,
  ): Promise<SubcategoryItem> {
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
    return toSubcategoryItem(created, lang);
  }

  async update(
    id: string,
    dto: UpdateSubcategoryDto,
    lang: ContentLang,
    iconFile?: Express.Multer.File,
  ): Promise<SubcategoryItem> {
    await this.findOne(id, lang);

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
    return toSubcategoryItem(updated, lang);
  }

  async remove(id: string) {
    // Existence check only — the mapped result is discarded.
    await this.findOne(id, SOURCE_LANG);

    // Products hang off the 2-level chain: subcategory → sub-subcategories → products.
    await this.cascade.deleteProductsWhere({ subSubcategory: { subcategoryId: id } });

    // Translation provenance has no FK to cascade through.
    const ssubs = await this.prisma.subSubcategory.findMany({
      where: { subcategoryId: id },
      select: { id: true },
    });
    await this.cascade.forgetTranslations('subcategory', [id]);
    await this.cascade.forgetTranslations('sub_subcategory', ssubs.map((s) => s.id));

    // Sub-subcategories cascade automatically when the subcategory is deleted.
    await this.prisma.subcategory.delete({ where: { id } });
    return { deleted: true };
  }
}
