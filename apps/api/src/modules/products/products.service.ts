import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { Prisma, ProductStatus } from '@prisma/client';
import {
  PRODUCT_MEDIA_MAX,
  SOURCE_LANG,
  productMediaKind,
  productMediaMaxBytes,
  type ApiResponse,
  type ContentLang,
  type ProductDetail,
  type ProductListItem,
  type ProductMediaItem,
  type ProductMediaKind,
} from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { WarehousesService } from '../delivery/warehouses.service';
import { CreateProductDto, UpdateProductDto, QueryProductsDto } from './dto/product.dto';
import { toProductDetail, toProductListItem } from './products.mapper';

// status → isActive mirror (kept for buyer/mobile back-compat queries that still filter by isActive)
function isActiveFor(status: ProductStatus): boolean {
  return status === ProductStatus.ACTIVE || status === ProductStatus.OUT_OF_STOCK;
}

const PRODUCT_INCLUDE = {
  media: { orderBy: { sortOrder: 'asc' as const } },
  priceTiers: { orderBy: { minQty: 'asc' as const } },
  _count: { select: { variants: true } },
  characteristics: {
    include: { characteristic: true, characteristicValue: true },
    orderBy: { sortOrder: 'asc' as const },
  },
  variantAxes: {
    include: {
      characteristic: { include: { values: true } },
    },
    orderBy: { sortOrder: 'asc' as const },
  },
  variants: {
    include: {
      values: { include: { characteristic: true, characteristicValue: true } },
      product: true,
    },
    orderBy: { sortOrder: 'asc' as const },
  },
  subSubcategory: {
    include: {
      subcategory: {
        include: { category: true },
      },
    },
  },
  warehouses: { select: { warehouseId: true } },
};

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly warehouses: WarehousesService,
  ) {}

  // ─── List with search, filters, pagination ───

  async findAll(query: QueryProductsDto, lang: ContentLang): Promise<ApiResponse<ProductListItem[]>> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const skip = (page - 1) * pageSize;

    const where: Prisma.ProductWhereInput = {};

    // Active filter (default: true)
    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    } else {
      where.isActive = true;
    }

    // Sub-subcategory filter (direct FK on Product)
    if (query.subSubcategoryId) {
      where.subSubcategoryId = query.subSubcategoryId;
    }

    // Subcategory filter (one hop up)
    if (query.subcategoryId && !query.subSubcategoryId) {
      where.subSubcategory = { subcategoryId: query.subcategoryId };
    }

    // Category filter (two hops up)
    if (query.categoryId && !query.subcategoryId && !query.subSubcategoryId) {
      where.subSubcategory = { subcategory: { categoryId: query.categoryId } };
    }

    // Text search: every whitespace-separated word must match a name, the SKU,
    // or a keyword — order-independent and case-insensitive, so "кроссовки
    // тип" finds "Кроссовки (тип B)". Leading/trailing/duplicate whitespace
    // is ignored; a whitespace-only query is treated as no search at all.
    //
    // Every translated column is searched regardless of the request language,
    // on purpose: a Persian buyer pasting a Russian supplier name and a Russian
    // manager searching while the admin is in English both still find the
    // product. Recall beats precision at this catalogue size, and an
    // untranslated NULL column or empty array simply never matches, so a
    // catalogue with no translations behaves exactly as it does today.
    const searchWords = (query.search ?? '').trim().split(/\s+/).filter(Boolean);
    if (searchWords.length > 0) {
      where.AND = searchWords.map((word): Prisma.ProductWhereInput => {
        const like = { contains: word, mode: 'insensitive' } as const;
        const keyword = word.toLowerCase();

        return {
          OR: [
            { name: like },
            { nameEn: like },
            { nameTr: like },
            { nameFa: like },
            { nameEs: like },
            { sku: like },
            { keywords: { has: keyword } },
            { keywordsEn: { has: keyword } },
            { keywordsTr: { has: keyword } },
            { keywordsFa: { has: keyword } },
            { keywordsEs: { has: keyword } },
          ],
        };
      });
    }

    if (query.hasVariants === true) where.variants = { some: {} };
    else if (query.hasVariants === false) where.variants = { none: {} };

    // Characteristic value filter — group by characteristic, then AND across distinct characteristics.
    if (query.characteristicValueIds?.length) {
      const values = await this.prisma.characteristicValue.findMany({
        where: { id: { in: query.characteristicValueIds } },
        include: { characteristic: true },
      });
      const byChar = new Map<string, { type: 'STATIC' | 'VARIANT'; valueIds: string[] }>();
      for (const v of values) {
        const entry = byChar.get(v.characteristicId);
        if (entry) {
          entry.valueIds.push(v.id);
        } else {
          byChar.set(v.characteristicId, {
            type: v.characteristic.type as 'STATIC' | 'VARIANT',
            valueIds: [v.id],
          });
        }
      }
      const andClauses: Prisma.ProductWhereInput[] = [];
      for (const { type, valueIds } of byChar.values()) {
        if (type === 'STATIC') {
          andClauses.push({
            characteristics: { some: { characteristicValueId: { in: valueIds } } },
          });
        } else {
          andClauses.push({
            variants: {
              some: { values: { some: { characteristicValueId: { in: valueIds } } } },
            },
          });
        }
      }
      // Merge with any AND clauses the text search already added.
      if (andClauses.length > 0) {
        where.AND = [...((where.AND as Prisma.ProductWhereInput[]) ?? []), ...andClauses];
      }
    }

    // Build server-side sort order from query params
    const sortDir = query.sortOrder ?? 'asc';
    let orderBy: Prisma.ProductOrderByWithRelationInput;
    switch (query.sortBy) {
      case 'sku':           orderBy = { sku: sortDir }; break;
      case 'name':          orderBy = { name: sortDir }; break;
      case 'basePrice':     orderBy = { basePrice: sortDir }; break;
      case 'minOrderQty':   orderBy = { minOrderQty: sortDir }; break;
      case 'status':        orderBy = { status: sortDir }; break;
      case 'variantsCount': orderBy = { variants: { _count: sortDir } }; break;
      case 'categoryName':  orderBy = { subSubcategory: { subcategory: { category: { name: sortDir } } } }; break;
      default:              orderBy = { createdAt: 'desc' };
    }

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: {
          // Thumbnail only for list: the first photo (a video cannot be one).
          media: { where: { type: 'photo' }, orderBy: { sortOrder: 'asc' }, take: 1 },
          priceTiers: { orderBy: { minQty: 'asc' } },
          subSubcategory: {
            include: { subcategory: { include: { category: true } } },
          },
          _count: { select: { variants: true } },
        },
        orderBy,
        skip,
        take: pageSize,
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      data: items.map((item) => toProductListItem(item, lang)),
      meta: {
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  // ─── Filter options for the buyer catalog sidebar ───
  // Returns the characteristics (attributes + variant axes) present on products in scope,
  // each with its full value list. The buyer picks one value per characteristic to filter.
  async findFilterOptions(scope: {
    categoryId?: string;
    subcategoryId?: string;
    subSubcategoryId?: string;
  }) {
    const where: Prisma.ProductWhereInput = { isActive: true };
    if (scope.subSubcategoryId) {
      where.subSubcategoryId = scope.subSubcategoryId;
    } else if (scope.subcategoryId) {
      where.subSubcategory = { subcategoryId: scope.subcategoryId };
    } else if (scope.categoryId) {
      where.subSubcategory = { subcategory: { categoryId: scope.categoryId } };
    }

    const products = await this.prisma.product.findMany({ where, select: { id: true } });
    const productIds = products.map((p) => p.id);
    if (productIds.length === 0) return { attributes: [], variants: [] };

    // STATIC: only show values that are actually assigned to products in scope.
    const staticRows = await this.prisma.productCharacteristic.findMany({
      where: { productId: { in: productIds } },
      include: { characteristic: true, characteristicValue: true },
    });

    // VARIANT: show all values of the characteristic that is wired as a variant axis on any
    // product in scope (buyer may still want to pick a value with no current stock).
    const variantAxes = await this.prisma.productVariantAxis.findMany({
      where: { productId: { in: productIds } },
      include: {
        characteristic: {
          include: { values: { orderBy: { sortOrder: 'asc' } } },
        },
      },
    });

    type ValueOut = {
      id: string;
      value: string;
      valueRu: string | null;
      valueTr: string | null;
      valueFa: string | null;
      valueEs: string | null;
      sortOrder: number;
    };
    type FilterOption = {
      id: string;
      name: string;
      nameRu: string | null;
      nameTr: string | null;
      nameFa: string | null;
      nameEs: string | null;
      sortOrder: number;
      values: ValueOut[];
    };

    const attrMap = new Map<string, FilterOption>();
    for (const row of staticRows) {
      if (row.characteristic.type !== 'STATIC') continue;
      let entry = attrMap.get(row.characteristic.id);
      if (!entry) {
        entry = {
          id: row.characteristic.id,
          name: row.characteristic.name,
          nameRu: row.characteristic.nameRu,
          nameTr: row.characteristic.nameTr,
          nameFa: row.characteristic.nameFa,
          nameEs: row.characteristic.nameEs,
          sortOrder: row.characteristic.sortOrder,
          values: [],
        };
        attrMap.set(row.characteristic.id, entry);
      }
      if (!entry.values.find((v) => v.id === row.characteristicValue.id)) {
        entry.values.push({
          id: row.characteristicValue.id,
          value: row.characteristicValue.value,
          valueRu: row.characteristicValue.valueRu,
          valueTr: row.characteristicValue.valueTr,
          valueFa: row.characteristicValue.valueFa,
          valueEs: row.characteristicValue.valueEs,
          sortOrder: row.characteristicValue.sortOrder,
        });
      }
    }

    const variantMap = new Map<string, FilterOption>();
    for (const row of variantAxes) {
      if (variantMap.has(row.characteristic.id)) continue;
      variantMap.set(row.characteristic.id, {
        id: row.characteristic.id,
        name: row.characteristic.name,
        nameRu: row.characteristic.nameRu,
        nameTr: row.characteristic.nameTr,
        nameFa: row.characteristic.nameFa,
        nameEs: row.characteristic.nameEs,
        sortOrder: row.characteristic.sortOrder,
        values: row.characteristic.values.map((v) => ({
          id: v.id,
          value: v.value,
          valueRu: v.valueRu,
          valueTr: v.valueTr,
          valueFa: v.valueFa,
          valueEs: v.valueEs,
          sortOrder: v.sortOrder,
        })),
      });
    }

    const sortChar = (a: FilterOption, b: FilterOption) =>
      a.sortOrder - b.sortOrder || a.id.localeCompare(b.id);
    const sortVal = (a: ValueOut, b: ValueOut) => a.sortOrder - b.sortOrder;

    return {
      attributes: [...attrMap.values()]
        .sort(sortChar)
        .map((o) => ({ ...o, values: [...o.values].sort(sortVal) })),
      variants: [...variantMap.values()].sort(sortChar),
    };
  }

  // ─── Get single product with full details ───

  async findOne(id: string, lang: ContentLang): Promise<ProductDetail> {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: PRODUCT_INCLUDE,
    });
    if (!product) throw new NotFoundException('Product not found');
    return toProductDetail(product, lang);
  }

  /**
   * Raw row variant for internal callers (delete, cascade) that need access to
   * fields the wire DTO drops — e.g. the manager-only file keys for S3 cleanup.
   */
  private async findOneRaw(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: PRODUCT_INCLUDE,
    });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  // ─── Create product ───

  async create(dto: CreateProductDto, lang: ContentLang): Promise<ProductDetail> {
    // Check SKU uniqueness
    const existing = await this.prisma.product.findUnique({ where: { sku: dto.sku } });
    if (existing) {
      throw new BadRequestException(`Product with SKU "${dto.sku}" already exists`);
    }

    const status = dto.status ?? ProductStatus.ACTIVE;
    // Before the product row: a bad id must not leave a half-saved product.
    if (dto.warehouseIds?.length) await this.warehouses.assertExist(dto.warehouseIds);

    const created = await this.prisma.product.create({
      data: {
        subSubcategoryId: dto.subSubcategoryId,
        name: dto.name,
        description: dto.description,
        sku: dto.sku,
        keywords: dto.keywords ?? [],
        minOrderQty: dto.minOrderQty,
        basePrice: dto.basePrice,
        weightKg: dto.weightKg,
        volumeM3: dto.volumeM3,
        status,
        isActive: isActiveFor(status),
        priceTiers: dto.priceTiers ? { create: dto.priceTiers } : undefined,
      },
      include: PRODUCT_INCLUDE,
    });

    if (dto.characteristics?.length) {
      await this.saveCharacteristics(created.id, dto.characteristics);
    }
    if (dto.warehouseIds?.length) {
      await this.warehouses.setProductWarehouses(created.id, dto.warehouseIds);
    }
    return this.findOne(created.id, lang);
  }

  // ─── Update product ───

  async update(id: string, dto: UpdateProductDto, lang: ContentLang): Promise<ProductDetail> {
    // Existence check — the mapped result is discarded.
    await this.findOne(id, SOURCE_LANG);
    if (dto.warehouseIds?.length) await this.warehouses.assertExist(dto.warehouseIds);

    const updated = await this.prisma.product.update({
      where: { id },
      data: {
        ...(dto.subSubcategoryId !== undefined && { subSubcategoryId: dto.subSubcategoryId }),
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.sku !== undefined && { sku: dto.sku }),
        ...(dto.keywords !== undefined && { keywords: dto.keywords }),
        ...(dto.minOrderQty !== undefined && { minOrderQty: dto.minOrderQty }),
        ...(dto.basePrice !== undefined && { basePrice: dto.basePrice }),
        ...(dto.weightKg !== undefined && { weightKg: dto.weightKg }),
        ...(dto.volumeM3 !== undefined && { volumeM3: dto.volumeM3 }),
        ...(dto.status !== undefined && {
          status: dto.status,
          isActive: isActiveFor(dto.status),
        }),
        ...(dto.status === undefined && dto.isActive !== undefined && {
          isActive: dto.isActive,
          status: dto.isActive ? ProductStatus.ACTIVE : ProductStatus.HIDDEN,
        }),
        ...(dto.priceTiers !== undefined && {
          priceTiers: { deleteMany: {}, create: dto.priceTiers },
        }),
      },
      include: PRODUCT_INCLUDE,
    });

    if (dto.characteristics !== undefined) {
      await this.saveCharacteristics(id, dto.characteristics);
    }
    if (dto.warehouseIds !== undefined) {
      await this.warehouses.setProductWarehouses(id, dto.warehouseIds);
    }
    return this.findOne(id, lang);
  }

  private async saveCharacteristics(
    productId: string,
    assignments: { characteristicValueId: string; sortOrder?: number }[],
  ): Promise<void> {
    await this.prisma.productCharacteristic.deleteMany({ where: { productId } });
    if (!assignments.length) return;
    const valueIds = assignments.map((a) => a.characteristicValueId);
    const values = await this.prisma.characteristicValue.findMany({
      where: { id: { in: valueIds } },
      include: { characteristic: true },
    });
    await this.prisma.productCharacteristic.createMany({
      data: assignments.map((a, i) => {
        const val = values.find((v) => v.id === a.characteristicValueId);
        if (!val) throw new BadRequestException(`Characteristic value "${a.characteristicValueId}" not found`);
        if (val.characteristic.type !== 'STATIC') {
          throw new BadRequestException(
            `Characteristic "${val.characteristic.name}" is a VARIANT axis — add it to product variants instead of static characteristics`,
          );
        }
        return {
          productId,
          characteristicId: val.characteristicId,
          characteristicValueId: a.characteristicValueId,
          sortOrder: a.sortOrder ?? i,
        };
      }),
      skipDuplicates: true,
    });
  }

  // ─── Delete product ───

  async remove(id: string) {
    // Only the media list is read from this — language is irrelevant.
    const product = await this.findOne(id, SOURCE_LANG);

    // Delete associated media from S3
    for (const media of product.media) {
      const key = this.storage.keyFromUrl(media.url);
      if (!key) continue; // not in our bucket (e.g. seed placeholder images)
      try {
        await this.storage.deleteFile(key);
      } catch {
        // Non-critical — log and continue
      }
    }

    // translation_audit is polymorphic and has no FK, so it does not cascade.
    await this.prisma.translationAudit.deleteMany({
      where: { entity: 'product', entityId: id },
    });
    await this.prisma.product.delete({ where: { id } });
    return { deleted: true };
  }

  // ─── Upload media (photos and videos, one gallery) ───

  /**
   * Adds files to the end of the product's gallery: photos and videos in any
   * mix, PRODUCT_MEDIA_MAX in all (shared-types/product-media.ts). Every file
   * is checked before the first one is stored. The gallery's rows are written
   * under a lock on the product, so two uploads at once (two tabs, a script)
   * can neither share a sortOrder nor pass the limit together; a batch that
   * fails after storing files removes them again. `only` keeps the older
   * single-kind endpoints honest.
   */
  async uploadMedia(productId: string, files: Express.Multer.File[], only?: ProductMediaKind) {
    if (!files?.length) throw new BadRequestException('No files uploaded');
    const kinds = files.map((file) => this.mediaKindOf(file, only));

    // Refuse early, before a 100 MB video goes to storage; re-checked under the lock.
    const product = await this.prisma.product.findUnique({ where: { id: productId }, select: { id: true } });
    if (!product) throw new NotFoundException('Product not found');
    this.assertGalleryRoom(await this.prisma.productMedia.count({ where: { productId } }), files.length);

    const stored: { key: string; thumbnailKey?: string; url: string }[] = [];
    try {
      for (const [i, file] of files.entries()) {
        stored.push(
          kinds[i] === 'photo'
            ? await this.storage.uploadImage(file, `products/${productId}`)
            : await this.storage.uploadVideo(file, `products/${productId}`),
        );
      }

      return await this.prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<unknown[]>`SELECT 1 FROM "products" WHERE "id" = ${productId} FOR UPDATE`;
        if (locked.length === 0) throw new NotFoundException('Product not found');
        const existing = await tx.productMedia.findMany({ where: { productId }, select: { sortOrder: true } });
        this.assertGalleryRoom(existing.length, files.length);

        // After the last item, not after the count: a deleted item leaves a gap.
        let nextSortOrder = existing.reduce((max, m) => Math.max(max, m.sortOrder + 1), 0);
        const results: ProductMediaItem[] = [];
        for (const [i, object] of stored.entries()) {
          const media = await tx.productMedia.create({
            data: { productId, url: object.url, type: kinds[i], sortOrder: nextSortOrder++ },
          });
          results.push({ id: media.id, url: media.url, type: kinds[i], sortOrder: media.sortOrder });
        }
        return results;
      });
    } catch (err) {
      // No row points at these objects: remove them rather than leave orphans.
      const keys = stored.flatMap((o) => (o.thumbnailKey ? [o.key, o.thumbnailKey] : [o.key]));
      await Promise.all(keys.map((key) => this.storage.deleteFile(key).catch(() => undefined)));
      throw err;
    }
  }

  private mediaKindOf(file: Express.Multer.File, only?: ProductMediaKind): ProductMediaKind {
    const kind = productMediaKind(file.mimetype);
    if (!kind || (only && kind !== only)) {
      throw new BadRequestException(
        `${file.originalname}: ${file.mimetype} is not a supported ${only ?? 'photo or video'} type`,
      );
    }
    if (file.size > productMediaMaxBytes(kind)) {
      throw new BadRequestException(
        `${file.originalname} is larger than ${productMediaMaxBytes(kind) / 1024 / 1024} MB`,
      );
    }
    return kind;
  }

  private assertGalleryRoom(existing: number, adding: number): void {
    if (existing + adding > PRODUCT_MEDIA_MAX) {
      throw new BadRequestException(
        `A product holds at most ${PRODUCT_MEDIA_MAX} photos and videos. It has ${existing}.`,
      );
    }
  }

  // ─── Replace photo or video (same id / sortOrder) ───

  async replaceMedia(
    productId: string,
    mediaId: string,
    file: Express.Multer.File,
  ): Promise<ProductMediaItem> {
    if (!file) throw new BadRequestException('No file uploaded');

    const media = await this.prisma.productMedia.findUnique({ where: { id: mediaId } });
    if (!media || media.productId !== productId) {
      throw new NotFoundException('Media not found');
    }

    const kind = media.type as ProductMediaKind;
    if (kind !== 'photo' && kind !== 'video') {
      throw new BadRequestException('Unsupported media type');
    }
    this.mediaKindOf(file, kind);

    const oldKey = this.storage.keyFromUrl(media.url);
    let stored: { key: string; thumbnailKey?: string; url: string } | null = null;
    try {
      stored =
        kind === 'photo'
          ? await this.storage.uploadImage(file, `products/${productId}`)
          : await this.storage.uploadVideo(file, `products/${productId}`);
      const updated = await this.prisma.productMedia.update({
        where: { id: mediaId },
        data: { url: stored.url },
      });
      await this.deleteStoredObjectBestEffort(oldKey);
      return {
        id: updated.id,
        url: updated.url,
        type: kind,
        sortOrder: updated.sortOrder,
      };
    } catch (err) {
      if (stored) {
        const keys = stored.thumbnailKey ? [stored.key, stored.thumbnailKey] : [stored.key];
        await Promise.all(keys.map((key) => this.storage.deleteFile(key).catch(() => undefined)));
      }
      throw err;
    }
  }

  private async deleteStoredObjectBestEffort(key: string | null): Promise<void> {
    if (!key) return;
    try {
      await this.storage.deleteFile(key);
    } catch {
      // Non-critical
    }
    const thumbKey = key.replace(/(\.[^./]+)$/, '_thumb$1');
    if (thumbKey !== key) {
      try {
        await this.storage.deleteFile(thumbKey);
      } catch {
        // Non-critical
      }
    }
  }

  // ─── Delete media ───

  async deleteMedia(productId: string, mediaId: string) {
    const media = await this.prisma.productMedia.findUnique({ where: { id: mediaId } });
    if (!media || media.productId !== productId) {
      throw new NotFoundException('Media not found');
    }

    const key = this.storage.keyFromUrl(media.url);
    if (key) {
      try {
        await this.storage.deleteFile(key);
      } catch {
        // Non-critical
      }
    }

    await this.prisma.productMedia.delete({ where: { id: mediaId } });
    return { deleted: true };
  }

  /**
   * Rewrites the gallery order. `orderedIds` must list every media row of the
   * product exactly once; sortOrder becomes 0..n-1 in that sequence.
   */
  async reorderMedia(productId: string, orderedIds: string[]): Promise<ProductMediaItem[]> {
    if (!orderedIds?.length) {
      throw new BadRequestException('orderedIds must list every media item');
    }
    const unique = new Set(orderedIds);
    if (unique.size !== orderedIds.length) {
      throw new BadRequestException('orderedIds must not contain duplicates');
    }

    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<unknown[]>`SELECT 1 FROM "products" WHERE "id" = ${productId} FOR UPDATE`;
      if (locked.length === 0) throw new NotFoundException('Product not found');

      const existing = await tx.productMedia.findMany({
        where: { productId },
        select: { id: true, url: true, type: true },
      });
      if (existing.length !== orderedIds.length) {
        throw new BadRequestException(
          `orderedIds must list all ${existing.length} media items (got ${orderedIds.length})`,
        );
      }
      const byId = new Map(existing.map((m) => [m.id, m]));
      for (const id of orderedIds) {
        if (!byId.has(id)) {
          throw new BadRequestException(`Media ${id} does not belong to this product`);
        }
      }

      // Two-pass update avoids unique (productId, sortOrder) clashes mid-swap.
      for (let i = 0; i < orderedIds.length; i++) {
        await tx.productMedia.update({
          where: { id: orderedIds[i] },
          data: { sortOrder: -(i + 1) },
        });
      }
      const results: ProductMediaItem[] = [];
      for (let i = 0; i < orderedIds.length; i++) {
        const row = await tx.productMedia.update({
          where: { id: orderedIds[i] },
          data: { sortOrder: i },
        });
        const kind = (row.type === 'video' ? 'video' : 'photo') as ProductMediaKind;
        results.push({ id: row.id, url: row.url, type: kind, sortOrder: row.sortOrder });
      }
      return results;
    });
  }
}
