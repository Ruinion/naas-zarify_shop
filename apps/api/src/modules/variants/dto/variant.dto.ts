import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsArray, IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional,
  IsString, Min, ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ProductStatus } from '@prisma/client';

export class AxisFilterDto {
  @ApiProperty({ example: 'char-color-uuid' })
  @IsString()
  characteristicId: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Subset of value IDs to include. Omit (or pass empty) to use all values.',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  valueIds?: string[];
}

/** Mark a list of Characteristics as variant-defining for a product, then
 *  auto-generate one ProductVariant per cartesian-product combination of values.
 *  Existing variants are preserved when their value combo still exists; new
 *  combos are created with a placeholder SKU (productSku-VAR-N) the admin can
 *  edit afterwards. */
export class GenerateVariantsDto {
  @ApiProperty({
    type: [AxisFilterDto],
    description: 'Axes to use. Each entry may restrict which values participate.',
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AxisFilterDto)
  axes: AxisFilterDto[];
}

export class UpdateVariantDto {
  @ApiPropertyOptional({ example: 'TS-RED-S' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  sku?: string;

  @ApiPropertyOptional({ example: 55.00, description: 'Override per-unit price (null = inherit product basePrice)' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  priceOverride?: number | null;

  @ApiPropertyOptional({ example: 0.20 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  weightKgOverride?: number | null;

  @ApiPropertyOptional({ example: 0.003 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  volumeM3Override?: number | null;

  @ApiPropertyOptional({ enum: ProductStatus })
  @IsOptional()
  @IsEnum(ProductStatus)
  status?: ProductStatus;

  @ApiPropertyOptional({ example: 5, description: 'Minimum order quantity override (null = inherit product minOrderQty)' })
  @IsOptional()
  @IsInt()
  @Min(1)
  minOrderQtyOverride?: number | null;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}
