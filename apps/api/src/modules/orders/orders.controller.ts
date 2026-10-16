import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { OrdersService } from './orders.service';
import {
  ConfirmOrderDto,
  CreateOrderDto,
  QueryOrdersDto,
  UpdateOrderStatusDto,
} from './dto/order.dto';
import { CurrentUser, JwtUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';

@ApiTags('orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @ApiOperation({ summary: 'Create order from cart (buyer)' })
  async create(@CurrentUser() user: JwtUser, @Body() dto: CreateOrderDto) {
    return this.ordersService.create(user.sub, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List orders (buyer sees own, manager sees all)' })
  async findAll(@CurrentUser() user: JwtUser, @Query() query: QueryOrdersDto) {
    return this.ordersService.findAll(user.sub, user.role, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get order details' })
  async findOne(@CurrentUser() user: JwtUser, @Param('id') id: string) {
    return this.ordersService.findOne(id, user.sub, user.role);
  }

  @Post(':id/confirm')
  @Roles(Role.MANAGER, Role.OWNER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Confirm the order and fix its final price; the balance becomes due (manager)',
  })
  async confirm(
    @CurrentUser() user: JwtUser,
    @Param('id') id: string,
    @Body() dto: ConfirmOrderDto,
  ) {
    await this.ordersService.assertStaffAccess(user, id);
    return this.ordersService.confirm(id, user.sub, dto);
  }

  @Patch(':id/status')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiOperation({
    summary: 'Move an order through fulfilment (manager). CONFIRMED and payment statuses have their own endpoints',
  })
  async updateStatus(
    @CurrentUser() user: JwtUser,
    @Param('id') id: string,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    await this.ordersService.assertStaffAccess(user, id);
    return this.ordersService.updateStatus(id, dto);
  }
}
