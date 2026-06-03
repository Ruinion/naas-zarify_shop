import {
  Body, Controller, Delete, Get, Param, Patch, Post, Query,
  UploadedFiles, UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ProductsService } from './products.service';
import {
  CreateProductDto, UpdateProductDto, QueryProductsDto, FilterOptionsQueryDto,
} from './dto/product.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('products')
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  // ─── Public endpoints (buyer) ───

  @Get()
  @Public()
  @ApiOperation({ summary: 'List products with search, filters, pagination' })
  async findAll(@Query() query: QueryProductsDto) {
    return this.productsService.findAll(query);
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
  async findOne(@Param('id') id: string) {
    return this.productsService.findOne(id);
  }

  // ─── Manager endpoints ───

  @Post()
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create product (manager only)' })
  async create(@Body() dto: CreateProductDto) {
    return this.productsService.create(dto);
  }

  @Patch(':id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update product (manager only)' })
  async update(@Param('id') id: string, @Body() dto: UpdateProductDto) {
    return this.productsService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete product and its media (manager only)' })
  async remove(@Param('id') id: string) {
    return this.productsService.remove(id);
  }

  // ─── Media upload ───

  @Post(':id/photos')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FilesInterceptor('files', 10))
  @ApiOperation({ summary: 'Upload product photos (max 10 total)' })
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
  @ApiOperation({ summary: 'Upload product video (max 1)' })
  async uploadVideo(
    @Param('id') id: string,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.productsService.uploadMedia(id, files, 'video');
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
