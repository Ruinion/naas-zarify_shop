import {
  Body, Controller, Delete, Get, Param, Patch, Post,
  UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { ContentLang } from '@zarify/shared-types';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto';
import { ACCEPT_LANGUAGE, Lang, VaryLanguageInterceptor } from '../../common/i18n/lang.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('catalog')
@Controller('categories')
@UseInterceptors(VaryLanguageInterceptor)
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'List all categories with subcategories' })
  @ApiHeader(ACCEPT_LANGUAGE)
  async findAll(@Lang() lang: ContentLang) {
    return this.categoriesService.findAll(lang);
  }

  @Get(':id')
  @Public()
  @ApiOperation({ summary: 'Get category by ID' })
  @ApiHeader(ACCEPT_LANGUAGE)
  async findOne(@Param('id') id: string, @Lang() lang: ContentLang) {
    return this.categoriesService.findOne(id, lang);
  }

  @Post()
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('icon'))
  @ApiOperation({ summary: 'Create category (manager only)' })
  async create(
    @Body() dto: CreateCategoryDto,
    @Lang() lang: ContentLang,
    @UploadedFile() icon?: Express.Multer.File,
  ) {
    return this.categoriesService.create(dto, lang, icon);
  }

  @Patch(':id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('icon'))
  @ApiOperation({ summary: 'Update category (manager only)' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
    @Lang() lang: ContentLang,
    @UploadedFile() icon?: Express.Multer.File,
  ) {
    return this.categoriesService.update(id, dto, lang, icon);
  }

  @Delete(':id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete category (manager only)' })
  async remove(@Param('id') id: string) {
    return this.categoriesService.remove(id);
  }
}
