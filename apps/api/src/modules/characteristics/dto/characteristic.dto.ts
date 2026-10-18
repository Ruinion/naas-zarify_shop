import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { CharacteristicType } from '@prisma/client';

export class CreateCharacteristicDto {
  @ApiPropertyOptional({ example: 'Color', description: 'Blank = falls back to nameRu' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ example: 'Цвет' })
  @IsOptional()
  @IsString()
  nameRu?: string;

  @ApiPropertyOptional({ example: 'Renk' })
  @IsOptional()
  @IsString()
  nameTr?: string;

  @ApiPropertyOptional({ example: 'رنگ' })
  @IsOptional()
  @IsString()
  nameFa?: string;

  @ApiPropertyOptional({ example: 'Color' })
  @IsOptional()
  @IsString()
  nameEs?: string;

  @ApiPropertyOptional({ example: 'см' })
  @IsOptional()
  @IsString()
  unit?: string;

  @ApiPropertyOptional({
    enum: CharacteristicType,
    example: CharacteristicType.STATIC,
    description: 'STATIC = fixed product attribute; VARIANT = variant axis',
  })
  @IsOptional()
  @IsEnum(CharacteristicType)
  type?: CharacteristicType;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class UpdateCharacteristicDto extends PartialType(CreateCharacteristicDto) {}

export class CreateCharacteristicValueDto {
  @ApiPropertyOptional({ example: 'Red', description: 'Blank = falls back to valueRu' })
  @IsOptional()
  @IsString()
  value?: string;

  @ApiPropertyOptional({ example: 'Красный' })
  @IsOptional()
  @IsString()
  valueRu?: string;

  @ApiPropertyOptional({ example: 'Kırmızı' })
  @IsOptional()
  @IsString()
  valueTr?: string;

  @ApiPropertyOptional({ example: 'قرمز' })
  @IsOptional()
  @IsString()
  valueFa?: string;

  @ApiPropertyOptional({ example: 'Rojo' })
  @IsOptional()
  @IsString()
  valueEs?: string;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class UpdateCharacteristicValueDto extends PartialType(CreateCharacteristicValueDto) {}
