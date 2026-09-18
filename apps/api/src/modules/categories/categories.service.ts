import { Injectable, NotFoundException } from '@nestjs/common';
import { SOURCE_LANG, type CategoryItem, type ContentLang } from '@zarify/shared-types';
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

  async findAll(lang: ContentLang): Promise<CategoryItem[]> {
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
    return categories.map((c) => toCategoryItem(c, lang));
  }

  async findOne(id: string, lang: ContentLang): Promise<CategoryItem> {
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
    return toCategoryItem(category, lang);
  }

  async create(
    dto: CreateCategoryDto,
    lang: ContentLang,
    iconFile?: Express.Multer.File,
  ): Promise<CategoryItem> {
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
    return toCategoryItem(created, lang);
  }

  async update(
    id: string,
    dto: UpdateCategoryDto,
    lang: ContentLang,
    iconFile?: Express.Multer.File,
  ): Promise<CategoryItem> {
    await this.findOne(id, lang);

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
    return toCategoryItem(updated, lang);
  }

  async remove(id: string) {
    // Existence check only — the mapped result is discarded, so the language
    // is irrelevant and the source is the honest thing to ask for.
    await this.findOne(id, SOURCE_LANG);

    // Products hang off the 3-level chain: category → subcategories → sub-subcategories → products.
    await this.cascade.deleteProductsWhere({
      subSubcategory: { subcategory: { categoryId: id } },
    });

    // The taxonomy rows cascade from the category, but their translation
    // provenance does not — collect the ids before the FK chain removes them.
    const subs = await this.prisma.subcategory.findMany({
      where: { categoryId: id },
      select: { id: true, subSubcategories: { select: { id: true } } },
    });
    await this.cascade.forgetTranslations('category', [id]);
    await this.cascade.forgetTranslations('subcategory', subs.map((s) => s.id));
    await this.cascade.forgetTranslations(
      'sub_subcategory',
      subs.flatMap((s) => s.subSubcategories.map((ss) => ss.id)),
    );

    // Subcategories + sub-subcategories cascade from category, so just delete the category.
    await this.prisma.category.delete({ where: { id } });
    return { deleted: true };
  }
}
