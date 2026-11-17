import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsArray, IsBoolean, IsDecimal, IsEnum, IsIn, IsInt, IsNotEmpty, IsNumber,
  IsOptional, IsString, Min, Max, ValidateNested, ArrayMaxSize,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ProductStatus } from '@prisma/client';
import { CONTENT_LANGS, PRODUCT_MEDIA_MAX, type ContentLang } from '@zarify/shared-types';

// ─── Characteristic assignment (inline on create/update) ───

export class ProductCharacteristicAssignDto {
  @ApiProperty({ example: 'value-uuid-here', description: 'CharacteristicValue ID to assign' })
  @IsString()
  @IsNotEmpty()
  characteristicValueId: string;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

// ─── Price tier (inline) ───

export class PriceTierDto {
  @ApiProperty({ example: 100, description: 'Minimum quantity for this price tier' })
  @IsInt()
  @Min(1)
  minQty: number;

  @ApiProperty({ example: 85.5, description: 'Price per unit at this tier' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  price: number;
}

// ─── Create product ───

export class CreateProductDto {
  @ApiProperty({ example: 'sub-sub-cat-1-1-1', description: 'ID of the third-level taxonomy (sub-subcategory / тип)' })
  @IsString()
  @IsNotEmpty()
  subSubcategoryId: string;

  @ApiProperty({ example: 'Чехол для телефона' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: 'Силиконовый чехол с защитой камеры' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'ZS-0001' })
  @IsString()
  @IsNotEmpty()
  sku: string;

  @ApiPropertyOptional({ example: ['чехол', 'телефон', 'защита'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  keywords?: string[];

  @ApiProperty({ example: 50, description: 'Minimum order quantity: buyers order whole multiples of it' })
  @IsInt()
  @Min(1)
  minOrderQty: number;

  @ApiProperty({ example: 150.00, description: 'Base price per unit, in yuan (CNY) like every catalog price' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  basePrice: number;

  @ApiProperty({ example: 0.15, description: 'Weight in kg (required)' })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  weightKg: number;

  @ApiProperty({ example: 0.002, description: 'Volume in cubic meters (required)' })
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  volumeM3: number;

  @ApiPropertyOptional({ type: [PriceTierDto], description: 'Up to 5 price tiers' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => PriceTierDto)
  priceTiers?: PriceTierDto[];

  @ApiPropertyOptional({ enum: ProductStatus, default: ProductStatus.ACTIVE })
  @IsOptional()
  @IsEnum(ProductStatus)
  status?: ProductStatus;

  @ApiPropertyOptional({ type: [ProductCharacteristicAssignDto], description: 'Up to 20 characteristic-value assignments' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ProductCharacteristicAssignDto)
  characteristics?: ProductCharacteristicAssignDto[];

  @ApiPropertyOptional({ type: [String], description: 'Warehouses it ships from; [] = the default warehouse' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  warehouseIds?: string[];
}

// ─── Update product ───

export class UpdateProductDto extends PartialType(CreateProductDto) {
  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  // Explicit redeclaration so the validator decorator is registered on the
  // UpdateProductDto class itself, not only inherited via PartialType.
  @ApiPropertyOptional({ enum: ProductStatus, default: ProductStatus.ACTIVE })
  @IsOptional()
  @IsEnum(ProductStatus)
  status?: ProductStatus;
}

// ─── Query products (search, filter, pagination) ───

export class QueryProductsDto {
  /**
   * Declared so the `?lang=` override actually reaches the endpoint: the global
   * pipe runs `forbidNonWhitelisted`, which 400s any query key a DTO does not
   * list. It is read by the @Lang() decorator off the raw request, not from
   * here — this property exists to let it through.
   */
  @ApiPropertyOptional({
    enum: CONTENT_LANGS,
    description: 'Override the Accept-Language header for this request',
  })
  @IsOptional()
  @IsIn(CONTENT_LANGS)
  lang?: ContentLang;

  @ApiPropertyOptional({ description: 'Full-text search query' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Filter by category ID' })
  @IsOptional()
  @IsString()
  categoryId?: string;

  @ApiPropertyOptional({ description: 'Filter by subcategory ID (resolves via sub-subcategory)' })
  @IsOptional()
  @IsString()
  subcategoryId?: string;

  @ApiPropertyOptional({ description: 'Filter by sub-subcategory ID (the direct product FK)' })
  @IsOptional()
  @IsString()
  subSubcategoryId?: string;

  @ApiPropertyOptional({ description: 'Show only active products', default: true })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  isActive?: boolean;

  /** true = only products with ≥1 variant; false = only simple products (0 variants). */
  @ApiPropertyOptional({ description: 'Filter by whether the product has variants' })
  @IsOptional()
  @Transform(({ value }) => (value === 'true' || value === true ? true : value === 'false' || value === false ? false : undefined))
  @IsBoolean()
  hasVariants?: boolean;

  @ApiPropertyOptional({ description: 'Page number', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ description: 'Items per page', default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;

  @ApiPropertyOptional({
    type: [String],
    description: 'Filter by characteristic value IDs. AND across characteristics, OR within one.',
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (Array.isArray(value)) return value;
    if (typeof value === 'string' && value.length > 0) return value.split(',');
    return undefined;
  })
  @IsArray()
  @IsString({ each: true })
  characteristicValueIds?: string[];

  @ApiPropertyOptional({
    enum: ['sku', 'name', 'basePrice', 'minOrderQty', 'status', 'variantsCount', 'categoryName'],
    description: 'Field to sort by',
  })
  @IsOptional()
  @IsString()
  sortBy?: string;

  @ApiPropertyOptional({ enum: ['asc', 'desc'], description: 'Sort direction' })
  @IsOptional()
  @IsString()
  sortOrder?: 'asc' | 'desc';
}

// ─── Filter options query ───

export class FilterOptionsQueryDto {
  // See QueryProductsDto.lang — declared only so forbidNonWhitelisted lets it past.
  @ApiPropertyOptional({ enum: CONTENT_LANGS })
  @IsOptional()
  @IsIn(CONTENT_LANGS)
  lang?: ContentLang;

  @ApiPropertyOptional() @IsOptional() @IsString() categoryId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() subcategoryId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() subSubcategoryId?: string;
}

/** Full new gallery order: every media id of the product, first to last. */
export class ReorderProductMediaDto {
  @ApiProperty({
    type: [String],
    description: 'Every media id of this product, in the desired gallery order',
    example: ['media-uuid-1', 'media-uuid-2'],
  })
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(PRODUCT_MEDIA_MAX)
  orderedIds: string[];
}
