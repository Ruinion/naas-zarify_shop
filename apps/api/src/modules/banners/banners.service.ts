import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { ContentLang, HomeBanner } from '@zarify/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService, type UploadResult } from '../storage/storage.service';
import { CreateBannerDto, UpdateBannerDto } from './dto/banner.dto';

export interface BannerFiles {
  image?: Express.Multer.File[];
  mobileImage?: Express.Multer.File[];
}

interface StoredImages {
  image?: UploadResult;
  mobile?: UploadResult;
}

const FOLDER = 'banners';

const PUBLIC_SELECT = {
  id: true,
  title: true,
  imageUrl: true,
  mobileImageUrl: true,
  linkUrl: true,
} satisfies Prisma.BannerSelect;

const ORDER: Prisma.BannerOrderByWithRelationInput[] = [{ sortOrder: 'asc' }, { createdAt: 'asc' }];

const toDate = (value: string | null) => (value === null ? null : new Date(value));

@Injectable()
export class BannersService {
  private readonly logger = new Logger(BannersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  /**
   * The banners a shopper sees now: switched on, inside their date window, and
   * meant for this content language (an empty list means everyone). The same
   * rules as shared-types bannerStatus(), which the admin shows.
   */
  findLive(lang: ContentLang, now: Date = new Date()): Promise<HomeBanner[]> {
    return this.prisma.banner.findMany({
      where: {
        isActive: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
          { OR: [{ languages: { isEmpty: true } }, { languages: { has: lang } }] },
        ],
      },
      orderBy: ORDER,
      select: PUBLIC_SELECT,
    });
  }

  findAll() {
    return this.prisma.banner.findMany({ orderBy: ORDER });
  }

  async findOne(id: string) {
    const banner = await this.prisma.banner.findUnique({ where: { id } });
    if (!banner) throw new NotFoundException('Banner not found');
    return banner;
  }

  async create(dto: CreateBannerDto, files: BannerFiles) {
    const image = files.image?.[0];
    if (!image) throw new BadRequestException('Banner image is required');
    this.assertWindow(toDate(dto.startsAt ?? null), toDate(dto.endsAt ?? null));

    const stored = await this.storeImages(image, files.mobileImage?.[0]);
    try {
      return await this.prisma.banner.create({
        data: {
          title: dto.title ?? null,
          imageUrl: stored.image!.url,
          mobileImageUrl: stored.mobile?.url ?? null,
          linkUrl: dto.linkUrl ?? null,
          languages: dto.languages ?? [],
          startsAt: toDate(dto.startsAt ?? null),
          endsAt: toDate(dto.endsAt ?? null),
          sortOrder: dto.sortOrder ?? 0,
          isActive: dto.isActive ?? true,
        },
      });
    } catch (err) {
      await this.discard([stored.image?.url, stored.mobile?.url]);
      throw err;
    }
  }

  async update(id: string, dto: UpdateBannerDto, files: BannerFiles) {
    const banner = await this.findOne(id);
    this.assertWindow(
      dto.startsAt !== undefined ? toDate(dto.startsAt) : banner.startsAt,
      dto.endsAt !== undefined ? toDate(dto.endsAt) : banner.endsAt,
    );

    const stored = await this.storeImages(files.image?.[0], files.mobileImage?.[0]);
    // A new phone picture wins over "remove the phone picture".
    const dropMobile = !stored.mobile && dto.removeMobileImage === true;

    let updated;
    try {
      updated = await this.prisma.banner.update({
        where: { id },
        data: {
          ...(dto.title !== undefined && { title: dto.title }),
          ...(dto.linkUrl !== undefined && { linkUrl: dto.linkUrl }),
          ...(dto.languages !== undefined && { languages: dto.languages }),
          ...(dto.startsAt !== undefined && { startsAt: toDate(dto.startsAt) }),
          ...(dto.endsAt !== undefined && { endsAt: toDate(dto.endsAt) }),
          ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
          ...(stored.image && { imageUrl: stored.image.url }),
          ...(stored.mobile && { mobileImageUrl: stored.mobile.url }),
          ...(dropMobile && { mobileImageUrl: null }),
        },
      });
    } catch (err) {
      await this.discard([stored.image?.url, stored.mobile?.url]);
      throw err;
    }

    // The old pictures go only once the row no longer points at them.
    await this.discard([
      stored.image && banner.imageUrl,
      (stored.mobile || dropMobile) && banner.mobileImageUrl,
    ]);
    return updated;
  }

  async remove(id: string) {
    const banner = await this.findOne(id);
    await this.prisma.banner.delete({ where: { id } });
    await this.discard([banner.imageUrl, banner.mobileImageUrl]);
    return { deleted: true };
  }

  private async storeImages(image?: Express.Multer.File, mobile?: Express.Multer.File): Promise<StoredImages> {
    const stored: StoredImages = {};
    try {
      if (image) stored.image = await this.storage.uploadBannerImage(image, FOLDER);
      if (mobile) stored.mobile = await this.storage.uploadBannerImage(mobile, FOLDER);
      return stored;
    } catch (err) {
      await this.discard([stored.image?.url]);
      throw err;
    }
  }

  /**
   * Deletes pictures this bucket holds. A failure is logged, not thrown: the
   * row is already right, and an orphaned object costs only storage.
   */
  private async discard(urls: Array<string | null | undefined | false>) {
    for (const url of urls) {
      const key = url ? this.storage.keyFromUrl(url) : null;
      if (!key) continue;
      try {
        await this.storage.deleteFile(key);
      } catch (err) {
        this.logger.warn(`Could not delete banner picture ${key}: ${(err as Error).message}`);
      }
    }
  }

  private assertWindow(startsAt: Date | null, endsAt: Date | null) {
    if (startsAt && endsAt && endsAt.getTime() <= startsAt.getTime()) {
      throw new BadRequestException('The end date must be after the start date');
    }
  }
}
