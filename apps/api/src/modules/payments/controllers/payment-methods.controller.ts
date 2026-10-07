import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { PaymentMethodAdmin, PaymentSettingsView } from '@zarify/shared-types';
import { Roles } from '../../auth/decorators/roles.decorator';
import { PaymentMethodsService } from '../payment-methods.service';
import { PaymentSettingsService } from '../payment-settings.service';
import { CreatePaymentMethodDto, UpdatePaymentMethodDto } from '../dto/payment-methods.dto';
import { UpdatePaymentSettingsDto } from '../dto/payments.dto';

@ApiTags('payments')
@ApiBearerAuth()
@Controller('payment-methods')
export class PaymentMethodsController {
  constructor(private readonly methods: PaymentMethodsService) {}

  @Get()
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiOperation({ summary: 'All payment methods with their readiness (manager)' })
  list(): Promise<PaymentMethodAdmin[]> {
    return this.methods.list();
  }

  @Post()
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Add a payment method, e.g. a bank account for another region (owner)' })
  create(@Body() dto: CreatePaymentMethodDto): Promise<PaymentMethodAdmin> {
    return this.methods.create(dto);
  }

  @Patch(':id')
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Enable, re-target or rename a payment method (owner)' })
  update(@Param('id') id: string, @Body() dto: UpdatePaymentMethodDto): Promise<PaymentMethodAdmin> {
    return this.methods.update(id, dto);
  }
}

@ApiTags('payments')
@ApiBearerAuth()
@Controller('payment-settings')
export class PaymentSettingsController {
  constructor(private readonly settings: PaymentSettingsService) {}

  @Get()
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiOperation({ summary: 'Shop-wide payment settings (manager)' })
  get(): Promise<PaymentSettingsView> {
    return this.settings.get();
  }

  @Patch()
  @Roles(Role.OWNER)
  @ApiOperation({ summary: 'Change the deposit percent for new orders (owner)' })
  update(@Body() dto: UpdatePaymentSettingsDto): Promise<PaymentSettingsView> {
    return this.settings.update(dto.depositPercent);
  }
}
