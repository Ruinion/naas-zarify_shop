import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { DeliveryService } from './delivery.service';
import { CreateDeliveryTariffDto, UpdateDeliveryTariffDto, CalcDeliveryDto } from './dto/delivery.dto';
import { Roles } from '../auth/decorators/roles.decorator';

@ApiTags('delivery')
@ApiBearerAuth()
@Controller('delivery')
export class DeliveryController {
  constructor(private readonly deliveryService: DeliveryService) {}

  @Get('tariffs')
  @ApiOperation({ summary: 'List all delivery tariffs' })
  async findAll() {
    return this.deliveryService.findAll();
  }

  @Post('tariffs')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiOperation({ summary: 'Create delivery tariff (manager only)' })
  async create(@Body() dto: CreateDeliveryTariffDto) {
    return this.deliveryService.create(dto);
  }

  @Patch('tariffs/:id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiOperation({ summary: 'Update delivery tariff (manager only)' })
  async update(@Param('id') id: string, @Body() dto: UpdateDeliveryTariffDto) {
    return this.deliveryService.update(id, dto);
  }

  @Delete('tariffs/:id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiOperation({ summary: 'Delete delivery tariff (manager only)' })
  async remove(@Param('id') id: string) {
    return this.deliveryService.remove(id);
  }

  @Post('calculate')
  @ApiOperation({ summary: 'Calculate delivery cost for given weight/volume' })
  async calculate(@Body() dto: CalcDeliveryDto) {
    return this.deliveryService.calculate(dto);
  }
}
