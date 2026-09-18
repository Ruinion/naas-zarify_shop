import {
  Body, Controller, Delete, Get, Param, Patch, Post, Query,
  UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiHeader, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { ContentLang } from '@zarify/shared-types';
import { SubcategoriesService } from './subcategories.service';
import { CreateSubcategoryDto, UpdateSubcategoryDto } from './dto/subcategory.dto';
import { ACCEPT_LANGUAGE, Lang, VaryLanguageInterceptor } from '../../common/i18n/lang.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('catalog')
@Controller('subcategories')
@UseInterceptors(VaryLanguageInterceptor)
export class SubcategoriesController {
  constructor(private readonly subcategoriesService: SubcategoriesService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'List subcategories by category' })
  @ApiQuery({ name: 'categoryId', required: true })
  @ApiHeader(ACCEPT_LANGUAGE)
  async findByCategory(@Query('categoryId') categoryId: string, @Lang() lang: ContentLang) {
    return this.subcategoriesService.findByCategory(categoryId, lang);
  }

  @Get(':id')
  @Public()
  @ApiOperation({ summary: 'Get subcategory by ID' })
  @ApiHeader(ACCEPT_LANGUAGE)
  async findOne(@Param('id') id: string, @Lang() lang: ContentLang) {
    return this.subcategoriesService.findOne(id, lang);
  }

  @Post()
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('icon'))
  @ApiOperation({ summary: 'Create subcategory (manager only)' })
  async create(
    @Body() dto: CreateSubcategoryDto,
    @Lang() lang: ContentLang,
    @UploadedFile() icon?: Express.Multer.File,
  ) {
    return this.subcategoriesService.create(dto, lang, icon);
  }

  @Patch(':id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('icon'))
  @ApiOperation({ summary: 'Update subcategory (manager only)' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateSubcategoryDto,
    @Lang() lang: ContentLang,
    @UploadedFile() icon?: Express.Multer.File,
  ) {
    return this.subcategoriesService.update(id, dto, lang, icon);
  }

  @Delete(':id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete subcategory (manager only)' })
  async remove(@Param('id') id: string) {
    return this.subcategoriesService.remove(id);
  }
}
