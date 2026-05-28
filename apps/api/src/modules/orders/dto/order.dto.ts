import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { Country, DeliveryType, OrderStatus } from '@prisma/client';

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

export class UpdateOrderStatusDto {
  @ApiProperty({ enum: OrderStatus })
  @IsEnum(OrderStatus)
  status: OrderStatus;

  @ApiPropertyOptional({ example: 'TR123456789' })
  @IsOptional()
  @IsString()
  trackingNumber?: string;
}
