import {
  Body, Controller, Delete, Get, Param, Patch, Post, Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CharacteristicType, Role } from '@prisma/client';
import { CharacteristicsService } from './characteristics.service';
import {
  CreateCharacteristicDto,
  CreateCharacteristicValueDto,
  UpdateCharacteristicDto,
  UpdateCharacteristicValueDto,
} from './dto/characteristic.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { Public } from '../auth/decorators/public.decorator';

@ApiTags('characteristics')
@Controller('characteristics')
export class CharacteristicsController {
  constructor(private readonly characteristicsService: CharacteristicsService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'List all characteristics with their values' })
  @ApiQuery({ name: 'type', enum: CharacteristicType, required: false })
  async findAll(@Query('type') type?: CharacteristicType) {
    return this.characteristicsService.findAll(type);
  }

  @Get(':id')
  @Public()
  @ApiOperation({ summary: 'Get characteristic by ID' })
  async findOne(@Param('id') id: string) {
    return this.characteristicsService.findOne(id);
  }

  @Post()
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create characteristic (manager only)' })
  async create(@Body() dto: CreateCharacteristicDto) {
    return this.characteristicsService.create(dto);
  }

  @Patch(':id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update characteristic (manager only)' })
  async update(@Param('id') id: string, @Body() dto: UpdateCharacteristicDto) {
    return this.characteristicsService.update(id, dto);
  }

  @Delete(':id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete characteristic (manager only)' })
  async remove(@Param('id') id: string) {
    return this.characteristicsService.remove(id);
  }

  @Post(':id/values')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Add value to characteristic (manager only)' })
  async createValue(
    @Param('id') id: string,
    @Body() dto: CreateCharacteristicValueDto,
  ) {
    return this.characteristicsService.createValue(id, dto);
  }

  @Patch(':id/values/:valueId')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update characteristic value (manager only)' })
  async updateValue(
    @Param('id') id: string,
    @Param('valueId') valueId: string,
    @Body() dto: UpdateCharacteristicValueDto,
  ) {
    return this.characteristicsService.updateValue(id, valueId, dto);
  }

  @Delete(':id/values/:valueId')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete characteristic value (manager only)' })
  async removeValue(
    @Param('id') id: string,
    @Param('valueId') valueId: string,
  ) {
    return this.characteristicsService.removeValue(id, valueId);
  }
}
