import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { Country, DeliveryType, OrderStatus, PaymentStatus } from '@prisma/client';

export class CreateOrderDto {
  @ApiProperty({ description: 'Delivery address ID' })
  @IsString()
  addressId: string;

  @ApiProperty({ enum: Country })
  @IsEnum(Country)
  country: Country;

  @ApiProperty({ enum: DeliveryType })
  @IsEnum(DeliveryType)
  deliveryType: DeliveryType;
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
