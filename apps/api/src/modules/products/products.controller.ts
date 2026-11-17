import {
  Body, Controller, Delete, Get, Param, Patch, Put, Post, Query,
  UploadedFiles, UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { PRODUCT_MEDIA_MAX, productMediaMaxBytes, type ContentLang } from '@zarify/shared-types';
import { ProductsService } from './products.service';
import {
  CreateProductDto, UpdateProductDto, QueryProductsDto, FilterOptionsQueryDto,
  ReorderProductMediaDto,
} from './dto/product.dto';
import { ACCEPT_LANGUAGE, Lang, VaryLanguageInterceptor } from '../../common/i18n/lang.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('products')
@Controller('products')
@UseInterceptors(VaryLanguageInterceptor)
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  // ─── Public endpoints (buyer) ───

  @Get()
  @Public()
  @ApiOperation({ summary: 'List products with search, filters, pagination' })
  @ApiHeader(ACCEPT_LANGUAGE)
  async findAll(@Query() query: QueryProductsDto, @Lang() lang: ContentLang) {
    return this.productsService.findAll(query, lang);
  }

  @Get('filter-options')
  @Public()
  @ApiOperation({
    summary: 'List available characteristic filters (attributes + variant axes) for a scope',
  })
  async filterOptions(@Query() query: FilterOptionsQueryDto) {
    return this.productsService.findFilterOptions(query);
  }

  @Get(':id')
  @Public()
  @ApiOperation({ summary: 'Get product detail with media and price tiers' })
  @ApiHeader(ACCEPT_LANGUAGE)
  async findOne(@Param('id') id: string, @Lang() lang: ContentLang) {
    return this.productsService.findOne(id, lang);
  }

  // ─── Manager endpoints ───

  @Post()
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create product (manager only)' })
  async create(@Body() dto: CreateProductDto, @Lang() lang: ContentLang) {
    return this.productsService.create(dto, lang);
  }

  @Patch(':id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update product (manager only)' })
  async update(@Param('id') id: string, @Body() dto: UpdateProductDto, @Lang() lang: ContentLang) {
    return this.productsService.update(id, dto, lang);
  }

  @Delete(':id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete product and its media (manager only)' })
  async remove(@Param('id') id: string) {
    return this.productsService.remove(id);
  }

  // ─── Media upload ───
  // One gallery of photos and videos, PRODUCT_MEDIA_MAX items in all. Multer
  // buffers uploads in memory, so a request carries at most ~100 MB: one
  // video-sized file, or a batch of photo-sized ones. The admin sends one file
  // per request; the single-kind endpoints stay for the catalog upload scripts.

  @Post(':id/media')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('files', 1))
  @ApiOperation({ summary: 'Upload one product photo or video (the gallery holds 10 in all)' })
  async uploadMedia(
    @Param('id') id: string,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.productsService.uploadMedia(id, files);
  }

  @Post(':id/photos')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FilesInterceptor('files', PRODUCT_MEDIA_MAX, { limits: { fileSize: productMediaMaxBytes('photo') } }),
  )
  @ApiOperation({ summary: 'Upload product photos (count towards the 10-item gallery)' })
  async uploadPhotos(
    @Param('id') id: string,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.productsService.uploadMedia(id, files, 'photo');
  }

  @Post(':id/video')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('files', 1))
  @ApiOperation({ summary: 'Upload one product video (counts towards the 10-item gallery)' })
  async uploadVideo(
    @Param('id') id: string,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.productsService.uploadMedia(id, files, 'video');
  }

  @Put(':id/media/order')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reorder product photos and videos (full gallery order)' })
  async reorderMedia(
    @Param('id') id: string,
    @Body() dto: ReorderProductMediaDto,
  ) {
    return this.productsService.reorderMedia(id, dto.orderedIds);
  }

  @Delete(':id/media/:mediaId')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a product media item' })
  async deleteMedia(
    @Param('id') id: string,
    @Param('mediaId') mediaId: string,
  ) {
    return this.productsService.deleteMedia(id, mediaId);
  }
}
