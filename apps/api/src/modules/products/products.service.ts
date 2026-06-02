import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { Prisma, ProductStatus } from '@prisma/client';
import type { ApiResponse, ProductDetail, ProductListItem } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { CreateProductDto, UpdateProductDto, QueryProductsDto } from './dto/product.dto';
import { toProductDetail, toProductListItem } from './products.mapper';

// status → isActive mirror (kept for buyer/mobile back-compat queries that still filter by isActive)
function isActiveFor(status: ProductStatus): boolean {
  return status === ProductStatus.ACTIVE || status === ProductStatus.OUT_OF_STOCK;
}

const PRODUCT_INCLUDE = {
  media: { orderBy: { sortOrder: 'asc' as const } },
  priceTiers: { orderBy: { minQty: 'asc' as const } },
  subSubcategory: {
    include: {
      subcategory: {
        include: { category: true },
      },
    },
  },
};

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  // ─── List with search, filters, pagination ───

  async findAll(query: QueryProductsDto): Promise<ApiResponse<ProductListItem[]>> {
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

    // Full-text search using PostgreSQL raw query
    if (query.search) {
      const searchTerms = query.search
        .trim()
        .split(/\s+/)
        .map((t) => `${t}:*`)
        .join(' & ');

      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { sku: { contains: query.search, mode: 'insensitive' } },
        { keywords: { has: query.search.toLowerCase() } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: {
          media: { orderBy: { sortOrder: 'asc' }, take: 1 }, // thumbnail only for list
          priceTiers: { orderBy: { minQty: 'asc' } },
          subSubcategory: {
            include: { subcategory: { include: { category: true } } },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      data: items.map(toProductListItem),
      meta: {
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  // ─── Get single product with full details ───

  async findOne(id: string): Promise<ProductDetail> {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: PRODUCT_INCLUDE,
    });
    if (!product) throw new NotFoundException('Product not found');
    return toProductDetail(product);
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

  async create(dto: CreateProductDto): Promise<ProductDetail> {
    // Check SKU uniqueness
    const existing = await this.prisma.product.findUnique({ where: { sku: dto.sku } });
    if (existing) {
      throw new BadRequestException(`Product with SKU "${dto.sku}" already exists`);
    }

    const status = dto.status ?? ProductStatus.ACTIVE;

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
        priceTiers: dto.priceTiers
          ? { create: dto.priceTiers }
          : undefined,
      },
      include: PRODUCT_INCLUDE,
    });
    return toProductDetail(created);
  }

  // ─── Update product ───

  async update(id: string, dto: UpdateProductDto): Promise<ProductDetail> {
    await this.findOne(id);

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
    return toProductDetail(updated);
  }

  // ─── Delete product ───

  async remove(id: string) {
    const product = await this.findOne(id);

    // Delete associated media from S3
    for (const media of product.media) {
      try {
        const key = new URL(media.url).pathname.replace(/^\/zarify-media\//, '');
        await this.storage.deleteFile(key);
      } catch {
        // Non-critical — log and continue
      }
    }

    await this.prisma.product.delete({ where: { id } });
    return { deleted: true };
  }

  // ─── Upload media (photos/video) ───

  async uploadMedia(productId: string, files: Express.Multer.File[], type: 'photo' | 'video') {
    const product = await this.findOne(productId);

    // Validate limits
    const existingPhotos = product.media.filter((m) => m.type === 'photo').length;
    const existingVideos = product.media.filter((m) => m.type === 'video').length;

    if (type === 'photo' && existingPhotos + files.length > 10) {
      throw new BadRequestException(`Maximum 10 photos per product. Currently: ${existingPhotos}`);
    }
    if (type === 'video' && existingVideos + files.length > 1) {
      throw new BadRequestException('Maximum 1 video per product');
    }

    const results: object[] = [];
    for (const file of files) {
      const uploadResult =
        type === 'photo'
          ? await this.storage.uploadImage(file, `products/${productId}`)
          : await this.storage.uploadVideo(file, `products/${productId}`);

      const media = await this.prisma.productMedia.create({
        data: {
          productId,
          url: uploadResult.url,
          type,
          sortOrder: existingPhotos + results.length,
        },
      });
      results.push(media);
    }

    return results;
  }

  // ─── Delete media ───

  async deleteMedia(productId: string, mediaId: string) {
    const media = await this.prisma.productMedia.findUnique({ where: { id: mediaId } });
    if (!media || media.productId !== productId) {
      throw new NotFoundException('Media not found');
    }

    try {
      const key = new URL(media.url).pathname.replace(/^\/zarify-media\//, '');
      await this.storage.deleteFile(key);
    } catch {
      // Non-critical
    }

    await this.prisma.productMedia.delete({ where: { id: mediaId } });
    return { deleted: true };
  }
}
