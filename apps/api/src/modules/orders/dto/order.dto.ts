import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { Country, DeliveryType, OrderStatus, PaymentStatus } from '@prisma/client';
import { IsMoney } from '../../../common/validation/is-money';

/**
 * Optional pagination for GET /orders. When both fields are omitted the service
 * returns the full list (preserving the previous unpaginated behaviour for the
 * admin, whose filters/aggregations operate over the whole dataset). When either
 * is provided, the response is a bounded page.
 */
export class QueryOrdersDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

export class CreateOrderDto {
  @ApiProperty({ description: 'Delivery address ID' })
  @IsString()
  addressId: string;

  @ApiPropertyOptional({
    enum: Country,
    description: 'Optional: derived from the address; a mismatch is rejected',
  })
  @IsOptional()
  @IsEnum(Country)
  country?: Country;

  @ApiProperty({ enum: DeliveryType })
  @IsEnum(DeliveryType)
  deliveryType: DeliveryType;
}

/** Bounds for a single money input; well above any wholesale order. */
const MAX_MONEY = 10_000_000_000;

export class ConfirmOrderDto {
  @ApiPropertyOptional({ description: 'Final delivery cost (RUB); defaults to the estimate' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsMoney()
  @Min(0)
  @Max(MAX_MONEY)
  finalDeliveryCost?: number;

  @ApiPropertyOptional({ description: 'Signed RUB adjustment: discount < 0 < surcharge' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @IsMoney()
  @Min(-MAX_MONEY)
  @Max(MAX_MONEY)
  priceAdjustment?: number;

  @ApiPropertyOptional({ description: 'Reason shown to the buyer; required with an adjustment' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  adjustmentNote?: string;
}

// Accepts either an OrderStatus or a PaymentStatus value so the single
// PATCH /orders/:id/status endpoint can handle both concerns.
const ALL_STATUSES = { ...OrderStatus, ...PaymentStatus };

export class UpdateOrderStatusDto {
  @ApiProperty({ enum: ALL_STATUSES })
  @IsEnum(ALL_STATUSES)
  status: OrderStatus | PaymentStatus;

  @ApiPropertyOptional({ example: 'TR123456789' })
  @IsOptional()
  @IsString()
  trackingNumber?: string;
}
