import { Body, Controller, Get, Param, Post, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type {
  ContentLang,
  CreatedPayment,
  OrderDetail,
  PaymentMethodOption,
  PaymentView,
} from '@zarify/shared-types';
import { CurrentUser, type JwtUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import { ACCEPT_LANGUAGE, Lang, VaryLanguageInterceptor } from '../../../common/i18n/lang.decorator';
import { PaymentsService } from '../payments.service';
import { CreatePaymentDto, RecordManualPaymentDto } from '../dto/payments.dto';

@ApiTags('payments')
@ApiBearerAuth()
@Controller('orders/:orderId')
export class OrderPaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get('payment-methods')
  @UseInterceptors(VaryLanguageInterceptor)
  @ApiHeader(ACCEPT_LANGUAGE)
  @ApiOperation({ summary: "Methods that can pay the order's current stage, for its region" })
  listMethods(
    @Param('orderId') orderId: string,
    @CurrentUser() user: JwtUser,
    @Lang() lang: ContentLang,
  ): Promise<PaymentMethodOption[]> {
    return this.payments.listMethodsForOrder(orderId, user, lang);
  }

  @Post('payments')
  @Roles(Role.BUYER)
  @ApiOperation({ summary: 'Start, or resume, a payment of the amount currently due (buyer)' })
  create(
    @Param('orderId') orderId: string,
    @CurrentUser() user: JwtUser,
    @Body() dto: CreatePaymentDto,
  ): Promise<CreatedPayment> {
    return this.payments.createAttempt(orderId, user, dto);
  }

  @Post('payments/manual')
  @Roles(Role.MANAGER, Role.OWNER)
  @ApiOperation({ summary: 'Record money that arrived outside the app (manager)' })
  recordManual(
    @Param('orderId') orderId: string,
    @CurrentUser() user: JwtUser,
    @Body() dto: RecordManualPaymentDto,
  ): Promise<OrderDetail> {
    return this.payments.recordManualPayment(orderId, user, dto);
  }

  @Get('payments/:paymentId')
  @ApiOperation({ summary: 'One payment attempt, for polling after a hosted checkout' })
  get(
    @Param('orderId') orderId: string,
    @Param('paymentId') paymentId: string,
    @CurrentUser() user: JwtUser,
  ): Promise<PaymentView> {
    return this.payments.getAttempt(orderId, paymentId, user);
  }
}
