import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { CreateBannerDto, UpdateBannerDto } from './dto/banner.dto';

@Injectable()
export class BannersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async findAll(activeOnly = true) {
    return this.prisma.banner.findMany({
      where: activeOnly ? { isActive: true } : undefined,
      orderBy: { sortOrder: 'asc' },
    });
  }

  async findOne(id: string) {
    const banner = await this.prisma.banner.findUnique({ where: { id } });
    if (!banner) throw new NotFoundException('Banner not found');
    return banner;
  }

  async create(dto: CreateBannerDto, imageFile: Express.Multer.File) {
    if (!imageFile) {
      throw new BadRequestException('Banner image is required');
    }

    const result = await this.storage.uploadFile(imageFile, 'banners');

    return this.prisma.banner.create({
      data: {
        imageUrl: result.url,
        linkUrl: dto.linkUrl,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async update(id: string, dto: UpdateBannerDto, imageFile?: Express.Multer.File) {
    await this.findOne(id);

    let imageUrl: string | undefined;
    if (imageFile) {
      const result = await this.storage.uploadFile(imageFile, 'banners');
      imageUrl = result.url;
    }

    return this.prisma.banner.update({
      where: { id },
      data: {
        ...(dto.linkUrl !== undefined && { linkUrl: dto.linkUrl }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        ...(imageUrl && { imageUrl }),
      },
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.banner.delete({ where: { id } });
    return { deleted: true };
  }
}
