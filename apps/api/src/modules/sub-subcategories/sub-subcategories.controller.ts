import {
  Body, Controller, Delete, Get, Param, Patch, Post, Query,
  UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiHeader, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { ContentLang } from '@zarify/shared-types';
import { SubSubcategoriesService } from './sub-subcategories.service';
import {
  CreateSubSubcategoryDto,
  UpdateSubSubcategoryDto,
} from './dto/sub-subcategory.dto';
import { ACCEPT_LANGUAGE, Lang, VaryLanguageInterceptor } from '../../common/i18n/lang.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('catalog')
@Controller('sub-subcategories')
@UseInterceptors(VaryLanguageInterceptor)
export class SubSubcategoriesController {
  constructor(private readonly subSubcategoriesService: SubSubcategoriesService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'List sub-subcategories by parent subcategory' })
  @ApiQuery({ name: 'subcategoryId', required: true })
  @ApiHeader(ACCEPT_LANGUAGE)
  async findBySubcategory(@Query('subcategoryId') subcategoryId: string, @Lang() lang: ContentLang) {
    return this.subSubcategoriesService.findBySubcategory(subcategoryId, lang);
  }

  @Get(':id')
  @Public()
  @ApiOperation({ summary: 'Get sub-subcategory by ID' })
  @ApiHeader(ACCEPT_LANGUAGE)
  async findOne(@Param('id') id: string, @Lang() lang: ContentLang) {
    return this.subSubcategoriesService.findOne(id, lang);
  }

  @Post()
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('icon'))
  @ApiOperation({ summary: 'Create sub-subcategory (manager only)' })
  async create(
    @Body() dto: CreateSubSubcategoryDto,
    @Lang() lang: ContentLang,
    @UploadedFile() icon?: Express.Multer.File,
  ) {
    return this.subSubcategoriesService.create(dto, lang, icon);
  }

  @Patch(':id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('icon'))
  @ApiOperation({ summary: 'Update sub-subcategory (manager only)' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateSubSubcategoryDto,
    @Lang() lang: ContentLang,
    @UploadedFile() icon?: Express.Multer.File,
  ) {
    return this.subSubcategoriesService.update(id, dto, lang, icon);
  }

  @Delete(':id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete sub-subcategory (manager only)' })
  async remove(@Param('id') id: string) {
    return this.subSubcategoriesService.remove(id);
  }
}
