import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { PaymentsService } from './payments.service';
import { Public } from '../auth/decorators/public.decorator';

class MockPaymentDto {
  @ApiProperty({ example: 'ZS-20260525-0001' })
  @IsString()
  orderNumber: string;

  @ApiProperty({ example: true, description: 'Simulate success or failure' })
  @IsBoolean()
  success: boolean;

  @ApiProperty({ example: 1000, description: 'Simulated delay in ms', required: false })
  @IsOptional()
  @IsInt()
  @Min(0)
  delayMs?: number;
}

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('mock-callback')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Mock payment gateway callback (dev only)',
    description: 'Simulates a payment webhook. Set success=true to confirm, false to fail.',
  })
  async mockCallback(@Body() dto: MockPaymentDto) {
    return this.paymentsService.mockCallback(dto.orderNumber, dto.success, dto.delayMs);
  }
}
