import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { CreateProductDto, UpdateProductDto, QueryProductsDto } from './dto/product.dto';

const PRODUCT_INCLUDE = {
  media: { orderBy: { sortOrder: 'asc' as const } },
  priceTiers: { orderBy: { minQty: 'asc' as const } },
  subcategory: {
    include: { category: true },
  },
};

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  // ─── List with search, filters, pagination ───

  async findAll(query: QueryProductsDto) {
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

    // Subcategory filter
    if (query.subcategoryId) {
      where.subcategoryId = query.subcategoryId;
    }

    // Category filter (through subcategory)
    if (query.categoryId && !query.subcategoryId) {
      where.subcategory = { categoryId: query.categoryId };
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
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      data: items.map((item) => ({
        ...item,
        thumbnailUrl: item.media[0]?.url ?? null,
      })),
      meta: {
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  // ─── Get single product with full details ───

  async findOne(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: PRODUCT_INCLUDE,
    });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  // ─── Create product ───

  async create(dto: CreateProductDto) {
    // Check SKU uniqueness
    const existing = await this.prisma.product.findUnique({ where: { sku: dto.sku } });
    if (existing) {
      throw new BadRequestException(`Product with SKU "${dto.sku}" already exists`);
    }

    return this.prisma.product.create({
      data: {
        subcategoryId: dto.subcategoryId,
        name: dto.name,
        description: dto.description,
        sku: dto.sku,
        keywords: dto.keywords ?? [],
        minOrderQty: dto.minOrderQty,
        basePrice: dto.basePrice,
        stock: dto.stock ?? 0,
        weightKg: dto.weightKg,
        volumeM3: dto.volumeM3,
        priceTiers: dto.priceTiers
          ? { create: dto.priceTiers }
          : undefined,
      },
      include: PRODUCT_INCLUDE,
    });
  }

  // ─── Update product ───

  async update(id: string, dto: UpdateProductDto) {
    await this.findOne(id);

    // If updating price tiers, delete existing and recreate
    if (dto.priceTiers) {
      await this.prisma.priceTier.deleteMany({ where: { productId: id } });
    }

    return this.prisma.product.update({
      where: { id },
      data: {
        ...(dto.subcategoryId !== undefined && { subcategoryId: dto.subcategoryId }),
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.sku !== undefined && { sku: dto.sku }),
        ...(dto.keywords !== undefined && { keywords: dto.keywords }),
        ...(dto.minOrderQty !== undefined && { minOrderQty: dto.minOrderQty }),
        ...(dto.basePrice !== undefined && { basePrice: dto.basePrice }),
        ...(dto.stock !== undefined && { stock: dto.stock }),
        ...(dto.weightKg !== undefined && { weightKg: dto.weightKg }),
        ...(dto.volumeM3 !== undefined && { volumeM3: dto.volumeM3 }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        ...(dto.priceTiers && {
          priceTiers: { create: dto.priceTiers },
        }),
      },
      include: PRODUCT_INCLUDE,
    });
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
