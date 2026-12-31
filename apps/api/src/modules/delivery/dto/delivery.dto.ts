import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Country, DeliveryType } from '@prisma/client';

/** The rate columns are DECIMAL(10,2): anything larger is a 400, not a DB overflow. */
const MAX_RATE = 99_999_999.99;
const MAX_TRANSIT_DAYS = 365;

// ─── Warehouses ───

export class CreateWarehouseDto {
  @ApiProperty({ example: 'Склад Гуанчжоу' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @ApiProperty({ example: 'CN', description: 'ISO 3166-1 alpha-2 of the origin' })
  @Matches(/^[A-Z]{2}$/, { message: 'country must be a two-letter ISO code, e.g. CN' })
  country: string;

  @ApiProperty({ example: 'Guangzhou' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  city: string;

  @ApiPropertyOptional({ example: 'Baiyun District, 12 Huangshi Rd' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string;

  @ApiPropertyOptional({ description: 'Unassigned products ship from the default warehouse' })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

export class UpdateWarehouseDto extends PartialType(CreateWarehouseDto) {}

// ─── Zones ───

export class CreateDeliveryZoneDto {
  @ApiProperty({ enum: Country, description: 'Destination country' })
  @IsEnum(Country)
  country: Country;

  @ApiProperty({ example: 'Москва и МО' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @ApiPropertyOptional({ example: ['Москва', 'Химки', 'Королёв'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  cities?: string[];

  @ApiPropertyOptional({ description: 'Covers every city of the country no other zone lists' })
  @IsOptional()
  @IsBoolean()
  isFallback?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sortOrder?: number;
}

export class UpdateDeliveryZoneDto extends PartialType(CreateDeliveryZoneDto) {}

// ─── Rates ───

export class UpsertDeliveryRateDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  warehouseId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  zoneId: string;

  @ApiProperty({ enum: DeliveryType })
  @IsEnum(DeliveryType)
  deliveryType: DeliveryType;

  @ApiProperty({ example: 50 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_RATE)
  ratePerKg: number;

  @ApiProperty({ example: 3000 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_RATE)
  ratePerM3: number;

  @ApiPropertyOptional({ example: 5000 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_RATE)
  fixedFee?: number;

  @ApiPropertyOptional({ example: 3000, description: 'Floor for the kg / m³ part' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_RATE)
  minCharge?: number;

  @ApiPropertyOptional({ example: 10, nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(0)
  @Max(MAX_TRANSIT_DAYS)
  transitDaysMin?: number | null;

  @ApiPropertyOptional({ example: 20, nullable: true })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(0)
  @Max(MAX_TRANSIT_DAYS)
  transitDaysMax?: number | null;
}

export class BulkUpsertDeliveryRatesDto {
  @ApiProperty({ type: [UpsertDeliveryRateDto] })
  @IsArray()
  @ArrayMaxSize(5000)
  @ValidateNested({ each: true })
  @Type(() => UpsertDeliveryRateDto)
  rates: UpsertDeliveryRateDto[];
}

export class QueryDeliveryRatesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  warehouseId?: string;
}

// ─── Quote ───

export class DeliveryQuoteDto {
  @ApiProperty({ description: "One of the buyer's saved addresses" })
  @IsString()
  @IsNotEmpty()
  addressId: string;
}

// ─── Legacy calculator (installed app builds) ───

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

  @ApiPropertyOptional({ example: 'Москва', description: 'Narrows the price to the city zone' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string;
}
