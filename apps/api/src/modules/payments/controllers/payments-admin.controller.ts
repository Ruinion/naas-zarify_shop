import { Body, Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { OrderDetail } from '@zarify/shared-types';
import { CurrentUser, type JwtUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import { PaymentsService } from '../payments.service';
import { MarkReceivedDto } from '../dto/payments.dto';

@ApiTags('payments')
@ApiBearerAuth()
@Controller('payments')
@Roles(Role.MANAGER, Role.OWNER)
export class PaymentsAdminController {
  constructor(private readonly payments: PaymentsService) {}

  @Post(':paymentId/mark-received')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm a pending bank transfer arrived (manager)' })
  markReceived(
    @Param('paymentId') paymentId: string,
    @CurrentUser() user: JwtUser,
    @Body() dto: MarkReceivedDto,
  ): Promise<OrderDetail> {
    return this.payments.markReceived(paymentId, user, dto);
  }

  @Post(':paymentId/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a pending bank transfer (manager)' })
  cancel(
    @Param('paymentId') paymentId: string,
    @CurrentUser() user: JwtUser,
  ): Promise<OrderDetail> {
    return this.payments.cancelAttempt(paymentId, user);
  }
}
