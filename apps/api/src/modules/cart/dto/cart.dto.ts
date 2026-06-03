import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';

export class AddToCartDto {
  @ApiProperty({ example: 'product-uuid' })
  @IsString()
  productId: string;

  @ApiPropertyOptional({
    example: 'variant-uuid',
    description: 'Required when the product has variants; omit for simple products',
  })
  @IsOptional()
  @IsString()
  variantId?: string;

  @ApiProperty({ example: 50, description: 'Must be >= minOrderQty and a multiple of it' })
  @IsInt()
  @Min(1)
  quantity: number;
}

export class UpdateCartItemDto {
  @ApiProperty({ example: 100 })
  @IsInt()
  @Min(1)
  quantity: number;
}
