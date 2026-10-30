import {
  Body, Controller, Delete, Get, Param, Patch, Post,
  UploadedFiles, UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { BANNER_IMAGE_MAX_BYTES, type ContentLang } from '@zarify/shared-types';
import { BannersService, type BannerFiles } from './banners.service';
import { CreateBannerDto, UpdateBannerDto } from './dto/banner.dto';
import { ACCEPT_LANGUAGE, Lang, VaryLanguageInterceptor } from '../../common/i18n/lang.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/decorators/public.decorator';

// Multer buffers uploads in memory, so the size limit is enforced while reading.
const bannerFiles = () =>
  FileFieldsInterceptor(
    [
      { name: 'image', maxCount: 1 },
      { name: 'mobileImage', maxCount: 1 },
    ],
    { limits: { fileSize: BANNER_IMAGE_MAX_BYTES } },
  );

@ApiTags('catalog')
@Controller('banners')
export class BannersController {
  constructor(private readonly bannersService: BannersService) {}

  @Get()
  @Public()
  @UseInterceptors(VaryLanguageInterceptor)
  @ApiHeader(ACCEPT_LANGUAGE)
  @ApiOperation({ summary: 'Banners live now for this language (sorted)' })
  async findLive(@Lang() lang: ContentLang) {
    return this.bannersService.findLive(lang);
  }

  @Get('all')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all banners, whatever their state (manager only)' })
  async findAllAdmin() {
    return this.bannersService.findAll();
  }

  @Post()
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(bannerFiles())
  @ApiOperation({ summary: 'Create a banner: `image` (desktop, required), `mobileImage` (optional)' })
  async create(@Body() dto: CreateBannerDto, @UploadedFiles() files: BannerFiles = {}) {
    return this.bannersService.create(dto, files);
  }

  @Patch(':id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(bannerFiles())
  @ApiOperation({ summary: 'Update a banner; an empty field clears it (manager only)' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateBannerDto,
    @UploadedFiles() files: BannerFiles = {},
  ) {
    return this.bannersService.update(id, dto, files);
  }

  @Delete(':id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a banner and its pictures (manager only)' })
  async remove(@Param('id') id: string) {
    return this.bannersService.remove(id);
  }
}
