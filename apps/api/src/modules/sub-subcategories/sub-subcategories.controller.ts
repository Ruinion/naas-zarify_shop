import {
  Body, Controller, Delete, Get, Param, Patch, Post, Query,
  UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { SubSubcategoriesService } from './sub-subcategories.service';
import {
  CreateSubSubcategoryDto,
  UpdateSubSubcategoryDto,
} from './dto/sub-subcategory.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('catalog')
@Controller('sub-subcategories')
export class SubSubcategoriesController {
  constructor(private readonly subSubcategoriesService: SubSubcategoriesService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'List sub-subcategories by parent subcategory' })
  @ApiQuery({ name: 'subcategoryId', required: true })
  async findBySubcategory(@Query('subcategoryId') subcategoryId: string) {
    return this.subSubcategoriesService.findBySubcategory(subcategoryId);
  }

  @Get(':id')
  @Public()
  @ApiOperation({ summary: 'Get sub-subcategory by ID' })
  async findOne(@Param('id') id: string) {
    return this.subSubcategoriesService.findOne(id);
  }

  @Post()
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('icon'))
  @ApiOperation({ summary: 'Create sub-subcategory (manager only)' })
  async create(
    @Body() dto: CreateSubSubcategoryDto,
    @UploadedFile() icon?: Express.Multer.File,
  ) {
    return this.subSubcategoriesService.create(dto, icon);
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
    @UploadedFile() icon?: Express.Multer.File,
  ) {
    return this.subSubcategoriesService.update(id, dto, icon);
  }

  @Delete(':id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete sub-subcategory (manager only)' })
  async remove(@Param('id') id: string) {
    return this.subSubcategoriesService.remove(id);
  }
}
