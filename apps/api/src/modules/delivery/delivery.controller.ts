import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { DeliveryService } from './delivery.service';
import { WarehousesService } from './warehouses.service';
import {
  BulkUpsertDeliveryRatesDto,
  CalcDeliveryDto,
  CreateDeliveryZoneDto,
  CreateWarehouseDto,
  DeliveryQuoteDto,
  QueryDeliveryRatesDto,
  UpdateDeliveryZoneDto,
  UpdateWarehouseDto,
  UpsertDeliveryRateDto,
} from './dto/delivery.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser, JwtUser } from '../auth/decorators/current-user.decorator';

@ApiTags('delivery')
@ApiBearerAuth()
@Controller('delivery')
export class DeliveryController {
  constructor(private readonly deliveryService: DeliveryService) {}

  // ─── Buyer ───

  @Post('quote')
  @ApiOperation({ summary: "Price the buyer's cart to one of their addresses, for every transport" })
  async quote(@CurrentUser() user: JwtUser, @Body() dto: DeliveryQuoteDto) {
    return this.deliveryService.quoteForUser(user.sub, dto.addressId);
  }

  // ─── Zones (manager) ───

  @Get('zones')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiOperation({ summary: 'List destination zones' })
  async zones() {
    return this.deliveryService.findZones();
  }

  @Post('zones')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiOperation({ summary: 'Create a destination zone' })
  async createZone(@Body() dto: CreateDeliveryZoneDto) {
    return this.deliveryService.createZone(dto);
  }

  @Patch('zones/:id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiOperation({ summary: 'Update a destination zone' })
  async updateZone(@Param('id') id: string, @Body() dto: UpdateDeliveryZoneDto) {
    return this.deliveryService.updateZone(id, dto);
  }

  @Delete('zones/:id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiOperation({ summary: 'Delete a destination zone and its rates' })
  async removeZone(@Param('id') id: string) {
    return this.deliveryService.removeZone(id);
  }

  // ─── Rates (manager) ───

  @Get('rates')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiOperation({ summary: 'List rates, optionally for one warehouse' })
  async rates(@Query() query: QueryDeliveryRatesDto) {
    return this.deliveryService.findRates(query.warehouseId);
  }

  @Put('rates')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiOperation({ summary: 'Create or replace the rate of one (warehouse, zone, transport) lane' })
  async upsertRate(@Body() dto: UpsertDeliveryRateDto) {
    return this.deliveryService.upsertRate(dto);
  }

  @Put('rates/bulk')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiOperation({ summary: 'Create or replace many rates at once (spreadsheet import)' })
  async upsertRates(@Body() dto: BulkUpsertDeliveryRatesDto) {
    return this.deliveryService.upsertRates(dto.rates);
  }

  @Delete('rates/:id')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiOperation({ summary: 'Delete a rate (the lane becomes unavailable)' })
  async removeRate(@Param('id') id: string) {
    return this.deliveryService.removeRate(id);
  }

  // ─── Legacy (installed app builds) ───

  @Get('tariffs')
  @ApiOperation({ summary: 'Legacy: one tariff per destination × transport (default warehouse, rest-of-country zone)' })
  async findAll() {
    return this.deliveryService.findAll();
  }

  @Post('calculate')
  @ApiOperation({ summary: 'Legacy: price a weight/volume from the default warehouse' })
  async calculate(@Body() dto: CalcDeliveryDto) {
    return this.deliveryService.calculate(dto);
  }
}

@ApiTags('warehouses')
@ApiBearerAuth()
@Controller('warehouses')
@Roles(Role.MANAGER, Role.OWNER)
export class WarehousesController {
  constructor(private readonly warehouses: WarehousesService) {}

  @Get()
  @ApiOperation({ summary: 'List warehouses' })
  async findAll() {
    return this.warehouses.findAll();
  }

  @Post()
  @ApiOperation({ summary: 'Create a warehouse (the first one becomes the default)' })
  async create(@Body() dto: CreateWarehouseDto) {
    return this.warehouses.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a warehouse' })
  async update(@Param('id') id: string, @Body() dto: UpdateWarehouseDto) {
    return this.warehouses.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a warehouse with its rates and product assignments' })
  async remove(@Param('id') id: string) {
    return this.warehouses.remove(id);
  }
}
