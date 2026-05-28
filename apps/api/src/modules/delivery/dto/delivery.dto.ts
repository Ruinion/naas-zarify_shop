import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsEnum, IsNumber, IsOptional, Min } from 'class-validator';
import { Country, DeliveryType } from '@prisma/client';

export class CreateDeliveryTariffDto {
  @ApiProperty({ enum: Country })
  @IsEnum(Country)
  country: Country;

  @ApiProperty({ enum: DeliveryType })
  @IsEnum(DeliveryType)
  deliveryType: DeliveryType;

  @ApiProperty({ example: 50 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  ratePerKg: number;

  @ApiProperty({ example: 3000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  ratePerM3: number;

  @ApiPropertyOptional({ example: 5000 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  fixedFee?: number;
}

export class UpdateDeliveryTariffDto extends PartialType(CreateDeliveryTariffDto) {}

export class CalcDeliveryDto {
  @ApiProperty({ enum: Country })
  @IsEnum(Country)
  country: Country;

  @ApiProperty({ enum: DeliveryType })
  @IsEnum(DeliveryType)
  deliveryType: DeliveryType;

  @ApiProperty({ example: 25.5, description: 'Total weight in kg' })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  totalWeightKg: number;

  @ApiProperty({ example: 0.12, description: 'Total volume in m³' })
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  totalVolumeM3: number;
}
