import {
  Body, Controller, Delete, Get, Param, Patch, Post, Query,
  UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { SubcategoriesService } from './subcategories.service';
import { CreateSubcategoryDto, UpdateSubcategoryDto } from './dto/subcategory.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('catalog')
@Controller('subcategories')
export class SubcategoriesController {
  constructor(private readonly subcategoriesService: SubcategoriesService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'List subcategories by category' })
  @ApiQuery({ name: 'categoryId', required: true })
  async findByCategory(@Query('categoryId') categoryId: string) {
    return this.subcategoriesService.findByCategory(categoryId);
  }

  @Get(':id')
  @Public()
  @ApiOperation({ summary: 'Get subcategory by ID' })
  async findOne(@Param('id') id: string) {
    return this.subcategoriesService.findOne(id);
  }

  @Post()
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('icon'))
  @ApiOperation({ summary: 'Create subcategory (manager only)' })
  async create(
    @Body() dto: CreateSubcategoryDto,
    @UploadedFile() icon?: Express.Multer.File,
  ) {
    return this.subcategoriesService.create(dto, icon);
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
    @UploadedFile() icon?: Express.Multer.File,
  ) {
    return this.subcategoriesService.update(id, dto, icon);
  }

  @Delete(':id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete subcategory (manager only)' })
  async remove(@Param('id') id: string) {
    return this.subcategoriesService.remove(id);
  }
}
